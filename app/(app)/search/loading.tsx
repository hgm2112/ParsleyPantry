import { SearchForm } from "@/app/(app)/nav";
import { SearchSkeleton } from "./page";

export default function Loading() {
  return (
    <div className="space-y-3">
      <div className="relative max-w-lg md:hidden">
        <SearchForm className="w-full" />
      </div>
      <SearchSkeleton />
    </div>
  );
}
