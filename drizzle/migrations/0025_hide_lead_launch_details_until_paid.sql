CREATE OR REPLACE FUNCTION public.lead_unlock_open()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT now() >= public.lead_unlock_at() $$;

CREATE OR REPLACE FUNCTION public.lead_launch_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  is_open boolean := clock_timestamp() >= public.lead_unlock_at();
BEGIN
  IF uid IS NULL THEN
    RETURN jsonb_build_object('unlocked', false, 'eligible', false);
  END IF;
  IF public.has_active_subscription(uid) OR public.is_admin(uid) THEN
    RETURN jsonb_build_object('unlocked', is_open, 'eligible', true,
      'unlock_at', public.lead_unlock_at(), 'server_now', clock_timestamp());
  END IF;
  RETURN jsonb_build_object('unlocked', is_open, 'eligible', false);
END
$$;

REVOKE EXECUTE ON FUNCTION public.lead_unlock_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.lead_unlock_open() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.lead_launch_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lead_unlock_at() TO service_role;
GRANT EXECUTE ON FUNCTION public.lead_unlock_open() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.lead_launch_status() TO authenticated, service_role;