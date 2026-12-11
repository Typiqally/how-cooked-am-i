// Pure, so the browser and the server tidy player text the same way.

/** Strips things that should never appear on a public board: links, emails, phone numbers. */
export function clean(s: string, max: number): string {
  return s
    .replace(/https?:\/\/\S+|www\.\S+/gi, "")
    .replace(/\S+@\S+\.\S+/g, "")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
