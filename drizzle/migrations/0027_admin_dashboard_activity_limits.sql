ALTER TABLE public.profiles ADD COLUMN last_active_at timestamptz;
ALTER TABLE public.lead_credit_periods ADD COLUMN bonus integer NOT NULL DEFAULT 0;

DO $$ DECLARE c text; BEGIN
  SELECT conname INTO c FROM pg_constraint
  WHERE conrelid='public.lead_credit_periods'::regclass AND contype='c'
    AND pg_get_constraintdef(oid) LIKE '%ARRAY[3, 10, 50]%';
  IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE public.lead_credit_periods DROP CONSTRAINT %I', c); END IF;
END $$;
ALTER TABLE public.lead_credit_periods ADD CONSTRAINT lead_credit_periods_quota_nonneg CHECK (quota >= 0 AND bonus >= 0);

CREATE TABLE public.login_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_events_user_created_idx ON public.login_events (user_id, created_at DESC);
CREATE INDEX login_events_created_idx ON public.login_events (created_at DESC);
GRANT SELECT ON public.login_events TO authenticated;
GRANT ALL ON public.login_events TO service_role;
ALTER TABLE public.login_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "login events admin read" ON public.login_events FOR SELECT TO authenticated
  USING ((SELECT public.is_admin((SELECT auth.uid()))));

CREATE FUNCTION public.record_activity(_login boolean DEFAULT false, _user_agent text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RETURN; END IF;
  UPDATE public.profiles SET last_active_at = now() WHERE id = uid;
  IF _login AND NOT EXISTS (SELECT 1 FROM public.login_events WHERE user_id = uid AND created_at > now() - interval '30 seconds') THEN
    INSERT INTO public.login_events (user_id, user_agent) VALUES (uid, left(_user_agent, 300));
  END IF;
END $$;

CREATE FUNCTION public.admin_user_overview()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM (
    SELECT p.id, p.name, p.username, p.email, p.phone, p.status, p.created_at, p.last_active_at,
      (SELECT max(e.created_at) FROM public.login_events e WHERE e.user_id = p.id) AS last_login_at,
      (SELECT count(*) FROM public.login_events e WHERE e.user_id = p.id) AS login_count,
      public.is_admin(p.id) AS is_admin,
      s.id AS sub_id, s.status AS sub_status, s.start_date, s.renewal_date,
      (s.status = 'active' AND s.start_date <= now() AND s.renewal_date > now()) AS plan_active,
      pl.code AS plan_code, pl.name AS plan_name,
      c.quota, c.used, c.bonus
    FROM public.profiles p
    LEFT JOIN LATERAL (
      SELECT * FROM public.subscriptions s WHERE s.user_id = p.id
      ORDER BY (s.status = 'active' AND s.renewal_date > now()) DESC NULLS LAST, s.created_at DESC LIMIT 1
    ) s ON true
    LEFT JOIN public.plans pl ON pl.id = s.plan_id
    LEFT JOIN LATERAL (
      SELECT * FROM public.lead_credit_periods c WHERE c.subscription_id = s.id ORDER BY c.period_start DESC LIMIT 1
    ) c ON true
    ORDER BY coalesce(p.last_active_at, p.created_at) DESC, p.id
    LIMIT 1000
  ) t), '[]'::jsonb);
END $$;

CREATE FUNCTION public.admin_login_history(_limit integer DEFAULT 200)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM (
    SELECT e.id, e.user_id, e.created_at, e.user_agent, p.name, p.username, p.email
    FROM public.login_events e LEFT JOIN public.profiles p ON p.id = e.user_id
    ORDER BY e.created_at DESC, e.id LIMIT least(greatest(coalesce(_limit, 200), 1), 1000)
  ) t), '[]'::jsonb);
END $$;

CREATE FUNCTION public.admin_add_lead_credits(_user_id uuid, _extra integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cid uuid; q int;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  IF _extra IS NULL OR _extra < 1 OR _extra > 100000 THEN RETURN jsonb_build_object('error','invalid_amount'); END IF;
  SELECT c.id INTO cid FROM public.lead_credit_periods c
    JOIN public.subscriptions s ON s.id = c.subscription_id
  WHERE c.user_id = _user_id AND s.status = 'active' AND s.start_date <= now() AND s.renewal_date > now()
    AND c.period_start = s.start_date AND c.period_end > now()
  ORDER BY c.period_start DESC LIMIT 1 FOR UPDATE OF c;
  IF cid IS NULL THEN RETURN jsonb_build_object('error','no_active_plan'); END IF;
  UPDATE public.lead_credit_periods SET quota = quota + _extra, bonus = bonus + _extra WHERE id = cid RETURNING quota INTO q;
  INSERT INTO public.audit_logs (user_id, action, entity, entity_id, meta)
  VALUES (auth.uid(), 'lead.limit_increase', 'profiles', _user_id::text, jsonb_build_object('extra', _extra, 'quota', q));
  INSERT INTO public.notifications (user_id, title, body, kind)
  VALUES (_user_id, 'Lead limit increased', _extra || ' extra leads were added to your account.', 'info');
  RETURN jsonb_build_object('ok', true, 'quota', q);
END $$;

CREATE FUNCTION public.admin_set_user_plan(_user_id uuid, _plan_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pid uuid; pname text; q int; s public.subscriptions%ROWTYPE;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN RETURN jsonb_build_object('error','forbidden'); END IF;
  SELECT pl.id, pl.name INTO pid, pname FROM public.plans pl WHERE pl.code = _plan_code AND pl.active;
  IF pid IS NULL THEN RETURN jsonb_build_object('error','unknown_plan'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN RETURN jsonb_build_object('error','unknown_user'); END IF;
  q := public.monthly_lead_quota(_plan_code);
  PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text, 0));
  SELECT * INTO s FROM public.subscriptions
  WHERE user_id = _user_id AND status = 'active' AND start_date <= now() AND renewal_date > now()
  ORDER BY start_date DESC LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    UPDATE public.subscriptions SET plan_id = pid WHERE id = s.id;
    UPDATE public.lead_credit_periods SET quota = greatest(q + bonus, used)
    WHERE subscription_id = s.id AND period_start = s.start_date;
  ELSE
    INSERT INTO public.subscriptions (user_id, plan_id, status, start_date, renewal_date)
    VALUES (_user_id, pid, 'active', now(), now() + interval '30 days');
  END IF;
  INSERT INTO public.audit_logs (user_id, action, entity, entity_id, meta)
  VALUES (auth.uid(), 'subscription.admin_plan', 'profiles', _user_id::text, jsonb_build_object('plan', _plan_code));
  INSERT INTO public.notifications (user_id, title, body, kind)
  VALUES (_user_id, 'Plan updated', 'Your plan is now ' || pname || '.', 'info');
  RETURN jsonb_build_object('ok', true);
END $$;

REVOKE EXECUTE ON FUNCTION public.record_activity(boolean, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_user_overview() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_login_history(integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_add_lead_credits(uuid, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_plan(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_activity(boolean, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_user_overview() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_login_history(integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_add_lead_credits(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_set_user_plan(uuid, text) TO authenticated, service_role;

-- New sign-ups are always ordinary members; a role can never be chosen at sign-up.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  INSERT INTO public.profiles (id, name, email, phone)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name',''), COALESCE(NEW.email,''), NEW.raw_user_meta_data->>'phone');
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'customer')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $function$;

-- The first-user admin shortcut is closed; the administrator account is created by the server only.
CREATE OR REPLACE FUNCTION public.claim_super_admin()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  RETURN jsonb_build_object('error','admin_exists');
END; $function$;