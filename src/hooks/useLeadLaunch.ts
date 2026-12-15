import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { countdownParts, isFinalCountdown, LEAD_UNLOCK_AT_MS } from "@/lib/lead-launch";

type LaunchStatus = { unlockAtMs: number; offsetMs: number };

/**
 * Countdown to the lead-unlock launch, measured against the server's clock so a
 * changed device clock cannot move it. The lock itself is enforced in the database.
 */
export function useLeadLaunch() {
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: ["lead-launch-status"],
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async (): Promise<LaunchStatus> => {
      const { data, error } = await supabase.rpc("lead_launch_status");
      if (error) throw error;
      const row = (data ?? {}) as Record<string, unknown>;
      const unlockAtMs = Date.parse(String(row["unlock_at"] ?? ""));
      const serverNowMs = Date.parse(String(row["server_now"] ?? ""));
      return {
        unlockAtMs: Number.isFinite(unlockAtMs) ? unlockAtMs : LEAD_UNLOCK_AT_MS,
        offsetMs: Number.isFinite(serverNowMs) ? serverNowMs - Date.now() : 0,
      };
    },
  });

  const [nowMs, setNowMs] = useState<number | null>(null);
  const offsetMs = status.data?.offsetMs ?? 0;
  const unlockAtMs = status.data?.unlockAtMs ?? LEAD_UNLOCK_AT_MS;
  const ready = status.isSuccess;

  useEffect(() => {
    if (!ready) return;
    const tick = () => setNowMs(Date.now() + offsetMs);
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [ready, offsetMs]);

  const remainingMs = nowMs === null ? null : unlockAtMs - nowMs;
  // Until the server answers, treat leads as locked: the database decides either way.
  const unlocked = remainingMs !== null && remainingMs <= 0;
  const wasLocked = useRef(false);
  const [justUnlocked, setJustUnlocked] = useState(false);

  useEffect(() => {
    if (remainingMs === null) return;
    if (!unlocked) {
      wasLocked.current = true;
      return;
    }
    if (wasLocked.current) {
      wasLocked.current = false;
      setJustUnlocked(true);
      void queryClient.invalidateQueries();
    }
  }, [unlocked, remainingMs, queryClient]);

  return {
    loading: remainingMs === null,
    unlocked,
    justUnlocked,
    parts: countdownParts(remainingMs ?? 0),
    finalCountdown: remainingMs !== null && isFinalCountdown(remainingMs),
  };
}
