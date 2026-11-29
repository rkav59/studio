type PaymentStatus = {
  active: boolean;
  status: string;
  cancelAtPeriodEnd?: boolean;
  currentPeriodEnd?: string | null;
  trialEndsAt?: string | null;
};

export function nextPayment(status: PaymentStatus | null, enabled: boolean, now = Date.now()): { date: string | null; detail: string } {
  if (!status) return { date: null, detail: "Unavailable until subscription details can be loaded." };
  if (status.status === "developer_organization") return { date: null, detail: "Not applicable — this developer workspace is exempt from billing." };
  if (!enabled || status.status === "billing_setup") return { date: null, detail: "Not scheduled — subscription billing is not enabled." };
  if (status.cancelAtPeriodEnd) return { date: null, detail: "No further payments scheduled. Your subscription is set to cancel." };
  if (!status.active) return { date: null, detail: "Not scheduled — no active subscription." };
  const future = (value?: string | null) => value && Number.isFinite(Date.parse(value)) && Date.parse(value) > now ? value : null;
  const trial = future(status.trialEndsAt);
  const renewal = future(status.currentPeriodEnd);
  return trial ? { date: trial, detail: "First payment after your trial." } : renewal
    ? { date: renewal, detail: "Scheduled subscription renewal." }
    : { date: null, detail: "The payment provider has not supplied an upcoming billing date." };
}
