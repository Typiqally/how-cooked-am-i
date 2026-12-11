// Client-only: rendered inside Game, which is the "use client" entry.
import { useEffect, useState } from "react";
import { formatCountdown, jobExpiresAt } from "@/lib/expiry";
import { ui } from "./ui/Flow";

const readClock = () => Date.now();

/** "⏳ Your job expires in 1y 11m 4d 03:12:44", ticking every second. */
export function JobCountdown({ score, createdAt }: { score: number; createdAt: string }) {
  // Null until mounted, so the clock is only read in the browser, never during render.
  const [clock, setClock] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setClock(readClock());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const expiresAt = jobExpiresAt(score, createdAt);
  if (clock === null || Number.isNaN(expiresAt)) return null;
  const left = formatCountdown(expiresAt - clock);
  return (
    <li className={ui.pill}>
      {/* One span, so the pill's flex gap doesn't split the sentence into columns on a phone. */}
      {left ? (
        // The visible clock ticks every second; screen readers get no live updates from it.
        <span>⏳ Your job expires in <b className={`${ui.num} whitespace-nowrap`}>{left}</b></span>
      ) : (
        <span>⏳ Your job has expired. Nobody told you.</span>
      )}
    </li>
  );
}
