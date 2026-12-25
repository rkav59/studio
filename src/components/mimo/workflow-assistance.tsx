"use client";

import { useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { Mimo } from "@/components/layout/mimo";
import { BackButton } from "@/components/ui/back-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { DocumentSummary } from "@/lib/documents/library";
import { mimoWorkflows, type MimoWorkflow } from "@/lib/mimo/workflow-context";

type TextDestination = {
  label: string;
  maxLength: number;
  read: () => string | null | undefined;
  write: (value: string) => void;
};

export function MimoWorkflowAssistance({ workflow, label, disabled, context, document, destination, review }: {
  workflow: MimoWorkflow;
  label?: string;
  disabled?: boolean;
  context?: () => string | undefined;
  document?: DocumentSummary;
  destination?: TextDestination;
  review?: (suggestion: string, finish: () => void) => ReactNode;
}) {
  const task = mimoWorkflows[workflow];
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [filled, setFilled] = useState(false);

  function changeOpen(next: boolean) {
    if (next) {
      const details = context?.()?.trim();
      setPrompt([task.prompt, details].filter(Boolean).join("\n\n").slice(0, 12000));
      setSuggestion(null);
    }
    setOpen(next);
  }

  function finish() {
    setFilled(true);
    setOpen(false);
  }

  function prepare(text: string) {
    const existing = destination?.read()?.trimEnd();
    setDraft([existing, text].filter(Boolean).join("\n\n"));
    setSuggestion(text);
  }

  return <div className="min-w-0">
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" disabled={disabled} className="min-h-11 max-w-full gap-2 whitespace-normal px-2 text-left text-primary">
          <Sparkles aria-hidden="true" className="size-4 shrink-0" />
          {label ?? task.action}
        </Button>
      </DialogTrigger>
      <DialogContent onSubmit={event=>event.stopPropagation()}
        className="flex max-w-3xl flex-col gap-2 overflow-hidden max-sm:m-0 max-sm:h-auto max-sm:max-h-none max-sm:w-auto max-sm:max-w-none max-sm:rounded-none max-sm:border-0 sm:h-[min(730px,calc(100dvh-2rem))]">
        <DialogTitle className="pr-12">{task.label} · Ask Mimo</DialogTitle>
        <DialogDescription className="pr-12">
          {destination || review ? "Review and edit Mimo’s suggestions before adding them to your form." : "Review the response and its sources here."}
        </DialogDescription>
        <div hidden={suggestion !== null} className="min-h-0 flex-1">
          {open && <Mimo embedded initialPrompt={prompt} suggestedDocument={document} onUse={destination || review ? prepare : undefined} />}
        </div>
        {suggestion !== null && <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain">
          {destination ? <>
            <label className="grid gap-2 text-sm font-medium">
              Review {destination.label}
              <Textarea className="min-h-44 text-base" value={draft} onChange={event => setDraft(event.target.value)} />
            </label>
            <p className="text-sm text-muted-foreground">This updates your unsaved form. Review the text before saving the record.</p>
            <p aria-live="polite" className="text-sm text-muted-foreground">{draft.length} / {destination.maxLength} characters</p>
            <Button type="button" disabled={disabled || !draft.trim() || draft.length > destination.maxLength}
              onClick={() => { destination.write(draft.trim()); finish(); }}>
              Apply to form
            </Button>
          </> : review?.(suggestion, finish)}
          <BackButton onClick={() => setSuggestion(null)} label="Back to conversation" />
        </div>}
      </DialogContent>
    </Dialog>
    {filled && <p className="text-xs text-muted-foreground" role="status">Mimo draft applied to the unsaved form.</p>}
  </div>;
}
