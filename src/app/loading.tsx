import { RowsSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl space-y-7 px-4 py-9 sm:px-8">
      <Skeleton className="h-10 w-2/5 max-w-xs" />
      <Skeleton className="h-10" />
      <RowsSkeleton label="Loading page…" />
    </div>
  );
}
