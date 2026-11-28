"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { askMimo } from "@/ai/client";
import { Button } from "@/components/ui/button";
import { Copy, RotateCcw, Send, Sparkles } from "lucide-react";

type Message = { id: number; role: "user" | "assistant"; content: string };
const suggestions = [
  "Create a daily equipment inspection checklist",
  "Draft a preventive maintenance schedule",
  "Design a safety walk template for the shop floor",
];
const MAX_CONTEXT = 4500;

export function Mimo({ name }: { name?: string | null }) {
  const [request, setRequest] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "end" });
  }, [messages, busy]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const prompt = request.trim();
    if (busy || !prompt) return;
    const history = messages.slice(-6).map(message => `${message.role}: ${message.content}`).join("\n");
    const context = history.slice(-Math.max(0, MAX_CONTEXT - prompt.length - 32));
    const id = ++nextId.current;
    setMessages(current => [...current, { id, role: "user", content: prompt }]);
    setRequest("");
    setError("");
    setBusy(true);
    try {
      const result = await askMimo(context ? `Conversation so far:\n${context}\n\nUser: ${prompt}` : prompt);
      setMessages(current => [...current, { id: ++nextId.current, role: "assistant", content: result.draft }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Mimo could not answer. Try again.");
      setRequest(prompt);
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  async function copy(message: Message) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(message.id);
    } catch {
      setError("Copy failed. Select the response and copy it manually.");
    }
  }

  return <section aria-label="Mimo conversation" className="flex min-h-0 flex-1 flex-col bg-background">
    <div className="flex-1 space-y-4 overflow-y-auto px-5 py-6" role="log" aria-label="Conversation" aria-live="polite">
      {messages.length === 0 && <header className="space-y-3 py-5 text-center">
        <Sparkles aria-hidden className="mx-auto h-14 w-14 rounded-xl bg-gradient-to-br from-blue-700 to-sky-400 p-3 text-white" />
        <p>Welcome{name?.trim() ? ", " + name.trim().split(/\s+/)[0] : ""}</p>
        <h2 className="text-2xl font-semibold">What do you want to get done?</h2>
      </header>}
      {messages.map(message => <article key={message.id} className={message.role === "user" ? "ml-auto max-w-[90%] rounded-2xl bg-blue-50 p-4 text-sm text-slate-900" : "max-w-full rounded-2xl border bg-card p-4 text-sm"}>
        <p className="mb-2 font-semibold">{message.role === "assistant" ? "Mimo" : "You"}</p>
        <div className="whitespace-pre-wrap break-words">{message.content}</div>
        {message.role === "assistant" && <Button type="button" variant="ghost" onClick={() => void copy(message)} done={copied === message.id} aria-label="Copy Mimo response" className="mt-3"><Copy size={16} /> Copy response</Button>}
      </article>)}
      {busy && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Sparkles size={16} className="animate-pulse" /> Mimo is drafting.</p>}
      <div ref={bottom} />
    </div>
    <div className="space-y-3 border-t bg-background p-4">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {messages.length === 0 && <div className="space-y-2"><p className="text-xs font-medium">Suggestions to get you started</p><div className="grid gap-2 sm:grid-cols-3">{suggestions.map(text => <button type="button" key={text} disabled={busy} onClick={() => { setRequest(text); field.current?.focus(); }} className="min-h-12 rounded-xl bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100 px-6 py-3 text-left text-xs hover:bg-blue-50 hover:text-blue-900">{text}</button>)}</div></div>}
      <form onSubmit={submit} className="rounded-xl border bg-background p-3 shadow-sm">
        <textarea ref={field} value={request} maxLength={4000} disabled={busy} onChange={event => setRequest(event.target.value)} onKeyDown={onKeyDown} aria-label="Ask Mimo" placeholder="Describe what you want to do." className="min-h-20 max-h-60 w-full resize-y bg-transparent p-1 outline-none rounded-md focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2" />
        <div className="flex items-center justify-between">
          <Button type="button" variant="ghost" onClick={() => { if (!window.confirm("Clear this conversation and its draft?")) return; setMessages([]); setRequest(""); setError(""); setCopied(null); field.current?.focus(); }} disabled={busy || (messages.length === 0 && !request)} aria-label="Start a new conversation"><RotateCcw size={16} /> New chat</Button>
          <Button type="submit" disabled={busy || !request.trim()} loading={busy} aria-label="Send request to Mimo"><Send size={18} /> Send</Button>
        </div>
      </form>
      <p className="text-xs text-muted-foreground">Review AI drafts before using them for safety decisions.</p>
    </div>
  </section>;
}

