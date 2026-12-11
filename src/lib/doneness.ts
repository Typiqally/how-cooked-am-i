import { TIERS, clamp, tierFor } from "./quiz.ts";

type Rgb = readonly [number, number, number];

/**
 * How the yolk browns as the score rises: pale and runny at 0, the brand yolk at 20,
 * then golden, browned, charred. Colours are interpolated between these stops so the
 * yolk shifts continuously, not only at tier boundaries.
 */
const YOLK_STOPS: readonly (readonly [number, Rgb])[] = [
  [0, [255, 228, 128]],
  [20, [255, 201, 60]], // --yolk
  [40, [247, 163, 44]],
  [60, [196, 112, 46]],
  [80, [96, 60, 38]],
  [100, [46, 31, 22]],
];

/** Below this perceived brightness the yolk is too dark for an ink face. */
const DARK_YOLK_LUMA = 120;

export type YolkLook = {
  /** 0 = Raw … 4 = Permanent Underclass, the index into TIERS. */
  tier: number;
  /** CSS colour for the yolk fill. */
  fill: string;
  /** True when the face must be drawn light to stay visible. */
  dark: boolean;
};

export function yolkRgb(score: number): Rgb {
  const s = clamp(Number.isFinite(score) ? score : 0, 0, 100);
  for (let i = 1; i < YOLK_STOPS.length; i++) {
    const [from, a] = YOLK_STOPS[i - 1];
    const [to, b] = YOLK_STOPS[i];
    if (s <= to) {
      const t = (s - from) / (to - from);
      return [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * t)) as unknown as Rgb;
    }
  }
  return YOLK_STOPS[YOLK_STOPS.length - 1][1];
}

export function yolkLook(score: number): YolkLook {
  const rgb = yolkRgb(score);
  const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  return {
    tier: Math.max(0, TIERS.indexOf(tierFor(clamp(Number.isFinite(score) ? score : 0, 0, 100)))),
    fill: `rgb(${rgb.join(" ")})`,
    dark: luma < DARK_YOLK_LUMA,
  };
}
