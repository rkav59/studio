"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { WorkspaceState } from "@/components/ui/workspace-state";

export default function WorkspaceRouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);

  return <main className="mx-auto w-full max-w-xl p-4 sm:p-6">
    <h1 className="type-title mb-4">Page unavailable</h1>
    <WorkspaceState
      tone="error"
      title="This page could not be loaded"
      description="Try opening it again. If the problem persists, return to the dashboard."
      action={<><Button variant="outline" onClick={reset}>Try again</Button><Link className="ui-text-link" href="/dashboard">Open dashboard</Link></>}
    />
  </main>;
}
