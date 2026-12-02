import { CapaDetail } from "@/components/sheq-audit/capa-detail";
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;return <CapaDetail key={id} id={id}/>;}
