import { ArticleColumn } from "@/components/posts/article-column";
import { LoadingStatus, Skeleton, TextSkeleton } from "@/components/ui/skeleton";

export default function ArticleSkeleton() {
  return (
    <LoadingStatus label="Loading article…">
      <ArticleColumn>
        <div className="space-y-4">
          <Skeleton className="h-10 w-3/4 max-w-xl" />
          <div className="flex gap-4">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-5 w-24" />
          </div>
        </div>
        <TextSkeleton />
        <TextSkeleton />
        <TextSkeleton />
      </ArticleColumn>
    </LoadingStatus>
  );
}
