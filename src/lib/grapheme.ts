const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** First user-visible character, so multi-codepoint emoji like 🧑‍🍳 stay whole. */
export function firstGrapheme(s: string): string | undefined {
  return graphemes.segment(s.trim())[Symbol.iterator]().next().value?.segment;
}
