-- One row per person who took the quiz. Public read, server-only write.
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  -- sha256 of the visitor cookie: enforces one entry per person without exposing the cookie.
  visitor_hash text not null unique,
  display_name text not null check (char_length(display_name) between 1 and 40),
  job text not null check (char_length(job) between 1 and 60),
  tasks text[] not null default '{}',
  answers jsonb not null,
  exposure smallint not null check (exposure between 0 and 100),
  pay smallint not null check (pay between 0 and 4),
  pay_hidden boolean not null default false,
  score smallint not null check (score between 0 and 100),
  tier text not null,
  ai_tag text not null check (ai_tag in ('cooking', 'denial', 'meat_proxy')),
  escape_plan text,
  roast text not null,
  task_scores jsonb not null default '[]',
  uncook jsonb not null default '[]',
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index submissions_score_idx on public.submissions (score desc) where not hidden;
create index submissions_created_idx on public.submissions (created_at desc) where not hidden;

alter table public.submissions enable row level security;

-- Anyone may read visible entries. There are deliberately no insert/update/delete
-- policies: only the server (service role) writes, after scoring.
create policy "Visible submissions are public"
  on public.submissions for select
  to anon, authenticated
  using (not hidden);

alter publication supabase_realtime add table public.submissions;
