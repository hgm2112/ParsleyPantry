import { Package, Snowflake } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Location } from "@/lib/types";

function FridgeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3.5" y="1.5" width="9" height="13" rx="1.8" />
      <line x1="3.5" y1="6" x2="12.5" y2="6" />
      <line x1="10.2" y1="8.2" x2="10.2" y2="9.8" />
    </svg>
  );
}

const config: Record<
  Location,
  { label: string; icon: typeof Package; className: string }
> = {
  pantry: {
    label: "Pantry",
    icon: Package,
    className: "bg-amber-700 text-white dark:bg-amber-700 dark:text-white",
  },
  fridge: {
    label: "Fridge",
    icon: FridgeIcon as typeof Package,
    className: "bg-sky-600 text-white dark:bg-sky-600 dark:text-white",
  },
  freezer: {
    label: "Freezer",
    icon: Snowflake,
    className: "bg-blue-500 text-white dark:bg-blue-500 dark:text-white",
  },
};

export function LocationBadge({
  location,
  showLabel = false,
  className,
}: {
  location: Location;
  showLabel?: boolean;
  className?: string;
}) {
  const entry = config[location];
  const Icon = entry.icon;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        showLabel ? "gap-1 px-2 py-0.5" : "h-6 w-6",
        entry.className,
        className,
      )}
      title={entry.label}
      aria-label={entry.label}
    >
      <Icon className="h-4 w-4" />
      {showLabel ? entry.label : null}
    </span>
  );
}

export function locationLabel(location: Location): string {
  return config[location].label;
}
