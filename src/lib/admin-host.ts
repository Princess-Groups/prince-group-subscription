import publicConnection from "@/lib/public-connection.json";

/** The one site whose browser connection matches the backend that holds the administrator account. */
export const ADMIN_LOGIN_URL = "https://prince-group-subscription.lovable.app/admin-login";

function host(value: string | undefined | null) {
  try {
    return value ? new URL(value).host.toLowerCase() : "";
  } catch {
    return "";
  }
}

/**
 * A copy of the site whose browser is connected to another backend cannot hold the
 * administrator session: the password is accepted, then the session is refused.
 * Returns the working Admin Login address for such a copy, otherwise null.
 */
export function adminLoginRedirect(
  browserBackend: string | undefined | null,
  pageOrigin: string,
  accountBackend: string = publicConnection.VITE_SUPABASE_URL,
): string | null {
  const browser = host(browserBackend);
  if (!browser || browser === host(accountBackend)) return null;
  if (host(pageOrigin) === host(ADMIN_LOGIN_URL)) return null;
  return ADMIN_LOGIN_URL;
}
