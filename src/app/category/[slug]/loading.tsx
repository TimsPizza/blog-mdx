import { Container, Section } from "@/components/craft";
import { PostsSkeleton } from "@/components/posts/posts-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Section>
      <Container className="space-y-8">
        <Skeleton className="h-9 w-48 sm:h-10" />
        <PostsSkeleton />
      </Container>
    </Section>
  );
}
