/** The single authorised administrator's sign-in ID. The password lives only in the server's secrets. */
export const ADMIN_USER_ID = "JEBAPRINCE";

export const ONLINE_WINDOW_MS = 5 * 60 * 1000;

/** "Online" within five minutes of the last recorded activity, otherwise how long ago. */
export function lastActiveLabel(lastActive: string | null | undefined, now: Date = new Date()): string {
  if (!lastActive) return "Never";
  const diff = now.getTime() - new Date(lastActive).getTime();
  if (diff < ONLINE_WINDOW_MS) return "Online";
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
