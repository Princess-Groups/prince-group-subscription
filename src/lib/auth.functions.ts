import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

const registerInput = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(72),
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
});

/** Simple server-side registration: creates a confirmed auth user, profile is stored by DB trigger. */
export const registerUser = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => registerInput.parse(data))
  .handler(async ({ data }) => {
    const email = data.email.toLowerCase();
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: data.password,
      email_confirm: true,
      user_metadata: {
        full_name: data.fullName,
        name: data.fullName,
        phone: data.phone || undefined,
      },
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("already") || msg.includes("exists") || msg.includes("registered")) {
        return { ok: false as const, error: "already_registered" as const };
      }
      throw new Error(error.message);
    }

    const userId = created.user?.id;
    if (!userId) throw new Error("Registration failed. Please try again.");

    // Ensure profile row exists with registration details.
    await supabaseAdmin.from("profiles").upsert(
      {
        id: userId,
        name: data.fullName,
        email,
        phone: data.phone || null,
      },
      { onConflict: "id" },
    );

    return { ok: true as const, userId };
  });
