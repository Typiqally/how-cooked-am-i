import type { ReactNode } from "react";
import styles from "./egg.module.css";

export type EggMood = "worried" | "calm" | "dead";

const EYES: Record<EggMood, ReactNode> = {
  worried: (<><circle cx="142" cy="180" r="5" /><circle cx="174" cy="180" r="5" /></>),
  calm: (<><circle cx="142" cy="180" r="5" /><circle cx="174" cy="180" r="5" /></>),
  dead: <path fill="none" d="M136 174l12 12M148 174l-12 12M168 174l12 12M180 174l-12 12" />,
};

/** The fried-egg mascot without its pan. Decorative: callers carry the meaning in text. */
export function Egg({ mood = "worried", size = 160, wobble = false }: { mood?: EggMood; size?: number; wobble?: boolean }) {
  return (
    <svg className={wobble ? `${styles.egg} ${styles.wobble}` : styles.egg} width={size} viewBox="40 90 250 210" aria-hidden="true">
      <path className={styles.white} strokeWidth="5" d="M62 190c-8-52 44-84 96-70 44-26 108 8 100 60 22 46-30 96-88 82-52 22-118-14-108-72z" />
      <circle className={styles.yolk} cx="158" cy="188" r="46" strokeWidth="5" />
      <g className={styles.face} strokeWidth="4" strokeLinecap="round">
        {EYES[mood]}
        {mood === "worried" && <path fill="none" d="M134 171l14-6M182 171l-14-6" />}
        <path fill="none" d={mood === "calm" ? "M148 202h20" : "M148 204q10-5 20 0"} />
      </g>
      {mood === "worried" && <path className={styles.sweat} strokeWidth="3.5" d="M210 150c6 10 8 16 0 20s-10-8 0-20z" />}
    </svg>
  );
}

/** Just the yolk, used as the marker that rides the doneness bar. */
export function Yolk({ mood = "worried" }: { mood?: EggMood }) {
  return (
    <svg className={styles.rider} viewBox="100 130 116 116" aria-hidden="true">
      <circle className={styles.yolk} cx="158" cy="188" r="52" strokeWidth="7" />
      <g className={styles.face} strokeWidth="6" strokeLinecap="round">
        {mood === "dead"
          ? <path fill="none" d="M134 172l14 14M148 172l-14 14M168 172l14 14M182 172l-14 14" />
          : (<><circle cx="140" cy="180" r="6" /><circle cx="176" cy="180" r="6" /></>)}
        <path fill="none" d="M146 206q12-6 24 0" />
      </g>
    </svg>
  );
}
