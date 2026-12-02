import { z } from "zod";
export const chatSourceSchema=z.object({id:z.string().min(1).max(64),title:z.string().max(255),href:z.string(),reference:z.string().regex(/^(Library|Record) [1-4]$/)})
.refine(s=>s.reference.startsWith("Library ") ? z.string().uuid().safeParse(s.id).success&&s.href==="/library?document="+encodeURIComponent(s.id) : /^[a-f0-9]{32}$/.test(s.id)&&s.href==="/mimo/records/"+s.id);
export type ChatSource=z.infer<typeof chatSourceSchema>;
export type ChatFile={id:string;chat_id:string;filename:string;kind:"upload"|"library";extension:string|null;source_bytes:number|null;source_path:string|null;library_id:string|null;status:string;warning:string|null;markdown?:string|null};
export type ChatMessage={id:string;parentId:string|null;role:"user"|"assistant";text:string;attachments?:string[];sources?:ChatSource[];status:"processing"|"complete"|"stopped"|"failed";createdAt:string;feedback?:"positive"|"negative"|null};
export type Chat={id:string;title:string;pinned:boolean;archived:boolean;temporary?:boolean;messages:ChatMessage[];active_leaf:string|null;generating:string|null;run_until?:string|null;updated_at:string};
export function chatPath(messages:ChatMessage[],leaf:string|null){
 const byId=new Map(messages.map(m=>[m.id,m])),path:ChatMessage[]=[],seen=new Set<string>();
 let node=leaf?byId.get(leaf):undefined;
 while(node&&!seen.has(node.id)&&path.length<2000){seen.add(node.id);path.unshift(node);node=node.parentId?byId.get(node.parentId):undefined;}
 return path;
}
export function branchLeaf(messages:ChatMessage[],start:string){
 let id=start;const seen=new Set<string>();
 while(!seen.has(id)){seen.add(id);const children=messages.filter(m=>m.parentId===id);if(!children.length)break;id=children[children.length-1].id;}
 return id;
}
