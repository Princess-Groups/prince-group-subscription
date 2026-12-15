import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ADMIN_USER_ID, generateTempPassword } from "@/lib/admin-account";
import { isSyntheticEmail, normalizeUsername } from "@/lib/member-registration";

const ADMIN_ROLES = ["admin", "super_admin"];

/** Admin Login: returns a session only for an account that holds an administrator role. */
export const adminSignIn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ userId: z.string().trim().min(3).max(30), password: z.string().min(1).max(72) }).parse(data),
  )
  .handler(async ({ data }) => {
    const denied = { ok: false as const, error: "denied" as const };
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { ensureAdminAccount, passwordCheckClient } = await import("@/lib/admin.server");
      const username = normalizeUsername(data.userId);
      if (username === normalizeUsername(ADMIN_USER_ID)) {
        const state = await ensureAdminAccount();
        if (state === "not_configured") return { ok: false as const, error: "not_configured" as const };
      }
      const { data: profile } = await supabaseAdmin.from("profiles").select("id").eq("username", username).maybeSingle();
      if (!profile) return denied;
      const { data: roles } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", profile.id);
      if (!(roles ?? []).some((r) => ADMIN_ROLES.includes(r.role))) return denied;
      const { data: found } = await supabaseAdmin.auth.admin.getUserById(profile.id);
      const email = found.user?.email;
      if (!email) return denied;
      const { data: signed } = await passwordCheckClient().auth.signInWithPassword({ email, password: data.password });
      if (!signed.session) return denied;
      return {
        ok: true as const,
        accessToken: signed.session.access_token,
        refreshToken: signed.session.refresh_token,
      };
    } catch (err) {
      console.error("[adminSignIn]", err instanceof Error ? err.message : err);
      return denied;
    }
  });

/**
 * Account recovery: replaces a member's forgotten password with a random temporary one.
 * The temporary password is returned once to the administrator and is never stored or logged.
 */
export const adminResetPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ userId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("is_admin", { _user_id: context.userId });
    if (!isAdmin) return { ok: false as const, error: "forbidden" as const };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", data.userId);
    if ((roles ?? []).some((r) => ADMIN_ROLES.includes(r.role))) return { ok: false as const, error: "protected" as const };

    const [{ data: found }, { data: profile }] = await Promise.all([
      supabaseAdmin.auth.admin.getUserById(data.userId),
      supabaseAdmin.from("profiles").select("username").eq("id", data.userId).maybeSingle(),
    ]);
    const email = found.user?.email;
    if (!email) return { ok: false as const, error: "not_found" as const };

    const tempPassword = generateTempPassword();
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: tempPassword });
    if (error) {
      console.error("[adminResetPassword]", error.message);
      return { ok: false as const, error: "failed" as const };
    }
    await supabaseAdmin.from("audit_logs").insert({
      user_id: context.userId,
      action: "user.password_reset",
      entity: "profiles",
      entity_id: data.userId,
    });
    const loginId = profile?.username || (isSyntheticEmail(email) ? email.split("@")[0] ?? email : email);
    return { ok: true as const, loginId, tempPassword };
  });
