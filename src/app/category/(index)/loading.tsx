import { Container, Section } from "@/components/craft";
import { LoadingStatus, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <Section>
      <Container className="space-y-8">
        <div className="space-y-4">
          <Skeleton className="h-9 w-48 sm:h-10" />
          <Skeleton className="h-5 w-56" />
        </div>
        <LoadingStatus
          label="Loading categories…"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[1, 2, 3, 4, 5, 6].map((row) => (
            <div key={row} className="flex justify-between rounded-lg border px-4 py-3">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-5 w-14" />
            </div>
          ))}
        </LoadingStatus>
      </Container>
    </Section>
  );
}
