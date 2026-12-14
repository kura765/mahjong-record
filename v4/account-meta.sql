-- Apply before enabling the v4 client. Does not rewrite existing rows.
begin;
create or replace function public.mahjong_v4_update_meta(
 p_room_id uuid,p_expected_version integer,p_expected_meta jsonb,p_new_meta jsonb
) returns integer language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid();
 v integer;
 r jsonb;
begin
 if u is null or p_room_id is null then raise exception 'Authentication required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_room_id::text,0));
 perform 1 from public.mahjong_v3_rooms where id=p_room_id and owner_id=u for update;
 if not found then raise exception 'Owner required'; end if;
 if p_expected_version is null or p_expected_version<1
    or jsonb_typeof(p_expected_meta) is distinct from 'object'
    or jsonb_typeof(p_new_meta) is distinct from 'object'
    or jsonb_typeof(p_new_meta->'players') is distinct from 'array'
    or jsonb_typeof(p_new_meta->'playerRegistry') is distinct from 'array'
    or p_new_meta ?| array['matches','active','suspendedMatches']
    or octet_length(p_new_meta::text)>2000000
    or p_new_meta->'accountSpace' is distinct from p_expected_meta->'accountSpace'
    or (p_new_meta ? 'ruleFormats' and jsonb_typeof(p_new_meta->'ruleFormats')<>'array')
    or (p_new_meta ? 'excludedStatsMatches' and jsonb_typeof(p_new_meta->'excludedStatsMatches')<>'object')
    then raise exception 'Invalid metadata'; end if;
 r:=p_new_meta->'playerRegistry';
 if jsonb_array_length(r)>500 or exists(
   select from jsonb_array_elements(r) t(p) where
    jsonb_typeof(p->'id') is distinct from 'string' or btrim(p->>'id')=''
    or jsonb_typeof(p->'name') is distinct from 'string' or btrim(p->>'name')=''
    or jsonb_typeof(p->'deleted') is distinct from 'boolean'
    or (p ? 'previousNames' and jsonb_typeof(p->'previousNames')<>'array')
    or (p->>'retired'='true' and p->>'deleted'<>'true')
 ) or exists(select from jsonb_array_elements(r) t(p) group by p->>'id' having count(*)>1)
 or exists(select from jsonb_array_elements(r) t(p) where p->>'deleted'='false' group by p->>'name' having count(*)>1)
 or (select coalesce(jsonb_agg(p->'name' order by n),'[]'::jsonb) from jsonb_array_elements(r) with ordinality t(p,n) where p->>'deleted'='false')<>p_new_meta->'players'
 then raise exception 'Invalid registry'; end if;
 if exists(
  select from public.mahjong_v3_room_matches m
  cross join lateral jsonb_array_elements_text(m.payload->'match'->'playerIds') with ordinality t(pid,n)
  where m.room_id=p_room_id and not exists(
   select from jsonb_array_elements(r) a(p) where p->>'id'=pid and
    (p->>'name'=m.payload->'match'->'names'->>(n::int-1)
    or (p->'previousNames') ? (m.payload->'match'->'names'->>(n::int-1))))
 ) then raise exception 'Missing historical identity'; end if;
 update public.mahjong_v3_room_backup_meta set payload=p_new_meta,version=version+1,updated_by=u,updated_at=now()
 where room_id=p_room_id and version=p_expected_version and payload=p_expected_meta returning version into v;
 if not found then raise exception 'Metadata changed'; end if;
 return v;
end $$;
revoke all on function public.mahjong_v4_update_meta(uuid,integer,jsonb,jsonb) from public,anon;
grant execute on function public.mahjong_v4_update_meta(uuid,integer,jsonb,jsonb) to authenticated;
commit;
