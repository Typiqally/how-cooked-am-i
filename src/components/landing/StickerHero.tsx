import { TIERS } from "@/lib/quiz";
import { WorriedEgg } from "./WorriedEgg";
import styles from "./StickerHero.module.css";

type Props = {
  /** People on the public board right now; 0 shows the "be the first" line. */
  count: number;
  /** True when this player already has an entry: the action shows it instead of starting the quiz. */
  returning?: boolean;
  /** Starts the quiz, or opens the player's result (where they can retake) when they already played. */
  onStart: () => void;
};

/** Landing hero ("Sticker pan"): a cream sticker panel on the charred page, one action into the quiz. */
export function StickerHero({ count, returning = false, onStart }: Props) {
  return (
    <section className={`${styles.hero} pop-in`} aria-labelledby="landing-title">
      <div className={styles.top}>
        <span className={styles.kicker}>The Class of 2026 is cooked</span>
        <span className={styles.live}>
          {count > 0 && <span className={styles.dot} aria-hidden="true" />}
          {count > 0 ? `${count.toLocaleString("en")} cooked · live` : "Be the first"}
        </span>
      </div>

      <div className={styles.grid}>
        <div>
          <h1 id="landing-title" className={styles.title}>
            How cooked are&nbsp;
            <span className={styles.underlined}>
              you?
              <svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
                <path d="M2 14 C25 4 50 18 98 6" />
              </svg>
            </span>
          </h1>
          <p className={styles.sub}>A few dumb questions about your job (or lack of one). AI rates how replaceable you are, then roasts you.</p>
          <div className={styles.cta}>
            <button type="button" className={styles.button} onClick={onStart}>
              {returning ? "See my result" : "Find out"} <span aria-hidden="true">🔥</span>
            </button>
            <span className={styles.note}>{returning ? "You already played · retake it from there" : "6 questions · 20 seconds"}</span>
          </div>
        </div>
        <WorriedEgg />
      </div>

      <div className={styles.ladder}>
        <p id="fates">Your possible fates</p>
        <ol aria-labelledby="fates">
          {TIERS.map((t, i) => (
            <li key={t.name} className={i === TIERS.length - 1 ? styles.worst : i === 2 ? styles.middle : undefined}>
              <span aria-hidden="true">{t.emoji}</span> {t.name}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
