-- Additive only: no backfill, inferred fees, research-note deletion or visibility change.
alter table public.courtinfo add column if not exists public_description text;
comment on column public.courtinfo.public_description is 'Reviewed public copy. Futsal never falls back to research notes in etc_desc.';
alter table public.court_booking_rule_fees add column if not exists price_variants jsonb;
alter table public.court_booking_rule_fees add constraint court_booking_rule_fees_variants_array
  check (price_variants is null or (jsonb_typeof(price_variants) = 'array' and jsonb_array_length(price_variants) <= 24));
comment on column public.court_booking_rule_fees.price_variants is 'Optional confirmed court_type/period/unit/basis_hours/weekday_price/weekend_price rows. NULL fields mean unknown. When nonempty these replace the legacy single price table for futsal.';
