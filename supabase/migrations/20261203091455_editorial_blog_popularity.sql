create table public.blog_post_views (
  post_id uuid not null references public.blog_posts(id) on delete cascade,
  visitor_hash text not null check (visitor_hash ~ '^[a-f0-9]{64}$'),
  view_window timestamptz not null,
  viewed_at timestamptz not null default now(),
  primary key (post_id, visitor_hash, view_window)
);
create index blog_post_views_recent on public.blog_post_views (viewed_at desc, post_id);
alter table public.blog_post_views enable row level security;
revoke all on public.blog_post_views from anon, authenticated;
grant select, insert on public.blog_post_views to service_role;
-- Private event data and write functions are accessible only from the server.
create function public.record_editorial_blog_view(p_slug text, p_visitor_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare inserted_count integer;
begin
  insert into public.blog_post_views (post_id, visitor_hash, view_window)
  select p.id, p_visitor_hash, to_timestamp(floor(extract(epoch from now()) / 1800) * 1800)
  from public.blog_posts p
  where p.slug = p_slug and p.status = 'published' and p.published_at <= now()
  on conflict do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count > 0;
end;
$$;
revoke all on function public.record_editorial_blog_view(text,text) from public, anon, authenticated;
grant execute on function public.record_editorial_blog_view(text,text) to service_role;
create function public.popular_editorial_blog_posts(p_sport text default null)
returns table (post_id uuid, view_count bigint)
language sql stable security invoker set search_path = '' as $$
  select p.id, count(*) as view_count
  from public.blog_post_views v
  join public.blog_posts p on p.id = v.post_id
  where v.viewed_at >= now() - interval '30 days' and v.viewed_at <= now()
    and p.status = 'published' and p.published_at <= now()
    and (p_sport is null or p.sport = p_sport)
  group by p.id
  order by count(*) desc, p.published_at desc, p.id
  limit 3;
$$;
revoke all on function public.popular_editorial_blog_posts(text) from public, anon, authenticated;
grant execute on function public.popular_editorial_blog_posts(text) to service_role;
comment on table public.blog_post_views is 'Anonymous blog views; one count per browser/post/30-minute window. No IP addresses stored.';
