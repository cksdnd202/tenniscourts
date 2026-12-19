-- Unknown court quantities must remain NULL; zero means confirmed absence.
-- Existing records retain their current quantities.
alter table public.court_surface_counts
  alter column indoor_count drop not null,
  alter column indoor_count drop default,
  alter column outdoor_count drop not null,
  alter column outdoor_count drop default;

comment on column public.court_surface_counts.indoor_count is
  'Confirmed indoor court count for this surface. NULL = unknown; 0 = confirmed none.';
comment on column public.court_surface_counts.outdoor_count is
  'Confirmed outdoor court count for this surface. NULL = unknown; 0 = confirmed none.';
