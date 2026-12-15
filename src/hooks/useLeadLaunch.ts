import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { countdownParts, isFinalCountdown, unlockLabelIST } from "@/lib/lead-launch";

type LaunchStatus = { unlocked: boolean; eligible: boolean; unlockAtMs: number | null; offsetMs: number };

/**
 * Lead-unlock launch state. The backend shares the launch time only with paid
 * members, and the countdown runs on the server's clock so a changed device
 * clock cannot move it. The lock itself is enforced in the database.
 */
export function useLeadLaunch() {
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: ["lead-launch-status"],
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async (): Promise<LaunchStatus> => {
      const { data, error } = await supabase.rpc("lead_launch_status");
      if (error) throw error;
      const row = (data ?? {}) as Record<string, unknown>;
      const unlockAtMs = Date.parse(String(row["unlock_at"] ?? ""));
      const serverNowMs = Date.parse(String(row["server_now"] ?? ""));
      return {
        unlocked: row["unlocked"] === true,
        eligible: row["eligible"] === true,
        unlockAtMs: Number.isFinite(unlockAtMs) ? unlockAtMs : null,
        offsetMs: Number.isFinite(serverNowMs) ? serverNowMs - Date.now() : 0,
      };
    },
  });

  const [nowMs, setNowMs] = useState<number | null>(null);
  const offsetMs = status.data?.offsetMs ?? 0;
  const unlockAtMs = status.data?.unlockAtMs ?? null;

  useEffect(() => {
    if (unlockAtMs === null) return;
    const tick = () => setNowMs(Date.now() + offsetMs);
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [unlockAtMs, offsetMs]);

  const remainingMs = unlockAtMs === null || nowMs === null ? null : unlockAtMs - nowMs;
  // Until the server answers, treat leads as locked: the database decides either way.
  const unlocked = remainingMs !== null ? remainingMs <= 0 : status.data?.unlocked === true;
  const wasLocked = useRef(false);
  const [justUnlocked, setJustUnlocked] = useState(false);

  useEffect(() => {
    if (!status.isSuccess) return;
    if (!unlocked) {
      wasLocked.current = true;
      return;
    }
    if (wasLocked.current) {
      wasLocked.current = false;
      setJustUnlocked(true);
      void queryClient.invalidateQueries();
    }
  }, [unlocked, status.isSuccess, queryClient]);

  return {
    loading: !status.isSuccess || (unlockAtMs !== null && remainingMs === null),
    /** True for paid members and admins: only they may see the countdown. */
    eligible: status.data?.eligible === true,
    unlocked,
    justUnlocked,
    parts: countdownParts(remainingMs ?? 0),
    finalCountdown: remainingMs !== null && isFinalCountdown(remainingMs),
    unlockLabel: unlockAtMs === null ? null : unlockLabelIST(unlockAtMs),
  };
}
