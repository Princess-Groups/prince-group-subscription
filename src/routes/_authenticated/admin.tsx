import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";

import { AdminDailyAccess } from "@/components/app/AdminDailyAccess";
import { AdminLoginHistory, AdminUsersPanel } from "@/components/app/AdminUsersPanel";
import { AppShell } from "@/components/app/AppShell";
import { LoanImportPanel } from "@/components/app/LoanImportPanel";
import { AdminManagedNote } from "@/components/site/PublicPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRoles, useSession } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { inr, shortDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin Control Centre | PRINCE" },
      { name: "description", content: "Platform analytics, subscription approvals, account status and audit logs." },
      { property: "og:title", content: "Admin Control Centre | PRINCE" },
      { property: "og:description", content: "Platform analytics, approvals and audit logs." },
      { name: "robots", content: "noindex" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminPage,
});

type Stats = Record<string, number>;

function AdminPage() {
  const queryClient = useQueryClient();
  const { user } = useSession();
  const { data: roles, isLoading: rolesLoading } = useRoles(user?.id);
  const isAdmin = (roles ?? []).some((r) => r === "admin" || r === "super_admin");

  const stats = useQuery({
    queryKey: ["admin-stats"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_stats");
      if (error) throw error;
      return data as unknown as Stats;
    },
  });

  const subs = useQuery({
    queryKey: ["admin-subs"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscriptions")
        .select("id,status,created_at,user_id,plans(name)")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as {
        id: string;
        status: string;
        created_at: string;
        user_id: string;
        plans: { name: string } | null;
      }[];
    },
  });

  const logs = useQuery({
    queryKey: ["admin-logs"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("id,action,entity,created_at")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as {
        id: string;
        action: string;
        entity: string | null;
        created_at: string;
      }[];
    },
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { data, error } = await supabase.rpc("admin_set_subscription_status", {
        _sub_id: id,
        _status: status as never,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Subscription status updated.");
      queryClient.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (rolesLoading) {
    return (
      <AppShell title="Admin Control Centre">
        <Skeleton className="h-64 rounded-3xl" />
      </AppShell>
    );
  }

  if (!isAdmin) {
    return (
      <AppShell title="Admin Control Centre" subtitle="Restricted area">
        <div className="rounded-3xl border border-primary/10 bg-card p-10 text-center shadow-soft">
          <h2 className="text-xl font-bold text-primary">Administrator access required</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-foreground/80">
            This area is only for the authorised administrator.
          </p>
          <Button asChild variant="hero" className="mt-6">
            <Link to="/admin-login">Go to Admin Login</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  const s = stats.data ?? {};

  return (
    <AppShell title="Admin Dashboard" subtitle="Users, activity, plans, limits and audit trail">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total members", value: String(s["total_users"] ?? 0) },
          { label: "Active subscriptions", value: String(s["active_subscribers"] ?? 0) },
          { label: "Leads in system", value: String(s["total_leads"] ?? 0) },
          { label: "Verified revenue", value: inr(Number(s["revenue"] ?? 0)) },
        ].map((c) => (
          <div key={c.label} className="rounded-3xl border border-primary/10 bg-card p-6 shadow-soft">
            <p className="text-xs font-semibold uppercase tracking-widest text-foreground/80">
              {c.label}
            </p>
            <p className="mt-2 font-display text-2xl font-bold text-primary">{c.value}</p>
          </div>
        ))}
      </div>

      <AdminDailyAccess />
      <Tabs defaultValue="users" className="mt-8">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="users">Users &amp; plans</TabsTrigger>
          <TabsTrigger value="logins">Login history</TabsTrigger>
          <TabsTrigger value="subs">Subscriptions</TabsTrigger>
          <TabsTrigger value="logs">Audit log</TabsTrigger>
          <TabsTrigger value="loan-leads">Loan leads</TabsTrigger>
        </TabsList>

        <TabsContent value="users"><AdminUsersPanel /></TabsContent>
        <TabsContent value="logins"><AdminLoginHistory /></TabsContent>

        <TabsContent value="subs">
          <div className="mt-4 overflow-x-auto rounded-3xl border border-primary/10 bg-card p-2 shadow-soft sm:p-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Created</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(subs.data ?? []).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-xs text-foreground/80">
                      {shortDate(row.created_at)}
                    </TableCell>
                    <TableCell>{row.plans?.name ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={row.status === "active" ? "default" : "outline"} className="capitalize">
                        {row.status.replaceAll("_", " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="space-x-2 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setStatus.mutate({ id: row.id, status: "active" })}
                      >
                        Activate
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setStatus.mutate({ id: row.id, status: "cancelled" })}
                      >
                        Cancel
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <AdminManagedNote>
            Manual activation is for verified offline payments only; gateway payments activate
            through webhook verification.
          </AdminManagedNote>
        </TabsContent>

        <TabsContent value="loan-leads"><LoanImportPanel /></TabsContent>
        <TabsContent value="logs">
          <div className="mt-4 overflow-x-auto rounded-3xl border border-primary/10 bg-card p-2 shadow-soft sm:p-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Entity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(logs.data ?? []).map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="text-xs text-foreground/80">
                      {shortDate(l.created_at)}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{l.action}</TableCell>
                    <TableCell>{l.entity ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
