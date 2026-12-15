/** Lead Unlocking goes live on 1 January 2027, 12:00 AM IST (Asia/Kolkata, UTC+5:30). */
export const LEAD_UNLOCK_AT_MS = Date.UTC(2026, 11, 31, 18, 30, 0);
export const LEAD_UNLOCK_LABEL = "January 1, 2027 at 12:00 AM";
export const FINAL_COUNTDOWN_SECONDS = 10;

export type CountdownParts = { days: number; hours: number; minutes: number; seconds: number; totalSeconds: number };

/** Whole seconds are rounded up so the display reaches 0 exactly at the unlock instant. */
export function countdownParts(remainingMs: number): CountdownParts {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3_600),
    minutes: Math.floor((totalSeconds % 3_600) / 60),
    seconds: totalSeconds % 60,
    totalSeconds,
  };
}

export function isLeadUnlockOpen(nowMs: number, unlockAtMs: number = LEAD_UNLOCK_AT_MS): boolean {
  return nowMs >= unlockAtMs;
}

/** The big 10…0 countdown shows only during the last ten seconds before launch. */
export function isFinalCountdown(remainingMs: number): boolean {
  return remainingMs > 0 && remainingMs <= FINAL_COUNTDOWN_SECONDS * 1000;
}
