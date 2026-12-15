import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { PublicPage } from "@/components/site/PublicPage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { recordActivity } from "@/lib/activity";
import { registerUser, requestPasswordReset, signInWithIdentifier } from "@/lib/auth.functions";
import { loginEmail } from "@/lib/member-registration";
import { AUTH_RETURN_KEY, authDestination } from "@/lib/subscription-flow";

const title = "Sign In or Create Your Membership | PRINCE";
const description =
  "Secure sign-in for customers and bank executives. Create an account to subscribe, claim leads and access member pricing.";
const authSearchSchema = z.object({ redirect: z.string().optional() });

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => authSearchSchema.parse(search),
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const { user, loading } = useSession();
  const registerFn = useServerFn(registerUser);
  const identifierSignInFn = useServerFn(signInWithIdentifier);
  const resetFn = useServerFn(requestPasswordReset);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [resetSent, setResetSent] = useState(false);

  const goToDestination = useCallback(() => {
    const requested = redirect || window.sessionStorage.getItem(AUTH_RETURN_KEY);
    window.sessionStorage.removeItem(AUTH_RETURN_KEY);
    void navigate({ ...authDestination(requested), replace: true });
  }, [redirect, navigate]);

  useEffect(() => {
    if (redirect) window.sessionStorage.setItem(AUTH_RETURN_KEY, redirect);
    if (!loading && user) goToDestination();
  }, [redirect, loading, user, goToDestination]);

  const signInSchema = z.object({
    email: z.string().trim().min(3, "Please enter your email or username.").max(255),
    password: z.string().min(6, { message: "Password must be at least 6 characters." }).max(72),
  });

  const signUpSchema = signInSchema.extend({
    email: z.string().trim().email("Please enter a valid email address.").max(255),
    username: z.string().trim().regex(/^[a-zA-Z0-9._-]{3,30}$/, "Username: 3–30 letters, numbers, dot, dash or underscore."),
    fullName: z
      .string()
      .trim()
      .min(2, { message: "Please enter your full name." })
      .max(100),
    phone: z
      .string()
      .trim()
      .regex(/^[0-9+\-\s]{10,15}$/, { message: "Please enter a valid mobile number." }),
  });

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    const parsed = signInSchema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check your details.");
      return;
    }
    setBusy(true);
    try {
      const { data } = await supabase.auth.signInWithPassword({
        email: loginEmail(parsed.data.email),
        password: parsed.data.password,
      });
      if (!data.session) {
        const result = await identifierSignInFn({ data: { identifier: parsed.data.email, password: parsed.data.password } });
        if (!result.ok) {
          toast.error("Incorrect email, username or password. Please try again or reset your password.");
          return;
        }
        const { error } = await supabase.auth.setSession({ access_token: result.accessToken, refresh_token: result.refreshToken });
        if (error) throw error;
      }
      recordActivity(true);
      toast.success("Signed in successfully.");
      goToDestination();
    } catch {
      toast.error("Sign in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signUp(e: React.FormEvent) {
    e.preventDefault();
    const parsed = signUpSchema.safeParse({
      email: email.trim(),
      password,
      fullName: fullName.trim(),
      phone: phone.trim(),
      username: username.trim(),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check your details.");
      return;
    }
    setBusy(true);
    try {
      const result = await registerFn({
        data: {
          email: parsed.data.email,
          password: parsed.data.password,
          fullName: parsed.data.fullName,
          phone: parsed.data.phone,
          username: parsed.data.username,
        },
      });

      if (!result.ok) {
        if (result.error === "already_registered") {
          toast.error("This email already has an account. Please sign in instead.");
          return;
        }
        toast.error(result.detail || "We could not create your account. Please try again.");
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (error || !data.session) {
        if (result.needsEmailConfirm) {
          toast.success("Account created. Please confirm your email, then sign in.");
        } else {
          toast.success("Account created. Please sign in.");
        }
        setTab("signin");
        return;
      }

      recordActivity(true);
      toast.success("Account created. Welcome to PRINCE.");
      goToDestination();
    } catch {
      toast.error("We could not create your account. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function forgotPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (email.trim().length < 3) {
      toast.error("Please enter your registered email or username.");
      return;
    }
    setBusy(true);
    try {
      const result = await resetFn({ data: { identifier: email.trim() } });
      if (!result.ok) {
        toast.error(result.error === "rate_limited" ? "Please wait before requesting another reset link." : "Could not send the reset email. Please use a valid registered email address and try again.");
        return;
      }
      setResetSent(true);
    } catch {
      toast.error("Could not request a reset link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PublicPage>
      <div className="grid min-h-[80vh] lg:grid-cols-2">
        <div className="relative hidden overflow-hidden bg-gradient-olive p-12 text-primary-foreground lg:block">
          <div className="pointer-events-none absolute -left-20 bottom-0 size-96 rounded-full bg-accent/20 blur-3xl" />
          <div className="relative flex h-full flex-col justify-center">
            <h2 className="max-w-md text-4xl font-bold leading-tight">
              Premium access to discounts, leads and business data.
            </h2>
            <ul className="mt-8 space-y-3 text-sm text-primary-foreground/95">
              <li>• Member pricing of 10% to 50% on eligible services</li>
              <li>• Lead allocation with permanent duplicate prevention</li>
              <li>• Live premium slot availability</li>
              <li>• Payments confirmed only after gateway verification</li>
            </ul>
          </div>
        </div>

        <div className="flex items-center justify-center px-4 py-16 sm:px-8">
          <div className="w-full max-w-md">
            <h1 className="text-3xl font-bold text-primary">Welcome to PRINCE</h1>
            <p className="mt-2 text-sm text-foreground/80">
              Sign in to manage your subscription, leads and business access.
            </p>

            <div className="mt-8 grid w-full grid-cols-2 rounded-lg bg-muted p-1 text-foreground/80">
              <Button variant="ghost"
                type="button"
                onClick={() => setTab("signin")}
                className={`inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium ring-offset-background cursor-pointer transition-all hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  tab === "signin" ? "bg-background text-foreground shadow" : "text-foreground/80"
                }`}
              >
                Sign In
              </Button>
              <Button variant="ghost"
                type="button"
                onClick={() => setTab("signup")}
                className={`inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium ring-offset-background cursor-pointer transition-all hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  tab === "signup" ? "bg-background text-foreground shadow" : "text-foreground/80"
                }`}
              >
                Create Account
              </Button>
            </div>

            {tab === "signin" ? (
              <form id="sign-in-form" autoComplete="on" onSubmit={signIn} className="mt-6 space-y-4">
                <Field id="email" name="username" autoComplete="username" label="Email or username" value={email} onChange={setEmail} />
                <Field id="password" name="password" autoComplete="current-password" label="Password" type="password" value={password} onChange={setPassword} />
                <Button type="submit" variant="hero" className="w-full" disabled={busy}>
                  {busy ? "Signing in…" : "Sign In"}
                </Button>
                <Button type="button" variant="outline" onClick={() => { setTab("forgot"); setResetSent(false); }} disabled={busy}>
                  Forgot password?
                </Button>
              </form>
            ) : tab === "forgot" ? (
              <form autoComplete="on" onSubmit={forgotPassword} className="mt-6 space-y-4">
                <h2 className="text-xl font-semibold text-primary">Forgot password</h2>
                {resetSent ? (
                  <p role="status" className="text-sm text-foreground">If an account has a registered email, a reset link has been requested. Check your inbox and spam folder. Accounts without an email cannot receive reset links.</p>
                ) : (
                  <>
                    <Field id="reset-email" name="username" autoComplete="username" label="Registered email or username" value={email} onChange={setEmail} />
                    <Button type="submit" variant="hero" className="w-full" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</Button>
                  </>
                )}
                <Button type="button" variant="outline" onClick={() => setTab("signin")}>Back to sign in</Button>
              </form>
            ) : (
              <form id="create-account-form" autoComplete="on" onSubmit={signUp} className="mt-6 space-y-4">
                <Field id="name" name="name" autoComplete="name" label="Full name" value={fullName} onChange={setFullName} />
                <Field id="phone" name="tel" autoComplete="tel" type="tel" label="Phone" value={phone} onChange={setPhone} />
                <Field id="signup-username" name="username" autoComplete="username" label="Username" value={username} onChange={setUsername} />
                <Field id="email2" name="email" autoComplete="email" label="Email" type="email" value={email} onChange={setEmail} />
                <Field id="password2" name="password" autoComplete="new-password" label="Password" type="password" value={password} onChange={setPassword} />
                <Button type="submit" variant="hero" className="w-full" disabled={busy}>
                  Create Account
                </Button>
              </form>
            )}

            <p className="mt-6 text-xs text-foreground/80">
              Bank executives must be approved by an administrator before portal access is granted.
            </p>
          </div>
        </div>
      </div>
    </PublicPage>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  name,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  name: string;
  autoComplete: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={name} autoComplete={autoComplete} autoCapitalize={type === "text" || type === "email" ? "none" : undefined} spellCheck={false} type={type} value={value} required onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
