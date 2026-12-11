// "You vs the room": turns the viewer-independent counts from room_stats() into what one person sees.
// Pure and dependency-free so it runs (and is tested) the same on the server and in the browser.

export const ROOM_GROUPS = ["all", "job", "pay"] as const;
export type RoomGroup = (typeof ROOM_GROUPS)[number];

/** Answers compared in "Answered like you". */
export const ROOM_QUESTIONS = ["intern", "blame", "json"] as const;
export type RoomQuestion = (typeof ROOM_QUESTIONS)[number];

const SCORES = 101; // scores are whole numbers 0..100

/** Counts for everyone visible on the board, possibly including the viewer. */
export type RoomStats = {
  /** Database time the counts were taken; tells whether the viewer's own entry is in them. */
  asOf: string;
  /** People per score (index = score) in each group. */
  scores: Record<RoomGroup, number[]>;
  /** People per answer option, for each compared question, across everyone. */
  answers: Record<RoomQuestion, Record<string, number>>;
};

/** Row shape room_stats() returns: [score, everyone, same job, same pay]. */
export type RoomStatsRow = [score: number, all: number, job: number, pay: number];

/** Dense per-score arrays from the sparse SQL rows. */
export function toRoomStats(asOf: string, rows: RoomStatsRow[], answers: Partial<Record<string, Record<string, number>>>): RoomStats {
  const scores: Record<RoomGroup, number[]> = {
    all: new Array<number>(SCORES).fill(0),
    job: new Array<number>(SCORES).fill(0),
    pay: new Array<number>(SCORES).fill(0),
  };
  for (const [score, all, job, pay] of rows) {
    if (!Number.isInteger(score) || score < 0 || score >= SCORES) continue;
    scores.all[score] += all;
    scores.job[score] += job;
    scores.pay[score] += pay;
  }
  const picked = Object.fromEntries(ROOM_QUESTIONS.map((q) => [q, { ...(answers[q] ?? {}) }])) as RoomStats["answers"];
  return { asOf, scores, answers: picked };
}

export type RoomViewer = {
  score: number;
  /** When the viewer's entry was saved (ISO). */
  createdAt: string;
  answers: Partial<Record<RoomQuestion, string | null>>;
};

const minusOne = (n: number | undefined) => Math.max(0, (n ?? 0) - 1);

/**
 * The same counts with the viewer taken out, so they are compared only with other people.
 * The stats are cached, so they may predate the viewer's own entry: only subtract it when the
 * counts were taken after it was saved. The stats were fetched for the viewer's job and pay band,
 * so the viewer belongs to every group.
 */
export function othersOnly(stats: RoomStats, me: RoomViewer): RoomStats {
  if (Date.parse(stats.asOf) < Date.parse(me.createdAt)) return stats;
  const scores = Object.fromEntries(
    ROOM_GROUPS.map((g) => [g, stats.scores[g].map((n, score) => (score === me.score ? minusOne(n) : n))]),
  ) as RoomStats["scores"];
  const answers = Object.fromEntries(
    ROOM_QUESTIONS.map((q) => {
      const mine = me.answers[q];
      const counts = { ...stats.answers[q] };
      if (mine && mine in counts) counts[mine] = minusOne(counts[mine]);
      return [q, counts];
    }),
  ) as RoomStats["answers"];
  return { ...stats, scores, answers };
}

export type GroupView = {
  /** People in the group, the viewer included. */
  n: number;
  /** Other people in the group. */
  others: number;
  /** Others with a lower, equal and higher score. */
  below: number;
  tied: number;
  above: number;
  /** Position counted from most cooked; ties share a rank. */
  rank: number;
  /** Share of others who are less cooked, 0..100; null when nobody else is in the group. */
  percentile: number | null;
  /** True when there are others and every one of them has the viewer's score. */
  allTied: boolean;
  /** Average score, viewer included. */
  average: number;
  /** People per 10-point step (0-9 … 90-100), viewer included. */
  buckets: number[];
  /** The bucket the viewer falls in. */
  myBucket: number;
};

export const bucketOf = (score: number) => Math.min(9, Math.max(0, Math.floor(score / 10)));

/** Where the viewer stands in one group, from that group's counts without the viewer. */
export function groupView(othersByScore: number[], myScore: number): GroupView {
  let others = 0, below = 0, tied = 0, sum = 0;
  const buckets = new Array<number>(10).fill(0);
  othersByScore.forEach((n, score) => {
    if (!n) return;
    others += n;
    sum += n * score;
    buckets[bucketOf(score)] += n;
    if (score < myScore) below += n;
    else if (score === myScore) tied += n;
  });
  const above = others - below - tied;
  const myBucket = bucketOf(myScore);
  buckets[myBucket] += 1;
  return {
    n: others + 1,
    others,
    below,
    tied,
    above,
    rank: above + 1,
    percentile: others ? Math.round((below / others) * 100) : null,
    allTied: others > 0 && tied === others,
    average: Math.round((sum + myScore) / (others + 1)),
    buckets,
    myBucket,
  };
}

/** Share of other people who gave the same answer; null when nobody else answered or the viewer didn't. */
export function sameAnswerShare(othersCounts: Record<string, number>, mine: string | null | undefined): number | null {
  if (!mine) return null;
  const total = Object.values(othersCounts).reduce((s, n) => s + n, 0);
  return total ? Math.round(((othersCounts[mine] ?? 0) / total) * 100) : null;
}

/** Below this share an answer is marked rare. */
export const RARE_ANSWER_PCT = 10;
