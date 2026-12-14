import { z } from "zod";

export const passwordResetSchema = z.object({
  password: z.string().min(6, "Password must be at least 6 characters.").max(72),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match.",
  path: ["confirmPassword"],
});

export function passwordResetDestination(source: string): string {
  const fallback = "https://prince-group-subscription.lovable.app/reset-password";
  try {
    const url = new URL(source);
    const trusted = url.hostname === "prince-group-subscription.lovable.app" ||
      /^id-preview[^.]*--92032d2e-ff07-40e9-82dd-e2202315f52f\.lovable\.app$/.test(url.hostname) ||
      /^project--92032d2e-ff07-40e9-82dd-e2202315f52f(?:-dev)?\.lovable\.app$/.test(url.hostname);
    return url.protocol === "https:" && trusted ? `${url.origin}/reset-password` : fallback;
  } catch {
    return fallback;
  }
}