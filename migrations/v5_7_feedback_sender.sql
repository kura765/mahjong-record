create function public.mahjong_feedback_sender(p_feedback_id bigint)
returns text language plpgsql stable security definer set search_path='' as $$
declare sender_email text;
begin
 if auth.uid() is distinct from '6328de55-76d1-46dc-921f-4f42c73bf211'::uuid then
   raise exception 'Inbox unavailable' using errcode='42501';
 end if;
 select u.email into sender_email from public.mahjong_feedback f
   left join auth.users u on u.id=f.sender_id where f.id=p_feedback_id;
 return sender_email;
end;
$$;
revoke all on function public.mahjong_feedback_sender(bigint) from public,anon;
grant execute on function public.mahjong_feedback_sender(bigint) to authenticated;