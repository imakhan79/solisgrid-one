import { EnergyFlowBuilderView } from "@/components/console/EnergyFlowBuilderView";
import { getConsole, rows } from "@/lib/data";
import type { Automation } from "@/lib/types";

export const metadata = { title: "Energy Flow Builder" };

export default async function FlowsPage() {
  const { supabase } = await getConsole();
  const flows = await rows<Automation[]>(supabase.from("workflow_automations").select("*").order("created_at"));
  return <EnergyFlowBuilderView flows={flows} />;
}
