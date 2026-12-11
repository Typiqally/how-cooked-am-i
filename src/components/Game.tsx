"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chart } from "./Chart";
import { Leaderboard } from "./Leaderboard";
import { browserSupabase, PUBLIC_COLUMNS, type Submission } from "@/lib/supabase";
import {
  AI_TAGS,
  QUESTIONS,
  TIERS,
  answerExposure,
  gooseKm,
  optionFor,
  type Answers,
  type QuestionId,
} from "@/lib/quiz";

// Event-time clock reads, kept outside components so they never run during render.
const now = () => Date.now();
const elapsedSince = (t: number) => Date.now() - t;

type Phase = "intro" | "who" | "quiz" | "cooking" | "result";

const LOADING_LINES = [
  "Asking Claude if it could do your job… it said \"easily\".",
  "Searching your answers for the word \"synergy\"…",
  "Preheating the oven…",
  "Checking how far you live from a goose farm…",
  "Asking a plumber for a second opinion…",
];

export function Game() {
  const [phase, setPhase] = useState<Phase>("intro");
  const [people, setPeople] = useState<Submission[]>([]);
  const [me, setMe] = useState<Submission | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Live board: initial load + every new submission over Realtime.
  useEffect(() => {
    const sb = browserSupabase();
    let cancelled = false;
    sb.from("submissions").select(PUBLIC_COLUMNS).order("created_at", { ascending: false }).limit(500)
      .then(({ data }) => { if (!cancelled && data) setPeople(data as unknown as Submission[]); });
    const channel = sb.channel("submissions-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "submissions" }, (payload) => {
        const s = payload.new as Submission;
        setPeople((prev) => (prev.some((p) => p.id === s.id) ? prev : [s, ...prev]));
        setToast(`🔥 ${s.display_name} (${s.job}) just got ${s.score}% cooked`);
      })
      .subscribe();
    return () => { cancelled = true; sb.removeChannel(channel); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:py-12">
      {toast && (
        <div role="status" className="pop-in fixed inset-x-4 top-4 z-50 mx-auto max-w-md rounded-xl border border-flame/50 bg-card px-4 py-3 text-sm shadow-xl">
          {toast}
        </div>
      )}

      {phase === "intro" && <Intro count={people.length} onStart={() => setPhase("who")} />}
      {(phase === "who" || phase === "quiz" || phase === "cooking") && (
        <Quiz phase={phase} setPhase={setPhase} onDone={(s) => {
          setMe(s);
          setPeople((prev) => (prev.some((p) => p.id === s.id) ? prev : [s, ...prev]));
          setPhase("result");
        }} />
      )}
      {phase === "result" && me && <Result me={me} people={people} />}

      <section className="mt-14 space-y-4">
        <h2 className="text-2xl font-bold">The board <span className="text-muted text-base font-normal">· {people.length} cooked so far · live</span></h2>
        <Chart people={people} me={me} />
        <Leaderboard people={people} meId={me?.id} />
      </section>

      <footer className="mt-16 text-center text-xs text-muted">
        Built at Supabase Builder Day. Scores are vibes plus a bit of AI. Not career advice. The geese are real.
      </footer>
    </main>
  );
}

function Intro({ count, onStart }: { count: number; onStart: () => void }) {
  return (
    <section className="pop-in space-y-6 text-center">
      <p className="text-sm uppercase tracking-widest text-flame">The Class of 2026 is cooked. Are you?</p>
      <h1 className="text-5xl font-black leading-tight sm:text-7xl">How Cooked<br />Am I? 🔥</h1>
      <p className="mx-auto max-w-md text-lg text-muted">
        45 seconds. A few dumb questions. AI tells you how replaceable your job is, roasts you, and puts you on the board next to everyone else.
      </p>
      <button onClick={onStart} className="rounded-2xl bg-flame px-8 py-4 text-lg font-bold text-background transition-transform hover:scale-[1.03] active:scale-[0.98]">
        Cook me
      </button>
      <p className="text-sm text-muted">{count > 0 ? `${count} people already cooked.` : "Be the first to get cooked."} 🪿 The goose farm is always hiring.</p>
    </section>
  );
}

function Quiz({ phase, setPhase, onDone }: {
  phase: Phase;
  setPhase: (p: Phase) => void;
  onDone: (s: Submission) => void;
}) {
  const [name, setName] = useState("");
  const [job, setJob] = useState("");
  const [tasks, setTasks] = useState(["", "", ""]);
  const [consent, setConsent] = useState(true);
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [line, setLine] = useState(0);
  const startedAt = useRef<number>(0);
  const honeypot = useRef<HTMLInputElement>(null);

  useEffect(() => { startedAt.current = now(); }, []);
  useEffect(() => {
    if (phase !== "cooking") return;
    const t = setInterval(() => setLine((l) => (l + 1) % LOADING_LINES.length), 1600);
    return () => clearInterval(t);
  }, [phase]);

  // Live cook-o-meter from the answers so far.
  const meter = useMemo(() => {
    const filled = { beach: "half", ghost: "manager", blame: "email", repeat: "some", ...answers } as Answers;
    return answerExposure(filled);
  }, [answers]);

  async function submit(final: Partial<Answers>) {
    setPhase("cooking");
    setError(null);
    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name, job,
          tasks: tasks.map((t) => t.trim()).filter(Boolean),
          answers: final,
          consent,
          elapsedMs: elapsedSince(startedAt.current),
          website: honeypot.current?.value ?? "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something burned.");
      onDone(data.submission as Submission);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something burned.");
      setPhase("quiz");
    }
  }

  if (phase === "cooking") {
    return (
      <section className="pop-in space-y-4 py-16 text-center">
        <div className="text-6xl motion-safe:animate-bounce">🍳</div>
        <p className="text-xl font-semibold">{LOADING_LINES[line]}</p>
      </section>
    );
  }

  if (phase === "who") {
    const ready = name.trim() && job.trim() && consent;
    return (
      <section className="pop-in space-y-5">
        <h2 className="text-3xl font-black">First, who are we cooking?</h2>
        <Field label="Your name on the board" value={name} onChange={setName} placeholder="Jelle, or an alias" max={40} />
        <Field label="What do they pay you to do?" value={job} onChange={setJob} placeholder="Senior Vibe Officer, Excel whisperer…" max={60} />
        <div className="space-y-2">
          <p className="text-sm text-muted">What do you actually do all day? Not what&apos;s on your LinkedIn. (up to 3)</p>
          {tasks.map((t, i) => (
            <input key={i} value={t} maxLength={80} placeholder={["Answer emails", "Sit in meetings", "Make slides nobody reads"][i]}
              onChange={(e) => setTasks((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
              className="w-full rounded-xl border border-line bg-card px-4 py-3 outline-none focus:border-flame" />
          ))}
        </div>
        <input ref={honeypot} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        <label className="flex items-start gap-3 text-sm text-muted">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 accent-[#ff6a2b]" />
          Put me on the public board with my name, job, tasks and roast. (Required to play.)
        </label>
        <button disabled={!ready} onClick={() => { setStep(0); setPhase("quiz"); }}
          className="w-full rounded-2xl bg-flame py-4 text-lg font-bold text-background disabled:opacity-40">
          Start the quiz →
        </button>
      </section>
    );
  }

  const q = QUESTIONS[step];
  return (
    <section className="pop-in space-y-6" key={q.id}>
      <div className="space-y-2">
        <div className="flex justify-between text-sm text-muted">
          <span>Question {step + 1} of {QUESTIONS.length}</span>
          <span>Cook-o-meter {meter}% 🔥</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-card">
          <div className="h-full rounded-full bg-gradient-to-r from-ember to-flame transition-[width] duration-300" style={{ width: `${meter}%` }} />
        </div>
      </div>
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
      {step > 0 && <button onClick={() => setStep(step - 1)} className="text-sm text-muted">← back</button>}
    </section>
  );
}

function Field({ label, value, onChange, placeholder, max }: {
  label: string; value: string; onChange: (v: string) => void; placeholder: string; max: number;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-sm text-muted">{label}</span>
      <input value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-line bg-card px-4 py-3 text-lg outline-none focus:border-flame" />
    </label>
  );
}

function Result({ me, people }: { me: Submission; people: Submission[] }) {
  const tier = TIERS.find((t) => t.name === me.tier) ?? TIERS[0];
  const tag = AI_TAGS[me.ai_tag];
  const others = people.filter((p) => p.id !== me.id);
  const beat = others.filter((p) => p.score < me.score).length;
  const percentile = others.length ? Math.round((beat / others.length) * 100) : null;
  const km = gooseKm(me.exposure, me.pay);
  const verdict = `I'm ${me.score}% cooked by AI. ${tier.emoji} ${me.tier}. ${tag.emoji} ${tag.label}. 🪿 ${km} km from the goose farm.\n\n"${me.roast}"\n\nHow cooked are you?`;
  const shareUrl = typeof window !== "undefined" ? window.location.origin : "";
  const tweet = `https://x.com/intent/tweet?text=${encodeURIComponent(verdict)}&url=${encodeURIComponent(shareUrl)}`;
  const escape = optionFor("escape", me.escape_plan);

  return (
    <section className="pop-in space-y-8">
      <div className="space-y-3 text-center">
        <p className="text-sm uppercase tracking-widest text-muted">{me.display_name}, {me.job}</p>
        <div className="text-8xl font-black tabular-nums text-flame">{me.score}%</div>
        <p className="text-2xl font-bold">cooked · {tier.emoji} {me.tier}</p>
        <p className="text-muted">
          {tag.emoji} <b className="text-foreground">{tag.label}</b>: {tag.line}
          {me.ai_tag === "meat_proxy" && (
            <> <a href="https://meatproxy.me" target="_blank" rel="noreferrer" className="underline">What&apos;s a meat proxy?</a></>
          )}
        </p>
        <blockquote className="mx-auto max-w-xl rounded-2xl border border-line bg-card p-5 text-xl leading-snug">“{me.roast}”</blockquote>
        <p className="text-sm text-muted">
          {percentile !== null && <>More cooked than {percentile}% of the room. </>}
          🪿 You are {km} km from the goose farm.
        </p>
        <a href={tweet} target="_blank" rel="noreferrer"
          className="inline-block rounded-2xl bg-foreground px-6 py-3 font-bold text-background transition-transform hover:scale-[1.03]">
          𝕏 Post my verdict
        </a>
      </div>

      {me.task_scores.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-lg font-bold">Your tasks, judged</h3>
          {me.task_scores.map((t) => (
            <div key={t.task} className="flex items-center gap-3 rounded-xl border border-line bg-card p-3">
              <span className="w-12 shrink-0 text-right font-bold tabular-nums text-flame">{t.exposure}%</span>
              <div><div className="font-semibold">{t.task}</div><div className="text-sm text-muted">{t.reason}</div></div>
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
        <div className="rounded-xl border border-flame/40 bg-card p-4">
          <div className="font-bold">Quit. 🪿</div>
          <div className="text-sm text-muted">The nuclear option. Projected score: 0%. Geese: hostile.{escape?.id === "goose" ? " You already applied. Respect." : ""}</div>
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
