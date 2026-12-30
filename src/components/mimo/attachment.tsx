"use client";

import { FileText, X } from "lucide-react";
import type { ChatFile } from "@/lib/mimo/chat-types";

export function MimoAttachment({ file, onOpen, onRemove, disabled }: {
  file: ChatFile;
  onOpen: () => void;
  onRemove?: () => void;
  disabled?: boolean;
}) {
  const type = [file.kind === "library" ? "Library" : "Upload", file.extension?.toUpperCase()].filter(Boolean).join(" · ");
  return <div className="flex min-w-0 max-w-full items-center rounded-[var(--radius-control)] border border-border bg-muted">
    <button type="button" onClick={onOpen} aria-label={"Preview " + file.filename}
      className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl px-3 py-2 text-left focus-visible:ring-2 focus-visible:ring-ring">
      <FileText aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0">
        <span title={file.filename} className="block truncate text-sm">{file.filename}</span>
        <span className="block text-xs text-muted-foreground">{type}{file.warning ? " · Review notice" : ""}</span>
      </span>
    </button>
    {onRemove && <button type="button" aria-label={"Remove " + file.filename} disabled={disabled} onClick={onRemove}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent focus-visible:ring-2 disabled:opacity-40">
      <X aria-hidden="true" className="size-4" />
    </button>}
  </div>;
}
