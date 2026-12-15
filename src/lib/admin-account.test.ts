import assert from "node:assert/strict";
import { test } from "node:test";
import { ADMIN_USER_ID, generateTempPassword, lastActiveLabel } from "./admin-account";

test("the admin sign-in ID is JEBAPRINCE", () => {
  assert.equal(ADMIN_USER_ID, "JEBAPRINCE");
});
test("temporary recovery passwords are random, mixed and never repeat", () => {
  const a = generateTempPassword();
  const b = generateTempPassword();
  assert.notEqual(a, b);
  for (const p of [a, b]) {
    assert.ok(p.length >= 12);
    assert.match(p, /[A-Z]/);
    assert.match(p, /[a-z]/);
    assert.match(p, /[0-9]/);
  }
});
test("last active shows Online within five minutes, then how long ago", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  assert.equal(lastActiveLabel(null, now), "Never");
  assert.equal(lastActiveLabel("2026-12-15T11:57:00Z", now), "Online");
  assert.equal(lastActiveLabel("2026-12-15T11:30:00Z", now), "30 min ago");
  assert.equal(lastActiveLabel("2026-12-15T09:00:00Z", now), "3 hr ago");
  assert.equal(lastActiveLabel("2026-12-13T12:00:00Z", now), "2 days ago");
});
