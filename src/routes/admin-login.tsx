import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { recordActivity } from "@/lib/activity";
import { adminSignIn } from "@/lib/admin.functions";
import { adminLoginRedirect } from "@/lib/admin-host";

/** Where this copy of the site must send the administrator, when its own browser connection cannot hold the session. */
function workingAdminLogin() {
  const browserBackend = (supabase as unknown as { supabaseUrl?: string }).supabaseUrl;
  return adminLoginRedirect(browserBackend, window.location.origin);
}

const title = "Admin Login | Prince Group";
const description = "Secure sign-in for the authorised Prince Group administrator.";

export const Route = createFileRoute("/admin-login")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminLoginPage,
});

function AdminLoginPage() {
  const navigate = useNavigate();
  const signInFn = useServerFn(adminSignIn);
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const target = workingAdminLogin();
    if (target) window.location.replace(target);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (userId.trim().length < 3 || !password) {
      toast.error("Enter your User ID and password.");
      return;
    }
    setBusy(true);
    try {
      const result = await signInFn({ data: { userId: userId.trim(), password } });
      if (!result.ok) {
        toast.error("Incorrect User ID or password.");
        return;
      }
      const { error } = await supabase.auth.setSession({
        access_token: result.accessToken,
        refresh_token: result.refreshToken,
      });
      if (error) throw error;
      recordActivity(true);
      setPassword("");
      navigate({ to: "/admin", replace: true });
    } catch {
      const target = workingAdminLogin();
      if (target) {
        window.location.replace(target);
        return;
      }
      toast.error("Admin sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-olive px-4 py-12">
      <div className="w-full max-w-sm rounded-3xl border border-primary/10 bg-card p-8 shadow-soft">
        <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
          <ShieldCheck className="size-6" />
        </span>
        <h1 className="mt-5 text-2xl font-bold text-primary">Admin Login</h1>
        <p className="mt-1 text-sm text-foreground/80">Authorised administrator only.</p>
        <form onSubmit={submit} autoComplete="on" className="mt-6 space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="admin-user-id">User ID</Label>
            <Input
              id="admin-user-id"
              name="username"
              autoComplete="username"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={30}
              required
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin-password">Password</Label>
            <Input
              id="admin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              maxLength={72}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Button type="submit" variant="hero" className="w-full" disabled={busy}>
            {busy ? "Signing in…" : "Sign in to Admin Dashboard"}
          </Button>
        </form>
        <Link to="/" className="mt-6 block text-center text-sm font-medium text-primary underline-offset-4 hover:underline">
          Back to website
        </Link>
      </div>
    </main>
  );
}
