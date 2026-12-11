import styles from "./StickerHero.module.css";

/** The landing mascot: a fried egg sweating in a pan. Pure SVG, no assets to load. */
export function WorriedEgg() {
  return (
    <svg className={styles.pan} viewBox="0 0 420 330" role="img" aria-label="A worried fried egg sweating in a frying pan">
      <g className={styles.steam} fill="none" strokeWidth="4" strokeLinecap="round">
        <path d="M110 40c-10 12 10 20 0 34" />
        <path d="M150 22c-12 14 12 24 0 40" />
        <path d="M190 40c-10 12 10 20 0 34" />
      </g>
      <rect className={styles.panMetal} x="262" y="178" width="150" height="32" rx="16" strokeWidth="4" />
      <circle className={styles.panMetal} cx="150" cy="195" r="128" strokeWidth="4" />
      <circle className={styles.panInside} cx="150" cy="195" r="110" />
      <g className={styles.egg}>
        <path className={styles.white} strokeWidth="4" d="M62 190c-8-52 44-84 96-70 44-26 108 8 100 60 22 46-30 96-88 82-52 22-118-14-108-72z" />
        <circle className={styles.yolk} cx="158" cy="188" r="46" strokeWidth="4" />
        <g className={styles.face} strokeWidth="3.5" strokeLinecap="round">
          <circle cx="142" cy="180" r="5" />
          <circle cx="174" cy="180" r="5" />
          <path fill="none" d="M134 171l14-6M182 171l-14-6" />
          <path fill="none" d="M148 204q10-5 20 0" />
        </g>
        <path className={styles.sweat} strokeWidth="3" d="M210 150c6 10 8 16 0 20s-10-8 0-20z" />
      </g>
    </svg>
  );
}
