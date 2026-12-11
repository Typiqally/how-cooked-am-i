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
      {left ? (
        // The visible clock ticks every second; screen readers get no live updates from it.
        <>⏳ Your job expires in <b className={ui.num}>{left}</b></>
      ) : (
        <>⏳ Your job has expired. Nobody told you.</>
      )}
    </li>
  );
}
