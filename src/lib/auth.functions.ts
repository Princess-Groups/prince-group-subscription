import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import publicConnection from "@/lib/public-connection.json";

const registerInput = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(72),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
});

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
  if (!serviceKey) return;
  const admin = createClient(getSupabaseUrl(), serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const profilePayload = {
    id: userId,
    name: data.fullName,
    email,
    phone: data.phone || null,
    phone_verified: Boolean(data.phone?.trim()),
  };
  let { error } = await admin.from("profiles").upsert(profilePayload, { onConflict: "id" });
  if (error && /phone_verified|column/i.test(error.message)) {
    const { phone_verified: _ignored, ...fallback } = profilePayload;
    ({ error } = await admin.from("profiles").upsert(fallback, { onConflict: "id" }));
  }
  if (error) console.error("[registerUser] profile upsert failed", error.message);
}

/** Simple registration: creates user, stores profile details, and allows immediate login. */
export const registerUser = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => registerInput.parse(data))
  .handler(async ({ data }) => {
    const email = data.email.toLowerCase();
    const url = getSupabaseUrl();
    const serviceKey = getServiceKey();
    const publishableKey = getPublishableKey();

    // Preferred path: admin create user (confirmed, no email-rate-limit signup).
    if (serviceKey) {
      try {
        const admin = createClient(url, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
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
          await upsertProfile(created.user.id, data, email);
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
      const client = createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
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
