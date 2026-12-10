import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoriesSkeleton } from "./page";

export default function Loading() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          render={<Link href="/settings" />}
          aria-label="Back to settings"
        >
          <ArrowLeft />
        </Button>
        <div>
          <h1 className="text-lg font-extrabold">Categories</h1>
          <p className="text-xs text-muted-foreground">
            Drag the ⠿ handle (or use ↑↓) to reorder item categories. Expand
            a store to see its aisles.
          </p>
        </div>
      </div>
      <CategoriesSkeleton />
    </div>
  );
}
