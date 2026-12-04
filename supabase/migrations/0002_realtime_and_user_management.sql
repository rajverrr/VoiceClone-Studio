-- Enable voice profile updates, clone job deletion, output storage cleanup, and Realtime updates

-- 1. Allow users to rename or edit transcript on their own saved voice profiles
drop policy if exists "voice_profiles_update_own" on public.voice_profiles;
create policy "voice_profiles_update_own"
  on public.voice_profiles
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and consent_attested = true);

grant update on public.voice_profiles to authenticated;

-- 2. Allow users to delete completed or failed clone jobs from their history
drop policy if exists "clone_jobs_delete_own" on public.clone_jobs;
create policy "clone_jobs_delete_own"
  on public.clone_jobs
  for delete
  to authenticated
  using ((select auth.uid()) = user_id and status in ('completed', 'failed'));

grant delete on public.clone_jobs to authenticated;

-- 3. Allow users to delete their own generated audio files when removing a job
drop policy if exists "voice_outputs_user_delete" on storage.objects;
create policy "voice_outputs_user_delete"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'voice-outputs' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 4. Enable Supabase Realtime for live job progress & credit balance updates
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'clone_jobs'
  ) then
    alter publication supabase_realtime add table public.clone_jobs;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'user_profiles'
  ) then
    alter publication supabase_realtime add table public.user_profiles;
  end if;
end $$;
