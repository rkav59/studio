"use client";
import { Button } from "@/components/ui/button";
import { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/auth-context";
import { db } from "@/lib/supabase/client";
import { doc, getDoc } from "@/lib/supabase/records";

type LinkedRecord = Record<string, unknown> & { id: string };
function normalise(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(normalise);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalise(item)]));
  return value;
}
function Resolver({ category, onOpen }: { category: string; onOpen: (record: LinkedRecord, mode: string) => void }) {
  const params = useSearchParams();
  const { user, userProfile } = useAuth();
  const id = params.get("record"), mode = params.get("mode") || "view";
  const opened = useRef("");
  const open = useRef(onOpen); open.current = onOpen;
  const target = useQuery({
    queryKey: ["linked-record", user?.uid, userProfile?.organizationId, userProfile?.role, category, id],
    enabled: !!id && !!user && !!userProfile, retry: false,
    queryFn: async () => {
      const result = await getDoc(doc(db, category, id!));
      if (!result.exists()) throw Error("This item is unavailable or you do not have access.");
      return { ...(normalise(result.data()) as Record<string, unknown>), id: result.id } as LinkedRecord;
    },
  });
  useEffect(() => {
    const key = [user?.uid, userProfile?.organizationId, category, id, mode].join(":");
    if (target.data && key !== opened.current) { opened.current = key; open.current(target.data, mode); }
  }, [category, id, mode, target.data, user?.uid, userProfile?.organizationId]);
  return id && target.isPending ? <p role="status">Opening the linked item...</p> : id && target.isError
    ? <div role="alert"><p>{target.error.message}</p><Button type="button" onClick={() => void target.refetch()}>Retry opening item</Button></div> : null;
}
export function LinkedRecordTarget(props: { category: string; onOpen: (record: LinkedRecord, mode: string) => void }) {
  return <Suspense fallback={null}><Resolver {...props} /></Suspense>;
}
