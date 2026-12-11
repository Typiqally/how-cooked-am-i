// Pure, so the countdown is the same on every device and easy to test.

/** Years a 0% cooked job has left. 80% cooked lands on the "two years to start a podcast" joke. */
export const YEARS_AT_ZERO = 10;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const YEAR = 365.25 * DAY;
const MONTH = YEAR / 12;

/**
 * When the job "expires": the entry's own timestamp plus up to ten years, less the more
 * cooked it is. Anchored to created_at, so reloading never resets the clock.
 * NaN when created_at can't be read; the caller hides the countdown then.
 */
export function jobExpiresAt(score: number, createdAt: string): number {
  const cooked = Math.min(100, Math.max(0, Number.isFinite(score) ? score : 0));
  return Date.parse(createdAt) + ((100 - cooked) / 100) * YEARS_AT_ZERO * YEAR;
}

/** "1y 11m 29d 23:59:58"; leading zero units are dropped. Null once time is up. */
export function formatCountdown(msLeft: number): string | null {
  if (!Number.isFinite(msLeft) || msLeft < SECOND) return null;
  let left = Math.floor(msLeft / SECOND) * SECOND;
  const take = (unit: number) => {
    const n = Math.floor(left / unit);
    left -= n * unit;
    return n;
  };
  const y = take(YEAR);
  const mo = take(MONTH);
  const d = take(DAY);
  const h = take(HOUR);
  const mi = take(MINUTE);
  const s = take(SECOND);
  const pad = (n: number) => String(n).padStart(2, "0");
  const dates = [y && `${y}y`, (y || mo) && `${mo}m`, (y || mo || d) && `${d}d`].filter(Boolean).join(" ");
  return `${dates ? `${dates} ` : ""}${pad(h)}:${pad(mi)}:${pad(s)}`;
}
