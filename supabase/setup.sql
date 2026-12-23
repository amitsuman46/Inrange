-- InRange: online storage and the Ask AI allowance for people who sign in.
-- Paste all of this into Supabase > SQL Editor and press Run. Running it again is safe.

-- One row for each report, person or set of doctor notes. A deleted item keeps its row with empty data,
-- so that other devices learn it is gone. The health data itself is erased.
create table if not exists public.items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('report', 'person', 'visit')),
  id text not null check (char_length(id) between 1 and 100),
  data jsonb check (octet_length(data::text) <= 300000),
  primary key (user_id, kind, id)
);

-- Nobody can touch a row that is not theirs. Visitors who are not signed in get nothing at all.
alter table public.items enable row level security;
revoke all on public.items from anon, authenticated;
grant select, insert, update on public.items to authenticated;

drop policy if exists "read own" on public.items;
drop policy if exists "add own" on public.items;
drop policy if exists "change own" on public.items;
create policy "read own" on public.items for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own" on public.items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own" on public.items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- "Delete my account" in the app. It can only ever delete the person calling it. Their rows go with it.
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- How many questions each person asked Ask AI per day (UTC). Only the number is kept, never the question.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  used integer not null default 0,
  primary key (user_id, day)
);
-- No access rules on purpose: people cannot read or change this directly, only through use_ai() below.
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Counts one question for the person calling it. Returns false once today's allowance (30) is used up.
create or replace function public.use_ai() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ai_usage as u (user_id, day, used) values ((select auth.uid()), (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day) do update set used = u.used + 1 where u.used < 30;
  return found;
end;
$$;
revoke all on function public.use_ai() from public, anon;
grant execute on function public.use_ai() to authenticated;

-- Makes the new tables visible to the app straight away.
notify pgrst, 'reload schema';
