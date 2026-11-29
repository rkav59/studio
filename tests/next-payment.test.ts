import test from "node:test";
import assert from "node:assert/strict";
import { nextPayment } from "../src/lib/billing/next-payment";
const now = Date.parse("2026-11-29T12:00:00Z");
test("billing uses the future trial date then the provider renewal when a trial has ended", () => {
  const paid = { active: true, status: "active", currentPeriodEnd: "2026-12-29T12:00:00Z", trialEndsAt: "2026-11-01T12:00:00Z" };
  assert.equal(nextPayment(paid, true, now).date, paid.currentPeriodEnd);
  assert.equal(nextPayment({ ...paid, trialEndsAt: "2026-12-01T12:00:00Z" }, true, now).date, "2026-12-01T12:00:00Z");
});
test("billing never invents a charge for paused, exempt, cancelled or inactive subscriptions", () => {
  const paid = { active: true, status: "active", currentPeriodEnd: "2026-12-29T12:00:00Z" };
  for (const [value, enabled] of [[paid, false], [{ ...paid, status: "developer_organization" }, true], [{ ...paid, cancelAtPeriodEnd: true }, true], [{ ...paid, active: false }, true]] as const) assert.equal(nextPayment(value, enabled, now).date, null);
});
test("missing, invalid or past billing dates show an unavailable state", () => {
  for (const value of [null, "bad", "2026-11-01T00:00:00Z"]) assert.equal(nextPayment({ active: true, status: "active", currentPeriodEnd: value }, true, now).date, null);
  assert.match(nextPayment(null, true, now).detail, /Unavailable/);
});
