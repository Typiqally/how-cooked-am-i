import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";

export const VISITOR_COOKIE = "hc_visitor";

/** The visitor's cookie id (created if missing) and its hash, which is what we store. */
export async function visitor(): Promise<{ id: string; hash: string; isNew: boolean }> {
  const jar = await cookies();
  const existing = jar.get(VISITOR_COOKIE)?.value;
  const valid = existing && /^[0-9a-f-]{36}$/.test(existing);
  const id = valid ? existing : randomUUID();
  return { id, hash: createHash("sha256").update(id).digest("hex"), isNew: !valid };
}

export const visitorCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  maxAge: 60 * 60 * 24 * 30,
  path: "/",
};

// Strip things that should never appear on a public board: links, emails, phone numbers.
export function clean(s: string, max: number): string {
  return s
    .replace(/https?:\/\/\S+|www\.\S+/gi, "")
    .replace(/\S+@\S+\.\S+/g, "")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}
