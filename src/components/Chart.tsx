import { LANDMARKS } from "@/lib/quiz";
import type { Submission } from "@/lib/supabase";

const W = 600;
const H = 380;
const PAD = 28;

// x: exposure 0..100 (safe → cooked); y: pay 0..3 (bottom → top)
const px = (exposure: number) => PAD + (exposure / 100) * (W - PAD * 2);
const py = (pay: number) => H - PAD - (Math.min(pay, 3) / 3) * (H - PAD * 2);

export function Chart({ people, me }: { people: Submission[]; me?: Submission | null }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-2xl border border-line bg-card" role="img"
      aria-label="Chart of everyone: AI exposure left to right, pay bottom to top">
      <rect x={W / 2} y={H / 2} width={W / 2 - PAD} height={H / 2 - PAD} fill="#ff6a2b" opacity="0.07" />
      <line x1={PAD} y1={H / 2} x2={W - PAD} y2={H / 2} stroke="#3a2a1f" />
      <line x1={W / 2} y1={PAD} x2={W / 2} y2={H - PAD} stroke="#3a2a1f" />

      <text x={PAD + 6} y={PAD + 14} fill="#b89c86" fontSize="12">Untouchable</text>
      <text x={W - PAD - 6} y={PAD + 14} fill="#b89c86" fontSize="12" textAnchor="end">Expensive and cooked 🪂</text>
      <text x={PAD + 6} y={H - PAD - 8} fill="#b89c86" fontSize="12">Broke but unbothered</text>
      <text x={W - PAD - 6} y={H - PAD - 8} fill="#ff6a2b" fontSize="12" textAnchor="end">Already cooked, just plating 🍳</text>

      <text x={W / 2} y={H - 8} fill="#b89c86" fontSize="11" textAnchor="middle">← Safe · AI exposure · Cooked →</text>
      <text x={10} y={H / 2} fill="#b89c86" fontSize="11" textAnchor="middle" transform={`rotate(-90 10 ${H / 2})`}>
        Paid in exposure → Paid a lot
      </text>

      {people.filter((p) => p.id !== me?.id).map((p) => (
        <circle key={p.id} cx={px(p.exposure)} cy={py(p.pay)} r="5" fill="#ffb347" opacity="0.55">
          <title>{`${p.display_name} · ${p.job} · ${p.score}% cooked`}</title>
        </circle>
      ))}

      {LANDMARKS.map((l) => (
        <g key={l.id}>
          <text x={px(l.x)} y={py(l.y)} fontSize="22" textAnchor="middle" dominantBaseline="middle">{l.emoji}</text>
          <text x={px(l.x) + 16} y={py(l.y) + 4} fontSize="11" fill="#fbeee0">{l.name}</text>
        </g>
      ))}

      {me && (
        <g>
          <circle cx={px(me.exposure)} cy={py(me.pay)} r="11" fill="#ff6a2b" stroke="#fbeee0" strokeWidth="2" />
          <text x={px(me.exposure)} y={py(me.pay) - 16} fontSize="13" fontWeight="700" fill="#fbeee0" textAnchor="middle">YOU</text>
        </g>
      )}
    </svg>
  );
}
