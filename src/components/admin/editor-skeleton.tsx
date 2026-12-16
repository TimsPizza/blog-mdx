import { panelClass } from "./admin-workspace";
import { LoadingStatus, Skeleton, TextSkeleton } from "@/components/ui/skeleton";

export function EditorSkeleton() {
  return (
    <LoadingStatus
      label="正在加载编辑器…"
      className="min-h-96 space-y-8 p-5 lg:min-h-[52vh]"
    >
      <Skeleton className="h-10" />
      <TextSkeleton />
      <TextSkeleton />
    </LoadingStatus>
  );
}

export function ArticleEditorSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 pt-6 sm:space-y-7 sm:px-8 sm:pt-9">
      <div className="space-y-3">
        <Skeleton className="h-5 w-20" />
        <div className="flex justify-between">
          <Skeleton className="h-9 w-32" />
          <Skeleton className="h-10 w-28" />
        </div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className={panelClass}>
          <Skeleton className="m-5 h-10 w-1/2" />
          <EditorSkeleton />
        </div>
        <div className={panelClass}>
          <Skeleton className="m-5 h-5 w-24" />
          <Skeleton className="m-5 h-10" />
          <Skeleton className="m-5 h-28" />
        </div>
      </div>
    </div>
  );
}
