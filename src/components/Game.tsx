"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chart } from "./Chart";
import { Leaderboard } from "./Leaderboard";
import { StickerHero } from "./landing/StickerHero";
import { browserSupabase, PUBLIC_COLUMNS, type Submission } from "@/lib/supabase";
import {
  AI_TAGS,
  ESCAPE_PLANS,
  QUESTIONS,
  TIERS,
  cookedScore,
  escapeFor,
  gooseKm,
  storedBreakdown,
  type Answers,
  type ChipSet,
  type QuestionId,
} from "@/lib/quiz";

// Event-time clock reads, kept outside components so they never run during render.
const now = () => Date.now();
const elapsedSince = (t: number) => Date.now() - t;

type Phase = "intro" | "job" | "tasks" | "quiz" | "cooking" | "result";

const LOADING_LINES = [
  "Asking Claude if it could do your job… it said \"easily\".",
  "Searching your answers for \"synergy\"…",
  "Measuring your distance to the goose farm…",
  "Preheating the oven…",
];

const JOB_EXAMPLES = ["Excel whisperer", "Software engineer (for now)", "\"Founder\""];

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something burned.");
  return data as T;
}

export function Game() {
  const [phase, setPhase] = useState<Phase>("intro");
  const [people, setPeople] = useState<Submission[]>([]);
  const [total, setTotal] = useState(0);
  const [me, setMe] = useState<Submission | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Live board: initial load + every new or updated entry over Realtime.
  useEffect(() => {
    const sb = browserSupabase();
    let cancelled = false;
    sb.from("submissions").select(PUBLIC_COLUMNS).order("created_at", { ascending: false }).limit(500)
      .then(({ data }) => { if (!cancelled && data) setPeople(data as unknown as Submission[]); });
    sb.from("submissions").select("id", { count: "exact", head: true })
      .then(({ count }) => { if (!cancelled && count !== null) setTotal(count); });
    const channel = sb.channel("submissions-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "submissions" }, (payload) => {
        const s = payload.new as Submission;
        setPeople((prev) => (prev.some((p) => p.id === s.id) ? prev : [s, ...prev]));
        setTotal((t) => t + 1);
        setToast(`🔥 ${s.display_name} just got ${s.score}% cooked`);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "submissions" }, (payload) => {
        const s = payload.new as Submission;
        setPeople((prev) => prev.map((p) => (p.id === s.id ? s : p)));
        setMe((m) => (m?.id === s.id ? s : m));
        if (s.escape_plan === "goose") setToast(`🪿 ${s.display_name} just applied to the goose farm`);
      })
      .subscribe();
    return () => { cancelled = true; sb.removeChannel(channel); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const onDone = (s: Submission) => {
    setMe(s);
    setPeople((prev) => (prev.some((p) => p.id === s.id) ? prev : [s, ...prev]));
    setPhase("result");
  };

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:py-12">
      {toast && (
        <div role="status" className="pop-in fixed inset-x-4 top-4 z-50 mx-auto max-w-md rounded-xl border border-flame/50 bg-card px-4 py-3 text-sm shadow-xl">
          {toast}
        </div>
      )}

      {phase === "intro" && <StickerHero count={total} onStart={() => setPhase("job")} />}
      {(phase === "job" || phase === "tasks" || phase === "quiz" || phase === "cooking") && (
        <Quiz phase={phase} setPhase={setPhase} onDone={onDone} />
      )}
      {phase === "result" && me && <Result me={me} people={people} onUpdate={setMe} />}

      <section className="mt-14 space-y-4">
        <h2 className="text-2xl font-bold">The board <span className="text-base font-normal text-muted">· {total} cooked so far · live</span></h2>
        <Chart people={people} me={me} />
        <Leaderboard people={people} meId={me?.id} />
      </section>

      <footer className="mt-16 text-center text-xs text-muted">
        Built at Supabase Builder Day. Scores are vibes plus a bit of AI. Not career advice. The geese are real.
      </footer>
    </main>
  );
}

function Quiz({ phase, setPhase, onDone }: {
  phase: Phase;
  setPhase: (p: Phase) => void;
  onDone: (s: Submission) => void;
}) {
  const [job, setJob] = useState("");
  const [example, setExample] = useState(0);
  const [set, setSet] = useState<ChipSet | null>(null);
  const [setFor, setSetFor] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [row, setRow] = useState<Record<string, string>>({});
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [line, setLine] = useState(0);
  const startedAt = useRef<number>(0);
  const honeypot = useRef<HTMLInputElement>(null);

  useEffect(() => { startedAt.current = now(); }, []);
  useEffect(() => {
    const t = setInterval(() => setExample((e) => (e + 1) % JOB_EXAMPLES.length), 1800);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (phase !== "cooking") return;
    const t = setInterval(() => setLine((l) => (l + 1) % LOADING_LINES.length), 1500);
    return () => clearInterval(t);
  }, [phase]);

  // Fetch chips as soon as the job field is left, so the next screen is instant.
  async function loadChips(): Promise<void> {
    const j = job.trim();
    if (!j || j === setFor) return;
    setSetFor(j);
    setPicked([]);
    setRow({});
    try {
      const res = await fetch(`/api/tasks?job=${encodeURIComponent(j)}`);
      if (res.ok) setSet(await res.json());
    } catch {
      /* the tasks screen shows a retry state */
    }
  }

  const chips = useMemo(() => (set ? set.chips.filter((c) => picked.includes(c.id)) : []), [set, picked]);
  const levelMod = set?.rows.find((r) => r.id === "level")?.options.find((o) => o.id === row.level)?.mod ?? 0;
  const meter = cookedScore(chips, answers, levelMod);

  async function submit(final: Partial<Answers>) {
    setPhase("cooking");
    setError(null);
    try {
      const data = await postJson<{ submission: Submission }>("/api/submit", {
        job: job.trim(),
        chipIds: picked,
        level: row.level,
        specialty: row.specialty,
        answers: final,
        elapsedMs: elapsedSince(startedAt.current),
        website: honeypot.current?.value ?? "",
      });
      onDone(data.submission);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something burned.");
      setPhase("quiz");
    }
  }

  const Meter = (
    <div className="space-y-2">
      <div className="flex justify-between text-sm text-muted">
        <span>{phase === "job" ? 1 : phase === "tasks" ? 2 : step + 3} of {QUESTIONS.length + 2}</span>
        <span>{meter}% cooked 🔥</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-card">
        <div className="h-full rounded-full bg-gradient-to-r from-ember to-flame transition-[width] duration-300" style={{ width: `${meter}%` }} />
      </div>
    </div>
  );

  if (phase === "cooking") {
    return (
      <section className="pop-in space-y-4 py-16 text-center">
        <div className="text-6xl motion-safe:animate-bounce">🍳</div>
        <p className="text-xl font-semibold">{LOADING_LINES[line]}</p>
      </section>
    );
  }

  if (phase === "job") {
    return (
      <section className="pop-in space-y-6">
        {Meter}
        <h2 className="text-3xl font-black leading-tight sm:text-4xl">What do they pay you to do?</h2>
        <form onSubmit={(e) => { e.preventDefault(); if (job.trim()) { loadChips(); setPhase("tasks"); } }} className="space-y-4">
          <input autoFocus value={job} maxLength={60} onChange={(e) => setJob(e.target.value)} onBlur={loadChips}
            placeholder={JOB_EXAMPLES[example]}
            className="w-full rounded-2xl border border-line bg-card px-5 py-4 text-xl outline-none focus:border-flame" />
          <input ref={honeypot} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
          <button disabled={!job.trim()} className="w-full rounded-2xl bg-flame py-4 text-lg font-bold text-background disabled:opacity-40">
            Next →
          </button>
        </form>
      </section>
    );
  }

  if (phase === "tasks") {
    return (
      <section className="pop-in space-y-6">
        {Meter}
        <div>
          <h2 className="text-3xl font-black leading-tight sm:text-4xl">What do you actually do all day?</h2>
          <p className="mt-1 text-muted">Tap everything that applies.</p>
        </div>
        {!set ? (
          <p className="py-8 text-center text-muted motion-safe:animate-pulse">Writing tasks for a {job}…</p>
        ) : (
          <>
            {set.rows.map((r) => (
              <div key={r.id} className="space-y-2">
                <p className="text-sm text-muted">{r.prompt}</p>
                <div className="flex flex-wrap gap-2">
                  {r.options.map((o) => (
                    <button key={o.id} onClick={() => setRow((prev) => ({ ...prev, [r.id]: prev[r.id] === o.id ? "" : o.id }))}
                      className={`rounded-full border px-3 py-1.5 text-sm ${row[r.id] === o.id ? "border-flame bg-flame text-background font-semibold" : "border-line"}`}>
                      {o.emoji} {o.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {set.chips.map((ch) => {
                const on = picked.includes(ch.id);
                return (
                  <button key={ch.id} onClick={() => setPicked((p) => (on ? p.filter((x) => x !== ch.id) : [...p, ch.id]))}
                    className={`rounded-2xl border px-4 py-2.5 text-left transition-colors ${on ? "border-flame bg-flame/15" : "border-line bg-card hover:border-flame/60"}`}>
                    {ch.emoji} {ch.label}
                  </button>
                );
              })}
            </div>
            <button disabled={picked.length === 0} onClick={() => { setStep(0); setPhase("quiz"); }}
              className="w-full rounded-2xl bg-flame py-4 text-lg font-bold text-background disabled:opacity-40">
              That&apos;s me →
            </button>
          </>
        )}
        <button onClick={() => setPhase("job")} className="text-sm text-muted">← back</button>
      </section>
    );
  }

  const q = QUESTIONS[step];
  return (
    <section className="pop-in space-y-6" key={q.id}>
      {Meter}
      <h2 className="text-3xl font-black leading-tight sm:text-4xl">{q.prompt}</h2>
      <div className="grid gap-3">
        {q.options.map((o) => (
          <button key={o.id}
            onClick={() => {
              const next = { ...answers, [q.id as QuestionId]: o.id };
              setAnswers(next);
              if (step + 1 < QUESTIONS.length) setStep(step + 1);
              else submit(next);
            }}
            className="flex items-center gap-4 rounded-2xl border border-line bg-card px-5 py-4 text-left text-lg transition-colors hover:border-flame active:scale-[0.99]">
            <span className="text-3xl">{o.emoji}</span>{o.label}
          </button>
        ))}
      </div>
      {error && <p className="text-center text-flame">{error}</p>}
      <button onClick={() => (step > 0 ? setStep(step - 1) : setPhase("tasks"))} className="text-sm text-muted">← back</button>
    </section>
  );
}

function Result({ me, people, onUpdate }: { me: Submission; people: Submission[]; onUpdate: (s: Submission) => void }) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tier = TIERS.find((t) => t.name === me.tier) ?? TIERS[0];
  const tag = AI_TAGS[me.ai_tag];
  const others = people.filter((p) => p.id !== me.id);
  const beat = others.filter((p) => p.score < me.score).length;
  const percentile = others.length ? Math.round((beat / others.length) * 100) : null;
  const km = gooseKm(me.exposure, me.pay);
  const escape = escapeFor(me.escape_plan);
  const jason = me.answers.json === "iam";
  const verdict = `I'm ${me.score}% cooked by AI. ${tier.emoji} ${me.tier}. ${tag.emoji} ${tag.label}.${escape ? ` Escape plan: ${escape.emoji} ${escape.label}.` : ""} 🪿 ${km} km from the goose farm.\n\n"${me.roast}"\n\nHow cooked are you?`;
  const shareUrl = typeof window !== "undefined" ? window.location.origin : "";
  const tweet = `https://x.com/intent/tweet?text=${encodeURIComponent(verdict)}&url=${encodeURIComponent(shareUrl)}`;

  async function claim(body: { name?: string; escape?: string }) {
    setSaving(true);
    setError(null);
    try {
      const data = await postJson<{ submission: Submission }>("/api/claim", body);
      onUpdate(data.submission);
      if (body.name !== undefined) setName("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something burned.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="pop-in space-y-8">
      <div className="space-y-3 text-center">
        <p className="text-sm uppercase tracking-widest text-muted">{me.display_name}</p>
        <div className="text-8xl font-black tabular-nums text-flame">{me.score}%</div>
        <p className="text-2xl font-bold">cooked · {tier.emoji} {me.tier}</p>
        <p className="text-muted">
          {tag.emoji} <b className="text-foreground">{tag.label}</b>: {tag.line}
          {me.ai_tag === "meat_proxy" && (
            <> <a href="https://meatproxy.me" target="_blank" rel="noreferrer" className="underline">What&apos;s a meat proxy?</a></>
          )}
        </p>
        {jason && <p className="font-semibold">🪪 Jason detected.</p>}
        <blockquote className="mx-auto max-w-xl rounded-2xl border border-line bg-card p-5 text-xl leading-snug">“{me.roast}”</blockquote>
        <p className="text-sm text-muted">
          {percentile !== null && <>More cooked than {percentile}% of the room. </>}
          🪿 You are {km} km from the goose farm.
        </p>
      </div>

      <div className="space-y-3 rounded-2xl border border-flame/40 bg-card p-5">
        <h3 className="text-lg font-bold">Your escape plan:</h3>
        <div className="flex flex-wrap gap-2">
          {ESCAPE_PLANS.map((p) => (
            <button key={p.id} disabled={saving} onClick={() => claim({ escape: p.id })}
              className={`rounded-full border px-4 py-2 ${me.escape_plan === p.id ? "border-flame bg-flame text-background font-semibold" : "border-line hover:border-flame"}`}>
              {p.emoji} {p.label}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) claim({ name }); }} className="flex gap-2">
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Put your name on the board (optional)"
            className="min-w-0 flex-1 rounded-xl border border-line bg-background px-4 py-2.5 outline-none focus:border-flame" />
          <button disabled={saving || !name.trim()} className="rounded-xl bg-flame px-4 font-bold text-background disabled:opacity-40">Save</button>
        </form>
        {error && <p className="text-sm text-flame">{error}</p>}
        <a href={tweet} target="_blank" rel="noreferrer"
          className="block rounded-2xl bg-foreground px-6 py-3 text-center font-bold text-background transition-transform hover:scale-[1.02]">
          𝕏 Post my verdict
        </a>
      </div>

      <ScoreBreakdownCard me={me} />

      {me.task_scores.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-lg font-bold">Your tasks, judged</h3>
          {[...me.task_scores].sort((a, b) => b.exposure - a.exposure).map((t) => (
            <div key={t.task} className="flex items-center gap-3 rounded-xl border border-line bg-card p-3">
              <span className="w-12 shrink-0 text-right font-bold tabular-nums text-flame">{t.exposure}%</span>
              <div className="font-semibold">{t.task}</div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <h3 className="text-lg font-bold">Uncook yourself</h3>
        {me.uncook.map((u) => (
          <div key={u.title} className="rounded-xl border border-line bg-card p-4">
            <div className="font-bold">{u.title}</div>
            <div className="text-sm text-muted">{u.line}</div>
          </div>
        ))}
        <div className="rounded-xl border border-line bg-card p-4">
          <div className="font-bold">Quit. 🪿</div>
          <div className="text-sm text-muted">The nuclear option. Projected score: 0%. Geese: hostile.</div>
        </div>
        {me.tier === "Permanent Underclass" && (
          <div className="rounded-xl border border-line bg-card p-4">
            <div className="font-bold">Start the podcast.</div>
            <div className="text-sm text-muted">You have two years.</div>
          </div>
        )}
      </div>
    </section>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");

/** Where the score comes from: the tasks set the base, every answer adds or subtracts. */
function ScoreBreakdownCard({ me }: { me: Submission }) {
  const { parts, raw, score } = storedBreakdown({
    exposure: me.exposure,
    score: me.score,
    taskCount: me.task_scores.length,
    answers: me.answers,
  });
  const rows = [
    ...parts.map((p, i) => ({ key: p.id, emoji: p.emoji, label: p.label, detail: p.detail, value: i === 0 ? String(p.points) : signed(p.points), points: i === 0 ? 0 : p.points })),
    ...(raw !== score
      ? [{ key: "cap", emoji: raw > 100 ? "🧯" : "🧊", label: raw > 100 ? "Capped at 100" : "Floored at 0", detail: `You actually scored ${raw}`, value: signed(score - raw), points: 0 }]
      : []),
  ];

  return (
    <div className="space-y-2">
      <h3 className="text-lg font-bold">Where your cooked comes from</h3>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-3 px-4 py-3">
            <span className="text-2xl" aria-hidden>{r.emoji}</span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{r.label}</div>
              <div className="truncate text-sm text-muted">{r.detail}</div>
            </div>
            <span className={`shrink-0 text-lg font-bold tabular-nums ${r.points > 0 ? "text-flame" : r.points < 0 ? "text-ember" : "text-foreground"}`}>
              {r.value}
            </span>
          </li>
        ))}
        <li className="flex items-center justify-between bg-background/40 px-4 py-3 font-bold">
          <span>Total</span>
          <span className="text-xl tabular-nums text-flame">{score}% cooked</span>
        </li>
      </ul>
    </div>
  );
}
