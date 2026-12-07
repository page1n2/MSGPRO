"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { StockStatus } from "@/types";
import { useLanguage } from "@/lib/i18n/language-context";

interface StockStatusBadgeProps {
  status: StockStatus;
  className?: string;
}

const statusConfig: Record<
  StockStatus,
  { key: string; className: string }
> = {
  OK: {
    key: "inventoryStatus.ok",
    className: "bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300",
  },
  REORDER: {
    key: "inventoryStatus.reorder",
    className: "bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300",
  },
  CRITICAL: {
    key: "inventoryStatus.critical",
    className: "bg-red-100 text-red-800 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300",
  },
  OUT_OF_STOCK: {
    key: "inventoryStatus.outOfStock",
    className: "bg-red-100 text-red-800 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-300",
  },
};

export function StockStatusBadge({ status, className }: StockStatusBadgeProps) {
  const { t } = useLanguage();
  const config = statusConfig[status];
  return (
    <Badge variant="secondary" className={cn(config.className, className)}>
      {t(config.key)}
    </Badge>
  );
}
