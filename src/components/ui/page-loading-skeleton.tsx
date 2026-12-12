import { Skeleton } from "@/components/ui/skeleton";

export function PageLoadingSkeleton({ label = "Loading page content" }: { label?: string }) {
  return (
    <div role="status" className="mx-auto grid w-full max-w-screen-2xl gap-4 p-4 sm:p-6">
      <span className="sr-only">{label}</span>
      <Skeleton aria-hidden="true" className="h-8 w-2/3 max-w-72" />
      <Skeleton aria-hidden="true" className="h-12 w-full" />
      <Skeleton aria-hidden="true" className="h-40 w-full" />
    </div>
  );
}
