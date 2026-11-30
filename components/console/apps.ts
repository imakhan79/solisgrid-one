import { Boxes, Building2, Gauge, Headphones, Inbox, KanbanSquare, LayoutDashboard, NotebookTabs, Workflow } from "lucide-react";

/** The nine workspace apps behind the 9-dot launcher. */
export const APPS = [
  { href: "/dashboard", label: "Command Center", short: "Home", icon: LayoutDashboard, tint: "bg-pine" },
  { href: "/dashboard/pipeline", label: "Pipeline & CPQ", short: "Pipeline", icon: KanbanSquare, tint: "bg-terracotta" },
  { href: "/dashboard/inventory", label: "Inventory & RMA", short: "Inventory", icon: Boxes, tint: "bg-harvest" },
  { href: "/dashboard/fleet", label: "Fleet Wallboard", short: "Fleet", icon: Gauge, tint: "bg-gridgreen" },
  { href: "/dashboard/contact-center", label: "Contact Center", short: "CCaaS", icon: Headphones, tint: "bg-obsidian" },
  { href: "/dashboard/desk", label: "Omnichannel Desk", short: "Desk", icon: Inbox, tint: "bg-pine" },
  { href: "/dashboard/books", label: "Milestone Books", short: "Books", icon: NotebookTabs, tint: "bg-terracotta" },
  { href: "/dashboard/flows", label: "Energy Flow Builder", short: "Flows", icon: Workflow, tint: "bg-harvest" },
  { href: "/dashboard/accounts", label: "Customer 360", short: "Accounts", icon: Building2, tint: "bg-gridgreen" },
] as const;
