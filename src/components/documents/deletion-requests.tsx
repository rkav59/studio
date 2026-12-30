'use client';
import { NativeSelect } from "@/components/ui/native-select";
import Link from 'next/link';
import { useRegisterValue } from "@/contexts/register-navigation";
import { useQuery } from '@tanstack/react-query';
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from '@/components/ui/button';
import { Card,CardHeader,CardTitle,CardContent } from '@/components/ui/card';
import { listDeletionRequests,type LibraryDeletionRequest } from '@/lib/documents/library';
export function DeletionRequests({scope,manager,onReview}:{scope:string;manager:boolean;onReview:(item:LibraryDeletionRequest,decision:'delete'|'reject')=>void}){
 const [page, setPage] = useRegisterValue("deletion-requests:page", 0);
 const [status, setStatus] = useRegisterValue("deletion-requests:status", manager ? "pending" : "");
 const requests=useQuery({queryKey:['library-deletion-requests',scope,page,status],queryFn:()=>listDeletionRequests(page,status),refetchInterval:5000});
 return <Card><CardHeader><CardTitle role="heading" aria-level={2}>{manager?'Deletion requests':'My deletion requests'}</CardTitle><p className="text-sm text-muted-foreground">{manager?'Review requests from users in your organisation. Approving a request deletes the document.':'Requests are reviewed by an admin or SHE officer.'}</p></CardHeader><CardContent className="space-y-4">
  <label className="block space-y-2"><span className="text-sm font-medium">Request status</span><NativeSelect value={status} onChange={e=>{setStatus(e.target.value);setPage(0);}}><option value="">All requests</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></NativeSelect></label>
  {requests.isPending?<p role="status">Loading requests…</p>:requests.isError?<p role="alert">Requests could not be loaded. <Button type="button" variant="outline" onClick={()=>void requests.refetch()}>Retry</Button></p>:<>
   <p role="status" className="text-sm text-muted-foreground tabular-nums">{requests.data.count} {requests.data.count===1?'request':'requests'}</p>
   {requests.data.rows.length?<ul className="divide-y divide-border border-y border-border">{requests.data.rows.map(item=><li key={item.id} id={'request-'+item.id} className="min-w-0 space-y-3 py-4">
    <h3 className="font-medium break-words">{item.document_title}</h3>
    <div className="flex flex-wrap items-center gap-2">
      <StatusBadge tone={item.status === "approved" ? "success" : item.status === "rejected" ? "neutral" : "warning"}>{item.status==='pending'?'Awaiting review':item.status==='approved'?'Approved · document removed':'Rejected'}</StatusBadge>
      <time className="text-sm text-muted-foreground tabular-nums" dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
    </div>
    <p className="text-sm text-muted-foreground break-words">Requested by {item.requester_name}</p><p className="whitespace-pre-wrap break-words text-sm">{item.reason}</p>{item.review_note&&<p className="whitespace-pre-wrap break-words text-sm"><span className="font-medium">Review note: </span>{item.review_note}</p>}
    <div className="flex flex-wrap gap-2">{item.status!=='approved'&&<Link className="ui-text-link" href={'/library?document='+encodeURIComponent(item.document_id)}>Open document</Link>}
    {manager&&item.status==='pending'&&<><Button type="button" variant="outline" onClick={()=>onReview(item,'delete')}>Approve deletion</Button><Button type="button" variant="outline" onClick={()=>onReview(item,'reject')}>Reject request</Button></>}
    </div>
   </li>)}</ul>:<p className="text-sm text-muted-foreground">No requests match this status.</p>}
   <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button><span className="self-center text-sm text-muted-foreground tabular-nums">Page {page+1}</span><Button type="button" variant="outline" disabled={(page+1)*20>=requests.data.count} onClick={()=>setPage(page+1)}>Next</Button></div>
  </>}
 </CardContent></Card>;
}
