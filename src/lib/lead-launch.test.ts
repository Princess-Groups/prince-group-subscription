import assert from "node:assert/strict";
import { test } from "node:test";
import { countdownParts, isFinalCountdown, isLeadUnlockOpen, unlockLabelIST } from "./lead-launch";

// 12:00 AM IST on 1 January 2027 is 18:30 UTC on 31 December 2026.
const LAUNCH = Date.UTC(2026, 11, 31, 18, 30, 0);

test("the launch instant reads as 12:00 AM IST on 1 January 2027", () => {
  assert.equal(unlockLabelIST(LAUNCH), "January 1, 2027 at 12:00 AM IST");
});
test("leads stay locked until the exact launch instant", () => {
  assert.equal(isLeadUnlockOpen(LAUNCH - 1, LAUNCH), false);
  assert.equal(isLeadUnlockOpen(LAUNCH, LAUNCH), true);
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
