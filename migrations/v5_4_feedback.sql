create table public.mahjong_feedback (
  id bigint generated always as identity primary key,
  sender_id uuid not null default auth.uid(),
  submission_id uuid not null,
  message text not null check (length(btrim(message)) between 1 and 2000),
  created_at timestamptz not null default now(),
  unique (sender_id, submission_id)
);
alter table public.mahjong_feedback enable row level security;
revoke all on public.mahjong_feedback from public, anon, authenticated;
grant insert (submission_id, message), select (id, message, created_at) on public.mahjong_feedback to authenticated;
create policy submit_feedback on public.mahjong_feedback for insert to authenticated with check (sender_id=(select auth.uid()));
create policy read_feedback on public.mahjong_feedback for select to authenticated using ((select auth.uid())='6328de55-76d1-46dc-921f-4f42c73bf211'::uuid);
create function public.mahjong_submit_feedback(p_submission_id uuid,p_message text) returns void language sql security invoker set search_path='' as $$
 insert into public.mahjong_feedback(submission_id,message) values (p_submission_id,btrim(p_message)) on conflict do nothing
$$;
revoke all on function public.mahjong_submit_feedback(uuid,text) from public,anon;
grant execute on function public.mahjong_submit_feedback(uuid,text) to authenticated;