"use client";

import { useMemo, useState } from "react";
import { AI_TAGS, escapeFor, TIERS } from "@/lib/quiz";
import type { Submission } from "@/lib/supabase";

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

export function Leaderboard({ people, meId }: { people: Submission[]; meId?: string }) {
  const [cat, setCat] = useState(CATEGORIES[0].id);
  const [job, setJob] = useState("");
  const rows = useMemo(() => {
    const q = job.toLowerCase();
    const filtered = q
      ? people.filter((p) => `${p.job} ${p.answers.specialty ?? ""} ${p.answers.level ?? ""}`.toLowerCase().includes(q))
      : people;
    return CATEGORIES.find((c) => c.id === cat)!.pick(filtered).slice(0, 50);
  }, [people, cat, job]);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button key={c.id} onClick={() => setCat(c.id)}
            className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${cat === c.id ? "border-flame bg-flame text-background font-semibold" : "border-line text-muted hover:text-foreground"}`}>
            {c.label}
          </button>
        ))}
      </div>
      <input value={job} onChange={(e) => setJob(e.target.value)} placeholder="Filter: engineer, frontend, senior, designer…"
        className="w-full rounded-xl border border-line bg-card px-4 py-2.5 text-sm outline-none focus:border-flame" />

      <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
        {rows.length === 0 && <li className="p-6 text-center text-muted">Nobody here yet. Be the first to get cooked.</li>}
        {rows.map((s, i) => {
          const tier = TIERS.find((t) => t.name === s.tier);
          const tag = AI_TAGS[s.ai_tag];
          const escape = escapeFor(s.escape_plan);
          return (
            <li key={s.id} className={`flex gap-3 p-4 ${s.id === meId ? "bg-flame/10" : ""}`}>
              <span className="w-7 shrink-0 pt-0.5 font-mono text-muted tabular-nums">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold">{s.display_name}</span>
                  <span className="text-sm text-muted">{s.job}</span>
                  <span title={tag.line}>{tag.emoji}</span>
                  {escape && <span title={`Escape plan: ${escape.label}`}>{escape.emoji}</span>}
                </div>
                <p className="mt-1 text-sm text-foreground/85">{s.roast}</p>
                {s.tasks.length > 0 && <p className="mt-1 truncate text-xs text-muted">Does: {s.tasks.join(" · ")}</p>}
              </div>
              <div className="shrink-0 text-right">
                <div className="text-xl font-bold tabular-nums text-flame">{s.score}%</div>
                <div className="text-xs text-muted">{tier?.emoji} {s.tier}</div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
