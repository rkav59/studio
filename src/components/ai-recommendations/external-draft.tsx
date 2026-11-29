"use client";
import { DraftCancelledError } from "@/ai/cancellation";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { externalTasks, externalPrompt, parseExternalDraft, type ExternalTask } from "@/ai/external-tasks";

function ExternalDraft({ task, input, finish }: { task: ExternalTask; input: unknown; finish: (draft?: unknown) => void }) {
  const [prompt, setPrompt] = React.useState(() => externalPrompt(task, input));
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState("");
  const [copied, setCopied] = React.useState(false);
  return <Dialog open onOpenChange={open => { if (!open) finish(); }}><DialogContent className="flex max-h-[90dvh] max-w-3xl flex-col">
    <DialogHeader><DialogTitle>{externalTasks[task].title}</DialogTitle><DialogDescription>Use your connected assistant to prepare the draft, then paste its JSON response here. Review the context before copying it to your assistant.</DialogDescription></DialogHeader>
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-1">
      <a href="/settings/ai-connections" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-primary underline">Connect an assistant through MCP</a>
      <div className="space-y-2"><Label htmlFor="external-ai-prompt">Context and instructions</Label><Textarea id="external-ai-prompt" className="min-h-40" value={prompt} onChange={e => { setPrompt(e.target.value); setCopied(false); }} /></div>
      <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(prompt); setCopied(true); } catch { setError("Select and copy the prompt manually."); } }}>{copied ? "Prompt copied" : "Copy prompt"}</Button>
      <div className="space-y-2"><Label htmlFor="external-ai-result">Assistant JSON response</Label><Textarea id="external-ai-result" className="min-h-40" value={text} maxLength={65536} onChange={e => { setText(e.target.value); setError(""); }} /></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div><DialogFooter><Button variant="outline" onClick={() => finish()}>Cancel</Button><Button disabled={!text.trim()} onClick={() => { try { finish(parseExternalDraft(task, text)); } catch { setError("The response does not match this task. Ask your assistant to return the requested JSON structure."); } }}>Review imported draft</Button></DialogFooter>
  </DialogContent></Dialog>;
}
export function requestExternalDraft(task: ExternalTask, input: unknown): Promise<unknown> {
  externalPrompt(task, input); // Validate before mounting.
  return new Promise((resolve, reject) => {
    const previous = document.activeElement;
    const host = document.createElement("div"); document.body.appendChild(host);
    const root = createRoot(host); let settled = false;
    const finish = (value?: unknown) => { if (settled) return; settled = true; if (value === undefined) reject(new DraftCancelledError()); else resolve(value); setTimeout(() => { root.unmount(); host.remove(); if (previous instanceof HTMLElement) previous.focus(); }, 0); };
    root.render(<ExternalDraft task={task} input={input} finish={finish} />);
  });
}
