"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AppealCard } from "./AppealCard";
import { Chart } from "./Chart";
import { GooseParade, MAX_GEESE, type Goose } from "./GooseParade";
import { JobCountdown } from "./JobCountdown";
import { Leaderboard } from "./Leaderboard";
import { RoomPill, useRoomStats, YouVsRoom } from "./YouVsRoom";
import { StickerHero } from "./landing/StickerHero";
import { Egg } from "./ui/Egg";
import { DonenessBar, ErrorNote, FocusCard, StepDots, TopBar, ui } from "./ui/Flow";
import r from "./result.module.css";
import { CUSTOM_TASK_EMOJI, CUSTOM_TASK_MAX_LENGTH, MAX_CUSTOM_TASKS, cleanTaskLabel, taskKey } from "@/lib/custom-tasks";
import { liveEvents } from "@/lib/live-events";
import { browserSupabase, PUBLIC_COLUMNS, type Submission } from "@/lib/supabase";
import {
  AI_TAGS,
  ESCAPE_PLANS,
  QUESTIONS,
  TIERS,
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
  "Asking Claude if it could replace you… it said \"easily\".",
  "Searching your answers for \"synergy\"…",
  "Measuring your distance to the goose farm…",
  "Preheating the oven…",
];

const JOB_EXAMPLES = ["Excel whisperer", "Software engineer (for now)", "\"Founder\""];
/** Tap-to-fill answers; each matches a built-in chip set, so the next screen needs no AI call. */
const JOB_PICKS = ["Software engineer", "Designer", "Product manager", "Founder"];
/** For players without a job title, so nobody is stuck on the first screen. */
const NO_JOB_PICKS = ["Student", "Between jobs", "Retired", "Stay-at-home parent"];
/** Job step + task step + one per question. */
const TOTAL_STEPS = QUESTIONS.length + 2;

/**
 * Builder Day voting page. Override with NEXT_PUBLIC_VOTE_URL; set it to an empty string
 * to hide the button once voting closes.
 */
const VOTE_URL = process.env.NEXT_PUBLIC_VOTE_URL ?? "https://supabase.com/builderday/city/san-francisco/p/how-cooked-am-i-the-ai-job-roast";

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
  /** True when `me` is the player's entry from an earlier go, not one they just made. */
  const [returning, setReturning] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [geese, setGeese] = useState<Goose[]>([]);
  // The last copy of every entry we have seen, to tell what an update changed.
  const known = useRef(new Map<string, Submission>());
  const gooseKey = useRef(0);

  const remember = useCallback((rows: Submission[]) => {
    for (const s of rows) known.current.set(s.id, s);
  }, []);

  // One path for every changed entry, from Realtime or from this player's own action, so
  // each change is announced once however it arrives.
  const applyUpdate = useCallback((s: Submission) => {
    const events = liveEvents(known.current.get(s.id), s);
    known.current.set(s.id, s);
    setPeople((prev) => prev.map((p) => (p.id === s.id ? s : p)));
    setMe((m) => (m?.id === s.id ? s : m));
    for (const e of events) {
      if (e.kind === "goose") {
        setToast(`🪿 ${e.name} just applied to the goose farm`);
        setGeese((g) => [...g, { key: ++gooseKey.current, name: e.name }].slice(-MAX_GEESE));
      } else if (e.kind === "appeal") {
        setToast(`🧑‍⚖️ ${e.name} appealed their verdict. Denied. +${e.penalty}%`);
      } else if (e.kind === "retake") {
        setToast(`🔁 ${e.name} went back in the pan: ${e.score}% cooked`);
      }
    }
  }, []);
  const goneGoose = useCallback((key: number) => setGeese((g) => g.filter((x) => x.key !== key)), []);

  // Live board: initial load + every new or updated entry over Realtime.
  useEffect(() => {
    const sb = browserSupabase();
    let cancelled = false;
    sb.from("submissions").select(PUBLIC_COLUMNS).order("created_at", { ascending: false }).limit(500)
      .then(({ data }) => {
        if (cancelled || !data) return;
        const rows = data as unknown as Submission[];
        remember(rows);
        setPeople(rows);
      });
    sb.from("submissions").select("id", { count: "exact", head: true })
      .then(({ count }) => { if (!cancelled && count !== null) setTotal(count); });
    const channel = sb.channel("submissions-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "submissions" }, (payload) => {
        const s = payload.new as Submission;
        remember([s]);
        setPeople((prev) => (prev.some((p) => p.id === s.id) ? prev : [s, ...prev]));
        setTotal((t) => t + 1);
        setToast(`🔥 ${s.display_name} just got ${s.score}% cooked`);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "submissions" }, (payload) => {
        applyUpdate(payload.new as Submission);
      })
      .subscribe();
    return () => { cancelled = true; sb.removeChannel(channel); };
  }, [applyUpdate, remember]);

  // One entry per player: someone who already played goes to their result, and retakes from
  // there. If this fails, the quiz still works and a submit returns the stored entry anyway.
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/me", { signal: ctrl.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ submission: Submission | null }>) : null))
      .then((data) => {
        if (!data?.submission) return;
        remember([data.submission]);
        setMe(data.submission);
        setReturning(true);
        // Started before the lookup came back: skip the rest of the quiz.
        setPhase((p) => (p === "intro" ? p : "result"));
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [remember]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const onDone = (s: Submission, earlier: boolean) => {
    remember([s]);
    setMe(s);
    setReturning(earlier);
    // A retake comes back with the same id: replace that row so the board shows the new result.
    setPeople((prev) => (prev.some((p) => p.id === s.id) ? prev.map((p) => (p.id === s.id ? s : p)) : [s, ...prev]));
    setPhase("result");
  };

  // The quiz starts at the top of the page, wherever on the result the player was.
  const retake = () => {
    setPhase("job");
    window.scrollTo({ top: 0 });
  };

  return (
    <main className="mx-auto w-full max-w-[680px] flex-1 px-4 pb-12 pt-4 sm:pt-8">
      {toast && <div role="status" className={ui.toast}>{toast}</div>}
      <GooseParade geese={geese} onDone={goneGoose} />

      {phase === "intro" ? <StickerHero count={total} returning={returning} onStart={() => setPhase(me ? "result" : "job")} /> : <TopBar total={total} />}
      {(phase === "job" || phase === "tasks" || phase === "quiz" || phase === "cooking") && (
        <Quiz phase={phase} setPhase={setPhase} onDone={onDone} onCancel={me ? () => setPhase("result") : undefined} />
      )}
      {phase === "result" && me && <Result me={me} returning={returning} people={people} onUpdate={applyUpdate} onRetake={retake} />}

      <section id="board" className="mt-10 scroll-mt-4" aria-labelledby="board-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="board-title" className={`${ui.display} text-[32px] leading-none`}>The board</h2>
          <span className={ui.pill}><span className={ui.liveDot} aria-hidden="true" />live</span>
        </div>
        <Chart people={people} me={me} />
        <Leaderboard people={people} meId={me?.id} />
      </section>

      <footer className="mt-10 text-center text-[13px] text-muted">
        Built at Supabase Builder Day.{VOTE_URL && <> <a href={VOTE_URL} target="_blank" rel="noreferrer" className="underline">Vote for us</a>.</>} Scores are vibes plus a bit of AI. Not career advice. The geese are real.
      </footer>
    </main>
  );
}

function Quiz({ phase, setPhase, onDone, onCancel }: {
  phase: Phase;
  setPhase: (p: Phase) => void;
  onDone: (s: Submission, earlier: boolean) => void;
  /** Set when retaking: leaves the quiz for the player's current result, which stays as it is. */
  onCancel?: () => void;
}) {
  const [job, setJob] = useState("");
  const [example, setExample] = useState(0);
  const [set, setSet] = useState<ChipSet | null>(null);
  const [setFor, setSetFor] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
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

  /** Adds a typed task. One that is already on the checklist gets tapped instead. */
  function addTask() {
    const label = cleanTaskLabel(draft);
    const key = taskKey(label);
    if (!key) return;
    const chip = set?.chips.find((c) => taskKey(c.label) === key);
    if (chip) setPicked((p) => (p.includes(chip.id) ? p : [...p, chip.id]));
    else if (!custom.some((t) => taskKey(t) === key) && custom.length < MAX_CUSTOM_TASKS) setCustom((c) => [...c, label]);
    setDraft("");
  }

  async function submit(final: Partial<Answers>) {
    setPhase("cooking");
    setError(null);
    try {
      const data = await postJson<{ submission: Submission; alreadyCooked: boolean }>("/api/submit", {
        job: job.trim(),
        chipIds: picked,
        customTasks: custom,
        level: row.level,
        specialty: row.specialty,
        answers: final,
        elapsedMs: elapsedSince(startedAt.current),
        retake: Boolean(onCancel),
        website: honeypot.current?.value ?? "",
      });
      onDone(data.submission, data.alreadyCooked);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something burned.");
      setPhase("quiz");
    }
  }

  if (phase === "cooking") {
    return (
      <FocusCard className="py-12" live>
        <Egg size={190} wobble />
        <p className={`${ui.display} mx-auto mt-4 max-w-[20ch] text-[26px] leading-tight [text-wrap:balance]`}>{LOADING_LINES[line]}</p>
      </FocusCard>
    );
  }

  if (phase === "job") {
    return (
      <FocusCard labelledBy="q-job">
        <StepDots current={1} total={TOTAL_STEPS} label="Step" />
        <h1 id="q-job" className={ui.question}>What do you do?</h1>
        <form className="mt-6" onSubmit={(e) => { e.preventDefault(); if (job.trim()) { loadChips(); setPhase("tasks"); } }}>
          <input autoFocus value={job} maxLength={60} onChange={(e) => setJob(e.target.value)} onBlur={loadChips}
            aria-labelledby="q-job" placeholder={JOB_EXAMPLES[example]} className={ui.input} />
          <input ref={honeypot} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
          <div className={ui.examples}>
            {[...JOB_PICKS, ...NO_JOB_PICKS].map((p) => (
              <button key={p} type="button" className={ui.example} onClick={() => setJob(p)}>{p}</button>
            ))}
          </div>
          <button disabled={!job.trim()} className={ui.button}>Next →</button>
        </form>
        {onCancel && <button type="button" onClick={onCancel} className={ui.back}>← Keep my old result</button>}
      </FocusCard>
    );
  }

  if (phase === "tasks") {
    const count = picked.length + custom.length;
    return (
      <FocusCard labelledBy="q-tasks">
        <StepDots current={2} total={TOTAL_STEPS} label="Step" />
        <h1 id="q-tasks" className={ui.question}>What do you actually do all day?</h1>
        <p className={ui.hint} aria-live="polite">{set ? "Tap everything that applies, or add your own." : `Writing tasks for "${job}"…`}</p>
        {!set ? (
          <div className={`${ui.taskList} ${ui.skeleton}`} aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => <i key={i} />)}
          </div>
        ) : (
          <>
            {set.rows.map((rw) => (
              <div key={rw.id} className={ui.group} role="group" aria-labelledby={`row-${rw.id}`}>
                <span id={`row-${rw.id}`} className={`${ui.mono} ${ui.groupLabel}`}>{rw.prompt}</span>
                <div className={ui.chips}>
                  {rw.options.map((o) => (
                    <button key={o.id} type="button" aria-pressed={row[rw.id] === o.id} className={ui.chip}
                      onClick={() => setRow((prev) => ({ ...prev, [rw.id]: prev[rw.id] === o.id ? "" : o.id }))}>
                      {o.emoji} {o.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div className={ui.group} role="group" aria-labelledby="row-tasks">
              <span id="row-tasks" className={`${ui.mono} ${ui.groupLabel}`}>Tasks{count > 0 && ` · ${count} picked`}</span>
              <div className={ui.taskList}>
                {set.chips.map((ch) => {
                  const on = picked.includes(ch.id);
                  return (
                    <button key={ch.id} type="button" aria-pressed={on} className={ui.task}
                      onClick={() => setPicked((p) => (on ? p.filter((x) => x !== ch.id) : [...p, ch.id]))}>
                      <span className={ui.taskEmoji} aria-hidden="true">{ch.emoji}</span>
                      <span>{ch.label}</span>
                      <span className={ui.taskCheck} aria-hidden="true">
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                          <path d="M2.5 6.2 5 8.6l4.5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                    </button>
                  );
                })}
                {custom.map((t) => (
                  <button key={t} type="button" aria-pressed="true" aria-label={`Remove ${t}`} className={ui.task}
                    onClick={() => setCustom((c) => c.filter((x) => x !== t))}>
                    <span className={ui.taskEmoji} aria-hidden="true">{CUSTOM_TASK_EMOJI}</span>
                    <span>{t}</span>
                    <span className={ui.taskCheck} aria-hidden="true">
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                        <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                    </span>
                  </button>
                ))}
              </div>
              <form className={ui.addTask} onSubmit={(e) => { e.preventDefault(); addTask(); }}>
                <label htmlFor="add-task" className="sr-only">Add a task of your own</label>
                <input id="add-task" value={draft} maxLength={CUSTOM_TASK_MAX_LENGTH} onChange={(e) => setDraft(e.target.value)}
                  disabled={custom.length >= MAX_CUSTOM_TASKS} autoComplete="off" enterKeyHint="done"
                  placeholder={custom.length >= MAX_CUSTOM_TASKS ? `That's ${MAX_CUSTOM_TASKS}, plenty` : "Add your own task"}
                  className={`${ui.input} ${ui.inputSmall} min-w-0 flex-1`} />
                <button disabled={!taskKey(draft) || custom.length >= MAX_CUSTOM_TASKS} className={`${ui.button} ${ui.buttonAuto}`}>Add</button>
              </form>
            </div>
          </>
        )}
        <div className={ui.dock}>
          <button disabled={!set || count === 0} onClick={() => { setStep(0); setPhase("quiz"); }} className={ui.button}>
            That&apos;s me{count > 0 && ` (${count})`} →
          </button>
        </div>
        <button type="button" onClick={() => setPhase("job")} className={ui.back}>← Back</button>
      </FocusCard>
    );
  }

  const q = QUESTIONS[step];
  return (
    <FocusCard key={q.id} labelledBy={`q-${q.id}`}>
      <StepDots current={step + 3} total={TOTAL_STEPS} label="Question" />
      <h1 id={`q-${q.id}`} className={ui.question}>{q.prompt}</h1>
      <div className={ui.tiles} role="group" aria-labelledby={`q-${q.id}`}>
        {q.options.map((o) => (
          <button key={o.id} type="button" className={ui.tile}
            onClick={() => {
              const next = { ...answers, [q.id as QuestionId]: o.id };
              setAnswers(next);
              if (step + 1 < QUESTIONS.length) setStep(step + 1);
              else submit(next);
            }}>
            <span className={ui.tileEmoji} aria-hidden="true">{o.emoji}</span>
            {o.label}
          </button>
        ))}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="button" onClick={() => (step > 0 ? setStep(step - 1) : setPhase("tasks"))} className={ui.back}>← Back</button>
      {error && onCancel && <button type="button" onClick={onCancel} className={ui.back}>Keep my old result</button>}
    </FocusCard>
  );
}

function Result({ me, returning, people, onUpdate, onRetake }: {
  me: Submission;
  returning: boolean;
  people: Submission[];
  onUpdate: (s: Submission) => void;
  onRetake: () => void;
}) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tier = TIERS.find((t) => t.name === me.tier) ?? TIERS[0];
  const tag = AI_TAGS[me.ai_tag];
  // Refetch the room's counts whenever someone new lands on the board.
  const room = useRoomStats(me, people.length);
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

  async function appeal(plea: string) {
    const data = await postJson<{ submission: Submission }>("/api/appeal", { plea });
    onUpdate(data.submission);
  }

  // The tips are written per player at submit time; quitting is the one option everyone gets.
  const uncook = [...me.uncook, { title: "Quit. 🪿", line: "The nuclear option. Projected score: 0%. Geese: hostile." }];

  return (
    <>
      <FocusCard labelledBy="verdict">
        <p className={r.who}>{me.display_name}</p>
        {returning && <p className={r.again}>Welcome back. This is your result from last time.</p>}
        <h1 id="verdict" className={`${r.big} ${ui.num}`}>{me.score}% cooked<span aria-hidden="true">.</span></h1>
        <p className={r.roast}>“{me.roast}”</p>
        <DonenessBar score={me.score} tierName={me.tier} />
        <ul className={r.facts}>
          <li className={ui.pill}>{tag.emoji} {tag.label}</li>
          <RoomPill state={room.state} me={me} />
          <li className={ui.pill}>🪿 {km} km to the goose farm</li>
          {jason && <li className={ui.pill}>🪪 Jason detected</li>}
          <JobCountdown score={me.score} createdAt={me.created_at} />
        </ul>
        {me.ai_tag === "meat_proxy" && (
          <p className={r.extra}>
            🥩 Meat proxy: {tag.line}{" "}
            <a href="https://meatproxy.me" target="_blank" rel="noreferrer">What&apos;s a meat proxy?</a>
          </p>
        )}
        <div className={r.acts}>
          <a href={tweet} target="_blank" rel="noreferrer" className={`${ui.button} ${ui.buttonInk}`}>𝕏 Post my verdict</a>
          {VOTE_URL && (
            <a href={VOTE_URL} target="_blank" rel="noreferrer" className={ui.button}>
              🔥 Cooked? Vote for us on Builder Day
            </a>
          )}
          <div className={r.two}>
            <a href="#escape" className={`${ui.button} ${ui.buttonGhost}`}>🪿 Escape plan</a>
            <a href="#board" className={`${ui.button} ${ui.buttonGhost}`}>The board ↓</a>
          </div>
          <button type="button" onClick={onRetake} className={`${ui.button} ${ui.buttonGhost}`}>🔁 Retake the quiz</button>
          <p className={r.retakeNote}>Your new result replaces this one on the board.</p>
        </div>
      </FocusCard>

      <YouVsRoom state={room.state} retry={room.retry} me={me} />

      <section id="escape" className={`${ui.panel} scroll-mt-4`} aria-labelledby="escape-title">
        <h2 id="escape-title" className={ui.panelTitle}>Pick your escape plan</h2>
        <p className={ui.panelLead}>It shows on your post on the board.</p>
        <div className={`${ui.chips} ${ui.chipsStart} mt-3`}>
          {ESCAPE_PLANS.map((p) => (
            <button key={p.id} type="button" disabled={saving} aria-pressed={me.escape_plan === p.id} className={ui.chip}
              onClick={() => claim({ escape: p.id })}>
              {p.emoji} {p.label}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) claim({ name }); }} className="mt-5">
          <label htmlFor="board-name" className="block font-semibold">Put your name on the board <span className="font-normal text-muted">(optional)</span></label>
          <div className="mt-2 flex gap-2">
            <input id="board-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Your name"
              className={`${ui.input} ${ui.inputSmall} min-w-0 flex-1`} />
            <button disabled={saving || !name.trim()} className={`${ui.button} ${ui.buttonAuto}`}>Save</button>
          </div>
        </form>
        {error && <ErrorNote>{error}</ErrorNote>}
      </section>

      <AppealCard me={me} appeal={appeal} />

      <ScoreBreakdownCard me={me} />

      {me.task_scores.length > 0 && (
        <section className={ui.panel} aria-labelledby="tasks-title">
          <h2 id="tasks-title" className={ui.panelTitle}>Your tasks, judged</h2>
          <p className={ui.panelLead}>How much of each one AI already does.</p>
          <ul className="mt-2">
            {[...me.task_scores].sort((a, b) => b.exposure - a.exposure).map((t) => (
              <li key={t.task} className={r.task}>
                <span>{t.task}</span>
                <b className={ui.num}>{t.exposure}%</b>
                <span className={r.taskBar} aria-hidden="true"><i style={{ width: `${t.exposure}%` }} /></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={ui.panel} aria-labelledby="uncook-title">
        <h2 id="uncook-title" className={ui.panelTitle}>Uncook yourself</h2>
        <ol className="mt-2">
          {uncook.map((u, i) => (
            <li key={`${i}-${u.title}`} className={r.uncook}>
              <span className={r.uncookNum} aria-hidden="true">{i + 1}</span>
              <b>{u.title}</b>
              <span>{u.line}</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");

/** Where the score comes from: the tasks set the base, every answer adds or subtracts. */
function ScoreBreakdownCard({ me }: { me: Submission }) {
  const { parts, raw, score, judged } = storedBreakdown({
    exposure: me.exposure,
    score: me.score,
    taskCount: me.task_scores.length,
    answers: me.answers,
  });
  const rows = [
    ...parts.map((p, i) => ({ key: p.id, emoji: p.emoji, label: p.label, detail: p.detail, reason: p.reason, value: i === 0 ? String(p.points) : signed(p.points), points: i === 0 ? 0 : p.points })),
    ...(raw !== score
      ? [{ key: "cap", emoji: raw > 100 ? "🧯" : "🧊", label: raw > 100 ? "Capped at 100" : "Floored at 0", detail: `You actually scored ${raw}`, reason: undefined, value: signed(score - raw), points: 0 }]
      : []),
  ];

  return (
    <section className={ui.panel} aria-labelledby="breakdown-title">
      <h2 id="breakdown-title" className={ui.panelTitle}>Where your cooked comes from</h2>
      <p className={ui.panelLead}>
        {judged
          ? "Your tasks set the base. The AI judged what each answer adds or takes off for your job."
          : "Your tasks set the base. Every answer adds or takes off points."}
      </p>
      <ul className="mt-2">
        {rows.map((row) => (
          <li key={row.key} className={r.part}>
            <span className={r.partEmoji} aria-hidden="true">{row.emoji}</span>
            <span className="min-w-0">
              <b className="block">{row.label}</b>
              <span className={r.partDetail}>{row.detail}</span>
              {row.reason && <span className={r.partReason}>{row.reason}</span>}
            </span>
            <b className={`${r.partValue} ${ui.num} ${row.points > 0 ? r.up : ""}`}>{row.value}</b>
          </li>
        ))}
        <li className={r.partTotal}>
          <span>Total</span>
          <b className={ui.num}>{score}% cooked</b>
        </li>
      </ul>
    </section>
  );
}
