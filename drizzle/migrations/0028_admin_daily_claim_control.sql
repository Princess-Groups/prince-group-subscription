CREATE FUNCTION public.admin_daily_claim_setting() RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
 RETURN coalesce((SELECT value = 'true'::jsonb FROM public.settings WHERE key='daily_claim_11am_enabled'), false);
END $$;
CREATE FUNCTION public.admin_set_daily_claim(_enabled boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.is_admin(auth.uid()) THEN RETURN jsonb_build_object('error','forbidden'); END IF;
 IF _enabled IS NULL THEN RETURN jsonb_build_object('error','invalid'); END IF;
 INSERT INTO public.settings(key,value,public_read) VALUES('daily_claim_11am_enabled',to_jsonb(_enabled),false)
 ON CONFLICT(key) DO UPDATE SET value=excluded.value, public_read=false, updated_at=now();
 INSERT INTO public.audit_logs(user_id,action,entity,entity_id,meta)
 VALUES(auth.uid(),'lead.daily_access','settings','daily_claim_11am_enabled',jsonb_build_object('enabled',_enabled));
 RETURN jsonb_build_object('ok',true);
END $$;
CREATE FUNCTION public.daily_lead_claim_open() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT NOT coalesce((SELECT value='true'::jsonb FROM public.settings WHERE key='daily_claim_11am_enabled'),false)
 OR (now() AT TIME ZONE 'Asia/Kolkata')::time >= time '11:00:00'
$$;
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.claim_leads()'::regprocedure);
 d:=replace(d,'PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));',
 'IF NOT public.daily_lead_claim_open() AND NOT public.is_admin(uid) THEN RETURN jsonb_build_object(''error'',''daily_claim_locked''); END IF; PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));');
 EXECUTE d;
END $$;
CREATE FUNCTION public.guard_admin_username() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF lower(NEW.username)='jebaprince' AND NOT public.is_admin(NEW.id) THEN
   RAISE EXCEPTION 'This username is reserved.';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER profiles_admin_username BEFORE INSERT OR UPDATE OF username ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_admin_username();
ALTER TABLE public.login_events ADD COLUMN session_id text;
CREATE UNIQUE INDEX login_events_session_idx ON public.login_events(session_id) WHERE session_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.record_activity(_login boolean DEFAULT false, _user_agent text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); sid text:=nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id';
BEGIN
 IF uid IS NULL THEN RETURN; END IF;
 UPDATE public.profiles SET last_active_at=now() WHERE id=uid;
 IF _login AND sid IS NOT NULL THEN
   INSERT INTO public.login_events(user_id,user_agent,session_id) VALUES(uid,left(_user_agent,300),sid) ON CONFLICT DO NOTHING;
 END IF;
END $$;
CREATE FUNCTION public.admin_user_page(_offset integer DEFAULT 0, _q text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE term text:='%'||left(coalesce(_q,''),100)||'%';
BEGIN
 IF NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden'; END IF;
 RETURN jsonb_build_object('total',(SELECT count(*) FROM public.profiles p WHERE p.name ILIKE term OR p.username ILIKE term OR p.email ILIKE term OR p.phone ILIKE term),'users',
 coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM (
 SELECT p.id,p.name,p.username,p.email,p.phone,p.status,p.created_at,p.last_active_at,
 (SELECT max(e.created_at) FROM public.login_events e WHERE e.user_id=p.id) AS last_login_at,
 (SELECT count(*) FROM public.login_events e WHERE e.user_id=p.id) AS login_count,
 public.is_admin(p.id) AS is_admin,
 s.id AS sub_id,s.status AS sub_status,s.start_date,s.renewal_date,
 (s.status='active' AND s.start_date<=now() AND s.renewal_date>now()) AS plan_active,
 pl.code AS plan_code,pl.name AS plan_name,c.quota,c.used,c.bonus
 FROM public.profiles p
 LEFT JOIN LATERAL(SELECT * FROM public.subscriptions s WHERE s.user_id=p.id ORDER BY (s.status='active' AND s.renewal_date>now()) DESC NULLS LAST,s.created_at DESC LIMIT 1) s ON true
 LEFT JOIN public.plans pl ON pl.id=s.plan_id
 LEFT JOIN LATERAL(SELECT * FROM public.lead_credit_periods c WHERE c.subscription_id=s.id ORDER BY c.period_start DESC LIMIT 1) c ON true
 WHERE p.name ILIKE term OR p.username ILIKE term OR p.email ILIKE term OR p.phone ILIKE term
 ORDER BY coalesce(p.last_active_at,p.created_at) DESC,p.id
 LIMIT 50 OFFSET greatest(coalesce(_offset,0),0)
 )t),'[]'::jsonb));
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_daily_claim_setting(),public.admin_set_daily_claim(boolean),public.daily_lead_claim_open(),public.guard_admin_username(),public.admin_user_page(integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_daily_claim_setting(),public.admin_set_daily_claim(boolean),public.daily_lead_claim_open(),public.admin_user_page(integer,text) TO authenticated,service_role;