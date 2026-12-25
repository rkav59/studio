"use client";

import { Button } from "./button";
import type { useOperationalForm } from "@/hooks/use-operational-form";

export function FormDraftNotice({ state, onRestore, onDiscard }: ReturnType<typeof useOperationalForm>["draft"]) {
  if (state === "inactive") return null;
  return <div className="space-y-2 rounded-lg bg-muted p-3 text-sm [overflow-wrap:anywhere]">
    <p role="status">{
      state === "recoverable" ? "Restore or discard the saved draft before submitting." :
      state === "saved" ? "Draft saved on this device. It expires after 24 hours." :
      state === "unavailable" ? "Draft storage is unavailable. Keep this page open until you save the record." :
      "Drafts are saved on this device and expire after 24 hours. Submit the form to save the official record."
    }</p>
    {state === "recoverable" && <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" onClick={onRestore}>Restore draft</Button>
      <Button type="button" variant="ghost" onClick={onDiscard}>Discard draft</Button>
    </div>}
  </div>;
}
