"use client";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, CardContent, Stack, Typography } from "@mui/material";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";

export async function teamsRequest(path: string, method="GET") {
  const { data, error } = await getSupabase().auth.getSession();
  if (error || !data.session) throw new Error("Sign in to manage Teams meetings.");
  const response = await fetch(path,{method,headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store"});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Teams is unavailable.");
  return result;
}
export function TeamsConnectionSettings() {
  const {user,userProfile}=useAuth();
  const client=useQueryClient();
  const [notice,setNotice]=useState("");
  useEffect(()=>{const result=new URLSearchParams(window.location.search).get("teams");setNotice(result==="connected"?"Microsoft Teams is connected.":result==="error"?"Microsoft authorization was not completed. Try connecting again.":"");},[]);
  const permitted=["admin","she_officer","she_rep"].includes(userProfile?.role??"");
  const key=["teams-connection",user?.uid,userProfile?.organizationId];
  const query=useQuery({queryKey:key,enabled:permitted,queryFn:()=>teamsRequest("/api/integrations/microsoft-teams"),refetchInterval:false});
  const connect=useMutation({mutationFn:()=>teamsRequest("/api/integrations/microsoft-teams","POST"),onSuccess:result=>window.location.assign(result.url)});
  const disconnect=useMutation({mutationFn:()=>teamsRequest("/api/integrations/microsoft-teams","DELETE"),onSuccess:()=>client.invalidateQueries({queryKey:key})});
  if(!permitted) return null;
  const problem=connect.error??disconnect.error??query.error;
  return <Card component="section" aria-labelledby="teams-settings-title"><CardContent sx={{p:{xs:2,sm:3}}}>
    <Typography id="teams-settings-title" component="h2" variant="h6">Microsoft Teams</Typography>
    <Typography color="text.secondary" sx={{mt:1}}>Connect your work or school account to create Teams links for your online meetings. Calls open in Teams or its web app.</Typography>
    {notice&&<Alert sx={{mt:2}} severity={notice.includes("not completed")?"warning":"success"}>{notice}</Alert>}
    {query.isPending?<Typography role="status" sx={{mt:2}}>Checking Teams connection…</Typography>:query.data?.connected?
      <Stack spacing={2} sx={{mt:2}}><Typography>Connected as {query.data.displayName}</Typography>
      <Typography color="text.secondary" variant="body2">Disconnecting stops future synchronization. Existing Teams rooms remain available until you remove them in Teams.</Typography>
      <Button variant="outlined" disabled={disconnect.isPending} onClick={()=>disconnect.mutate()}>Disconnect Teams</Button></Stack>:
      <Stack spacing={2} sx={{mt:2}}>{query.data?.configured===false?<Alert severity="info">Automatic account linking needs Microsoft application setup. You can attach an existing Teams meeting link when scheduling.</Alert>:
      <Button variant="contained" disabled={query.isPending||query.isError||connect.isPending} onClick={()=>connect.mutate()}>{connect.isPending?"Connecting…":"Connect Microsoft Teams"}</Button>}</Stack>}
    {problem&&<Alert sx={{mt:2}} severity="error">{problem instanceof Error?problem.message:"Teams is unavailable."}</Alert>}
    {query.isError&&<Button variant="outlined" onClick={()=>void query.refetch()}>Retry connection check</Button>}
  </CardContent></Card>;
}
