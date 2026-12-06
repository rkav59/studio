import { redirect } from "next/navigation";
import { standaloneWorkUrl, type LegacySearchParams } from "@/lib/standalone-work-routes";
export default async function Page({params,searchParams}:{params:Promise<{ptwId:string}>;searchParams:Promise<LegacySearchParams>}) {
 const values=await params;
 redirect(standaloneWorkUrl("/permit-to-work/"+encodeURIComponent(values.ptwId)+"/supervision/new",await searchParams));
}
