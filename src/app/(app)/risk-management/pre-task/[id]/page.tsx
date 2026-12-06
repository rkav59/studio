import { PreTaskDetail } from "@/components/risk-management/pre-task-assessment";
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;return <PreTaskDetail id={id}/>;}
