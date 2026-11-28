"use client"; // Make this a client component to use hooks

import { Skeleton } from "@/components/ui/skeleton";

import type { ReactNode } from 'react';
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { useRouter, usePathname } from 'next/navigation';
import { BillingGate } from '@/components/billing/billing-gate';
import { BILLING_ENABLED } from '@/lib/billing/feature-flags';
import AppLayoutInternal from '@/components/layout/app-layout'; // Renamed original
import { useToast } from '@/hooks/use-toast';
import type { UserProfile } from '@/lib/types';

// This is the protected layout for the main application routes
export default function ProtectedAppLayout({ children }: { children: ReactNode }) {
  const { user, userProfile, isAuthenticating, isLoadingProfile, signOutUser } = useAuth(); // Get profile from context
  const retryCache = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();

  const isLoading = isAuthenticating || isLoadingProfile; // Combined loading state

  useEffect(() => {
    if (isLoading) {
      return; // Wait for auth and profile to load
    }

    if (!user) {
      router.replace('/sign-in');
      return;
    }
    
  }, [user, isLoading, router, userProfile, pathname, toast]);


  if (isLoading || (!user && pathname !== '/welcome')) {
    return (
      <div className="flex min-h-screen bg-background" role="status" aria-label="Loading workspace">
        <aside className="hidden w-64 shrink-0 space-y-5 border-r bg-white p-5 md:block">
          <Skeleton className="h-10 w-full rounded-md" aria-hidden="true" />
          <Skeleton className="h-9 w-full rounded-md" aria-hidden="true" />
          <Skeleton className="h-9 w-full rounded-md" aria-hidden="true" />
          <Skeleton className="h-9 w-full rounded-md" aria-hidden="true" />
          <Skeleton className="h-9 w-full rounded-md" aria-hidden="true" />
        </aside>
        <main className="min-w-0 flex-1 space-y-5 p-5 md:p-8">
          <Skeleton className="h-12 w-full rounded-xl" aria-hidden="true" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-24 w-full rounded-xl" aria-hidden="true" />
            <Skeleton className="h-24 w-full rounded-xl" aria-hidden="true" />
            <Skeleton className="h-24 w-full rounded-xl" aria-hidden="true" />
          </div>
          <Skeleton className="h-64 w-full rounded-xl" aria-hidden="true" />
        </main>
      </div>
    );
  }

  if (user && !userProfile) return <main className="p-8 space-y-4"><h1 className="text-xl font-semibold">Organisation access unavailable</h1><p>Contact your administrator to check your membership.</p><Button onClick={() => void retryCache.refetchQueries({queryKey:["userProfiles", user.uid]})}>Retry loading profile</Button><Button variant="outline" onClick={() => signOutUser()}>Sign out</Button></main>;

  // If on the welcome page, render it without the main app layout for a focused experience
  if (pathname === '/welcome') {
      return <>{children}</>;
  }


  // If authenticated and not on welcome page, render the actual app layout and children
  return (
    <AppLayoutInternal userProfile={userProfile}>
      {BILLING_ENABLED && pathname !== "/workspace" && pathname !== "/settings" ? <BillingGate>{children}</BillingGate> : children}
    </AppLayoutInternal>
  );
}

