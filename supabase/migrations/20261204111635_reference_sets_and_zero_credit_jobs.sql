alter table public.clone_jobs
  drop constraint clone_jobs_credits_reserved_check,
  add constraint clone_jobs_credits_reserved_check check (credits_reserved >= 0),
  add column additional_ref_paths text[] not null default '{}',
  add constraint clone_jobs_additional_ref_paths_limit check (cardinality(additional_ref_paths) <= 3);

alter table public.voice_profiles
  add column additional_ref_paths text[] not null default '{}',
  add column ref_start_sec double precision,
  add column ref_end_sec double precision,
  add constraint voice_profiles_additional_ref_paths_limit check (cardinality(additional_ref_paths) <= 3);
