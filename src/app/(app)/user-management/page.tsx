"use client";
import { useRegisterValue } from "@/contexts/register-navigation";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { RecordMenuButton } from "@/components/ui/record-menu";
import { SearchField } from "@/components/ui/search-field";
import { PageHeading } from "@/components/ui/page-heading";


import { Skeleton } from "@/components/ui/skeleton";
import { getSupabase } from "@/lib/supabase/client";

import { useState, useMemo } from "react";
import { useAuth } from "@/contexts/auth-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { collection, query, where, getDocs, doc, updateDoc, deleteDoc, addDoc } from "@/lib/supabase/records";
import { db } from "@/lib/supabase/client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { UserPlus, Users, Crown, AlertTriangle, Mail, KeyRound } from "lucide-react";
import { UserProfile, UserRole } from "@/lib/types";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { WorkspaceState } from "@/components/ui/workspace-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useBillingStatus } from "@/lib/billing/use-billing-status";
import { BILLING_ENABLED } from "@/lib/billing/feature-flags";
import { canAccessUserManagement, organisationFeaturesVisible } from "@/lib/plan-visibility";

const USER_PROFILES_COLLECTION = 'userProfiles';

const USER_ROLES: UserRole[] = ['admin', 'she_officer', 'authorizer', 'she_rep', 'visitor'];

export default function UserManagementPage() {
    const { user, userProfile } = useAuth();
    const billing = useBillingStatus();
    const showOrganisation = organisationFeaturesVisible({ billingEnabled: BILLING_ENABLED, isPending: billing.isPending, isError: billing.isError, plan: billing.data?.plan });
    const canAccessManagement = canAccessUserManagement(userProfile?.role, showOrganisation);
    const { toast } = useToast();
    const queryClient = useQueryClient();

    const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useRegisterValue("user-management/page:searchTerm", "");
    const [inviteEmail, setInviteEmail] = useState("");
    const [inviteRole, setInviteRole] = useState<UserRole>("visitor");
    const [isInviting, setIsInviting] = useState(false);
    const [invitationResult, setInvitationResult] = useState<{inviteUrl:string;emailSent:boolean}|null>(null);

    const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
    const [newRole, setNewRole] = useState<UserRole>('visitor');

    const canManageUsers = useMemo(() => (userProfile?.role === 'admin'), [userProfile]);
    const disabledTooltipContent = "You do not have permission to perform this action.";

    const { data: organizationUsers = [], isLoading: isLoadingOrgUsers, isError: usersUnavailable, refetch: reloadUsers } = useQuery<UserProfile[]>({
        queryKey: ['organizationUsers', userProfile?.organizationId],
        queryFn: async () => {
            if (!userProfile?.organizationId) return [];
            const q = query(collection(db, USER_PROFILES_COLLECTION), where("organizationId", "==", userProfile.organizationId));
            const snapshot = await getDocs(q);
            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as UserProfile));
        },
        enabled: !!userProfile?.organizationId && canAccessManagement,
    });

    const updateUserRoleMutation = useMutation({
        mutationFn: async ({ userId, role }: { userId: string; role: UserRole }) => {
            if (!canManageUsers) throw new Error("Permission denied.");
            if (userId === user?.uid) throw new Error("You cannot change your own role.");
            const userDocRef = doc(db, USER_PROFILES_COLLECTION, userId);
            await updateDoc(userDocRef, { role });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['organizationUsers', userProfile?.organizationId] });
            toast({ title: "Role Updated", description: "The user's role has been successfully updated." });
            setEditingUser(null);
        },
        onError: (error: Error) => {
            toast({ title: "Error Updating Role", description: error.message, variant: "destructive" });
        }
    });

    const removeUserMutation = useMutation({
        mutationFn: async (userIdToRemove: string) => {
            if (!canManageUsers) throw new Error("Permission denied.");
            if (userIdToRemove === user?.uid) throw new Error("You cannot remove yourself from the organization.");
            const userToRemove = organizationUsers.find(u => u.id === userIdToRemove);
            if (userToRemove?.role === 'admin') throw new Error("Administrators cannot be removed by other users.");

            const userDocRef = doc(db, USER_PROFILES_COLLECTION, userIdToRemove);
            await deleteDoc(userDocRef);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['organizationUsers', userProfile?.organizationId] });
            toast({ title: "User Removed", description: "The user has been removed from the organization." });
        },
        onError: (error: Error) => {
             toast({ title: "Error Removing User", description: error.message, variant: "destructive" });
        }
    });

    const isLoading = !userProfile || isLoadingOrgUsers;

    const filteredUsers = useMemo(() => {
        if (!searchTerm) return organizationUsers;
        return organizationUsers.filter(u =>
            u.displayName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            u.email.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [organizationUsers, searchTerm]);

    const handleSendInvite = async () => {
        if (!canManageUsers) return;
        if (!inviteEmail || !inviteRole) {
            toast({ title: "Missing Information", description: "Please provide an email and select a role.", variant: "destructive" });
            return;
        }
        setIsInviting(true);
        try {
            const {data:{session}}=await getSupabase().auth.getSession();
            if(!session)throw new Error('Sign in to continue.');
            const response=await fetch('/api/invitations',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({email:inviteEmail,role:inviteRole})});
            const result=await response.json();if(!response.ok)throw new Error(result.error);
            setInvitationResult(result);
            toast({title:result.emailSent?'Invitation emailed':'Invitation created',description:result.emailSent?'The invitation email has been sent.':'Copy the invitation link below and share it with the invited colleague.'});

        } catch (error) {
            console.error("Error creating invitation document:", error);
            toast({ title: "Invitation Failed", description: (error as Error).message, variant: "destructive", duration: 7000 });
        } finally {
            setIsInviting(false);
        }
    };

    const handleOpenRoleDialog = (userToEdit: UserProfile) => {
        setNewRole(userToEdit.role);
        setEditingUser(userToEdit);
    };

    const handleRoleUpdate = () => {
        if (editingUser) {
            updateUserRoleMutation.mutate({ userId: editingUser.id, role: newRole });
        }
    };

    if (BILLING_ENABLED && billing.isPending) return <div role="status" className="p-4">Checking workspace access…</div>;
    if (BILLING_ENABLED && billing.isError) return <WorkspaceState tone="error" title="Workspace access could not be verified" description="Reload your subscription status to check access." action={<Button variant="outline" onClick={() => void billing.refetch()}>Retry</Button>} />;
    if (!canAccessManagement) return <Alert><AlertTitle>User Management unavailable</AlertTitle><AlertDescription>User Management is available to administrators on organisation plans.</AlertDescription></Alert>;

    if (isLoading) {
        return <PageLoadingSkeleton />;
    }

    return (
        <TooltipProvider>
        <div className="space-y-6">
            <div className="space-y-2">
                <PageHeading className="font-headline flex items-center gap-2">User Management</PageHeading>
            </div>
            <Alert><Mail className="h-4 w-4" /><AlertTitle>Organisation invitations</AlertTitle><AlertDescription>Invited colleagues join using a verified email address. Invitations expire after seven days.</AlertDescription></Alert>
            <section className="min-w-0 space-y-4 border-t border-border pt-4">
                <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                    <h2 className="text-lg font-semibold">Organization Users</h2>
                     <div className="flex w-full min-w-0 flex-wrap items-center gap-2 md:w-auto">
                        <SearchField containerClassName="min-w-0 flex-1 basis-48" placeholder="Search users by name or email" aria-label="Search users by name or email" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                        <Dialog open={isInviteDialogOpen} onOpenChange={setIsInviteDialogOpen}>
                          <Tooltip><TooltipTrigger asChild><div tabIndex={0} className={cn(!canManageUsers && "cursor-not-allowed")}><DialogTrigger asChild><Button disabled={!canManageUsers}><UserPlus className="mr-2 h-4 w-4"/>Invite User</Button></DialogTrigger></div></TooltipTrigger>{!canManageUsers && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
                             <DialogContent>
                                <DialogHeader><DialogTitle>Invite New User</DialogTitle><DialogDescription>Enter the user's email and assign them a role. An invitation email will be sent.</DialogDescription></DialogHeader>
                                <div className="space-y-4 py-4">
                                    {invitationResult && <div className="space-y-2"><WorkspaceState tone="success" title={invitationResult.emailSent ? "Invitation emailed" : "Invitation created"} description={invitationResult.emailSent ? "You can also copy the invitation link." : "Copy the invitation link and share it with the invited colleague."} /><Input aria-label="Invitation link" readOnly value={invitationResult.inviteUrl}/><Button type="button" variant="outline" onClick={()=>navigator.clipboard.writeText(invitationResult.inviteUrl).then(()=>toast({title:'Link copied'})).catch(()=>toast({title:'Select and copy the link above'}))}>Copy link</Button></div>}
                                    <div className="space-y-2"><Label htmlFor="email" className="flex items-center gap-1"><Mail className="h-4 w-4"/>Email</Label><Input id="email" type="email" placeholder="new.user@example.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} /></div>
                                    <div className="space-y-2"><Label htmlFor="role" className="flex items-center gap-1"><KeyRound className="h-4 w-4"/>Role</Label>
                                        <Select value={inviteRole} onValueChange={(value: UserRole) => setInviteRole(value)}>
                                            <SelectTrigger id="role"><SelectValue placeholder="Select a role" /></SelectTrigger>
                                            <SelectContent>{USER_ROLES.map(role => (<SelectItem key={role} value={role} className="capitalize">{role.replace('_', ' ')}</SelectItem>))}</SelectContent>
                                        </Select>
                                    </div>
                                </div>
                                <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button onClick={handleSendInvite} disabled={isInviting}>{isInviting && <Skeleton className="mr-2 h-4 w-4 rounded-sm" aria-hidden="true" />}Send Invite</Button></DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </div>
                </header>
                {usersUnavailable ? <WorkspaceState tone="error" title="Workspace users unavailable" description="Try reloading the user register." action={<Button variant="outline" onClick={() => void reloadUsers()}>Retry</Button>} /> :
                filteredUsers.length === 0 ? <WorkspaceState
                    title={searchTerm.trim() ? "No users match your search" : "No users to display"}
                    description={searchTerm.trim() ? "Search with a different name or email address." : undefined}
                    action={searchTerm.trim() ? <Button variant="ghost" onClick={() => setSearchTerm("")}>Clear search</Button> : canManageUsers ? <Button variant="outline" onClick={() => setIsInviteDialogOpen(true)}>Invite user</Button> : undefined}
                /> :
                    <Table stacked aria-label="Workspace users" scrollLabel="Workspace users table scroll area">
                            <TableHeader><TableRow><TableHead>User</TableHead><TableHead>Role</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
                            <TableBody>
                                {filteredUsers.map((orgUser) => (
                                        <TableRow key={orgUser.id}>
                                            <TableCell className="[overflow-wrap:anywhere]"><div className="font-medium">{orgUser.displayName || 'Unnamed User'}{orgUser.id === user?.uid && " (You)"}</div><div className="text-sm text-muted-foreground">{orgUser.email}</div></TableCell>
                                            <TableCell mobileLabel="Role"><Badge variant="secondary" className="capitalize">{orgUser.role.replace('_', ' ')}</Badge></TableCell>
                                            <TableCell mobileLabel="Actions" className="text-right">
                                                <DropdownMenu>
                                                    <Tooltip><TooltipTrigger asChild>
                                                        <div tabIndex={0} className={cn(!canManageUsers || orgUser.id === user?.uid, "cursor-not-allowed")}><RecordMenuButton label={`Manage user actions for ${orgUser.displayName || orgUser.email}`} disabled={!canManageUsers || orgUser.id === user?.uid} /></div>
                                                    </TooltipTrigger>{(!canManageUsers || orgUser.id === user?.uid) && <TooltipContent><p>{orgUser.id === user?.uid ? "You cannot manage your own account." : disabledTooltipContent}</p></TooltipContent>}</Tooltip>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onClick={() => handleOpenRoleDialog(orgUser)}>Change Role</DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                         <AlertDialog>
                                                            <AlertDialogTrigger asChild><DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive focus:bg-destructive/10 focus:text-destructive">Remove User</DropdownMenuItem></AlertDialogTrigger>
                                                            <DeleteConfirmation title="Are you sure?" onConfirm={() => removeUserMutation.mutate(orgUser.id)} confirmLabel={<> {removeUserMutation.isPending && <Skeleton className="mr-2 h-4 w-4 rounded-sm" aria-hidden="true" />} Remove User</>} disabled={removeUserMutation.isPending}>This action will permanently remove {orgUser.displayName} from the organization, revoking their access. This cannot be undone.</DeleteConfirmation>
                                                        </AlertDialog>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                            </TableBody>
                        </Table>}
            </section>

            {editingUser && (
                <Dialog open={!!editingUser} onOpenChange={() => setEditingUser(null)}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Change Role for {editingUser.displayName}</DialogTitle>
                            <DialogDescription>Select a new role for this user. This will affect their permissions across the application.</DialogDescription>
                        </DialogHeader>
                        <div className="py-4">
                            <Label htmlFor="new-role">New Role</Label>
                            <Select value={newRole} onValueChange={(value: UserRole) => setNewRole(value)}>
                                <SelectTrigger id="new-role"><SelectValue placeholder="Select a role" /></SelectTrigger>
                                <SelectContent>{USER_ROLES.map(role => (<SelectItem key={role} value={role} className="capitalize">{role.replace('_', ' ')}</SelectItem>))}</SelectContent>
                            </Select>
                        </div>
                        <DialogFooter>
                            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                            <Button onClick={handleRoleUpdate} disabled={updateUserRoleMutation.isPending} loading={updateUserRoleMutation.isPending} done={updateUserRoleMutation.isSuccess}>
                                {updateUserRoleMutation.isPending && <Skeleton className="mr-2 h-4 w-4 rounded-sm" aria-hidden="true" />}
                                Save Changes
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
        </div>
        </TooltipProvider>
    );
}

