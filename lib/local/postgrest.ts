import "server-only";
import { getLocalDb, withPrincipal, type Principal } from "./db";

/**
 * A small PostgREST work-alike over the embedded database, implementing the subset of the
 * supabase-js query builder this app uses: select (with embedded resources), insert, update,
 * delete, eq/neq/gt/gte/lt/lte/like/ilike/is/in/contains/or filters, order, limit, range, single,
 * maybeSingle, count, and rpc. Results come back through to_jsonb, so types match PostgREST JSON.
 */

type PgError = { message: string; code: string; details: string | null; hint: string | null };
type Result<T = unknown> = { data: T; error: PgError | null; count: number | null; status: number; statusText: string };

// ------------------------------------------------------------------ catalog
type Fk = { src: string; tgt: string; srcCols: string[]; tgtCols: string[] };
type FnInfo = { retset: boolean };
type Catalog = { fks: Fk[]; fns: Map<string, FnInfo>; tables: Set<string> };

const g = globalThis as unknown as { __localCatalog?: Promise<Catalog> };

async function catalog(): Promise<Catalog> {
  g.__localCatalog ??= (async () => {
    const db = await getLocalDb();
    const fks = await db.query<Fk>(`
      select src.relname as src, tgt.relname as tgt,
        array(select a.attname::text from unnest(c.conkey) with ordinality k(n, i)
              join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n order by k.i) as "srcCols",
        array(select a.attname::text from unnest(c.confkey) with ordinality k(n, i)
              join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.n order by k.i) as "tgtCols"
      from pg_constraint c
      join pg_class src on src.oid = c.conrelid join pg_namespace ns on ns.oid = src.relnamespace
      join pg_class tgt on tgt.oid = c.confrelid join pg_namespace nt on nt.oid = tgt.relnamespace
      where c.contype = 'f' and ns.nspname = 'public' and nt.nspname = 'public'`);
    const fns = await db.query<{ name: string; retset: boolean }>(`
      select p.proname as name, p.proretset as retset from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
    const tables = await db.query<{ name: string }>(`
      select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')`);
    return {
      fks: fks.rows,
      fns: new Map(fns.rows.map((f) => [f.name, { retset: f.retset }])),
      tables: new Set(tables.rows.map((t) => t.name)),
    };
  })();
  return g.__localCatalog;
}

// ------------------------------------------------------------------ helpers
const ident = (s: string) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(s)) throw new Error(`Invalid identifier: ${s}`);
  return `"${s}"`;
};

function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

type SelectItem =
  | { kind: "star" }
  | { kind: "col"; name: string; alias: string }
  | { kind: "embed"; alias: string; table: string; hint?: string; inner: SelectItem[] };

function parseSelect(s: string): SelectItem[] {
  return splitTop(s.replace(/\s+/g, " ")).map((item): SelectItem => {
    if (item === "*") return { kind: "star" };
    const m = item.match(/^(?:([A-Za-z_][\w]*):)?([A-Za-z_][\w]*)(?:!([A-Za-z_][\w]*))?\s*\((.*)\)$/);
    if (m) return { kind: "embed", alias: m[1] ?? m[2], table: m[2], hint: m[3], inner: parseSelect(m[4] || "*") };
    const c = item.match(/^(?:([A-Za-z_][\w]*):)?([A-Za-z_][\w]*)(?:::[a-z]+)?$/);
    if (!c) throw new Error(`Unsupported select item: ${item}`);
    return { kind: "col", name: c[2], alias: c[1] ?? c[2] };
  });
}

class Params {
  values: unknown[] = [];
  add(v: unknown) {
    this.values.push(v === undefined ? null : v);
    return `$${this.values.length}`;
  }
}

/** Builds `select list` SQL for a table alias, with embedded resources as correlated subqueries. */
function selectList(items: SelectItem[], table: string, alias: string, cat: Catalog, depth = 0): string {
  return items
    .map((it) => {
      if (it.kind === "star") return `${alias}.*`;
      if (it.kind === "col") return `${alias}.${ident(it.name)} as ${ident(it.alias)}`;
      const sub = `e${depth + 1}`;
      const inner = selectList(it.inner, it.table, sub, cat, depth + 1);
      const hinted = (f: Fk) => !it.hint || f.srcCols.includes(it.hint) || f.tgtCols.includes(it.hint);
      // Many-to-one: this table references the embedded one.
      const toOne = cat.fks.filter((f) => f.src === table && f.tgt === it.table && hinted(f));
      if (toOne.length) {
        const f = toOne.sort((a, b) => b.srcCols.length - a.srcCols.length)[0];
        const on = f.tgtCols.map((c, i) => `${sub}.${ident(c)} = ${alias}.${ident(f.srcCols[i])}`).join(" and ");
        return `(select to_jsonb(r) from (select ${inner} from public.${ident(it.table)} ${sub} where ${on} limit 1) r) as ${ident(it.alias)}`;
      }
      // One-to-many: the embedded table references this one.
      const toMany = cat.fks.filter((f) => f.src === it.table && f.tgt === table && hinted(f));
      if (toMany.length) {
        const f = toMany.sort((a, b) => b.srcCols.length - a.srcCols.length)[0];
        const on = f.srcCols.map((c, i) => `${sub}.${ident(c)} = ${alias}.${ident(f.tgtCols[i])}`).join(" and ");
        return `coalesce((select jsonb_agg(to_jsonb(r)) from (select ${inner} from public.${ident(it.table)} ${sub} where ${on}) r), '[]'::jsonb) as ${ident(it.alias)}`;
      }
      throw new Error(`Could not find a relationship between '${table}' and '${it.table}'`);
    })
    .join(", ");
}

function pgError(e: unknown): PgError {
  const err = e as { message?: string; code?: string; detail?: string; hint?: string };
  return { message: err.message ?? String(e), code: err.code ?? "XX000", details: err.detail ?? null, hint: err.hint ?? null };
}

type Filter = (p: Params, alias: string) => string;

function opSql(col: string, op: string, value: unknown, p: Params): string {
  switch (op) {
    case "eq": return `${col} = ${p.add(value)}`;
    case "neq": return `${col} <> ${p.add(value)}`;
    case "gt": return `${col} > ${p.add(value)}`;
    case "gte": return `${col} >= ${p.add(value)}`;
    case "lt": return `${col} < ${p.add(value)}`;
    case "lte": return `${col} <= ${p.add(value)}`;
    case "like": return `${col}::text like ${p.add(value)}`;
    case "ilike": return `${col}::text ilike ${p.add(value)}`;
    case "is": {
      const v = value === null || value === "null" ? "null" : value === true || value === "true" ? "true" : value === false || value === "false" ? "false" : null;
      if (!v) throw new Error(`Invalid "is" value: ${value}`);
      return `${col} is ${v}`;
    }
    case "in": {
      const list = Array.isArray(value) ? value : String(value).replace(/^\(|\)$/g, "").split(",");
      if (!list.length) return "false";
      return `${col}::text = any(array(select jsonb_array_elements_text(${p.add(JSON.stringify(list.map(String)))}::jsonb)))`;
    }
    case "contains": {
      if (Array.isArray(value)) return `${col} @> array(select jsonb_array_elements_text(${p.add(JSON.stringify(value))}::jsonb))::text[]`;
      return `${col} @> ${p.add(JSON.stringify(value))}::jsonb`;
    }
    default: throw new Error(`Unsupported filter operator: ${op}`);
  }
}

/** PostgREST `or` syntax: "a.ilike.%x%,b.eq.y" */
function orSql(expr: string, p: Params, alias: string): string {
  const parts = splitTop(expr).map((cond) => {
    const m = cond.match(/^([A-Za-z_][\w]*)\.(not\.)?([a-z]+)\.([\s\S]*)$/);
    if (!m) throw new Error(`Unsupported or() condition: ${cond}`);
    const sql = opSql(`${alias}.${ident(m[1])}`, m[3], m[4], p);
    return m[2] ? `not (${sql})` : sql;
  });
  return `(${parts.join(" or ")})`;
}

// ------------------------------------------------------------------ builder
type Mode = "select" | "insert" | "update" | "delete";

export class LocalQuery<T = unknown> implements PromiseLike<Result<T>> {
  private mode: Mode = "select";
  private columns = "*";
  private returning = false;
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean; nullsFirst?: boolean }[] = [];
  private lim?: number;
  private off?: number;
  private card: "many" | "single" | "maybe" = "many";
  private countMode?: "exact";
  private head = false;
  private payload: Record<string, unknown>[] | Record<string, unknown> = {};

  constructor(private table: string, private principal: Principal, private onWrite?: (table: string) => void) {}

  select(columns = "*", opts?: { count?: "exact" | "planned" | "estimated"; head?: boolean }) {
    this.columns = columns;
    if (this.mode !== "select") this.returning = true;
    if (opts?.count) this.countMode = "exact";
    if (opts?.head) this.head = true;
    return this;
  }
  insert(rows: Record<string, unknown>[] | Record<string, unknown>) { this.mode = "insert"; this.payload = rows; return this; }
  update(patch: Record<string, unknown>) { this.mode = "update"; this.payload = patch; return this; }
  delete() { this.mode = "delete"; return this; }

  private where(op: string, col: string, value: unknown) {
    this.filters.push((p, a) => opSql(`${a}.${ident(col)}`, op, value, p));
    return this;
  }
  eq(c: string, v: unknown) { return this.where("eq", c, v); }
  neq(c: string, v: unknown) { return this.where("neq", c, v); }
  gt(c: string, v: unknown) { return this.where("gt", c, v); }
  gte(c: string, v: unknown) { return this.where("gte", c, v); }
  lt(c: string, v: unknown) { return this.where("lt", c, v); }
  lte(c: string, v: unknown) { return this.where("lte", c, v); }
  like(c: string, v: string) { return this.where("like", c, v); }
  ilike(c: string, v: string) { return this.where("ilike", c, v); }
  is(c: string, v: null | boolean) { return this.where("is", c, v); }
  in(c: string, v: unknown[]) { return this.where("in", c, v); }
  contains(c: string, v: unknown) { return this.where("contains", c, v); }
  not(c: string, op: string, v: unknown) {
    this.filters.push((p, a) => `not (${opSql(`${a}.${ident(c)}`, op, v, p)})`);
    return this;
  }
  or(expr: string) { this.filters.push((p, a) => orSql(expr, p, a)); return this; }
  filter(c: string, op: string, v: unknown) { return this.where(op, c, v); }
  match(obj: Record<string, unknown>) { for (const [k, v] of Object.entries(obj)) this.eq(k, v); return this; }

  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.orders.push({ col, asc: opts?.ascending ?? true, nullsFirst: opts?.nullsFirst });
    return this;
  }
  limit(n: number) { this.lim = n; return this; }
  range(from: number, to: number) { this.off = from; this.lim = to - from + 1; return this; }
  single() { this.card = "single"; return this as unknown as LocalQuery<T>; }
  maybeSingle() { this.card = "maybe"; return this as unknown as LocalQuery<T>; }

  then<R1 = Result<T>, R2 = never>(ok?: ((v: Result<T>) => R1 | PromiseLike<R1>) | null, fail?: ((e: unknown) => R2 | PromiseLike<R2>) | null) {
    return this.run().then(ok, fail);
  }

  private async run(): Promise<Result<T>> {
    try {
      const cat = await catalog();
      if (!cat.tables.has(this.table)) {
        return this.result(null, { message: `relation "public.${this.table}" does not exist`, code: "42P01", details: null, hint: null }, 404);
      }
      const p = new Params();
      const where = (alias: string) => (this.filters.length ? ` where ${this.filters.map((f) => f(p, alias)).join(" and ")}` : "");
      const orderBy = this.orders.length
        ? ` order by ${this.orders.map((o) => `t0.${ident(o.col)} ${o.asc ? "asc" : "desc"}${o.nullsFirst === undefined ? "" : o.nullsFirst ? " nulls first" : " nulls last"}`).join(", ")}`
        : "";
      const page = `${this.lim !== undefined ? ` limit ${Math.max(0, Math.floor(this.lim))}` : ""}${this.off ? ` offset ${Math.floor(this.off)}` : ""}`;
      const list = () => selectList(parseSelect(this.columns), this.table, "t0", cat);
      const tbl = `public.${ident(this.table)}`;

      let sql: string;
      let countSql: string | null = null;
      if (this.mode === "select") {
        const w = where("t0");
        sql = `select to_jsonb(r) as j from (select ${list()} from ${tbl} t0${w}${orderBy}${page}) r`;
        if (this.countMode) countSql = `select count(*)::int as c from ${tbl} t0${w}`;
      } else if (this.mode === "insert") {
        const rows = Array.isArray(this.payload) ? this.payload : [this.payload];
        if (!rows.length) return this.result([], null, 201);
        const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
        const values = rows
          .map((r) => `(${cols.map((c) => (c in r ? this.param(p, r[c]) : "default")).join(", ")})`)
          .join(", ");
        const ins = cols.length
          ? `insert into ${tbl} (${cols.map(ident).join(", ")}) values ${values}`
          : `insert into ${tbl} default values`;
        // Without .select() there is no RETURNING, as in PostgREST: RETURNING would also apply the
        // table's SELECT policies, and insert-only tables (e.g. anon lead capture) have none.
        sql = this.returning
          ? `with w as (${ins} returning *) select to_jsonb(r) as j from (select ${list()} from w t0${orderBy}) r`
          : ins;
      } else if (this.mode === "update") {
        const patch = this.payload as Record<string, unknown>;
        const keys = Object.keys(patch);
        if (!keys.length) return this.result(this.returning ? [] : null, null, 200);
        const set = keys.map((k) => `${ident(k)} = ${this.param(p, patch[k])}`).join(", ");
        const upd = `update ${tbl} t0 set ${set}${where("t0")} returning t0.*`;
        sql = this.returning
          ? `with w as (${upd}) select to_jsonb(r) as j from (select ${list()} from w t0${orderBy}) r`
          : `with w as (${upd}) select null::jsonb as j from w`;
      } else {
        const del = `delete from ${tbl} t0${where("t0")} returning t0.*`;
        sql = this.returning
          ? `with w as (${del}) select to_jsonb(r) as j from (select ${list()} from w t0) r`
          : `with w as (${del}) select null::jsonb as j from w`;
      }

      const { rows, count } = await withPrincipal(this.principal, async (tx) => {
        const res = await tx.query<{ j: unknown }>(sql, p.values);
        const c = countSql ? (await tx.query<{ c: number }>(countSql, p.values.slice(0, countParams(countSql)))).rows[0].c : null;
        return { rows: res.rows.map((r) => r.j), count: c };
      });
      if (this.mode !== "select") this.onWrite?.(this.table);

      const data = this.head ? null : this.mode !== "select" && !this.returning ? null : rows;
      if (this.card !== "many" && !this.head) {
        if (rows.length === 1) return this.result(rows[0], null, 200, count);
        if (rows.length === 0 && this.card === "maybe") return this.result(null, null, 200, count);
        return this.result(null, {
          message: "JSON object requested, multiple (or no) rows returned",
          code: "PGRST116",
          details: `The result contains ${rows.length} rows`,
          hint: null,
        }, 406);
      }
      return this.result(data, null, this.mode === "insert" ? 201 : 200, count);
    } catch (e) {
      return this.result(null, pgError(e), 400);
    }
  }

  /** jsonb/array values go through JSON so nested objects and arrays round-trip exactly. */
  private param(p: Params, v: unknown) {
    if (v !== null && typeof v === "object" && !(v instanceof Date)) {
      if (Array.isArray(v) && v.every((x) => typeof x === "string")) return p.add(v);
      return `${p.add(JSON.stringify(v))}::jsonb`;
    }
    return p.add(v);
  }

  private result(data: unknown, error: PgError | null, status: number, count: number | null = null): Result<T> {
    return { data: data as T, error, count, status, statusText: error ? "Error" : "OK" };
  }
}

/** The count query reuses the filter params, which are numbered first. */
function countParams(sql: string) {
  const nums = [...sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
  return nums.length ? Math.max(...nums) : 0;
}

export async function localRpc(principal: Principal, fn: string, args: Record<string, unknown> = {}, onWrite?: () => void): Promise<Result> {
  try {
    const cat = await catalog();
    const info = cat.fns.get(fn);
    if (!info) return { data: null, error: { message: `Could not find the function public.${fn}`, code: "PGRST202", details: null, hint: null }, count: null, status: 404, statusText: "Error" };
    const p = new Params();
    const call = `public.${ident(fn)}(${Object.entries(args)
      .map(([k, v]) => `${ident(k)} => ${v !== null && typeof v === "object" ? `${p.add(JSON.stringify(v))}::jsonb` : p.add(v)}`)
      .join(", ")})`;
    const sql = info.retset ? `select to_jsonb(r) as j from ${call} r` : `select to_jsonb(${call}) as j`;
    const rows = await withPrincipal(principal, async (tx) => (await tx.query<{ j: unknown }>(sql, p.values)).rows.map((r) => r.j));
    onWrite?.();
    return { data: info.retset ? rows : rows[0] ?? null, error: null, count: null, status: 200, statusText: "OK" };
  } catch (e) {
    return { data: null, error: pgError(e), count: null, status: 400, statusText: "Error" };
  }
}
