import { Suspense } from "react";
import { CapaRegister } from "@/components/sheq-audit/capa-register";
import { PageLoadingSkeleton } from "@/components/ui/page-loading-skeleton";
export default function Page(){return <Suspense fallback={<PageLoadingSkeleton/>}><CapaRegister/></Suspense>;}
