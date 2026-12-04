-- Add engine and expressiveness metadata to clone_jobs for dual-engine (Chatterbox + Qwen3-TTS) support

alter table public.clone_jobs
  add column if not exists engine text not null default 'qwen3_tts';

alter table public.clone_jobs
  add column if not exists exaggeration numeric(3,2);

alter table public.clone_jobs
  add column if not exists cfg_weight numeric(3,2);
