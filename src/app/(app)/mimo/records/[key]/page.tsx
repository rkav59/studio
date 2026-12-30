"use client";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { BackButton } from "@/components/ui/back-button";
import { PageHeading } from "@/components/ui/page-heading";
import { Button } from "@/components/ui/button";
import { RecordDocument } from "@/components/records/record-document";
export default function MimoSourceRecord(){
 const {key}=useParams<{key:string}>(),{user,userProfile}=useAuth();
 const record=useQuery({queryKey:["mimo-source",key,user?.uid,userProfile?.organizationId,userProfile?.role],enabled:!!user&&!!userProfile,retry:false,
  queryFn:async()=>{
   const {data}=await getSupabase().auth.getSession();if(!data.session)throw Error("Sign in again to view this record.");
   const response=await fetch("/api/mimo/records/"+encodeURIComponent(key),{headers:{Authorization:"Bearer "+data.session.access_token},cache:"no-store"});
   const source=await response.json();if(!response.ok)throw Error(source.error);return source as {id:string;category:string;title:string;label:string;data:Record<string,unknown>};
  }});
 return <div className="mx-auto w-full min-w-0 max-w-4xl space-y-5">
  <BackButton href="/workspace" label="Back to workspace"/>
  <PageHeading>{record.data?.label??"Mimo source record"}</PageHeading>
  {record.isPending?<p role="status">Loading record…</p>:record.isError?<div role="alert" className="space-y-3"><p>{record.error.message}</p><Button variant="outline" onClick={()=>void record.refetch()}>Retry</Button></div>:<>
   <header className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-3 print:hidden">
    <p className="text-sm text-muted-foreground">Current saved record. Your access is checked each time this page opens.</p>
    <Button variant="outline" onClick={()=>window.print()}>Print record / Save as PDF</Button>
   </header>
   <RecordDocument category={record.data.category} id={record.data.id} data={record.data.data} local={false}/>
  </>}
 </div>;
}
