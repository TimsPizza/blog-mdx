import { cn } from "@/lib/utils";
import type { HTMLAttributes, ReactNode } from "react";

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn("bg-muted rounded-md motion-safe:animate-pulse", className)}
      {...props}
    />
  );
}

export function LoadingStatus({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function TextSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-3/5" />
    </div>
  );
}

export function RowsSkeleton({ label }: { label: string }) {
  return (
    <LoadingStatus label={label} className="divide-y">
      {[1, 2, 3, 4, 5].map((row) => (
        <div key={row} className="flex items-center gap-6 px-4 py-4">
          <Skeleton className={row % 2 ? "h-4 w-2/5" : "h-4 w-1/3"} />
          <Skeleton className="ml-auto hidden h-4 w-20 sm:block" />
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </LoadingStatus>
  );
}
