import { Fragment, type ReactNode } from "react";
import { yolkLook } from "@/lib/doneness";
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

/* Cooking yolk: one face per tier (Raw → Permanent Underclass), drawn in a 0–100 box. */
const YOLK_EYES: ReactNode[] = [
  (<Fragment key="eyes-0"><circle stroke="none" cx="38" cy="58" r="6.5" /><circle stroke="none" cx="62" cy="58" r="6.5" /><circle className={styles.glint} stroke="none" cx="40.5" cy="55.5" r="2.3" /><circle className={styles.glint} stroke="none" cx="64.5" cy="55.5" r="2.3" /></Fragment>),
  <path key="eyes-1" fill="none" d="M32 59q6-8 12 0M56 59q6-8 12 0" />,
  (<Fragment key="eyes-2"><circle stroke="none" cx="38" cy="59" r="4.8" /><circle stroke="none" cx="62" cy="59" r="4.8" /><path d="M31 49l12 3M69 49l-12 3" /></Fragment>),
  (<Fragment key="eyes-3"><path d="M32 56h12M56 56h12" /><path stroke="none" d="M34 57q4 5 8 0M58 57q4 5 8 0" /></Fragment>),
  <path key="eyes-4" d="M33 53l10 10M43 53l-10 10M57 53l10 10M67 53l-10 10" />,
];

const YOLK_MOUTHS: ReactNode[] = [
  <ellipse key="mouth-0" stroke="none" cx="50" cy="74" rx="4" ry="5" />,
  <path key="mouth-1" fill="none" d="M41 70q9 9 18 0" />,
  <path key="mouth-2" fill="none" d="M40 75q5-5 10 0t10 0" />,
  <path key="mouth-3" fill="none" d="M41 77q9-8 18 0" />,
  <path key="mouth-4" d="M41 75h18" />,
];

/** Browning spots per tier: none while raw or medium, then more as it burns. */
const YOLK_SPOTS: (readonly [number, number, number])[][] = [
  [],
  [],
  [[68, 46, 3]],
  [[68, 46, 4], [30, 76, 3.5], [70, 78, 3], [46, 36, 2.5]],
  [[66, 44, 4], [30, 74, 4], [72, 78, 3.5]],
];

/**
 * The marker that rides the doneness bar: a yolk that browns with the score and
 * pulls a face per tier (sparkly, happy, sweating, smoking, haloed). Decorative:
 * the bar carries the score and tier in its label.
 */
export function Yolk({ score }: { score: number }) {
  const { tier, fill, dark } = yolkLook(score);
  return (
    <svg className={styles.rider} viewBox="6 -22 88 122" aria-hidden="true">
      {tier >= 3 && (
        <g className={styles.smoke} strokeWidth="4" fill="none" strokeLinecap="round">
          <path d="M38 14q-7-7 0-13t0-13" />
          <path d="M60 12q7-7 0-13t0-13" />
        </g>
      )}
      {tier === 4 && (
        <g fill="none">
          <ellipse className={styles.halo} cx="50" cy="6" rx="17" ry="5" strokeWidth="5" />
          <ellipse className={styles.haloEdge} cx="50" cy="6" rx="17" ry="5" strokeWidth="1.5" />
        </g>
      )}
      <g className={tier <= 1 ? styles.jiggle : undefined}>
        <circle className={styles.yolkEdge} cx="50" cy="62" r="34" strokeWidth="5" style={{ fill }} />
        {tier <= 1 && <ellipse className={styles.glint} cx="34" cy="45" rx="8" ry="4.5" transform="rotate(-35 34 45)" opacity={tier ? 0.55 : 0.9} />}
        {YOLK_SPOTS[tier].map(([cx, cy, r]) => (
          <circle key={`${cx}-${cy}`} className={styles.spot} cx={cx} cy={cy} r={r} opacity={tier === 4 ? 0.55 : 0.35} />
        ))}
        {tier === 4 && <path className={styles.crack} d="M50 29l-4 9 6 5-5 9" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
        {tier === 1 && (
          <g className={styles.blush}>
            <ellipse cx="29" cy="70" rx="5.5" ry="3.5" />
            <ellipse cx="71" cy="70" rx="5.5" ry="3.5" />
          </g>
        )}
        <g className={dark ? styles.faceLight : styles.face} strokeWidth="4.5" strokeLinecap="round">
          {YOLK_EYES[tier]}
          {YOLK_MOUTHS[tier]}
        </g>
      </g>
      {(tier === 2 || tier === 3) && <path className={`${styles.sweat} ${styles.drip}`} strokeWidth="3" d="M90 40c5 8 7 13 0 16s-9-7 0-16z" />}
    </svg>
  );
}
