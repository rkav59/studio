"use client";
import { Skeleton } from "@/components/ui/skeleton";

import { useEffect, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import { ArrowLeft, ArrowRight, MailCheck } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const emailSchema = z.string().email();

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  useEffect(() => { const value = new URLSearchParams(window.location.search).get("email"); if (value && emailSchema.safeParse(value).success) setEmail(value); }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const address = email.trim();
    if (!emailSchema.safeParse(address).success) {
      setError("Enter a valid email address.");
      return;
    }

    setBusy(true);
    try {
      await resetPassword(address);
      setNotice("If the account exists, a password reset link has been sent.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <p className="text-sm font-semibold text-primary">ACCOUNT RECOVERY</p>
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Reset your password</h2>
        <p className="text-muted-foreground">Enter your work email and we’ll send you a secure reset link.</p>
      </div>

      <form onSubmit={submit} className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="reset-email" className="text-sm font-medium">Work email</label>
          <Input
            id="reset-email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-12"
          />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="text-sm text-emerald-600">{notice}</p>}
        <Button type="submit" disabled={busy} className="h-12 w-full text-base" loading={busy}>
          {busy ? <Skeleton className="h-5 w-5 rounded-sm" aria-hidden="true" /> : <>Send reset link <MailCheck className="ml-2 h-4 w-4" /></>}
        </Button>
      </form>

      <Link href="/sign-in" className="inline-flex items-center text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to sign in <ArrowRight className="ml-2 h-4 w-4" />
      </Link>
    </div>
  );
}

