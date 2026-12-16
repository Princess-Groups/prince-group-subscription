import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";

export function AdminDailyAccess() {
  const queryClient = useQueryClient();
  const setting = useQuery({
    queryKey: ["admin-daily-claim"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_daily_claim_setting");
      if (error) throw error;
      return data;
    },
  });
  const toggle = useMutation({
    mutationFn: async (enabled: boolean) => {
      const { data, error } = await supabase.rpc("admin_set_daily_claim", { _enabled: enabled });
      if (error) throw error;
      if (!(data as Record<string, unknown>)["ok"]) throw new Error("Could not change daily access.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-daily-claim"] });
      queryClient.invalidateQueries({ queryKey: ["admin-logs"] });
      toast.success("Daily lead access updated.");
    },
    onError: () => toast.error("Could not change daily access. Please try again."),
  });
  return <section className="mt-6 rounded-3xl border border-primary/10 bg-card p-6 shadow-soft">
    <div className="flex items-center justify-between gap-4">
      <div>
        <Label htmlFor="daily-claim-toggle" className="text-base font-semibold text-primary">11:00 AM access control</Label>
        <p className="mt-1 text-sm text-foreground/80">ON: members can claim leads from 11:00 AM IST each day. OFF: no daily time restriction.</p>
      </div>
      <Switch id="daily-claim-toggle" checked={setting.data ?? false} disabled={setting.isLoading || setting.isError || toggle.isPending} onCheckedChange={(enabled) => toggle.mutate(enabled)} />
    </div>
    <p className="mt-3 text-xs text-foreground/80">The New Year launch lock, paid-plan access and lead limits still apply. Administrators retain access.</p>
    {setting.isError ? <p role="alert" className="mt-2 text-sm text-destructive">Could not load access control.</p> : null}
  </section>;
}
