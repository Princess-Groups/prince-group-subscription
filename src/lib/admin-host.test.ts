import assert from "node:assert/strict";
import { test } from "node:test";

import { ADMIN_LOGIN_URL, adminLoginRedirect } from "./admin-host";

const account = "https://awuspmrmnywtgndsucbl.supabase.co";

test("a site on the administrator's backend signs in where it is", () => {
  assert.equal(adminLoginRedirect(account, "https://prince-group-subscription.lovable.app", account), null);
  assert.equal(adminLoginRedirect(`${account}/`, "http://localhost:8080", account), null);
});

test("a copy connected to another backend is sent to the working Admin Login", () => {
  assert.equal(adminLoginRedirect("https://other.supabase.co", "https://example.vercel.app", account), ADMIN_LOGIN_URL);
});

test("never redirects the working Admin Login to itself or on an unknown connection", () => {
  assert.equal(adminLoginRedirect("https://other.supabase.co", "https://prince-group-subscription.lovable.app", account), null);
  assert.equal(adminLoginRedirect(undefined, "https://example.vercel.app", account), null);
  assert.equal(adminLoginRedirect("not a url", "https://example.vercel.app", account), null);
});

test("the checked-in connection is the administrator's backend by default", () => {
  assert.equal(adminLoginRedirect(account, "https://example.vercel.app"), null);
});
