"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { useAuth } from "@/contexts/auth-context";
import { encodeOperationalDraft, operationalDraftKey, readOperationalDraft } from "@/lib/operational-form-draft";

type DraftState = "inactive" | "ready" | "recoverable" | "saved" | "unavailable";

export function useOperationalDraft<T extends object>(formId?: string) {
  const { user, userProfile } = useAuth();
  const key = formId && user && userProfile?.organizationId
    ? operationalDraftKey(userProfile.organizationId, user.uid, userProfile.role + ":" + formId)
    : null;
  const [status, setStatus] = useState<{ key: string; state: DraftState } | null>(null);
  const pending = useRef<{ key: string; values: T } | null>(null);
  const unsaved = useRef<string | null>(null);
  const seen = useRef<{ key: string; raw: string | null } | null>(null);
  const state = key && status?.key === key ? status.state : "inactive";

  useEffect(() => {
    pending.current = null;
    unsaved.current = null;
    seen.current = null;
    if (!key) return;
    try {
      const raw = localStorage.getItem(key);
      const values = readOperationalDraft(raw);
      if (values) pending.current = { key, values: values as T };
      else if (raw) localStorage.removeItem(key);
      seen.current = { key, raw: values ? raw : null };
      setStatus({ key, state: values ? "recoverable" : "ready" });
    } catch {
      setStatus({ key, state: "unavailable" });
    }
    const protect = (event: BeforeUnloadEvent) => {
      if (unsaved.current === key) event.preventDefault();
    };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [key]);

  const save = useCallback((values: T) => {
    if (!key) return;
    if (pending.current?.key === key) {
      unsaved.current = key;
      return;
    }
    try {
      const previous = localStorage.getItem(key);
      if (seen.current?.key !== key || seen.current.raw !== previous) {
        throw new Error("This draft changed in another tab.");
      }
      const raw = encodeOperationalDraft(values);
      localStorage.setItem(key, raw);
      seen.current = { key, raw };
      unsaved.current = null;
      setStatus({ key, state: "saved" });
    } catch {
      unsaved.current = key;
      setStatus({ key, state: "unavailable" });
    }
  }, [key]);

  const clear = useCallback(() => {
    if (!key) return;
    pending.current = null;
    unsaved.current = null;
    try {
      if (seen.current?.key === key && localStorage.getItem(key) === seen.current.raw) {
        localStorage.removeItem(key);
        seen.current = { key, raw: null };
      }
      setStatus({ key, state: "ready" });
    } catch {
      setStatus({ key, state: "unavailable" });
    }
  }, [key]);

  const take = useCallback(() => {
    if (!key || pending.current?.key !== key) return;
    const values = pending.current.values;
    pending.current = null;
    unsaved.current = null;
    setStatus({ key, state: "saved" });
    return values;
  }, [key]);

  return { state, save, clear, take };
}

export function useOperationalSubmission() {
  const inFlight = useRef(false);
  return async (submit: () => void | Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      await submit();
    } finally {
      inFlight.current = false;
    }
  };
}

export type OperationalSaveResult = void | boolean | Promise<void | boolean>;

export function useOperationalForm<T extends FieldValues>(
  form: UseFormReturn<T>,
  formId?: string,
) {
  const { state, save, take, clear } = useOperationalDraft<T>(formId);
  const run = useOperationalSubmission();
  const submitted = useRef(false);
  const { watch, getValues, reset, formState: { isDirty } } = form;

  useEffect(() => {
    if (!formId) return;
    const subscription = watch((_values, info) => {
      if (info.name && !submitted.current) save(getValues());
    });
    return () => subscription.unsubscribe();
  }, [formId, watch, getValues, save]);

  return {
    guardCancel: (cancel: () => void) => {
      if ((state !== "unavailable" && state !== "recoverable") || !isDirty ||
          window.confirm("Leave without saving your changes?")) cancel();
    },
    draft: {
      state,
      onRestore: () => {
        if (isDirty && !window.confirm("Replace your current edits with the saved draft?")) return;
        const values = take();
        if (values) reset(values, { keepDefaultValues: true });
      },
      onDiscard: () => {
        clear();
        if (isDirty) save(getValues());
      },
    },
    submit: (onSave: (data: T) => OperationalSaveResult) => form.handleSubmit(data =>
      run(async () => {
        if (submitted.current || state === "recoverable") return;
        if (await onSave(data) === true) {
          submitted.current = true;
          clear();
        }
      }),
    ),
  };
}

export function useUnsavedFormWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);

  return (cancel: () => void) => {
    if (!dirty || window.confirm("Leave without saving your changes?")) cancel();
  };
}
