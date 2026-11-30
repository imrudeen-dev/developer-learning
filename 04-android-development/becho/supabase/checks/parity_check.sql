-- READ-ONLY. Run in the SQL Editor of the dev project and of the prod project.
-- Each row is one thing that can drift. If the "fingerprint" matches on both projects, that area
-- is identical. If it differs, that area needs a closer look.
select 'columns (public tables)' as category,
       count(distinct table_name)::text as items,
       coalesce(md5(string_agg(table_name || '.' || column_name || ':' || data_type || ':' || is_nullable || ':' || coalesce(column_default, ''), '|' order by table_name, column_name)), 'none') as fingerprint
from information_schema.columns
where table_schema = 'public'
  and table_name in (select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE')
union all
select 'row level security on',
       count(*) filter (where c.relrowsecurity)::text || ' of ' || count(*)::text,
       coalesce(md5(string_agg(c.relname || ':' || c.relrowsecurity::text, '|' order by c.relname)), 'none')
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
union all
select 'policies (public)',
       count(*)::text,
       coalesce(md5(string_agg(tablename || '.' || policyname || ':' || cmd || ':' || array_to_string(roles, ',') || ':' || coalesce(qual, '') || ':' || coalesce(with_check, ''), '|' order by tablename, policyname)), 'none')
from pg_policies
where schemaname = 'public'
union all
select 'policies (storage + realtime)',
       count(*)::text,
       coalesce(md5(string_agg(schemaname || '.' || tablename || '.' || policyname || ':' || cmd || ':' || array_to_string(roles, ',') || ':' || coalesce(qual, '') || ':' || coalesce(with_check, ''), '|' order by schemaname, tablename, policyname)), 'none')
from pg_policies
where schemaname in ('storage', 'realtime')
union all
select 'functions (public)',
       count(*)::text,
       coalesce(md5(string_agg(pg_get_functiondef(p.oid), '|' order by p.proname, pg_get_function_identity_arguments(p.oid))), 'none')
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f'
union all
select 'triggers (public + auth.users)',
       count(*)::text,
       coalesce(md5(string_agg(n.nspname || '.' || c.relname || ':' || pg_get_triggerdef(t.oid), '|' order by n.nspname, c.relname, t.tgname)), 'none')
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where not t.tgisinternal
  and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname = 'users'))
union all
select 'grants (anon + authenticated)',
       count(*)::text,
       coalesce(md5(string_agg(x, '|' order by x)), 'none')
from (
  select grantee || ':' || table_name || ':' || privilege_type as x
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated')
  union all
  select grantee || ':' || table_name || '.' || column_name || ':' || privilege_type
  from information_schema.column_privileges
  where table_schema = 'public' and grantee in ('anon', 'authenticated')
  union all
  select grantee || ':fn:' || routine_name || ':' || privilege_type
  from information_schema.routine_privileges
  where routine_schema = 'public' and grantee in ('anon', 'authenticated')
) g
union all
select 'storage buckets',
       count(*)::text,
       coalesce(md5(string_agg(id || ':' || "public"::text || ':' || coalesce(file_size_limit::text, '') || ':' || coalesce(array_to_string(allowed_mime_types, ','), ''), '|' order by id)), 'none')
from storage.buckets
union all
select 'realtime publication tables',
       count(*)::text,
       coalesce(md5(string_agg(schemaname || '.' || tablename, '|' order by schemaname, tablename)), 'none')
from pg_publication_tables
where pubname = 'supabase_realtime'
union all
select 'platform feature flag keys',
       count(*)::text,
       coalesce(md5(string_agg(setting_key, '|' order by setting_key)), 'none')
from public.platform_feature_flags
union all
select 'auth users / profile rows',
       (select count(*) from auth.users)::text || ' / ' || (select count(*) from public.profiles)::text,
       'n/a';
