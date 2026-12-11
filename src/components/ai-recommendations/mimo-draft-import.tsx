"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { getMimoWorkflowDraft, mimoDraftId, type MimoDraftKind, type MimoWorkflowDraft } from "@/lib/mimo-workflow-drafts";

export function MimoDraftImport({ kind, targetId, onUse }: {
  kind: MimoDraftKind;
  targetId?: string;
  onUse: (draft: MimoWorkflowDraft) => string | void;
}) {
  const [id, setId] = useState<string | null>(null);
  const [result, setResult] = useState<{ message: string; failed: boolean } | null>(null);
  const { user, userProfile } = useAuth();
  useEffect(() => {
    const value = mimoDraftId.safeParse(new URLSearchParams(window.location.search).get("mimoDraft"));
    if (value.success) setId(value.data);
  }, []);
  const query = useQuery({
    queryKey: ["mimoWorkflowDraft", user?.uid, userProfile?.organizationId, userProfile?.role, id],
    enabled: !!id && !!user?.uid && !!userProfile?.organizationId,
    queryFn: () => getMimoWorkflowDraft(id!),
    retry: false,
  });
  if (!id) return null;
  const draft = query.data;
  const matches = draft?.kind === kind && (!draft.target_id || draft.target_id === targetId);
  return (
    <section aria-label="Import reviewed Mimo draft" className="min-w-0 space-y-2 border-y border-border py-3">
      {query.isPending ? <p role="status">Loading your saved Mimo draft…</p> : !matches || !draft ? (
        <p role="alert">The saved Mimo draft is unavailable for this record.</p>
      ) : (
        <>
          <p className="break-words text-sm font-medium">{draft.title}</p>
          <p className="text-sm text-muted-foreground">Add the draft to this form, then review and save the record yourself.</p>
          <Button type="button" variant="outline" disabled={result?.failed === false} onClick={() => {
            const error = onUse(draft);
            setResult({ failed: !!error, message: error || "Draft added to this form. Review it before saving." });
          }}>Use reviewed draft</Button>
        </>
      )}
      {result && <p role={result.failed ? "alert" : "status"} className="text-sm">{result.message}</p>}
    </section>
  );
}
