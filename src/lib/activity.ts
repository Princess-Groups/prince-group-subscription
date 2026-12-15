import { supabase } from "@/integrations/supabase/client";

/** Records that the signed-in member is active; `login` also adds a login-history entry. Never blocks the UI. */
export function recordActivity(login = false) {
  if (typeof navigator === "undefined") return;
  void supabase
    .rpc("record_activity", { _login: login, _user_agent: navigator.userAgent })
    .then(({ error }) => {
      if (error) console.warn("[activity]", error.message);
    });
}
