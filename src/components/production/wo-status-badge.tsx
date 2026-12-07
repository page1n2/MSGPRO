import { Badge } from "@/components/ui/badge";

const statusConfig: Record<string, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200" },
  planned: { label: "Planned", className: "bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-200" },
  released: { label: "Released", className: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" },
  in_progress: { label: "In Progress", className: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200" },
  completed: { label: "Completed", className: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" },
  cancelled: { label: "Cancelled", className: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" },
  on_hold: { label: "On Hold", className: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200" },
  closed: { label: "Closed", className: "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200" },
};

export function WOStatusBadge({ status }: { status: string }) {
  const normalizedStatus = status?.toLowerCase().replace(/-/g, '_') || 'draft';
  const config = statusConfig[normalizedStatus] || statusConfig.draft;
  return <Badge className={config.className}>{config.label}</Badge>;
}
