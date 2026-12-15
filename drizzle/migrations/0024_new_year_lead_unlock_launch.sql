CREATE OR REPLACE FUNCTION public.lead_unlock_at()
RETURNS timestamptz LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT timestamptz '2027-01-01 00:00:00+05:30' $$;

CREATE OR REPLACE FUNCTION public.lead_unlock_open()
RETURNS boolean LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT now() >= public.lead_unlock_at() $$;

CREATE OR REPLACE FUNCTION public.lead_launch_status()
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT jsonb_build_object('unlock_at', public.lead_unlock_at(), 'server_now', clock_timestamp(), 'unlocked', clock_timestamp() >= public.lead_unlock_at()) $$;

GRANT EXECUTE ON FUNCTION public.lead_unlock_at() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.lead_unlock_open() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.lead_launch_status() TO authenticated, service_role;

DO $do$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef('public.claim_leads()'::regprocedure) INTO d;
  n := replace(d,
    $m$IF NOT public.is_phone_verified(uid) THEN RETURN jsonb_build_object('error','phone_not_verified'); END IF;$m$,
    $r$IF NOT public.lead_unlock_open() AND NOT public.is_admin(uid) THEN RETURN jsonb_build_object('error','lead_unlock_locked','unlock_at',public.lead_unlock_at()); END IF; IF NOT public.is_phone_verified(uid) THEN RETURN jsonb_build_object('error','phone_not_verified'); END IF;$r$);
  IF n = d THEN RAISE EXCEPTION 'claim_leads: expected check not found'; END IF;
  EXECUTE n;

  SELECT pg_get_functiondef('public.download_my_loan_leads(uuid[])'::regprocedure) INTO d;
  n := replace(d,
    $m$IF NOT public.is_phone_verified(auth.uid()) THEN RAISE EXCEPTION 'Verify your phone first'; END IF;$m$,
    $r$IF NOT public.lead_unlock_open() AND NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'lead_unlock_locked'; END IF; IF NOT public.is_phone_verified(auth.uid()) THEN RAISE EXCEPTION 'Verify your phone first'; END IF;$r$);
  IF n = d THEN RAISE EXCEPTION 'download_my_loan_leads: expected check not found'; END IF;
  EXECUTE n;

  SELECT pg_get_functiondef('public.reveal_lead_contact(uuid)'::regprocedure) INTO d;
  n := replace(d,
    $m$IF NOT public.is_phone_verified(uid) AND NOT public.is_admin(uid) THEN$m$,
    $r$IF NOT public.lead_unlock_open() AND NOT public.is_admin(uid) THEN RETURN jsonb_build_object('error','lead_unlock_locked','unlock_at',public.lead_unlock_at()); END IF;
  IF NOT public.is_phone_verified(uid) AND NOT public.is_admin(uid) THEN$r$);
  IF n = d THEN RAISE EXCEPTION 'reveal_lead_contact: expected check not found'; END IF;
  EXECUTE n;

  SELECT pg_get_functiondef('public.my_member_catalog()'::regprocedure) INTO d;
  n := replace(d,
    $m$WHERE a.user_id=uid ORDER BY a.allocated_at DESC LIMIT 25$m$,
    $r$WHERE a.user_id=uid AND (public.lead_unlock_open() OR public.is_admin(uid)) ORDER BY a.allocated_at DESC LIMIT 25$r$);
  IF n = d THEN RAISE EXCEPTION 'my_member_catalog: expected clause not found'; END IF;
  EXECUTE n;
END
$do$;

ALTER POLICY "leads allocated read" ON public.leads
USING (public.lead_unlock_open() AND EXISTS (SELECT 1 FROM public.lead_allocations la WHERE la.lead_id = leads.id AND la.user_id = auth.uid()));