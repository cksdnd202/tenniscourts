-- First observed signup surface, independent of Firebase/analytics consent.
-- Not an authorization claim; client-reported surface is for aggregate reporting only.
create table public.signup_attributions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  source text not null check (source in ('web', 'app')),
  platform text not null check (platform in ('web', 'android', 'ios')),
  signed_up_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  check ((source = 'web' and platform = 'web') or (source = 'app' and platform in ('android', 'ios')))
);
alter table public.signup_attributions enable row level security;
revoke all on public.signup_attributions from public, anon, authenticated;
grant select on public.signup_attributions to authenticated;
create policy "Read own signup attribution" on public.signup_attributions
for select to authenticated using ((select auth.uid()) = user_id);

-- Requires reading protected auth tables. No user ID is accepted from the client.
-- First-session + new-account guards prevent an old member's login being called signup.
create function public.record_signup_attribution(p_source text, p_platform text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  session_claim text := auth.jwt()->>'session_id';
  inserted_count integer;
begin
  if member_id is null or session_claim is null then return false; end if;
  if not ((p_source = 'web' and p_platform = 'web') or
          (p_source = 'app' and p_platform in ('android', 'ios'))) then
    raise exception 'Invalid signup surface' using errcode = '22023';
  end if;
  insert into public.signup_attributions(user_id, source, platform, signed_up_at)
  select u.id, p_source, p_platform, u.created_at
  from auth.users u
  join auth.sessions s on s.user_id = u.id and s.id::text = session_claim
  where u.id = member_id and coalesce(u.is_anonymous, false) = false
    and u.created_at >= now() - interval '30 minutes'
    and s.created_at between u.created_at and u.created_at + interval '2 minutes'
    and not exists (select 1 from auth.sessions older
                    where older.user_id = u.id and older.created_at < s.created_at)
  on conflict (user_id) do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count = 1;
end;
$$;
revoke all on function public.record_signup_attribution(text, text) from public, anon;
grant execute on function public.record_signup_attribution(text, text) to authenticated;
comment on table public.signup_attributions is 'Immutable first-session signup attribution. Missing row means unknown, never assume web. Client-reported; not for authorization.';
