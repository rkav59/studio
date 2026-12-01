'use client';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
export function AiStatus({ compact = false }: { compact?: boolean }) {
  const [status,setStatus] = useState('Checking Mimo.');
  const [busy,setBusy] = useState(false);
  const reload = useCallback(async()=> {
    setBusy(true);
    try { const response=await fetch('/api/ai/status',{cache:'no-store'}); if(!response.ok) throw Error(); const data=await response.json(); setStatus(data.configured ? 'Mimo is ready.' : 'Mimo setup is pending. Contact your administrator.'); }
    catch { setStatus('Mimo status is unavailable. Please retry.'); }
    finally { setBusy(false); }
  },[]);
  useEffect(()=>{void reload();},[reload]);
  return <div className={compact ? 'text-sm text-muted-foreground' : 'app-card space-y-3 rounded-xl bg-card p-4'}><p role="status">{status}</p>{!compact && <><p className="text-sm text-muted-foreground">Your questions and uploaded document content are processed by OpenAI. Review extracted information and generated drafts before use.</p><Button variant="outline" loading={busy} onClick={()=>void reload()}>Check AI status</Button></>}</div>;
}
