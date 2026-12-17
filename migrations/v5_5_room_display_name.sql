alter table public.mahjong_v3_rooms add column share_title text
  check (share_title is null or char_length(share_title) between 1 and 40);

create function public.mahjong_room_display_name(p_room_id uuid, p_name text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare result text;
begin
  if p_name is null then
    select coalesce(share_title,title) into result from public.mahjong_v3_rooms
      where id=p_room_id and owner_id=auth.uid();
  else
    result := regexp_replace(p_name, '^[[:space:]　]+|[[:space:]　]+$', '', 'g');
    if char_length(result) not between 1 and 40 or result ~ '[[:cntrl:]]' then
      raise exception 'Invalid room name' using errcode='22023';
    end if;
    update public.mahjong_v3_rooms set share_title=result
      where id=p_room_id and owner_id=auth.uid();
  end if;
  if not found then raise exception 'Room unavailable' using errcode='42501'; end if;
  return result;
end;
$$;
revoke all on function public.mahjong_room_display_name(uuid,text) from public,anon;
grant execute on function public.mahjong_room_display_name(uuid,text) to authenticated;

do $migration$
declare existing text := pg_get_functiondef('public.mahjong_v3_view_by_link(text)'::regprocedure);
begin
  if strpos(existing,'select l.room_id,r.title,l.expires_at')=0 then raise exception 'Unexpected view function definition'; end if;
  execute replace(existing,'select l.room_id,r.title,l.expires_at','select l.room_id,coalesce(r.share_title,r.title),l.expires_at');
end;
$migration$;