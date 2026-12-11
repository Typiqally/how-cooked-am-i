// Client-only: rendered inside Game, which is the "use client" entry.
import { useState } from "react";
import { APPEAL_PENALTY, PLEA_MAX_LENGTH, storedAppeal } from "@/lib/appeal-rules";
import type { Submission } from "@/lib/supabase";
import { ErrorNote, ui } from "./ui/Flow";
import r from "./result.module.css";

/** Appeal your verdict once. The judge always denies it and adds a penalty. */
export function AppealCard({ me, appeal }: { me: Submission; appeal: (plea: string) => Promise<void> }) {
  const [plea, setPlea] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filed = storedAppeal(me.answers);

  async function file() {
    setBusy(true);
    setError(null);
    try {
      await appeal(plea);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something burned.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={ui.panel} aria-labelledby="appeal-title">
      <h2 id="appeal-title" className={ui.panelTitle}>🧑‍⚖️ Appeal your verdict</h2>
      {filed ? (
        <div className={r.ruling} role="status">
          <p className={r.plea}>You argued: “{filed.plea}”</p>
          <p className={r.stamp}>Denied. +{filed.penalty}%</p>
          <p>{filed.ruling}</p>
        </div>
      ) : (
        <>
          <p className={ui.panelLead}>
            Think the AI got it wrong? Plead your case. One appeal per person. The court is fair. The court is also an oven.
          </p>
          <form onSubmit={(e) => { e.preventDefault(); if (plea.trim() && !busy) file(); }} className="mt-3">
            <label htmlFor="plea" className="sr-only">Your appeal</label>
            <textarea id="plea" value={plea} maxLength={PLEA_MAX_LENGTH} rows={2} onChange={(e) => setPlea(e.target.value)}
              placeholder="I'm a people person. AI can't do what I do."
              className={`${ui.input} ${ui.inputSmall} ${r.pleaInput}`} />
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-[13px] text-muted">Losing costs {APPEAL_PENALTY}%.</span>
              <button disabled={busy || !plea.trim()} className={`${ui.button} ${ui.buttonAuto}`}>
                {busy ? "The judge is deliberating…" : "File appeal"}
              </button>
            </div>
          </form>
          {error && <ErrorNote>{error}</ErrorNote>}
        </>
      )}
    </section>
  );
}
