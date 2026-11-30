"use client";
import { RotateCcw, TriangleAlert } from "lucide-react";

export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mx-auto mt-16 max-w-lg p-8 text-center">
      <TriangleAlert className="mx-auto size-8 text-alert" />
      <h1 className="mt-4 text-xl font-bold text-pine">This module couldn&apos;t load</h1>
      <p className="mt-2 text-sm text-muted">{error.message || "Something went wrong while loading workspace data."}</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-6"><RotateCcw className="size-4" />Try again</button>
    </div>
  );
}
