import { Container, Section } from "@/components/craft";
import { PostsSkeleton } from "@/components/posts/posts-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Section className="py-2 md:py-4">
      <Container className="flex flex-col gap-6 px-4">
        <Skeleton className="h-10 w-40 sm:h-12" />
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2 md:grid-cols-[1fr_10rem_11rem_auto]">
          <Skeleton className="col-span-full h-10 md:col-span-1" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="size-10" />
        </div>
        <PostsSkeleton />
      </Container>
    </Section>
  );
}
