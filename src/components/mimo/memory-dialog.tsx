"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { RecordAction } from "@/components/ui/record-action";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { chatApi } from "@/lib/mimo/chat-client";
import { feedbackLabels, type FeedbackSummary, type Memory } from "@/lib/mimo/memory-types";

export type Correction = { chatId: string; messageId: string; text: string };
type MemoryState = { memories: Memory[]; enabled: boolean; canReview: boolean; canPropose: boolean };

export function MemoryDialog({ owner, correction, onClose }: {
  owner: string;
  correction?: Correction;
  onClose: () => void;
}) {
  const [state, setState] = useState<MemoryState>();
  const [summary, setSummary] = useState<FeedbackSummary[]>();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState(correction?.text.slice(0, 1500) ?? "");
  const [scope, setScope] = useState<Memory["scope"]>("personal");
  const [editing, setEditing] = useState<Memory>();
  const [deleting, setDeleting] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showEditor, setShowEditor] = useState(!!correction);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (correction) return;
    let active = true;
    void chatApi("memory").then(data => { if (active) setState(data); })
      .catch(() => { if (active) setError("Could not load your memories."); });
    return () => { active = false; };
  }, [correction, reload]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try { await action(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Please try again."); }
    finally { setBusy(false); }
  }

  function closeEditor() {
    setEditing(undefined);
    setTitle("");
    setBody("");
    setShowEditor(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      const fields = { title: title.trim(), body: body.trim() };
      await chatApi("memory", "POST", correction
        ? { action: "remember", chatId: correction.chatId, messageId: correction.messageId, ...fields }
        : editing
          ? { action: "edit", id: editing.id, updatedAt: editing.updated_at, ...fields }
          : { action: "create", scope, ...fields });
      closeEditor();
      setNotice(correction ? "Correction saved to your personal memory." : "Memory saved.");
      if (!correction) setState(await chatApi("memory"));
    });
  }

  function update(action: object, message: string) {
    return run(async () => {
      await chatApi("memory", "POST", action);
      setDeleting(undefined);
      setNotice(message);
      setState(await chatApi("memory"));
    });
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <DialogContent className="z-[1601] max-w-2xl">
        <DialogTitle>{correction ? "Remember this" : "Manage Mimo memory"}</DialogTitle>
        <DialogDescription>
          {correction ? "Save a short correction for future chats. Review the text before saving."
            : "Manage personal preferences and workspace knowledge. Temporary chats skip memory."}
        </DialogDescription>
        {error && <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
        {notice && <p role="status" className="text-sm">{notice}</p>}
        {!state && !correction && (error
          ? <Button variant="outline" onClick={() => { setError(""); setReload(value => value + 1); }}>Retry loading memory</Button>
          : <p role="status">Loading memories…</p>)}
        {state && (
          <div className="flex flex-wrap gap-2 border-y border-border py-3">
            <Button variant="outline" disabled={busy} onClick={() => void update({ action: "settings", enabled: !state.enabled }, state.enabled ? "Memory paused for your chats." : "Memory enabled for your chats.")}>
              {state.enabled ? "Pause memory" : "Enable memory"}
            </Button>
            <Button disabled={busy || showEditor} onClick={() => { setScope("personal"); setShowEditor(true); }}>Add memory</Button>
          </div>
        )}
        {showEditor && (
          <form aria-label="Mimo memory editor" className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-4" onSubmit={save}>
            {!editing && state?.canPropose && (
              <label className="grid gap-2 text-sm font-medium">Memory scope
                <NativeSelect value={scope} disabled={busy} onChange={event => setScope(event.target.value === "workspace" ? "workspace" : "personal")}>
                  <option value="personal">Personal preference</option>
                  <option value="workspace">Workspace proposal</option>
                </NativeSelect>
              </label>
            )}
            {(editing ? editing.scope === "workspace" : scope === "workspace") && <p className="text-sm text-muted-foreground">Workspace entries require approval before Mimo uses them. Editing an approved entry sends it back for review.</p>}
            <label className="grid gap-2 text-sm font-medium">Title
              <Input required maxLength={120} value={title} disabled={busy} onChange={event => setTitle(event.target.value)} />
            </label>
            <label className="grid gap-2 text-sm font-medium">What should Mimo remember?
              <Textarea required maxLength={1500} value={body} disabled={busy} onChange={event => setBody(event.target.value)} />
            </label>
            <div className="form-actions">
              <Button type="button" variant="outline" disabled={busy} onClick={correction ? onClose : closeEditor}>Cancel</Button>
              <Button type="submit" loading={busy} disabled={!title.trim() || !body.trim() || busy}>{!editing && scope === "workspace" ? "Submit for review" : "Save memory"}</Button>
            </div>
          </form>
        )}
        {state && (["personal", "workspace"] as const).map(group => {
          const rows = state.memories.filter(memory => memory.scope === group);
          if (group === "workspace" && !state.canPropose) return null;
          return <section key={group} className="min-w-0 space-y-2">
            <h2 className="type-title">{group === "personal" ? "Personal memories" : "Workspace memories"}</h2>
            {!rows.length && <p className="text-sm text-muted-foreground">No memories to display.</p>}
            <ul className="divide-y divide-border">
              {rows.map(memory => {
                const manage = group === "personal" || state.canReview || (memory.owner_id === owner && memory.status === "pending");
                const version = { id: memory.id, updatedAt: memory.updated_at };
                return <li key={memory.id} className="space-y-2 py-3 [overflow-wrap:anywhere]">
                  <h3 className="font-medium">{memory.title}</h3>
                  <p className="whitespace-pre-wrap text-sm">{memory.body}</p>
                  <p className="text-xs text-muted-foreground">{memory.status === "pending" ? "Awaiting approval" : memory.enabled ? "Enabled" : "Disabled"} · {new Date(memory.updated_at).toLocaleDateString()}</p>
                  {manage && <div className="flex flex-wrap gap-2">
                    <RecordAction action="edit" label={`Edit ${memory.title}`} disabled={busy} onClick={() => { setEditing(memory); setTitle(memory.title); setBody(memory.body); setShowEditor(true); }} />
                    {memory.status === "approved" && <Button variant="outline" disabled={busy} onClick={() => void update({ action: "toggle", ...version, enabled: !memory.enabled }, "Memory availability updated.")}>{memory.enabled ? "Disable" : "Enable"}</Button>}
                    {memory.status === "pending" && state.canReview && <Button disabled={busy} onClick={() => void update({ action: "approve", ...version }, "Workspace memory approved.")}>Approve</Button>}
                    <RecordAction action="delete" label={`Delete ${memory.title}`} disabled={busy} onClick={() => setDeleting(memory.id)} />
                  </div>}
                  {deleting === memory.id && <div className="form-actions">
                    <Button variant="outline" disabled={busy} onClick={() => setDeleting(undefined)}>Keep memory</Button>
                    <Button variant="destructive" disabled={busy} onClick={() => void update({ action: "delete", ...version }, "Memory deleted.")}>Confirm deletion</Button>
                  </div>}
                </li>;
              })}
            </ul>
          </section>;
        })}
        {state && <section className="space-y-3">
          <h2 className="type-title">Suggestion feedback</h2>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={busy} onClick={() => void run(async () => setSummary((await chatApi("feedback")).summary))}>My feedback</Button>
            {state.canReview && <Button variant="outline" disabled={busy} onClick={() => void run(async () => setSummary((await chatApi("feedback?scope=workspace")).summary))}>Workspace feedback</Button>}
          </div>
          {summary && (summary.length ? <ul aria-live="polite" className="space-y-2 text-sm">
            {summary.map(row => <li key={JSON.stringify(row)} className="capitalize">{row.suggestion_type} · {feedbackLabels[row.outcome]}{row.reason ? " · " + feedbackLabels[row.reason] : ""} · {row.total}</li>)}
          </ul> : <p role="status">No feedback recorded.</p>)}
        </section>}
      </DialogContent>
    </Dialog>
  );
}
