-- Additive only: keep every existing amenity value and every sport's original keys.
alter table public.court_amenities drop constraint court_amenities_amenity_key_check;
alter table public.court_amenities add constraint court_amenities_amenity_key_check
  check (amenity_key in (
    'air_conditioning', 'parking', 'restroom', 'shower', 'changing_room',
    'drinking_water', 'rest_area', 'shade',
    'futsal_shoes_rental', 'ball_rental', 'bib_rental', 'drink_sales', 'night_lighting'
  ));

-- NULL is unconfirmed. Do not infer roof presence or change indoor/outdoor data.
alter table public.courtinfo
  add column has_outdoor_canopy boolean,
  add column has_outdoor_dome boolean;
comment on column public.courtinfo.has_outdoor_canopy is
  '풋살 실외 경기 코트 천막 존재 여부. 대기석 그늘막과 다름. NULL=미확인. 실내/실외 분류와 독립.';
comment on column public.courtinfo.has_outdoor_dome is
  '풋살 실외 경기 코트 돔 존재 여부. NULL=미확인. 실내/실외 분류와 독립.';
