// Retaking the quiz: the player's one entry is overwritten with the new result.
// Pure and dependency-free so it is tested without a server.

/** The board name an entry gets until the player puts their own name on it. */
export function defaultName(job: string): string {
  return `Anonymous ${job}`.slice(0, 40);
}

/** A claimed name stays on a retake; the default one follows the new job. */
export function retakeName(current: string, oldJob: string, newJob: string): string {
  return current === defaultName(oldJob) ? defaultName(newJob) : current;
}

/**
 * Retakes per player per hour. Each one costs an AI roast (and chips for a new job), so this
 * bounds what one cookie can spend; the IP and global AI limits apply on top.
 */
export const RETAKES_PER_HOUR = 5;
