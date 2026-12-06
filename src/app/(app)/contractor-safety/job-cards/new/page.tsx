import { redirect } from "next/navigation";
import { standaloneWorkUrl, type LegacySearchParams } from "@/lib/standalone-work-routes";
export default async function Page({searchParams}:{searchParams:Promise<LegacySearchParams>}) {
 
 redirect(standaloneWorkUrl("/job-cards/new",await searchParams));
}
