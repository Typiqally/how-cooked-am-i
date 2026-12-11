-- "You vs the room": score and answer counts for everyone, one job and one pay band,
-- aggregated in SQL so comparisons stay exact however many people have taken the quiz.

-- Normalized job title, so "Product Designer" and "product-designer" land in one group.
-- Must match normalizeJob() in src/lib/job-key.ts (lowercase, non [a-z0-9 ] to spaces,
-- collapse spaces, trim, first 60 characters). Generated, so existing rows are backfilled.
alter table public.submissions
  add column job_key text generated always as (
    left(btrim(regexp_replace(regexp_replace(lower(job), '[^a-z0-9 ]+', ' ', 'g'), '\s+', ' ', 'g')), 60)
  ) stored;

-- Viewer-independent on purpose: the same answer serves everyone with this job and pay band,
-- so the API can cache it. The caller removes its own entry (see src/lib/room.ts).
-- security invoker: runs as the caller, so the "Visible submissions are public" policy applies.
create function public.room_stats(p_job_key text, p_pay smallint)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with visible as (
    select s.score, s.job_key, s.pay, s.answers
    from public.submissions s
    where not s.hidden
  ),
  by_score as (
    select
      v.score,
      count(*) as all_n,
      count(*) filter (where v.job_key = p_job_key) as job_n,
      count(*) filter (where v.pay = p_pay) as pay_n
    from visible v
    group by v.score
  ),
  by_answer as (
    select q.question, q.answer, count(*) as n
    from visible v
    cross join lateral (
      values ('intern', v.answers ->> 'intern'), ('blame', v.answers ->> 'blame'), ('json', v.answers ->> 'json')
    ) as q(question, answer)
    where q.answer is not null
    group by q.question, q.answer
  )
  select jsonb_build_object(
    'as_of', now(),
    'scores', coalesce(
      (select jsonb_agg(jsonb_build_array(b.score, b.all_n, b.job_n, b.pay_n) order by b.score) from by_score b),
      '[]'::jsonb
    ),
    'answers', coalesce(
      (select jsonb_object_agg(a.question, a.counts)
       from (select question, jsonb_object_agg(answer, n) as counts from by_answer group by question) a),
      '{}'::jsonb
    )
  );
$$;

revoke execute on function public.room_stats(text, smallint) from public;
grant execute on function public.room_stats(text, smallint) to anon, authenticated, service_role;
