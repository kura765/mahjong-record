alter table public.mahjong_v3_rooms add column creation_request uuid;
create unique index mahjong_room_creation_request on public.mahjong_v3_rooms(owner_id,creation_request) where creation_request is not null;

create function public.mahjong_create_record_room(p_request uuid,p_name text,p_source uuid,p_copy boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); room uuid; roster jsonb; names jsonb; label text:=btrim(p_name);
begin
 if u is null or p_request is null or label is null or length(label) not between 1 and 40 or label ~ '[[:cntrl:]]' then raise exception 'Invalid room'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||p_request::text,0));
 select id into room from public.mahjong_v3_rooms where owner_id=u and creation_request=p_request;
 if found then return room; end if;
 select m.payload->'playerRegistry' into roster from public.mahjong_v3_rooms r join public.mahjong_v3_room_backup_meta m on m.room_id=r.id where r.id=p_source and r.owner_id=u;
 if not found then raise exception 'Source unavailable'; end if;
 select coalesce(jsonb_agg(p order by n),'[]'),coalesce(jsonb_agg(p->'name' order by n),'[]') into roster,names from jsonb_array_elements(roster) with ordinality a(p,n) where p_copy and p->>'deleted'='false';
 insert into public.mahjong_v3_rooms(owner_id,title,share_title,creation_request) values(u,'record-room-'||p_request,label,p_request) returning id into room;
 insert into public.mahjong_v3_room_backup_meta(room_id,payload,updated_by) values(room,jsonb_build_object('accountSpace','mahjong-record-room','playerRegistry',roster,'players',names,'rules',null,'ruleFormats','[]'::jsonb,'selectedRuleFormat',null,'excludedStatsMatches','{}'::jsonb),u);
 return room;
end $$;

create function public.mahjong_account_room_records(p_primary uuid,p_current uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'name',coalesce(r.share_title,r.title),'records',
 (select coalesce(jsonb_agg(jsonb_build_object('key',m.match_key,'match',m.payload->'match') order by m.match_key),'[]')
 from public.mahjong_v3_room_matches m where m.room_id=r.id and r.id<>p_current and m.payload->>'kind'='completed' and m.payload->'match'->>'status' is distinct from '削除済み')) order by r.created_at,r.id),'[]')
 from public.mahjong_v3_rooms r where r.owner_id=auth.uid() and (r.id=p_primary or r.creation_request is not null)
$$;
revoke all on function public.mahjong_create_record_room(uuid,text,uuid,boolean),public.mahjong_account_room_records(uuid,uuid) from public,anon;
grant execute on function public.mahjong_create_record_room(uuid,text,uuid,boolean),public.mahjong_account_room_records(uuid,uuid) to authenticated;
