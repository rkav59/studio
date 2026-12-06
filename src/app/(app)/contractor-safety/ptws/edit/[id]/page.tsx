import { redirect } from "next/navigation";
import { standaloneWorkUrl, type LegacySearchParams } from "@/lib/standalone-work-routes";
export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<LegacySearchParams>}) {
 const values=await params;
 redirect(standaloneWorkUrl("/permit-to-work/edit/"+encodeURIComponent(values.id)+"",await searchParams));
}
