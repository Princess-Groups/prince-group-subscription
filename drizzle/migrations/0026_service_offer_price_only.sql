DO $do$
DECLARE d text; n text;
BEGIN
  SELECT pg_get_functiondef('public.my_member_catalog()'::regprocedure) INTO d;
  n := replace(d, $m$'member_price',round(sv.original_price*(100-coalesce(p.discount_percentage,0))/100,2)$m$, $r$'member_price',sv.original_price$r$);
  IF n = d THEN RAISE EXCEPTION 'my_member_catalog: member price expression not found'; END IF;
  EXECUTE n;
END
$do$;