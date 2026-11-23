import { Skeleton } from "@/components/ui/skeleton";

"use client"; // Required for using hooks like useAuth

import { useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { useRouter } from 'next/navigation';

export default function HomePage() {
  const { user, isAuthenticating } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isAuthenticating) {
      if (user) {
        router.replace('/workspace');
      } else {
        router.replace('/sign-in');
      }
    }
  }, [user, isAuthenticating, router]);

  // Show a loading state while determining auth status
  if (isAuthenticating) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-4 bg-background px-6" role="status" aria-label="Loading workspace">
        <Skeleton className="h-10 w-2/3 rounded-md" aria-hidden="true" />
        <Skeleton className="h-5 w-full rounded-md" aria-hidden="true" />
        <Skeleton className="h-36 w-full rounded-xl" aria-hidden="true" />
      </div>
    );
  }

  return null; // Or a more sophisticated loading component
}
