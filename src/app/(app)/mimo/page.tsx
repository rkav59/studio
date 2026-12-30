"use client";

import { Mimo } from "@/components/layout/mimo";
import { useAuth } from "@/contexts/auth-context";

export default function MimoPage() {
  const { user, userProfile } = useAuth();
  return (
    <section aria-labelledby="mimo-chat-title" className="flex h-[calc(100dvh-10rem)] min-h-[min(400px,100svh)] min-w-0 flex-col overflow-hidden rounded-[var(--radius)] border border-border sm:h-[calc(100dvh-9rem)]">
      <h1 id="mimo-chat-title" className="sr-only">Mimo chat</h1>
      <Mimo key={user?.uid + ":" + userProfile?.organizationId} name={userProfile?.displayName || user?.displayName} fullPage />
    </section>
  );
}
