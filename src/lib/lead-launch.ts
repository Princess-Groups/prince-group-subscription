/**
 * Display helpers for the lead-unlock launch countdown. The launch instant itself
 * comes from the backend and only for paid members, so it is never bundled here.
 */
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

export function isLeadUnlockOpen(nowMs: number, unlockAtMs: number): boolean {
  return nowMs >= unlockAtMs;
}

/** The big 10…0 countdown shows only during the last ten seconds before launch. */
export function isFinalCountdown(remainingMs: number): boolean {
  return remainingMs > 0 && remainingMs <= FINAL_COUNTDOWN_SECONDS * 1000;
}

/** Launch instant written in Indian Standard Time, e.g. "January 1, 2027 at 12:00 AM IST". */
export function unlockLabelIST(unlockAtMs: number): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(unlockAtMs);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("month")} ${get("day")}, ${get("year")} at ${get("hour")}:${get("minute")} ${get("dayPeriod").toUpperCase()} IST`;
}
