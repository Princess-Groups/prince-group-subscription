import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";

// Opt-in live rule checks. Uses the isolated member created for this check, never a customer's account.
const testId = process.env["ADMIN_TEST_MEMBER_ID"];
test("admin limits and upgrades are enforced in the database", { skip: !testId, timeout: 30000 }, async () => {
  const admin = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });
  const user = createClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!, { auth: { persistSession: false } });
  const { data: signed, error: signError } = await user.auth.signInWithPassword({ email: "jebaprince@members.princegroup.app", password: process.env["ADMIN_PASSWORD"]! });
  assert.equal(signError, null);
  assert.ok(signed.session);
  let subId: string | null = null;
  try {
    const first = await user.rpc("admin_set_user_plan", { _user_id: testId, _plan_code: "starter" });
    assert.equal(first.error, null);
    assert.equal(first.data?.ok, true);
    const subs = await admin.from("subscriptions").select("id").eq("user_id", testId!);
    subId = subs.data?.[0]?.id ?? null;
    assert.ok(subId);
    const credits = () => admin.from("lead_credit_periods").select("quota,used,bonus").eq("subscription_id", subId!).single();
    assert.equal((await credits()).data?.quota, 3);
    const bonus = await user.rpc("admin_add_lead_credits", { _user_id: testId, _extra: 7 });
    assert.equal(bonus.error, null);
    assert.equal(bonus.data?.quota, 10);
    assert.equal((await credits()).data?.bonus, 7);
    assert.equal((await credits()).data?.used, 0);
    const upgrade = await user.rpc("admin_set_user_plan", { _user_id: testId, _plan_code: "business" });
    assert.equal(upgrade.error, null);
    assert.equal(upgrade.data?.ok, true);
    assert.equal((await credits()).data?.quota, 17);
    assert.equal((await credits()).data?.bonus, 7);
    const invalid = await user.rpc("admin_add_lead_credits", { _user_id: testId, _extra: -1 });
    assert.equal(invalid.data?.error, "invalid_amount");
    assert.equal((await credits()).data?.quota, 17);
    const original = await user.rpc("admin_daily_claim_setting");
    assert.equal(original.error, null);
    try {
      const on = await user.rpc("admin_set_daily_claim", { _enabled: true });
      assert.equal(on.data?.ok, true);
      const open = await user.rpc("daily_lead_claim_open");
      assert.equal(open.error, null);
      const ist = new Date(Date.now() + 330 * 60 * 1000);
      assert.equal(open.data, ist.getUTCHours() >= 11);
      const off = await user.rpc("admin_set_daily_claim", { _enabled: false });
      assert.equal(off.data?.ok, true);
      assert.equal((await user.rpc("daily_lead_claim_open")).data, true);
    } finally {
      await user.rpc("admin_set_daily_claim", { _enabled: original.data ?? false });
    }
  } finally {
    // These rows were created only by this test administrator, not by the member.
    if (subId) {
      const c = await admin.from("lead_credit_periods").delete().eq("subscription_id", subId);
      assert.equal(c.error, null);
      const s = await admin.from("subscriptions").delete().eq("id", subId);
      assert.equal(s.error, null);
    }
    const n = await admin.from("notifications").delete().eq("user_id", testId!);
    assert.equal(n.error, null);
  }
});
