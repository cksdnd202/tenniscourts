-- Allow futsal without changing existing sports, visibility or access policies.
ALTER TABLE public.courtinfo DROP CONSTRAINT courtinfo_sport_type_check;
ALTER TABLE public.courtinfo ADD CONSTRAINT courtinfo_sport_type_check
  CHECK (sport_type IN ('tennis', 'badminton', 'basketball', 'gymnasium', 'futsal'));
