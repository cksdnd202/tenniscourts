-- Editorial posts are distinct from facility review links and notices.
create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 120 and slug not in ('category','search','preview')),
  title text not null check (length(btrim(title)) between 1 and 150),
  excerpt text not null default '' check (length(excerpt) <= 300),
  content text not null check (length(btrim(content)) between 1 and 100000),
  sport text not null check (sport in ('tennis','badminton','basketball')),
  thumbnail_url text check (length(thumbnail_url) <= 2000),
  thumbnail_alt text not null default '' check (length(thumbnail_alt) <= 200),
  author text not null default 'Courts Korea' check (length(btrim(author)) between 1 and 80),
  status text not null default 'draft' check (status in ('draft','published')),
  featured boolean not null default false,
  seo_title text not null default '' check (length(seo_title) <= 100),
  seo_description text not null default '' check (length(seo_description) <= 200),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint blog_publish_ready check (status <> 'published' or
    (published_at is not null and length(btrim(excerpt)) > 0 and thumbnail_url is not null
      and length(btrim(thumbnail_url)) > 0 and length(btrim(thumbnail_alt)) > 0))
);
create index blog_posts_public_feed on public.blog_posts (published_at desc, id) where status = 'published';
create index blog_posts_sport_feed on public.blog_posts (sport, published_at desc, id) where status = 'published';
alter table public.blog_posts enable row level security;
revoke all on public.blog_posts from anon, authenticated;
grant select on public.blog_posts to anon, authenticated;
grant all on public.blog_posts to service_role;
create policy "Readers can see published editorial posts" on public.blog_posts
  for select to anon, authenticated
  using (status = 'published' and published_at <= now());
-- No client write policies: authenticated admin API is the only write path.
create function public.protect_blog_post_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.published_at is not null and new.slug <> old.slug then
    raise exception 'Published article URLs cannot change';
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
revoke all on function public.protect_blog_post_identity() from public, anon, authenticated;
create trigger protect_blog_post_identity before update on public.blog_posts
  for each row execute function public.protect_blog_post_identity();
-- Dedicated media bucket. Public reads; writes only through the server admin API.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('blog-media', 'blog-media', true, 5242880, array['image/jpeg','image/png','image/webp']);
comment on table public.blog_posts is 'Courts Korea owned editorial articles; drafts are not public.';
