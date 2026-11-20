
"use client"; // Make this a client component to use hooks

import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { useRouter, usePathname } from 'next/navigation';
import { BillingGate } from '@/components/billing/billing-gate';
import { BILLING_ENABLED } from '@/lib/billing/feature-flags';
import AppLayoutInternal from '@/components/layout/app-layout'; // Renamed original
import { TwinOrbit } from '@/components/ui/twin-orbit';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile } from '@/lib/types';

// This is the protected layout for the main application routes
export default function ProtectedAppLayout({ children }: { children: ReactNode }) {
  const { user, userProfile, isAuthenticating, isLoadingProfile, signOutUser } = useAuth(); // Get profile from context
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
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background">
        <TwinOrbit className="h-8 w-8 text-primary" />
        <p className="text-sm text-muted-foreground">Loading workspace...</p>
      </div>
    );
  }

  if (user && !userProfile) return <main className="p-8 space-y-4"><h1 className="text-xl font-semibold">Organisation access unavailable</h1><p>Contact your administrator to check your membership.</p><button onClick={() => signOutUser()}>Sign out</button></main>;

  // If on the welcome page, render it without the main app layout for a focused experience
  if (pathname === '/welcome') {
      return <>{children}</>;
  }


  // If authenticated and not on welcome page, render the actual app layout and children
  return (
    <AppLayoutInternal userProfile={userProfile}>
      {BILLING_ENABLED ? <BillingGate>{children}</BillingGate> : children}
    </AppLayoutInternal>
  );
}
