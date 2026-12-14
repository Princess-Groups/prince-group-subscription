import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import { isSyntheticEmail, loginEmail, normalizeUsername } from "@/lib/member-registration";
import publicConnection from "@/lib/public-connection.json";
import { passwordResetDestination } from "@/lib/password-recovery";

const registerInput = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(72),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]{3,30}$/)
    .optional(),
});

const authOptions = { auth: { persistSession: false, autoRefreshToken: false } } as const;

async function adminClient() {
  if (!getServiceKey()) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function publicAuthClient() {
  const key = getPublishableKey();
  return createClient(getSupabaseUrl(), key, {
    ...authOptions,
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
}

/** Sign-in emails that may belong to what the member typed (a username or an email). Server-only. */
async function accountEmailsFor(identifier: string): Promise<string[]> {
  const value = identifier.trim();
  const isEmail = value.includes("@");
  const emails = new Set<string>([loginEmail(value)]);
  const admin = await adminClient();
  if (admin) {
    const query = admin.from("profiles").select("id").limit(3);
    const { data: rows, error } = isEmail
      ? await query.in("email", [value, value.toLowerCase()])
      : await query.eq("username", normalizeUsername(value));
    if (error) console.error("[accountEmailsFor]", error.message);
    for (const row of (rows ?? []) as { id: string }[]) {
      const { data: found } = await admin.auth.admin.getUserById(row.id);
      if (found.user?.email) emails.add(found.user.email.toLowerCase());
    }
  }
  return [...emails];
}

function env(name: string) {
  const v = process.env[name];
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function getSupabaseUrl() {
  return env("SUPABASE_URL") || env("VITE_SUPABASE_URL") || publicConnection.VITE_SUPABASE_URL;
}

function getServiceKey() {
  return env("SUPABASE_SERVICE_ROLE_KEY") || env("SUPABASE_SECRET_KEY") || env("SUPABASE_SERVICE_KEY");
}

function getPublishableKey() {
  return env("SUPABASE_PUBLISHABLE_KEY") || env("VITE_SUPABASE_PUBLISHABLE_KEY") || publicConnection.VITE_SUPABASE_PUBLISHABLE_KEY;
}

async function upsertProfile(userId: string, data: z.infer<typeof registerInput>, email: string) {
  const serviceKey = getServiceKey();
  if (!serviceKey) return null;
  const admin = await adminClient();
  if (!admin) return null;
  const profilePayload = {
    id: userId,
    name: data.fullName,
    email,
    phone: data.phone || null,
    phone_verified: false,
    ...(data.username ? { username: normalizeUsername(data.username) } : {}),
  };
  let { error } = await admin.from("profiles").upsert(profilePayload, { onConflict: "id" });
  if (error && /phone_verified|column/i.test(error.message)) {
    const { phone_verified: _ignored, ...fallback } = profilePayload;
    ({ error } = await admin.from("profiles").upsert(fallback, { onConflict: "id" }));
  }
  if (error) console.error("[registerUser] profile upsert failed", error.message);
  return error;
}

/** Simple registration: creates user, stores profile details, and allows immediate login. */
export const registerUser = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => registerInput.parse(data))
  .handler(async ({ data }) => {
    const email = data.email.toLowerCase();
    const serviceKey = getServiceKey();

    const usernameTaken = { ok: false as const, error: "username_taken" as const, detail: "This username is taken." };

    // Preferred path: admin create user (confirmed, no email-rate-limit signup).
    if (serviceKey) {
      try {
        const admin = await adminClient();
        if (!admin) throw new Error("Account registration is not available.");
        if (data.username) {
          const { data: holder } = await admin
            .from("profiles")
            .select("id")
            .eq("username", normalizeUsername(data.username))
            .maybeSingle();
          if (holder) return usernameTaken;
        }
        const { data: created, error } = await admin.auth.admin.createUser({
          email,
          password: data.password,
          email_confirm: true,
          user_metadata: {
            full_name: data.fullName,
            name: data.fullName,
            phone: data.phone || undefined,
          },
        });
        if (!error && created.user?.id) {
          const profileError = await upsertProfile(created.user.id, data, email);
          if (profileError?.code === "23505" && data.username) {
            // Lost a race for the username: remove the half-made account so the name stays unique.
            await admin.auth.admin.deleteUser(created.user.id);
            return usernameTaken;
          }
          return { ok: true as const, userId: created.user.id };
        }

        const msg = (error?.message || "").toLowerCase();
        if (msg.includes("already") || msg.includes("exists") || msg.includes("registered")) {
          return { ok: false as const, error: "already_registered" as const, detail: error?.message || "Already registered." };
        }
        // If admin path fails for env/key/network reasons, fall back below.
        console.error("[registerUser] admin.createUser failed", error?.message);
        if (error?.message && !/fetch failed|network|apikey|jwt|service_role|not authorized|invalid/i.test(error.message)) {
          return { ok: false as const, error: "create_failed" as const, detail: error.message };
        }
      } catch (err) {
        console.error("[registerUser] admin path error", err);
      }
    }

    // Fallback path: regular signUp through publishable key.
    try {
      const client = publicAuthClient();
      const { data: signed, error } = await client.auth.signUp({
        email,
        password: data.password,
        options: {
          data: {
            full_name: data.fullName,
            name: data.fullName,
            phone: data.phone || undefined,
          },
        },
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("already") || msg.includes("exists") || msg.includes("registered")) {
          return { ok: false as const, error: "already_registered" as const, detail: error.message };
        }
        if (msg.includes("rate limit")) {
          return { ok: false as const, error: "rate_limited" as const, detail: "Too many signup attempts. Please wait a minute and try again." };
        }
        return { ok: false as const, error: "create_failed" as const, detail: error.message };
      }

      const userId = signed.user?.id;
      if (userId) await upsertProfile(userId, data, email);
      return { ok: true as const, userId: userId || "", needsEmailConfirm: !signed.session };
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Unknown registration error";
      console.error("[registerUser]", detail);
      return { ok: false as const, error: "create_failed" as const, detail };
    }
  });

/**
 * Signs a member in with a username or an email. Used when the direct sign-in fails,
 * because a username maps to an account email only the server may look up.
 */
export const signInWithIdentifier = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ identifier: z.string().trim().min(3).max(255), password: z.string().min(1).max(72) }).parse(data),
  )
  .handler(async ({ data }) => {
    const client = publicAuthClient();
    for (const email of await accountEmailsFor(data.identifier)) {
      const { data: signed } = await client.auth.signInWithPassword({ email, password: data.password });
      if (signed.session) {
        return {
          ok: true as const,
          accessToken: signed.session.access_token,
          refreshToken: signed.session.refresh_token,
        };
      }
    }
    return { ok: false as const };
  });

/** Emails a password reset link. Always answers the same way so it never reveals who has an account. */
export const requestPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => z.object({ identifier: z.string().trim().min(3).max(255) }).parse(data))
  .handler(async ({ data }) => {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const redirectTo = passwordResetDestination(getRequestHeader("origin") || getRequestHeader("referer") || "");
    const client = publicAuthClient();
    for (const email of await accountEmailsFor(data.identifier)) {
      if (isSyntheticEmail(email)) continue;
      const { error } = await client.auth.resetPasswordForEmail(
        email,
        { redirectTo },
      );
      if (error) {
        console.error("[requestPasswordReset]", error.message);
        if (/rate limit|security purposes/i.test(error.message)) return { ok: false as const, error: "rate_limited" as const };
        return { ok: false as const, error: "send_failed" as const };
      }
    }
    return { ok: true as const };
  });
