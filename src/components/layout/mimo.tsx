"use client";

import { useRef, useState } from "react";
import { askMimo } from "@/ai/client";
import { Send, Sparkles } from "lucide-react";

const suggestions = [
  "Create a daily equipment inspection checklist",
  "Draft a preventive maintenance schedule",
  "Design a safety walk template for the shop floor",
];

export function Mimo({ name }: { name?: string | null }) {
  const [request, setRequest] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !request.trim()) return;
    setBusy(true);
    setError("");
    try {
      const result = await askMimo(request.trim());
      setAnswer(result.draft);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Mimo could not answer. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return <section className="space-y-5 px-5 pb-8 pt-6">
    <header className="space-y-3 text-center">
      <Sparkles aria-hidden className="mx-auto h-14 w-14 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-400 p-3 text-white" />
      <p>Welcome{name?.trim() ? ", " + name.trim().split(/\s+/)[0] : ""}</p>
      <h2 className="text-2xl font-semibold">What do you want to get done?</h2>
    </header>
    <form onSubmit={submit} className="rounded-xl border bg-background p-3 shadow-sm">
      <textarea ref={field} value={request} maxLength={5000} disabled={busy} onChange={e => setRequest(e.target.value)} aria-label="Ask Mimo" placeholder="Describe what you want to do…" className="min-h-20 w-full resize-y bg-transparent p-1" />
      <button type="submit" disabled={busy || !request.trim()} aria-label="Send to Mimo" className="ml-auto flex min-h-11 min-w-11 items-center justify-center rounded-lg bg-blue-600 text-white disabled:opacity-40"><Send size={18} /></button>
    </form>
    <p role="status">{busy ? "Mimo is drafting…" : error}</p>
    {answer && <article className="whitespace-pre-wrap break-words rounded-xl border p-4" aria-label="Mimo’s response">{answer}</article>}
    <p className="text-sm font-medium">Suggestions to get you started</p>
    <div className="grid gap-2 sm:grid-cols-3">{suggestions.map(text => <button key={text} disabled={busy} onClick={() => { setRequest(text); field.current?.focus(); }} className="rounded-xl bg-muted p-3 text-left text-sm hover:bg-blue-50 hover:text-blue-900">{text}</button>)}</div>
  </section>;
}
