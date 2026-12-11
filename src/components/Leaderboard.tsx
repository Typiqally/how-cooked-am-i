"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { AI_TAGS, escapeFor, TIERS } from "@/lib/quiz";
import type { Submission } from "@/lib/supabase";
import { Egg } from "./ui/Egg";
import styles from "./board.module.css";

type Category = { id: string; label: string; pick: (all: Submission[]) => Submission[] };

const byScore = (a: Submission, b: Submission) => b.score - a.score;

const CATEGORIES: Category[] = [
  { id: "most", label: "🔥 Most cooked", pick: (all) => [...all].sort(byScore) },
  { id: "least", label: "🥩 Least cooked", pick: (all) => [...all].sort((a, b) => a.score - b.score) },
  {
    id: "lose",
    label: "🪂 Most to lose",
    pick: (all) => [...all].sort((a, b) => b.exposure * (b.pay + 1) - a.exposure * (a.pay + 1)),
  },
  { id: "proxy", label: "🥩 Meat proxies", pick: (all) => all.filter((s) => s.ai_tag === "meat_proxy").sort(byScore) },
  { id: "goose", label: "🪿 Goose farm applicants", pick: (all) => all.filter((s) => s.escape_plan === "goose") },
  { id: "new", label: "⚡ Just in", pick: (all) => [...all].sort((a, b) => b.created_at.localeCompare(a.created_at)) },
];

/** Avatar tint by doneness, so the feed reads hot to cold at a glance (the tier emoji carries the meaning). */
const heat = (score: number) => (score >= 80 ? styles.avDead : score >= 60 ? styles.avHot : score >= 20 ? styles.avMid : styles.avCool);

/** Minute-resolution clock for "5m ago" labels. Null on the server, so hydration never mismatches. */
const subscribeMinute = (onChange: () => void) => {
  const id = setInterval(onChange, 30_000);
  return () => clearInterval(id);
};
const minuteNow = () => Math.floor(Date.now() / 60_000) * 60_000;
const useNow = () => useSyncExternalStore(subscribeMinute, minuteNow, () => null);

function ago(iso: string, now: number | null): string {
  if (now === null) return "";
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.round(mins / 60);
  return hours < 24 ? `${hours}h` : `${Math.round(hours / 24)}d`;
}

export function Leaderboard({ people, meId }: { people: Submission[]; meId?: string }) {
  const [cat, setCat] = useState(CATEGORIES[0].id);
  const [job, setJob] = useState("");
  const now = useNow();
  const rows = useMemo(() => {
    const q = job.toLowerCase();
    const filtered = q
      ? people.filter((p) => `${p.job} ${p.answers.specialty ?? ""} ${p.answers.level ?? ""}`.toLowerCase().includes(q))
      : people;
    return CATEGORIES.find((c) => c.id === cat)!.pick(filtered).slice(0, 50);
  }, [people, cat, job]);

  return (
    <div className={styles.timeline}>
      <div className={styles.tabs} role="tablist" aria-label="Leaderboards">
        {CATEGORIES.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} aria-controls="board-feed"
            className={styles.tab} onClick={() => setCat(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className={styles.search}>
        <input type="search" value={job} onChange={(e) => setJob(e.target.value)} aria-label="Filter by job"
          placeholder="Search jobs: engineer, frontend, senior…" />
      </div>

      <div id="board-feed" role="tabpanel" aria-label={CATEGORIES.find((c) => c.id === cat)!.label}>
        <ol className={styles.feed}>
          {rows.length === 0 && (
            <li className={styles.empty}>
              <Egg mood="calm" size={110} />
              <b>{people.length === 0 ? "Nobody's cooked yet." : "Nobody here yet."}</b>
              {people.length === 0 ? "The first post on the board could be yours." : "Try another tab or search."}
            </li>
          )}
          {rows.map((s, i) => {
            const tier = TIERS.find((t) => t.name === s.tier);
            const tag = AI_TAGS[s.ai_tag];
            const escape = escapeFor(s.escape_plan);
            const when = ago(s.created_at, now);
            return (
              <li key={s.id} className={s.id === meId ? `${styles.post} ${styles.me}` : styles.post}>
                <span className={`${styles.avatar} ${heat(s.score)}`} aria-hidden="true">{tier?.emoji ?? "🍳"}</span>
                <div className={styles.body}>
                  <div className={styles.head}>
                    <b>{s.display_name}{s.id === meId && <span className={styles.youBadge}>you</span>}</b>
                    <span className={styles.rank}>#{i + 1}</span>
                  </div>
                  <div className={styles.meta}>{s.job}{when && ` · ${when}`}</div>
                  <p className={styles.text}>{s.roast}</p>
                  <div className={styles.foot}>
                    <span className={styles.score}>{s.score}% cooked</span>
                    <span>{tier?.emoji} {s.tier}</span>
                    <span title={tag.line}>{tag.emoji} {tag.label}</span>
                    {escape && <span>{escape.emoji} {escape.label}</span>}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
