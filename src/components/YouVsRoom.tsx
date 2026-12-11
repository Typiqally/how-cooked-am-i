// Client-only: rendered inside Game, which is the "use client" entry.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { normalizeJob } from "@/lib/job-key";
import { optionFor, QUESTIONS, TIERS } from "@/lib/quiz";
import {
  groupView,
  othersOnly,
  RARE_ANSWER_PCT,
  ROOM_QUESTIONS,
  sameAnswerShare,
  type GroupView,
  type RoomGroup,
  type RoomStats,
} from "@/lib/room";
import type { Submission } from "@/lib/supabase";
import { ui } from "./ui/Flow";
import styles from "./room.module.css";

const FETCH_TIMEOUT_MS = 8000;
// New entries can arrive every second in a packed room: refresh at most this often, never starve.
const REFRESH_MIN_INTERVAL_MS = 2500;

export type RoomState = { status: "loading" } | { status: "error" } | { status: "ready"; stats: RoomStats };

/**
 * Counts for the viewer's room, job and pay band, with the viewer taken out.
 * Refetches (without flashing a loader) whenever `refreshKey` changes, e.g. when someone new joins the board.
 */
export function useRoomStats(me: Submission, refreshKey: number): { state: RoomState; retry: () => void } {
  const [state, setState] = useState<RoomState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const lastStart = useRef(0);
  const lastAttempt = useRef(attempt);
  const url = `/api/room?${new URLSearchParams({ job: normalizeJob(me.job), pay: String(me.pay) })}`;

  useEffect(() => {
    const controller = new AbortController();
    // Throttle, not debounce: the wait counts from the last fetch, so a steady stream of new
    // entries still refreshes every interval. The first load and "Try again" go right away.
    const retried = lastAttempt.current !== attempt;
    lastAttempt.current = attempt;
    const delay = retried || lastStart.current === 0 ? 0 : Math.max(0, lastStart.current + REFRESH_MIN_INTERVAL_MS - Date.now());
    const timer = setTimeout(async () => {
      lastStart.current = Date.now();
      try {
        const res = await fetch(url, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]) });
        if (!res.ok) throw new Error(`room ${res.status}`);
        const stats = (await res.json()) as RoomStats;
        if (!stats?.scores?.all || stats.scores.all.length !== 101) throw new Error("room: bad shape");
        setState({ status: "ready", stats });
      } catch (e) {
        if (controller.signal.aborted) return;
        console.warn(JSON.stringify({ event: "room_fetch_failed", message: e instanceof Error ? e.message : String(e) }));
        // Keep showing older numbers on a failed refresh; only an empty panel turns into an error.
        setState((prev) => (prev.status === "ready" ? prev : { status: "error" }));
      }
    }, delay);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [url, refreshKey, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((a) => a + 1);
  }, []);
  return { state, retry };
}

/** The viewer's numbers per group, computed once per stats update. */
function useViews(state: RoomState, me: Submission) {
  return useMemo(() => {
    if (state.status !== "ready") return null;
    const others = othersOnly(state.stats, {
      score: me.score,
      createdAt: me.created_at,
      answers: { intern: str(me.answers.intern), blame: str(me.answers.blame), json: str(me.answers.json) },
    });
    const view = (g: RoomGroup) => groupView(others.scores[g], me.score);
    return { all: view("all"), job: view("job"), pay: view("pay"), answers: others.answers };
  }, [state, me.score, me.created_at, me.answers]);
}

const str = (v: unknown) => (typeof v === "string" ? v : null);

/** The "more cooked than X% of the room" pill on the verdict card; links down to the full comparison. */
export function RoomPill({ state, me }: { state: RoomState; me: Submission }) {
  const views = useViews(state, me);
  if (state.status === "error") return null;
  const text = !views
    ? "sizing up the room…"
    : views.all.percentile === null
      ? "first one in the pan"
      : views.all.allTied
        ? "tied with the whole room"
        : `more cooked than ${views.all.percentile}% of the room`;
  return (
    <li>
      <a href="#room" className={`${ui.pill} ${styles.pillLink}`}>{text} <span aria-hidden="true">↓</span></a>
    </li>
  );
}

const GROUP_PHRASE: Record<RoomGroup, string> = {
  all: "the room",
  job: "people with your job",
  pay: "people paid like you",
};

export function YouVsRoom({ state, retry, me }: { state: RoomState; retry: () => void; me: Submission }) {
  const [group, setGroup] = useState<RoomGroup>("all");
  const views = useViews(state, me);
  const payOption = optionFor("pay", String(me.pay));
  const tabs: { id: RoomGroup; label: string }[] = [
    { id: "all", label: "Everyone" },
    { id: "job", label: me.job },
    { id: "pay", label: `Paid like you ${payOption?.emoji ?? ""}`.trim() },
  ];

  return (
    <section id="room" className={`${ui.panel} scroll-mt-4`} aria-labelledby="room-title" aria-busy={state.status === "loading"}>
      <h2 id="room-title" className={ui.panelTitle}>You vs the room</h2>
      <p className={ui.panelLead}>Where your score sits among everyone who took it.</p>

      {state.status === "loading" && (
        <div className={styles.loading} aria-label="Loading the room">
          <i className={styles.skelLine} />
          <i className={styles.skelChart} />
        </div>
      )}

      {state.status === "error" && (
        <p className={styles.error} role="alert">
          <span>Couldn&apos;t load the room. Your score is saved.</span>
          <button type="button" className={ui.pill} onClick={retry}>Try again</button>
        </p>
      )}

      {views && (
        <>
          <div className={styles.groups} role="group" aria-label="Compare with">
            {tabs.map((t) => (
              <button key={t.id} type="button" aria-pressed={group === t.id} className={styles.group} onClick={() => setGroup(t.id)}>
                <span className={styles.groupLabel}>{t.label}</span>
                <small className={ui.num}>{views[t.id].n}</small>
              </button>
            ))}
          </div>
          <GroupPanel view={views[group]} group={group} me={me} />
          <AnsweredLikeYou counts={views.answers} me={me} others={views.all.others} />
        </>
      )}
    </section>
  );
}

function GroupPanel({ view, group, me }: { view: GroupView; group: RoomGroup; me: Submission }) {
  if (view.others === 0) return <Alone group={group} me={me} />;
  return (
    <div aria-live="polite">
      <div className={styles.headline}>
        <span className={`${styles.headlineNum} ${ui.num}`}>{view.allTied ? "=" : `${view.percentile}%`}</span>
        <p>
          {view.allTied
            ? `Exactly as cooked as ${GROUP_PHRASE[group]}. All ${view.n} of you, ${me.score}%.`
            : `of ${GROUP_PHRASE[group]} ${group === "all" ? "is" : "are"} less cooked than you.${view.tied ? ` Tied with ${view.tied}.` : ""}`}
        </p>
      </div>
      <Histogram view={view} score={me.score} />
      <p className={`${styles.summary} ${ui.num}`}>
        {view.n} people <span aria-hidden="true">·</span> avg {view.average}% <span aria-hidden="true">·</span> you{" "}
        {me.score >= view.average ? "+" : "−"}{Math.abs(me.score - view.average)} vs avg <span aria-hidden="true">·</span> #{view.rank} most cooked
      </p>
    </div>
  );
}

function Histogram({ view, score }: { view: GroupView; score: number }) {
  const max = Math.max(...view.buckets);
  const pct = (n: number) => (n / max) * 100;
  const label = `${view.n} people by score in steps of 10. You are in the ${view.myBucket * 10} to ${view.myBucket === 9 ? 100 : view.myBucket * 10 + 9} bar. Average ${view.average}%.`;
  return (
    <>
      <div className={styles.hist} role="img" aria-label={label}>
        {view.buckets.map((n, i) => (
          <i
            key={i}
            className={`${styles.bar} ${i === view.myBucket ? styles.mine : ""} ${n === 0 ? styles.zero : ""}`}
            style={{ height: n ? `${Math.max(6, pct(n))}%` : 0 }}
          />
        ))}
        <span className={styles.avg} style={{ left: `${Math.min(99.5, view.average)}%` }}>
          <span>avg {view.average}%</span>
        </span>
        <span className={styles.flag} style={{ left: `${(view.myBucket + 0.5) * 10}%`, bottom: `${pct(view.buckets[view.myBucket])}%`, "--shift": `${-12 - view.myBucket * 8.4}%` } as CSSProperties}>
          YOU {score}%
        </span>
      </div>
      <div className={styles.tiers} aria-hidden="true">
        {TIERS.map((t) => (
          <span key={t.name}><em>{t.emoji}</em><b>{t.name}</b></span>
        ))}
      </div>
    </>
  );
}

function Alone({ group, me }: { group: RoomGroup; me: Submission }) {
  const [copied, setCopied] = useState(false);
  const who = group === "job" ? `a ${me.job.toLowerCase()}` : "a friend";
  async function send() {
    const url = window.location.origin;
    try {
      if (navigator.share) await navigator.share({ url, text: `I'm ${me.score}% cooked by AI. How cooked are you?` });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // Closing the share sheet throws; nothing to do.
    }
  }
  const lines: Record<RoomGroup, [string, string]> = {
    all: ["You're the first one in the pan.", `Everyone after you gets measured against your ${me.score}%.`],
    job: [`You're the only ${me.job.toLowerCase()} so far.`, "Send it to one and find out who's more cooked."],
    pay: ["Nobody else is paid like you yet.", "Send it to someone in your tax bracket."],
  };
  return (
    <div className={styles.alone}>
      <span className={styles.aloneEmoji} aria-hidden="true">🍳</span>
      <b>{lines[group][0]}</b>
      <span>{lines[group][1]}</span>
      <button type="button" className={`${ui.button} ${ui.buttonGhost} ${ui.buttonAuto}`} onClick={send}>
        🔗 Send it to {who}
      </button>
      <span role="status" className={styles.copied}>{copied ? "Link copied." : ""}</span>
    </div>
  );
}

function AnsweredLikeYou({ counts, me, others }: { counts: RoomStats["answers"]; me: Submission; others: number }) {
  if (others === 0) return null;
  const rows = ROOM_QUESTIONS.flatMap((q) => {
    const mine = str(me.answers[q]);
    const question = QUESTIONS.find((x) => x.id === q);
    const option = question?.options.find((o) => o.id === mine);
    const share = sameAnswerShare(counts[q], mine);
    return question && option && share !== null ? [{ q, question, option, share }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <div className={styles.same}>
      <h3 className={styles.sameTitle}>Answered like you</h3>
      <ul>
        {rows.map(({ q, question, option, share }) => (
          <li key={q} className={styles.answer}>
            <span className={styles.answerEmoji} aria-hidden="true">{option.emoji}</span>
            <p>
              {option.label}
              {share < RARE_ANSWER_PCT && <span className={styles.rare}>rare</span>}
              <small>{question.prompt}</small>
            </p>
            <b className={ui.num}>{share}%</b>
            <span className={styles.answerBar} aria-hidden="true"><i style={{ width: `${share}%` }} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
