create table public.mahjong_feedback_inbox_state (
 singleton boolean primary key default true check (singleton),
 last_opened_id bigint not null default 0
);
alter table public.mahjong_feedback_inbox_state enable row level security;
revoke all on public.mahjong_feedback_inbox_state from public, anon, authenticated;
insert into public.mahjong_feedback_inbox_state(last_opened_id) select coalesce(max(id),0) from public.mahjong_feedback;
create function public.mahjong_feedback_new_count(p_opened_through bigint default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare remaining bigint;
begin
 if auth.uid() is distinct from '6328de55-76d1-46dc-921f-4f42c73bf211'::uuid then
   raise exception 'Inbox unavailable' using errcode='42501';
 end if;
 if p_opened_through is not null then
   update public.mahjong_feedback_inbox_state set last_opened_id=greatest(last_opened_id,p_opened_through)
   where singleton and exists(select from public.mahjong_feedback where id=p_opened_through);
 end if;
 select count(*) into remaining from public.mahjong_feedback
 where id>(select last_opened_id from public.mahjong_feedback_inbox_state where singleton);
 return remaining;
end;
$$;
revoke all on function public.mahjong_feedback_new_count(bigint) from public,anon;
grant execute on function public.mahjong_feedback_new_count(bigint) to authenticated;