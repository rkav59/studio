import assert from "node:assert/strict";
import test from "node:test";
import { trialEligibility, pendingTrialCheckout, checkoutReturnNotice, TRIAL_RESERVATION_MS, type TrialClaim } from "../src/lib/billing/trial-checkout";

const now = Date.parse("2026-12-05T12:00:00Z");
const selection = { planId: "individual_professional", interval: "monthly", quantity: 1 };
const claim: TrialClaim = {
  id: 10, organization_id: "workspace-a", subscription_id: null,
  claimed_at: new Date(now - 60000).toISOString(),
  checkout_session: { id: "cks_pending", url: "https://checkout.example/session/cks_pending", ...selection },
};
const unsubmitted = { payment_id: null, payment_status: null };

test("abandoning checkout does not consume the trial", () => {
  assert.deepEqual(trialEligibility([claim]), { trialAvailable: true, trialCheckoutPending: true });
  assert.deepEqual(trialEligibility([]), { trialAvailable: true, trialCheckoutPending: false });
});
test("a completed trial stays used after subscription cancellation or expiry", () => {
  assert.deepEqual(trialEligibility([{ subscription_id: "sub_used" }]),
    { trialAvailable: false, trialCheckoutPending: false });
});
test("a linked claim takes precedence over another workspace's pending claim", () => {
  assert.equal(trialEligibility([claim, { subscription_id: "sub_used" }]).trialAvailable, false);
});
test("cancelled unsubmitted checkout resumes the same trial setup", () => {
  assert.equal(pendingTrialCheckout(claim, "workspace-a", selection, unsubmitted, now), "resume");
});
test("changing plan, interval or seat count cannot silently resume a different charge", () => {
  for (const change of [{ planId: "organization" }, { interval: "annual" }, { quantity: 2 }]) {
    assert.equal(pendingTrialCheckout(claim, "workspace-a", { ...selection, ...change }, unsubmitted, now), "different-plan");
  }
});
test("a checkout URL is never disclosed to another workspace", () => {
  assert.equal(pendingTrialCheckout(claim, "workspace-b", selection, unsubmitted, now), "other-workspace");
});
test("provider confirmation and processing block duplicate trial creation", () => {
  const expired = { ...claim, claimed_at: new Date(now - TRIAL_RESERVATION_MS - 1).toISOString() };
  for (const payment_status of ["succeeded", "processing", "failed"]) {
    assert.equal(pendingTrialCheckout(expired, "workspace-a", selection, { payment_id: "pay_1", payment_status }, now), "wait");
  }
  assert.equal(pendingTrialCheckout(claim, "workspace-a", selection, undefined, now), "wait");
});
test("only expired unsubmitted checkouts can release their trial reservation", () => {
  const expired = { ...claim, claimed_at: new Date(now - TRIAL_RESERVATION_MS - 1).toISOString() };
  assert.equal(pendingTrialCheckout(expired, "workspace-a", selection, unsubmitted, now), "replace");
  const boundary = { ...claim, claimed_at: new Date(now - 24 * 60 * 60 * 1000).toISOString() };
  assert.equal(pendingTrialCheckout(boundary, "workspace-a", selection, unsubmitted, now), "wait");
  assert.equal(pendingTrialCheckout({ ...expired, subscription_id: "sub_used" }, "workspace-a", selection, unsubmitted, now), "wait");
});
test("legacy abandoned reservations recover after the old link expires", () => {
  assert.equal(pendingTrialCheckout({ ...claim, checkout_session: null }, "workspace-a", selection, undefined, now), "wait");
  assert.equal(pendingTrialCheckout({ ...claim, checkout_session: null, claimed_at: new Date(now - TRIAL_RESERVATION_MS - 1).toISOString() },
    "workspace-a", selection, undefined, now), "replace");
});
test("checkout returns describe incomplete or pending setup rather than trial expiry", () => {
  assert.match(checkoutReturnNotice("?checkout=cancelled"), /does not end your trial/);
  assert.match(checkoutReturnNotice("?checkout=returned&status=active"), /provider confirmation/);
  assert.equal(checkoutReturnNotice("?status=active"), "");
});
