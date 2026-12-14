import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { PublicPage } from "@/components/site/PublicPage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { passwordResetSchema } from "@/lib/password-recovery";

const title = "Reset Your Password | Prince Group";
const description = "Securely reset your Prince Group membership password using your email recovery link.";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title }, { name: "description", content: description },
    { property: "og:title", content: title }, { property: "og:description", content: description },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [state, setState] = useState<"checking" | "ready" | "invalid" | "done">("checking");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const recoveryToken = hash.get("type") === "recovery" ? hash.get("access_token") : null;
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (active && event === "PASSWORD_RECOVERY") setState("ready");
    });
    void supabase.auth.getSession().then(async ({ data: sessionData }) => {
      const { data, error } = await supabase.auth.getUser();
      if (!active) return;
      const matchesRecovery = recoveryToken && sessionData.session?.access_token === recoveryToken;
      setState((current) => current === "ready" ? current : matchesRecovery && data.user && !error ? "ready" : "invalid");
    }).catch(() => { if (active) setState("invalid"); });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  async function resetPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state !== "ready") return;
    const parsed = passwordResetSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check your passwords.");
      return;
    }
    setBusy(true);
    try {
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user) { setState("invalid"); return; }
      const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
      if (error) { toast.error(error.message); return; }
      await supabase.auth.signOut();
      setState("done");
      setPassword("");
      setConfirmPassword("");
    } catch {
      toast.error("Could not reset your password. Please try again.");
    } finally { setBusy(false); }
  }

  return <PublicPage>
    <div className="mx-auto min-h-[70vh] w-full max-w-md px-4 py-16">
      <h1 className="text-3xl font-bold text-primary">Reset your password</h1>
      {state === "checking" ? <p role="status" className="mt-6 text-foreground">Checking your reset link…</p> : null}
      {state === "invalid" ? <div className="mt-6 space-y-4">
        <p role="alert" className="text-foreground">This reset link is missing, expired or already used. Request a new link from Forgot password.</p>
        <Button asChild variant="hero"><Link to="/auth">Back to sign in</Link></Button>
      </div> : null}
      {state === "done" ? <div className="mt-6 space-y-4">
        <p role="status" className="text-foreground">Your password has been updated. Sign in with your new password.</p>
        <Button asChild variant="hero"><Link to="/auth">Sign In</Link></Button>
      </div> : null}
      {state === "ready" ? <form id="reset-password-form" autoComplete="on" onSubmit={resetPassword} className="mt-6 space-y-5">
        <div className="space-y-1.5"><Label htmlFor="new-password">New password</Label>
          <Input id="new-password" name="password" type="password" autoComplete="new-password" minLength={6} maxLength={72} required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="confirm-password">Confirm new password</Label>
          <Input id="confirm-password" name="confirm-password" type="password" autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></div>
        <Button type="submit" variant="hero" className="w-full" disabled={busy}>{busy ? "Updating…" : "Save new password"}</Button>
      </form> : null}
    </div>
  </PublicPage>;
}