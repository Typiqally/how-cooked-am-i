import type { ReactNode } from "react";
import { TIERS } from "@/lib/quiz";
import { Yolk } from "./Egg";
import styles from "./ui.module.css";
import bar from "./doneness.module.css";

/** Slim app bar shown above every step after the landing. */
export function TopBar({ total }: { total: number }) {
  return (
    <header className={styles.topbar}>
      <span className={styles.wordmark}>How cooked <span>are you?</span></span>
      <span className={styles.pill}>
        <span className={styles.liveDot} aria-hidden="true" />
        <span className={styles.num}>{total.toLocaleString("en")}</span> cooked · live
      </span>
    </header>
  );
}

/** "QUESTION 3 OF 7" with one dot per step. */
export function StepDots({ current, total, label }: { current: number; total: number; label: string }) {
  return (
    <div className={styles.steps}>
      <span className={styles.mono}>{label} {current} of {total}</span>
      <span className={styles.dots} aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={i + 1 < current ? styles.done : i + 1 === current ? styles.now : undefined} />
        ))}
      </span>
    </div>
  );
}

/** The one focused card each step lives in. */
export function FocusCard({ children, className, labelledBy, live }: {
  children: ReactNode;
  className?: string;
  labelledBy?: string;
  live?: boolean;
}) {
  return (
    <section
      className={`${styles.card} pop-in${className ? ` ${className}` : ""}`}
      aria-labelledby={labelledBy}
      aria-live={live ? "polite" : undefined}
    >
      {children}
    </section>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p className={styles.error} role="alert">
      <span aria-hidden="true">🔥</span>
      <span>{children}</span>
    </p>
  );
}

/** Half the yolk's width, minus its overhang past the track's rounded end. */
const RIDER_INSET = 22;

/** Final doneness bar: the cooking yolk rides the fill, tier marks underneath. */
export function DonenessBar({ score, tierName }: { score: number; tierName: string }) {
  const pct = Math.max(0, Math.min(100, score));
  return (
    <div className={bar.box}>
      <div className={bar.head}>
        <span>Final doneness</span>
        <span className={styles.mono}>{tierName}</span>
      </div>
      <div className={bar.track} role="img" aria-label={`${pct}% cooked: ${tierName}`}>
        <div className={bar.fill} style={{ width: `${pct}%` }} />
        {/* Clamped so the yolk never hangs over the card edge at 0 or 100. */}
        <div className={bar.rider} style={{ left: `clamp(${RIDER_INSET}px, ${pct}%, calc(100% - ${RIDER_INSET}px))` }}><Yolk score={pct} /></div>
      </div>
      <div className={bar.ticks} aria-hidden="true">
        {TIERS.map((t) => (
          <span key={t.name}>{t.emoji} {t.min}</span>
        ))}
        <span>100</span>
      </div>
    </div>
  );
}

export { styles as ui };
