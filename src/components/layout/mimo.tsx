"use client";
import * as React from "react";
import { AiConnections } from "@/components/ai-recommendations/ai-connections";
import { requestAiDraft } from "@/ai/request-draft";
import { isDraftCancellation } from "@/ai/cancellation";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

type Message = { role: "user" | "assistant"; text: string };
export function Mimo({ name }: { name?: string | null }) {
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const locked = React.useRef(false);
  const bottom = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { bottom.current?.scrollIntoView({ block: "nearest" }); }, [messages]);
  async function send(event: React.FormEvent) {
    event.preventDefault();
    const request = text.trim();
    if (!request || locked.current) return;
    locked.current = true; setBusy(true); setError("");
    const userMessage: Message = { role: "user", text: request };
    try {
      // Include bounded conversation context so follow-up requests remain coherent.
      const history = messages.slice(-6).map(m => `${m.role}: ${m.text}`).join("\n\n");
      const result = await requestAiDraft("askMimo", { request, ...(history ? { conversation: history.slice(-5000) } : {}) }) as { draft: string };
      setMessages(previous => [...previous, userMessage, { role: "assistant", text: result.draft }]); setText("");
    } catch (e) { if (!isDraftCancellation(e)) setError(e instanceof Error ? e.message : "Could not receive your assistant's response. Retry."); }
    finally { locked.current = false; setBusy(false); }
  }
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-4">
    <AiConnections compact />
    <div role="log" aria-label="Assistant conversation" aria-live="polite" className="min-h-0 flex-1 space-y-4 overflow-y-auto">
      {messages.length === 0 && <div className="space-y-3 py-5"><h2 className="text-lg font-semibold">How can I help{name ? `, ${name.split(" ")[0]}` : ""}?</h2><p className="text-sm text-muted-foreground">Draft SHE materials, explore hazards or review an incident with Mimo. Review all guidance before use.</p><div className="flex flex-wrap gap-2">{["Draft a toolbox talk", "Help identify hazards", "Review incident causes"].map(suggestion => <Button key={suggestion} variant="outline" className="h-auto whitespace-normal" onClick={() => setText(suggestion)}>{suggestion}</Button>)}</div></div>}
      {messages.map((message, index) => <article key={index} className={`min-w-0 rounded-xl p-4 ${message.role === "user" ? "ml-4 bg-blue-50 dark:bg-blue-950" : "border bg-card"}`}><h3 className="mb-2 text-sm font-medium">{message.role === "user" ? "You" : "Your assistant"}</h3><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.text}</p></article>)}
      <div ref={bottom} />
    </div>
    <form className="space-y-2" onSubmit={send}><Label htmlFor="mimo-message">Message your assistant</Label><Textarea id="mimo-message" value={text} maxLength={4000} disabled={busy} onChange={e => setText(e.target.value)} className="min-h-24 text-base" placeholder="Ask a SHE question." /><div className="flex flex-wrap gap-2"><Button type="submit" disabled={!text.trim()} loading={busy}>Send message</Button>{messages.length > 0 && <Button type="button" variant="outline" disabled={busy} onClick={() => { setMessages([]); setError(""); }}>New conversation</Button>}</div>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</form>
  </div>;
}
