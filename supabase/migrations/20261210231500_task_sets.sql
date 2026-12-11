-- AI-written task chip sets, cached per normalized job title so repeat jobs are
-- instant and always score the same. Server-only: RLS on, no policies.
create table public.task_sets (
  job_key text primary key check (char_length(job_key) between 1 and 60),
  chip_set jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.task_sets enable row level security;
