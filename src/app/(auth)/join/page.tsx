"use client";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { WORKSPACE_ENTRY_PATH } from "@/lib/workspace-setup";
export default function JoinPage() {
 const { user, isAuthenticating, signOutUser } = useAuth();
 const queryClient = useQueryClient();
 const started = useRef(false);
 const [token,setToken]=useState("");

 const [accepted,setAccepted]=useState(false);
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 useEffect(()=>{
  const t=new URLSearchParams(location.search).get("token")||sessionStorage.getItem("sheiq-invitation")||"";
  setToken(t);
  if(!t){setMessage("Open your invitation link to continue.");setLoading(false);return;}
  sessionStorage.setItem("sheiq-invitation",t);
  setAccepted(sessionStorage.getItem("sheiq-invitation-accepted")===t);
  setLoading(false);

 },[]);
 async function finish(){
  if(started.current)return;
  started.current=true;setBusy(true);setMessage("");
  try{
   const {error}=await getSupabase().rpc("accept_invitation",{token});
   if(error)throw error;
   for(const key of ["sheiq-invitation","sheiq-invitation-email","sheiq-invitation-accepted","sheiq-invitation-ready"])sessionStorage.removeItem(key);
   queryClient.clear();location.replace(WORKSPACE_ENTRY_PATH);
  }catch(error){setMessage((error as Error).message+" Use the invited email, or ask your administrator for a new link if this invitation has expired.");setBusy(false);}
 }
 useEffect(()=>{
  if(!loading&&!isAuthenticating&&user&&sessionStorage.getItem("sheiq-invitation-ready")===token)void finish();
 },[loading,isAuthenticating,user,token]);
 function accept(){sessionStorage.setItem("sheiq-invitation-accepted",token);setAccepted(true);}
 async function register(path:string){
  setBusy(true);setMessage("");
  try{
   if(user)await signOutUser();
   sessionStorage.setItem("sheiq-invitation-ready",token);
   location.assign(path);
  }catch(error){setMessage((error as Error).message);setBusy(false);}
 }

 return <div className="min-w-0 space-y-4">
  <h2 className="text-xl font-semibold">Join your organisation</h2>
  {loading||isAuthenticating?<p role="status">Checking invitation…</p>:token?<>

   {!accepted?<><p>Accept your invitation, then create your account or sign in to finish joining.</p><Button className="w-full sm:w-auto" onClick={accept}>Accept invitation</Button></>:<>
    <p>Invitation selected. Complete registration or sign in with the invited email to join.</p>
    {user&&<p className="break-words">Currently signed in as {user.email}. Use the account matching the email that received this invitation.</p>}
    <div className="flex flex-col gap-3">
     {user&&<Button disabled={busy} loading={busy} onClick={()=>{started.current=false;void finish();}}>Join organisation as {user.email}</Button>}<><Button disabled={busy} loading={busy} onClick={()=>void register("/sign-up")}>{user?"Switch account and register":"Create account"}</Button><Button variant="outline" disabled={busy} onClick={()=>void register("/sign-in")}>{user?"Switch account and sign in":"I already have an account"}</Button></>
    </div>
   </>}
  </>:null}
  {message&&<p role="alert" className="break-words text-sm text-destructive">{message}</p>}
 </div>;
}
