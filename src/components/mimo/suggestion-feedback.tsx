"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { chatApi } from "@/lib/mimo/chat-client";
import { feedbackLabels, feedbackOutcomes, feedbackReasons, type FeedbackTarget } from "@/lib/mimo/memory-types";

export function SuggestionFeedback({ target, compact }: { target: FeedbackTarget; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      await chatApi("feedback", "POST", { target, outcome: form.get("outcome"), reason: form.get("reason") || null });
      setSaved(true);
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save feedback.");
    } finally { setSaving(false); }
  }

  return <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}>
    <DialogTrigger asChild><Button type="button" variant={compact ? "ghost" : "outline"} size="sm" className={compact ? "min-h-11" : undefined}>{saved ? "Update feedback" : compact ? "Feedback" : "Rate suggestion"}</Button></DialogTrigger>
    {saved && <span className="sr-only" role="status">Suggestion feedback saved.</span>}
    <DialogContent className="z-[1601]">
      <DialogTitle>Rate suggestion</DialogTitle>
      <DialogDescription>Record how you used this suggestion and what could improve it.</DialogDescription>
      <form onSubmit={submit} className="space-y-4">
        <label className="grid gap-2 text-sm font-medium">Outcome
          <NativeSelect name="outcome" required defaultValue="">
            <option value="" disabled>Choose an outcome</option>
            {feedbackOutcomes.map(outcome => <option value={outcome} key={outcome}>{feedbackLabels[outcome]}</option>)}
          </NativeSelect>
        </label>
        <label className="grid gap-2 text-sm font-medium">Main issue (optional)
          <NativeSelect name="reason">
            <option value="">None selected</option>
            {feedbackReasons.map(reason => <option value={reason} key={reason}>{feedbackLabels[reason]}</option>)}
          </NativeSelect>
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="form-actions"><Button type="submit" loading={saving} disabled={saving}>Save feedback</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
