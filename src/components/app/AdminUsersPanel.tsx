import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { lastActiveLabel } from "@/lib/admin-account";
import { adminResetPassword } from "@/lib/admin.functions";
import { dateTimeIST, shortDate } from "@/lib/format";
import { isSyntheticEmail } from "@/lib/member-registration";

export type AdminUser = {
  id: string;
  name: string;
  username: string | null;
  email: string;
  phone: string | null;
  status: string;
  created_at: string;
  last_active_at: string | null;
  last_login_at: string | null;
  login_count: number;
  is_admin: boolean;
  sub_status: string | null;
  renewal_date: string | null;
  plan_active: boolean | null;
  plan_code: string | null;
  plan_name: string | null;
  quota: number | null;
  used: number | null;
  bonus: number | null;
};

type LoginRow = {
  id: string;
  created_at: string;
  user_agent: string | null;
  name: string | null;
  username: string | null;
  email: string | null;
};

const card = "mt-4 overflow-x-auto rounded-3xl border border-primary/10 bg-card p-2 shadow-soft sm:p-4";

function loginId(u: { username: string | null; email: string | null }) {
  if (u.username) return u.username;
  return u.email && !isSyntheticEmail(u.email) ? u.email : "—";
}

function device(agent: string | null) {
  if (!agent) return "—";
  const os = /Android/i.test(agent) ? "Android" : /iPhone|iPad/i.test(agent) ? "iPhone / iPad" : /Windows/i.test(agent) ? "Windows" : /Mac OS/i.test(agent) ? "Mac" : "Other";
  const browser = /Edg\//.test(agent) ? "Edge" : /Chrome\//.test(agent) ? "Chrome" : /Firefox\//.test(agent) ? "Firefox" : /Safari\//.test(agent) ? "Safari" : "Browser";
  return `${browser} on ${os}`;
}

export function useAdminUsers(offset: number, search: string) {
  return useQuery({
    queryKey: ["admin-users", offset, search],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_user_page", { _offset: offset, _q: search.trim() });
      if (error) throw error;
      return data as unknown as { users: AdminUser[]; total: number };
    },
  });
}

export function AdminUsersPanel() {
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const users = useAdminUsers(offset, search);
  const rows = users.data?.users ?? [];
  const current = rows.find((u) => u.id === selected) ?? null;

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Input
          aria-label="Search users"
          placeholder="Search by name, User ID, email or phone"
          className="max-w-sm"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setOffset(0); }}
        />
        <p className="text-sm text-foreground/80">{users.data?.total ?? 0} registered users</p>
      </div>
      <div className={card}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Registered</TableHead>
              <TableHead>Last login</TableHead>
              <TableHead>Last active</TableHead>
              <TableHead>Logins</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Leads used</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((u) => {
              const active = lastActiveLabel(u.last_active_at);
              return (
                <TableRow key={u.id} data-testid={`user-row-${loginId(u)}`}>
                  <TableCell>
                    <p className="font-medium text-primary">{u.name || "—"}</p>
                    <p className="text-xs text-foreground/80">
                      {loginId(u)}
                      {u.is_admin ? " · Admin" : ""}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs">{shortDate(u.created_at)}</TableCell>
                  <TableCell className="text-xs">{dateTimeIST(u.last_login_at)}</TableCell>
                  <TableCell>
                    <Badge variant={active === "Online" ? "default" : "outline"}>{active}</Badge>
                  </TableCell>
                  <TableCell>{u.login_count}</TableCell>
                  <TableCell>
                    {u.plan_name ? (
                      <>
                        <p>{u.plan_name}</p>
                        <p className="text-xs capitalize text-foreground/80">
                          {u.plan_active ? `Active until ${shortDate(u.renewal_date)}` : (u.sub_status ?? "").replaceAll("_", " ")}
                        </p>
                      </>
                    ) : (
                      "No plan"
                    )}
                  </TableCell>
                  <TableCell>
                    {u.quota != null ? `${u.used ?? 0} / ${u.quota}` : "—"}
                    {u.bonus ? <span className="text-xs text-foreground/80"> (+{u.bonus} extra)</span> : null}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" onClick={() => setSelected(u.id)}>
                      Manage
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {users.isError ? <p role="alert" className="p-4 text-sm text-destructive">Could not load users.</p> : null}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button variant="outline" disabled={offset === 0 || users.isFetching} onClick={() => setOffset(Math.max(0, offset - 50))}>Previous</Button>
        <span className="text-sm">Page {Math.floor(offset / 50) + 1}</span>
        <Button variant="outline" disabled={offset + 50 >= (users.data?.total ?? 0) || users.isFetching} onClick={() => setOffset(offset + 50)}>Next</Button>
      </div>
      <ManageUserDialog user={current} onClose={() => setSelected(null)} />
    </>
  );
}

function ManageUserDialog({ user, onClose }: { user: AdminUser | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const resetFn = useServerFn(adminResetPassword);
  const [extra, setExtra] = useState("");
  const [planCode, setPlanCode] = useState("");
  const [recovery, setRecovery] = useState<{ loginId: string; recoveryLink: string } | null>(null);

  const plans = useQuery({
    queryKey: ["admin-plan-options"],
    queryFn: async () => {
      const { data, error } = await supabase.from("plans").select("code,name").eq("active", true).order("sort_order");
      if (error) throw error;
      return data ?? [];
    },
  });

  function close() {
    reset.reset();
    setRecovery(null);
    setExtra("");
    setPlanCode("");
    onClose();
  }

  const refresh = () => queryClient.invalidateQueries();

  const setPlan = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("admin_set_user_plan", { _user_id: user!.id, _plan_code: planCode });
      if (error) throw error;
      const res = data as Record<string, unknown>;
      if (res["error"]) throw new Error("Could not change the plan.");
    },
    onSuccess: () => {
      toast.success("Plan updated.");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addLeads = useMutation({
    mutationFn: async () => {
      const amount = Number(extra);
      if (!Number.isInteger(amount) || amount < 1) throw new Error("Enter a whole number of leads to add.");
      const { data, error } = await supabase.rpc("admin_add_lead_credits", { _user_id: user!.id, _extra: amount });
      if (error) throw error;
      const res = data as Record<string, unknown>;
      if (res["error"] === "no_active_plan") throw new Error("This user has no active plan. Give them a plan first.");
      if (res["error"]) throw new Error("Could not increase the limit.");
    },
    onSuccess: () => {
      toast.success("Lead limit increased.");
      setExtra("");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reset = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      const res = await resetFn({ data: { userId: user!.id } });
      if (!res.ok) throw new Error(res.error === "protected" ? "Administrator accounts cannot be recovered here." : "Could not create the recovery link.");
      return res;
    },
    onSuccess: (res) => {
      setRecovery({ loginId: res.loginId, recoveryLink: res.recoveryLink });
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={!!user} onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        {user ? (
          <>
            <DialogHeader>
              <DialogTitle>{user.name || loginId(user)}</DialogTitle>
              <DialogDescription>
                User ID: {loginId(user)}
                {user.phone ? ` · ${user.phone}` : ""}
              </DialogDescription>
            </DialogHeader>

            <section className="space-y-3 rounded-2xl border border-primary/10 p-4">
              <h3 className="font-semibold text-primary">Plan</h3>
              <p className="text-sm text-foreground/80">
                Current: {user.plan_name ? `${user.plan_name}${user.plan_active ? ` (active until ${shortDate(user.renewal_date)})` : " (not active)"}` : "No plan"}
              </p>
              <div className="flex flex-wrap gap-2">
                <Select value={planCode} onValueChange={setPlanCode}>
                  <SelectTrigger aria-label="Choose plan" className="w-48">
                    <SelectValue placeholder="Choose plan" />
                  </SelectTrigger>
                  <SelectContent>
                    {(plans.data ?? []).map((p) => (
                      <SelectItem key={p.code} value={p.code}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="outline" disabled={!planCode || setPlan.isPending} onClick={() => setPlan.mutate()}>
                  Apply plan
                </Button>
              </div>
              <p className="text-xs text-foreground/80">
                {user.plan_active
                  ? "Changes the plan for the current month and its lead limit."
                  : "Starts this plan today for 30 days without an online payment."}
              </p>
            </section>

            <section className="space-y-3 rounded-2xl border border-primary/10 p-4">
              <h3 className="font-semibold text-primary">Lead limit</h3>
              <p className="text-sm text-foreground/80">
                {user.quota != null
                  ? `Used ${user.used ?? 0} of ${user.quota} this month${user.bonus ? `, including ${user.bonus} added manually` : ""}.`
                  : "No lead limit yet."}
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="extra-leads">Extra leads to add</Label>
                  <Input
                    id="extra-leads"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    className="w-40"
                    value={extra}
                    onChange={(e) => setExtra(e.target.value)}
                  />
                </div>
                <Button variant="outline" disabled={!extra || addLeads.isPending} onClick={() => addLeads.mutate()}>
                  Add leads
                </Button>
              </div>
            </section>

            {user.is_admin ? null : (
              <section className="space-y-3 rounded-2xl border border-primary/10 p-4">
                <h3 className="font-semibold text-primary">Account recovery</h3>
                {recovery ? (
                  <div role="status" className="space-y-2 rounded-xl bg-primary/5 p-3 text-sm">
                    <p>
                      User ID: <span className="font-mono font-semibold">{recovery.loginId}</span>
                    </p>
                    <p className="flex flex-wrap items-center gap-2">
                      One-time recovery link:
                      <Input aria-label="One-time recovery link" type="password" autoComplete="off" readOnly value={recovery.recoveryLink} />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          navigator.clipboard.writeText(recovery.recoveryLink).then(
                            () => toast.success("Copied."),
                            () => toast.error("Could not copy. Please select and copy it."),
                          )
                        }
                      >
                        <Copy className="size-4" /> Copy
                      </Button>
                    </p>
                    <p className="text-xs text-foreground/80">
                      Share this link privately with the user. It expires, works only once, and lets them choose their own new password. No passwords are visible here.
                    </p>
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-foreground/80">
                      Creates a one-time recovery link for you to share privately. The user chooses a new password on the secure reset page.
                    </p>
                    <Button variant="outline" disabled={reset.isPending} onClick={() => reset.mutate()}>
                      {reset.isPending ? "Creating…" : "Create recovery link"}
                    </Button>
                  </>
                )}
              </section>
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function AdminLoginHistory() {
  const history = useQuery({
    queryKey: ["admin-login-history"],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_login_history", { _limit: 300 });
      if (error) throw error;
      return (data ?? []) as unknown as LoginRow[];
    },
  });
  return (
    <div className={card}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date and time (IST)</TableHead>
            <TableHead>User</TableHead>
            <TableHead>User ID</TableHead>
            <TableHead>Device</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(history.data ?? []).map((row) => (
            <TableRow key={row.id}>
              <TableCell className="text-xs">{dateTimeIST(row.created_at)}</TableCell>
              <TableCell>{row.name || "—"}</TableCell>
              <TableCell className="text-xs">{loginId(row)}</TableCell>
              <TableCell className="text-xs">{device(row.user_agent)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {history.data?.length === 0 ? (
        <p className="p-4 text-sm text-foreground/80">No logins recorded yet. Logins are recorded from today onwards.</p>
      ) : null}
    </div>
  );
}
