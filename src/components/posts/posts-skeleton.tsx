import { LoadingStatus, Skeleton } from "@/components/ui/skeleton";

export function PostsSkeleton() {
  return (
    <LoadingStatus label="Loading articles…" className="space-y-4">
      <div className="flex h-10 items-center justify-between">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-10 w-24 sm:w-44" />
      </div>
      <div className="divide-y border-y">
        {[1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="flex gap-8 py-5 sm:py-6">
            <Skeleton className="mt-1 hidden h-4 w-28 sm:block" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-3 w-32" />
              <Skeleton className={row % 2 ? "h-6 w-2/3" : "h-6 w-1/2"} />
              <Skeleton className="h-4 w-11/12" />
            </div>
          </div>
        ))}
      </div>
    </LoadingStatus>
  );
}
