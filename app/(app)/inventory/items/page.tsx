import { Suspense } from "react";
import { listCatalogItems } from "./actions";
import { ItemsCatalog } from "@/components/inventory/items-catalog";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "Items" };

function CatalogSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-10 w-full" />
      {Array.from({ length: 8 }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  );
}

async function CatalogContent() {
  const items = await listCatalogItems();
  return <ItemsCatalog items={items} />;
}

export default function InventoryItemsPage() {
  return (
    <Suspense fallback={<CatalogSkeleton />}>
      <CatalogContent />
    </Suspense>
  );
}
