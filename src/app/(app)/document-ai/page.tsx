import { redirect } from 'next/navigation';
export default async function DocumentAiRedirect({searchParams}:{searchParams:Promise<{document?:string}>}){
 const params=await searchParams;
 const id=typeof params.document==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(params.document)?params.document:null;
 redirect('/library'+(id?'?document='+encodeURIComponent(id):''));
}
