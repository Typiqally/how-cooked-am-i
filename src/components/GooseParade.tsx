// Client-only: rendered inside Game, which is the "use client" entry.
import { useEffect } from "react";
import styles from "./goose-parade.module.css";

/** How long one goose takes to cross the screen; must match the CSS animation. */
const WADDLE_MS = 6000;
/** Most geese on screen at once, so a burst of goose-farm picks can't flood the page. */
export const MAX_GEESE = 5;

export type Goose = { key: number; name: string };

/**
 * A goose waddles across every open screen when someone picks the goose farm. Decorative:
 * the toast already announces it, so this is hidden from screen readers and from anyone
 * who prefers reduced motion.
 */
export function GooseParade({ geese, onDone }: { geese: Goose[]; onDone: (key: number) => void }) {
  if (geese.length === 0) return null;
  return (
    <div className={styles.parade} aria-hidden="true">
      {geese.map((g, i) => <Waddler key={g.key} goose={g} lane={i} onDone={onDone} />)}
    </div>
  );
}

function Waddler({ goose, lane, onDone }: { goose: Goose; lane: number; onDone: (key: number) => void }) {
  // A timer, not animationend: with reduced motion there is no animation to end.
  useEffect(() => {
    const id = setTimeout(() => onDone(goose.key), WADDLE_MS);
    return () => clearTimeout(id);
  }, [goose.key, onDone]);

  return (
    <div className={styles.goose} style={{ bottom: `${12 + lane * 56}px` }}>
      <span className={styles.sign}>{goose.name} → 🪿 farm</span>
      <span className={styles.bird}>🪿</span>
    </div>
  );
}
