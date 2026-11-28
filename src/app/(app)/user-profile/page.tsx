

"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { db } from '@/lib/supabase/client';
import { doc, getDoc, setDoc } from '@/lib/supabase/records';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { ProfileUpdateForm } from '@/components/user-profile/profile-update-form';
import { PasswordChangeSection } from '@/components/user-profile/password-change-section';
import type { UserProfile } from '@/lib/types';
import { Mail, User as UserIcon, Globe, Shield, HelpCircle, FileText as FileTextIcon, Phone, Fingerprint, Crown } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isIndividualPlan, useBillingStatus } from '@/lib/billing/use-billing-status';
import { BILLING_ENABLED } from '@/lib/billing/feature-flags';

const USER_PROFILES_COLLECTION = 'userProfiles';

export default function UserProfilePage() {
  const { user, updateUserDisplayName, signOutUser } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const billing = useBillingStatus();
  const showOrganisation = !BILLING_ENABLED || (!billing.isPending && !billing.isError && !isIndividualPlan(billing.data?.plan));
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: userProfile, isLoading: isLoadingProfile, error: profileError, refetch: retryProfile } = useQuery<UserProfile | null>({
    queryKey: [USER_PROFILES_COLLECTION, user?.uid],
    queryFn: async () => {
      if (!user?.uid) return null;
      const profileRef = doc(db, USER_PROFILES_COLLECTION, user.uid);
      const profileSnap = await getDoc(profileRef);
      if (profileSnap.exists()) {
        return { id: profileSnap.id, ...profileSnap.data() } as UserProfile;
      }
      throw new Error('Your account profile is unavailable. Contact your administrator.');
    },
    enabled: !!user?.uid,
    retry: false,
  });

  const profileUpdateMutation = useMutation({
    mutationFn: async (updatedData: { displayName?: string; country?: string }) => {
      if (!user?.uid) throw new Error("User not authenticated.");
      // Ensure userProfile is available from the query before proceeding
      const currentProfile = queryClient.getQueryData<UserProfile | null>([USER_PROFILES_COLLECTION, user.uid]);
      if (!currentProfile) throw new Error("User profile data not loaded yet.");
      
      const dataToUpdate: Partial<UserProfile> = {};
      let displayNameChanged = false;

      if (updatedData.displayName && updatedData.displayName !== currentProfile.displayName) {
        await updateUserDisplayName(updatedData.displayName);
        dataToUpdate.displayName = updatedData.displayName;
        displayNameChanged = true;
      }
      if (updatedData.country && updatedData.country !== currentProfile.country) {
        dataToUpdate.country = updatedData.country;
      }

      if (Object.keys(dataToUpdate).length > 0) {
        const profileRef = doc(db, USER_PROFILES_COLLECTION, user.uid);
        // Use setDoc with merge:true to update existing or create if somehow deleted
        await setDoc(profileRef, dataToUpdate, { merge: true });
      }
      return { ...dataToUpdate, displayNameChanged }; // Pass info about what changed
    },
    onSuccess: (updatedFields) => {
      queryClient.invalidateQueries({ queryKey: [USER_PROFILES_COLLECTION, user?.uid] });
      let successMessage = "Profile updated successfully.";
       if (updatedFields.displayNameChanged && updatedFields.country) {
        successMessage = "Display name and country updated.";
      } else if (updatedFields.displayNameChanged) {
        successMessage = "Display name updated.";
      } else if (updatedFields.country) {
        successMessage = "Country updated.";
      } else if (Object.keys(updatedFields).length === 1 && 'displayNameChanged' in updatedFields ) {
        // This case handles when only displayName was changed, and it was the only potential update.
        // No specific message beyond the generic one is needed if no actual fields were staged for PostgreSQL.
      } else if (Object.keys(updatedFields).length === 0) {
        successMessage = "No changes were saved as the data was the same.";
      }
      
      toast({ title: "Success", description: successMessage });
    },
    onError: (error: Error) => {
      toast({ title: "Update Failed", description: "An unexpected error occurred. Please try again.", variant: "destructive" });
    },
  });

  const recoveryActions = <div className="flex flex-wrap gap-3"><Button variant="outline" onClick={() => void retryProfile()}>Retry loading profile</Button><Button variant="outline" className="mt-4" loading={signingOut} onClick={async () => { setSigningOut(true); try { await signOutUser(); router.replace("/sign-in"); } catch { toast({ title: "Sign out failed", description: "Please try again.", variant: "destructive" }); setSigningOut(false); } }}>Sign out</Button></div>;

  if (isLoadingProfile) {
    return (
      <div className="space-y-6">{recoveryActions}
        <Skeleton className="h-12 w-1/2" />
        <Card><CardHeader><Skeleton className="h-8 w-1/4 mb-2" /><Skeleton className="h-4 w-1/2" /></CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" /> <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
        <Card><CardHeader><Skeleton className="h-8 w-1/4 mb-2" /><Skeleton className="h-4 w-1/2" /></CardHeader>
          <CardContent><Skeleton className="h-10 w-1/2" /></CardContent>
        </Card>
      </div>
    );
  }

  if (profileError) {
    return <div className="space-y-4"><h1 className="text-2xl font-semibold">User Profile</h1><p role="alert">Your profile could not be loaded.</p>{recoveryActions}</div>;
  }

  if (!user || !userProfile) {
    return <div className="space-y-4"><p role="status">User profile is unavailable.</p>{recoveryActions}</div>;
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight font-headline">User Profile</h1>
        <Button variant="outline" className="mt-4" loading={signingOut} onClick={async () => { setSigningOut(true); try { await signOutUser(); router.replace("/sign-in"); } catch { toast({ title: "Sign out failed", description: "Please try again.", variant: "destructive" }); setSigningOut(false); } }}>Sign out</Button>
      </div>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UserIcon className="h-5 w-5 text-primary"/>Account Information</CardTitle>
          <CardDescription>View and update your personal details.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="email" className="flex items-center gap-1 text-sm text-muted-foreground"><Mail className="h-4 w-4"/>Email</Label>
            <Input id="email" value={userProfile.email} readOnly disabled className="bg-muted/50"/>
          </div>
          <ProfileUpdateForm
            initialDisplayName={userProfile.displayName || ""}
            initialCountry={userProfile.country || ""}
            onUpdate={(data) => profileUpdateMutation.mutate(data)}
            isSubmitting={profileUpdateMutation.isPending}
          />
        </CardContent>
      </Card>
      
      <Card className="shadow-card">
        <CardHeader>
            <CardTitle className="flex items-center gap-2"><Crown className="h-5 w-5 text-primary"/>{showOrganisation ? "Organization & Role" : "Your Role"}</CardTitle>
            <CardDescription>{showOrganisation ? "Your role and organization details." : "Your account role."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
            {showOrganisation && <div className="space-y-1">
                <Label htmlFor="orgId" className="flex items-center gap-1 text-sm text-muted-foreground"><Fingerprint className="h-4 w-4"/>Organization ID</Label>
                <Input id="orgId" value={userProfile.organizationId} readOnly disabled className="bg-muted/50 font-mono text-xs"/>
            </div>}
             <div className="space-y-1">
                <Label htmlFor="role" className="flex items-center gap-1 text-sm text-muted-foreground"><UserIcon className="h-4 w-4"/>Your Role</Label>
                <Input id="role" value={userProfile.role.charAt(0).toUpperCase() + userProfile.role.slice(1).replace('_', ' ')} readOnly disabled className="bg-muted/50"/>
            </div>
        </CardContent>
      </Card>


      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5 text-primary"/>Security</CardTitle>
          <CardDescription>Manage your account security settings.</CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordChangeSection currentEmail={userProfile.email}/>
        </CardContent>
      </Card>
      
      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><HelpCircle className="h-5 w-5 text-primary"/>Support & Legal</CardTitle>
          <CardDescription>Access help resources and legal information.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
            <Button variant="outline" className="w-full justify-start" asChild>
                <Link href="/faq"><FileTextIcon className="mr-2 h-4 w-4"/>Frequently Asked Questions (FAQ)</Link>
            </Button>
             <Button variant="outline" className="w-full justify-start" asChild>
                <Link href="/terms-of-service"><FileTextIcon className="mr-2 h-4 w-4"/>Terms of Service</Link>
            </Button>
             <Button variant="outline" className="w-full justify-start" asChild>
                <Link href="/privacy-policy"><FileTextIcon className="mr-2 h-4 w-4"/>Privacy Policy</Link>
            </Button>
            <Button variant="outline" className="w-full justify-start" asChild>
                <Link href="/contact-support"><Phone className="mr-2 h-4 w-4"/>Contact Support</Link>
            </Button>
        </CardContent>
      </Card>
    </div>
  );
}

