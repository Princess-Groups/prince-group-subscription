import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ADMIN_USER_ID } from "@/lib/admin-account";
import { passwordResetDestination } from "@/lib/password-recovery";
import { isSyntheticEmail, normalizeUsername } from "@/lib/member-registration";

const ADMIN_ROLES = ["admin", "super_admin"];

/** Admin Login: returns a session only for an account that holds an administrator role. */
export const adminSignIn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ userId: z.string().trim().min(3).max(30), password: z.string().min(1).max(72) }).parse(data),
  )
  .handler(async ({ data }) => {
    const denied = { ok: false as const, error: "denied" as const };
    if (normalizeUsername(data.userId) !== normalizeUsername(ADMIN_USER_ID)) return denied;
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    const { adminSignInWithoutPrivateKeys } = await import("@/lib/admin.server");
    // Used when this host cannot reach the administrator record with private keys.
    const fallback = async () => {
      try {
        const session = await adminSignInWithoutPrivateKeys(data.password);
        return session ? { ok: true as const, ...session } : denied;
      } catch (err) {
        console.error("[adminSignIn] fallback", err instanceof Error ? err.message : err);
        return denied;
      }
    };
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { ensureAdminAccount, passwordCheckClient } = await import("@/lib/admin.server");
      const username = normalizeUsername(data.userId);
      const state = await ensureAdminAccount();
      if (state === "not_configured") return fallback();
      const { data: profile } = await supabaseAdmin.from("profiles").select("id").eq("username", username).maybeSingle();
      if (!profile) return fallback();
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
      return fallback();
    }
  });

/**
 * Account recovery: generates a single-use link to the existing recovery page.
 * No existing or temporary password is ever returned, stored or logged.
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

    const { getRequestHeader, setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "no-store");
    const redirectTo = passwordResetDestination(getRequestHeader("origin") || "");
    const { data: recovery, error } = await supabaseAdmin.auth.admin.generateLink({
      type: "recovery", email, options: { redirectTo },
    });
    if (error || !recovery.properties?.action_link) {
      return { ok: false as const, error: "failed" as const };
    }
    const { error: auditError } = await supabaseAdmin.from("audit_logs").insert({
      user_id: context.userId,
      action: "user.recovery_link_created",
      entity: "profiles",
      entity_id: data.userId,
    });
    if (auditError) return { ok: false as const, error: "failed" as const };
    const loginId = profile?.username || (isSyntheticEmail(email) ? email.split("@")[0] ?? email : email);
    return { ok: true as const, loginId, recoveryLink: recovery.properties.action_link };
  });
