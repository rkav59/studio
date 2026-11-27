import assert from "node:assert/strict";
import test from "node:test";
import { resolveBillingGateState } from "../src/lib/billing/billing-gate-state";

test("a failed billing refresh preserves the last confirmed active access", () => {
  assert.equal(resolveBillingGateState({ active: true }, false, true), "active");
});

test("a confirmed inactive result continues to block workspace access", () => {
  assert.equal(resolveBillingGateState({ active: false }, false, false), "inactive");
});

test("a confirmed read-only result remains read-only", () => {
  assert.equal(resolveBillingGateState({ active: false, readOnly: true }, false, false), "read-only");
});

test("an initial billing failure shows the unavailable state without granting access", () => {
  assert.equal(resolveBillingGateState(undefined, false, true), "unavailable");
});
