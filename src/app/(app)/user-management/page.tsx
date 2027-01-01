"use client";
import { useRegisterValue } from "@/contexts/register-navigation";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
import { RecordMenuButton } from "@/components/ui/record-menu";
import { NativeSelect } from "@/components/ui/native-select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SearchField } from "@/components/ui/search-field";
import { PageHeading } from "@/components/ui/page-heading";
import { ModuleSections } from "@/components/ui/module-sections";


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
    const [roleFilter, setRoleFilter] = useRegisterValue("user-management/page:role", "");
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
        const search = searchTerm.trim().toLowerCase();
        return organizationUsers.filter(member =>
            (!roleFilter || member.role === roleFilter) &&
            (!search || member.displayName?.toLowerCase().includes(search) || member.email.toLowerCase().includes(search))
        );
    }, [organizationUsers, searchTerm, roleFilter]);
    const filtering = Boolean(searchTerm.trim() || roleFilter);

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
            <header className="flex min-w-0 flex-wrap items-start justify-between gap-4">
                <div className="space-y-2">
                    <PageHeading>User Management</PageHeading>
                    <p className="text-sm text-muted-foreground">Manage organisation members and their workspace roles.</p>
                </div>
                        <Dialog open={isInviteDialogOpen} onOpenChange={setIsInviteDialogOpen}>
                          <Tooltip><TooltipTrigger asChild><div tabIndex={canManageUsers ? undefined : 0} className={cn(!canManageUsers && "cursor-not-allowed")}><DialogTrigger asChild><Button disabled={!canManageUsers}><UserPlus className="mr-2 h-4 w-4"/>Invite User</Button></DialogTrigger></div></TooltipTrigger>{!canManageUsers && <TooltipContent><p>{disabledTooltipContent}</p></TooltipContent>}</Tooltip>
                             <DialogContent>
                                <DialogHeader><DialogTitle>Invite New User</DialogTitle><DialogDescription>Choose the email and role for this member. Invitations expire after seven days.</DialogDescription></DialogHeader>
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
            </header>
            <ModuleSections title="User Management sections" groups={[
                { title: "Organisation members", links: [
                    { label: "Organisation users", href: "#workspace-users-heading" },
                    { label: "Invite a user", hidden: !canManageUsers, onSelect: () => setIsInviteDialogOpen(true) },
                ] },
            ]} />
            <section aria-labelledby="workspace-users-heading" className="min-w-0 space-y-4 border-t border-border pt-4">
                <h2 id="workspace-users-heading" className="type-title">Organization Users</h2>
                <div role="group" aria-label="User filters" className="grid min-w-0 gap-3 border-y border-border py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    <SearchField placeholder="Search users by name or email" aria-label="Search users by name or email" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} />
                    <NativeSelect aria-label="Filter users by role" value={roleFilter} onChange={event => setRoleFilter(event.target.value)}>
                        <option value="">All roles</option>
                        {USER_ROLES.map(role => <option key={role} value={role}>{role.replace('_', ' ')}</option>)}
                    </NativeSelect>
                </div>
                {!usersUnavailable && filteredUsers.length > 0 && <p role="status" className="text-sm text-muted-foreground tabular-nums">
                    {filteredUsers.length} {filteredUsers.length === 1 ? "member" : "members"}
                </p>}
                {usersUnavailable ? <WorkspaceState tone="error" title="Workspace users unavailable" description="Try reloading the user register." action={<Button variant="outline" onClick={() => void reloadUsers()}>Retry</Button>} /> :
                filteredUsers.length === 0 ? <WorkspaceState
                    title={roleFilter ? "No users match these filters" : searchTerm.trim() ? "No users match your search" : "No users to display"}
                    description={filtering ? "Try a different name, email address, or role." : undefined}
                    action={filtering ? <Button variant="ghost" onClick={() => { setSearchTerm(""); setRoleFilter(""); }}>{roleFilter ? "Clear filters" : "Clear search"}</Button> : canManageUsers ? <Button variant="outline" onClick={() => setIsInviteDialogOpen(true)}>Invite user</Button> : undefined}
                /> :
                    <Table stacked aria-label="Workspace users" scrollLabel="Workspace users table scroll area" scrollClassName="max-h-[clamp(16rem,55dvh,40rem)]">
                            <TableHeader><TableRow><TableHead scope="col">User</TableHead><TableHead scope="col">Role</TableHead><TableHead scope="col" className="text-right">Actions</TableHead></TableRow></TableHeader>
                            <TableBody>
                                {filteredUsers.map((orgUser) => (
                                        <TableRow key={orgUser.id}>
                                            <th scope="row" className="min-w-40 p-3 text-start font-normal [overflow-wrap:anywhere] sm:p-4"><div className="font-medium">{orgUser.displayName || 'Unnamed User'}{orgUser.id === user?.uid && " (You)"}</div><div className="text-sm text-muted-foreground">{orgUser.email}</div></th>
                                            <TableCell mobileLabel="Role"><span className="capitalize"><StatusBadge tone="neutral">{orgUser.role.replace('_', ' ')}</StatusBadge></span></TableCell>
                                            <TableCell mobileLabel="Actions" className="text-right">
                                                <DropdownMenu>
                                                    <Tooltip><TooltipTrigger asChild>
                                                        <div tabIndex={!canManageUsers || orgUser.id === user?.uid ? 0 : undefined} className={cn(!canManageUsers || orgUser.id === user?.uid, "cursor-not-allowed")}><RecordMenuButton label={`Manage user actions for ${orgUser.displayName || orgUser.email}`} disabled={!canManageUsers || orgUser.id === user?.uid} /></div>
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
                            <Label htmlFor="new-role">New role</Label>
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

