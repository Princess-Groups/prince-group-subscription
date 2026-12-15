import assert from "node:assert/strict";
import { test } from "node:test";
import { countdownParts, isFinalCountdown, isLeadUnlockOpen, LEAD_UNLOCK_AT_MS } from "./lead-launch";

test("lead unlocking opens at 12:00 AM IST on 1 January 2027", () => {
  assert.equal(new Date(LEAD_UNLOCK_AT_MS).toISOString(), "2026-12-31T18:30:00.000Z");
  assert.equal(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "medium" }).format(LEAD_UNLOCK_AT_MS),
    "01/01/2027, 00:00:00",
  );
});
test("leads stay locked until the exact launch instant", () => {
  assert.equal(isLeadUnlockOpen(LEAD_UNLOCK_AT_MS - 1), false);
  assert.equal(isLeadUnlockOpen(LEAD_UNLOCK_AT_MS), true);
});
test("countdown splits into days, hours, minutes and seconds", () => {
  const ms = ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000;
  assert.deepEqual(countdownParts(ms), { days: 2, hours: 3, minutes: 4, seconds: 5, totalSeconds: 183_845 });
  assert.equal(countdownParts(-500).totalSeconds, 0);
});
test("final countdown runs 10 down to 0 in the last ten seconds only", () => {
  assert.equal(isFinalCountdown(10_001), false);
  assert.equal(isFinalCountdown(10_000), true);
  assert.equal(countdownParts(10_000).totalSeconds, 10);
  assert.equal(countdownParts(1).totalSeconds, 1);
  assert.equal(countdownParts(0).totalSeconds, 0);
  assert.equal(isFinalCountdown(0), false);
});
