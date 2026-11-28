"use client";
import { getSupabase } from "@/lib/supabase/client";
import type { Incident } from "./types";
export async function reviewIncidents(id?:string) {
  const rows: Incident[]=[];
  for(let offset=0;;offset+=500){
    const {data,error}=await getSupabase().rpc("incident_review_records",{record_id:id??null,page_offset:offset});
    if(error)throw error;
    rows.push(...(data??[]).map((r:{id:string;data:object})=>({...r.data,id:r.id} as Incident)));
    if((data??[]).length<500)break;
  }
  return rows;
}
