-- Draft only: DO NOT APPLY before UI review, backup and branch testing.
-- Adds an owner-authorized private-room delete RPC. Existing data remains untouched until invoked.
-- Official v3 room is protected even from its owner.
begin;
create or replace function public.mahjong_v3_delete_room(
  p_room_id uuid,
  p_confirm_title text,
  p_expected_matches integer,
  p_expected_members integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room public.mahjong_v3_rooms%rowtype;
  v_match_count integer;
  v_member_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_room_id is null or p_confirm_title is null or
     p_expected_matches is null or p_expected_members is null or
     p_expected_matches<0 or p_expected_members<0 then
    raise exception 'Missing or invalid deletion confirmation';
  end if;
  -- Serialize room deletion against another deletion.
  select * into v_room
    from public.mahjong_v3_rooms
   where id=p_room_id
   for update;
  if not found or v_room.owner_id<>auth.uid() then
    raise exception 'Only the room owner may delete this room';
  end if;
  if v_room.id='06fc2370-dc48-4619-89b3-4c593851231e'::uuid or
     v_room.title='v3.0正式運用' then
    raise exception 'The official v3.0 room cannot be deleted';
  end if;
  if v_room.title<>p_confirm_title then
    raise exception 'Room title confirmation mismatch';
  end if;
  select count(*) into v_match_count
    from public.mahjong_v3_room_matches where room_id=p_room_id;
  select count(*) into v_member_count
    from public.mahjong_v3_room_members where room_id=p_room_id;
  if v_match_count<>p_expected_matches or v_member_count<>p_expected_members then
    raise exception 'Room changed during confirmation; refresh and retry';
  end if;
  -- FK ON DELETE CASCADE removes matches, history, metadata, invites and memberships.
  delete from public.mahjong_v3_rooms
   where id=p_room_id and owner_id=auth.uid();
  if not found then
    raise exception 'Room disappeared during deletion';
  end if;
  return jsonb_build_object('room_id',p_room_id,
   'deleted_matches',v_match_count,'deleted_members',v_member_count);
end;$$;
revoke all on function public.mahjong_v3_delete_room(uuid,text,integer,integer)
 from public,anon;
grant execute on function public.mahjong_v3_delete_room(uuid,text,integer,integer)
 to authenticated;
commit;
