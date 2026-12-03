import { LoadingSpinner } from "@/components/ui/loading-spinner";

// Preserve the public export used by existing module loading boundaries.
export function PageLoadingSkeleton() {
  return (
    <div className="flex min-h-64 w-full items-center justify-center">
      <LoadingSpinner size={96} label="Loading page content" />
    </div>
  );
}
