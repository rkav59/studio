"use client";
import { Skeleton } from "@/components/ui/skeleton";


export function PageLoadingSkeleton() {
  return (
    <div className="w-full space-y-5" role="status" aria-label="Loading page content">
      <Skeleton className="h-9 w-48 rounded-md" aria-hidden="true" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-24 w-full rounded-xl" aria-hidden="true" />
        <Skeleton className="h-24 w-full rounded-xl" aria-hidden="true" />
        <Skeleton className="h-24 w-full rounded-xl" aria-hidden="true" />
      </div>
      <Skeleton className="h-64 w-full rounded-xl" aria-hidden="true" />
      <Skeleton className="h-36 w-full rounded-xl" aria-hidden="true" />
    </div>
  );
}
