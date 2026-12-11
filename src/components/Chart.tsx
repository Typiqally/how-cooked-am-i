import { LANDMARKS } from "@/lib/quiz";
import type { Submission } from "@/lib/supabase";
import styles from "./board.module.css";

const W = 600;
const H = 380;
const PAD = 28;

// x: exposure 0..100 (safe → cooked); y: pay 0..3 (bottom → top)
const px = (exposure: number) => PAD + (exposure / 100) * (W - PAD * 2);
const py = (pay: number) => H - PAD - (Math.min(pay, 3) / 3) * (H - PAD * 2);

/** Everyone as one dot. Colours come from the CSS module so the SVG follows the design tokens. */
export function Chart({ people, me }: { people: Submission[]; me?: Submission | null }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.chart} role="img"
      aria-label="Chart of everyone: AI exposure left to right, pay bottom to top">
      <rect className={styles.hot} x={W / 2} y={H / 2} width={W / 2 - PAD} height={H / 2 - PAD} />
      <g className={styles.axis}>
        <line x1={PAD} y1={H / 2} x2={W - PAD} y2={H / 2} />
        <line x1={W / 2} y1={PAD} x2={W / 2} y2={H - PAD} />
      </g>

      <g className={styles.corner}>
        {/* Corner names (locked in PRODUCT.md) sit at the top of each quadrant, on two lines so they stay readable on phones. */}
        <text x={PAD + 10} y={PAD + 24}>Untouchable</text>
        <text x={W - PAD - 10} y={PAD + 24} textAnchor="end">
          <tspan x={W - PAD - 10}>Expensive and</tspan>
          <tspan x={W - PAD - 10} dy="24">cooked 🪂</tspan>
        </text>
        <text x={PAD + 10} y={H / 2 + 28}>
          <tspan x={PAD + 10}>Broke but</tspan>
          <tspan x={PAD + 10} dy="24">unbothered</tspan>
        </text>
        <text x={W - PAD - 10} y={H / 2 + 28} textAnchor="end">
          <tspan x={W - PAD - 10}>Already cooked,</tspan>
          <tspan x={W - PAD - 10} dy="24">just plating 🍳</tspan>
        </text>
      </g>
      <text className={styles.axisLabel} x={W / 2} y={H - 8} textAnchor="middle">← safe · AI exposure · cooked →</text>
      <text className={styles.axisLabel} x={12} y={H / 2} textAnchor="middle" transform={`rotate(-90 12 ${H / 2})`}>
        broke → paid a lot
      </text>

      {people.filter((p) => p.id !== me?.id).map((p) => (
        <circle key={p.id} className={styles.dot} cx={px(p.exposure)} cy={py(p.pay)} r="10">
          <title>{`${p.display_name} · ${p.job} · ${p.score}% cooked`}</title>
        </circle>
      ))}

      {LANDMARKS.map((l) => (
        <g key={l.id}>
          <text x={px(l.x)} y={py(l.y)} fontSize="30" textAnchor="middle" dominantBaseline="middle">{l.emoji}</text>
          <text className={styles.landmark} x={px(l.x) + 22} y={py(l.y) + 7}>{l.name}</text>
        </g>
      ))}

      {me && (
        <g>
          <circle className={styles.me} cx={px(me.exposure)} cy={py(me.pay)} r="15" />
          <rect className={styles.youTag} x={px(me.exposure) - 32} y={py(me.pay) - 54} width="64" height="32" rx="16" />
          <text className={styles.youText} x={px(me.exposure)} y={py(me.pay) - 31} textAnchor="middle">YOU</text>
        </g>
      )}
    </svg>
  );
}
