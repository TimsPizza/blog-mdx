import { AdminWorkspace, panelClass } from "@/components/admin/admin-workspace";
import { RowsSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <AdminWorkspace title="Articles" action={<Skeleton className="h-10 w-28" />}>
      <div className={panelClass}>
        <Skeleton className="m-4 h-8 w-2/3" />
        <Skeleton className="m-4 h-10" />
        <RowsSkeleton label="Loading articles…" />
      </div>
    </AdminWorkspace>
  );
}
