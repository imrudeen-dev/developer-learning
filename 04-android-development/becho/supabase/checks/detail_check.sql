-- READ-ONLY. Shows exactly WHICH triggers, flags and grants differ.
-- Run once on dev and once on prod.
-- BEFORE YOU RUN IT: change 'DEV' to 'PROD' in the three places below when you run it on prod.
with grant_rows as (
  select grantee, table_name as tbl
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated')
  union all
  select grantee, table_name as tbl
  from information_schema.column_privileges
  where table_schema = 'public' and grantee in ('anon', 'authenticated')
)
select 'DEV' as project,
       'trigger' as area,
       n.nspname || '.' || c.relname || '  /  ' || t.tgname as item,
       t.tgenabled::text || ' ' || md5(pg_get_triggerdef(t.oid)) as detail
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where not t.tgisinternal
  and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname = 'users'))
union all
select 'DEV', 'flag', setting_key, value::text
from public.platform_feature_flags
union all
select 'DEV', 'grants', tbl,
       'anon=' || (count(*) filter (where grantee = 'anon'))::text
         || '  authenticated=' || (count(*) filter (where grantee = 'authenticated'))::text
from grant_rows
group by tbl
order by 2, 3;
