import { createClient } from "@supabase/supabase-js";

import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";

import { ADMIN_USER_ID } from "@/lib/admin-account";
import { loginEmail, normalizeUsername } from "@/lib/member-registration";
import publicConnection from "@/lib/public-connection.json";

function env(name: string) {
  const v = process.env[name];
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

/** A sign-in-only client: used to check a password, never to read data. */
export function passwordCheckClient(connection: "host" | "checked-in" = "host") {
  const hostUrl = connection === "host" ? env("SUPABASE_URL") || env("VITE_SUPABASE_URL") : undefined;
  const hostKey = connection === "host" ? env("SUPABASE_PUBLISHABLE_KEY") || env("VITE_SUPABASE_PUBLISHABLE_KEY") : undefined;
  // Never pair one project's address with another project's key.
  const url = hostUrl && hostKey ? hostUrl : publicConnection.VITE_SUPABASE_URL;
  const key = hostUrl && hostKey ? hostKey : publicConnection.VITE_SUPABASE_PUBLISHABLE_KEY;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/**
 * Creates the administrator account once, from the ADMIN_PASSWORD secret.
 * Does nothing when the account already exists or the secret is not set.
 */
export async function ensureAdminAccount(): Promise<"exists" | "created" | "not_configured" | "failed"> {
  const username = normalizeUsername(ADMIN_USER_ID);
  const { data: holder } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (holder) {
    const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", holder.id);
    return (roles ?? []).some((r) => r.role === "super_admin" || r.role === "admin") ? "exists" : "failed";
  }
  const password = env("ADMIN_PASSWORD");
  if (!password) return "not_configured";
  const email = loginEmail(username);
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name: "Administrator", full_name: "Administrator" },
  });
  const userId = created.user?.id;
  if (error || !userId) {
    console.error("[ensureAdminAccount] create failed", error?.message);
    return "failed";
  }
  const role = await admin.from("user_roles").insert({ user_id: userId, role: "super_admin" });
  const profile = await admin.from("profiles").upsert({ id: userId, name: "Administrator", email, username }, { onConflict: "id" });
  if (profile.error || role.error) {
    console.error("[ensureAdminAccount] setup failed", profile.error?.message ?? role.error?.message);
    await admin.auth.admin.deleteUser(userId);
    return "failed";
  }
  return "created";
}

/**
 * Admin sign-in for a host that has no private keys for the project (for example a
 * second deployment): checks the password with the public sign-in endpoint, then asks
 * the database, as that signed-in user, whether the account is an administrator.
 */
export async function adminSignInWithoutPrivateKeys(password: string) {
  const email = loginEmail(normalizeUsername(ADMIN_USER_ID));
  for (const connection of ["host", "checked-in"] as const) {
    const client = passwordCheckClient(connection);
    const { data: signed } = await client.auth.signInWithPassword({ email, password });
    if (!signed.session || !signed.user) continue;
    const { data: isAdmin } = await client.rpc("is_admin", { _user_id: signed.user.id });
    if (isAdmin !== true) {
      await client.auth.signOut();
      return null;
    }
    return { accessToken: signed.session.access_token, refreshToken: signed.session.refresh_token };
  }
  return null;
}
