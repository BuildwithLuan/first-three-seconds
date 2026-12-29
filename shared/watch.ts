// Shared by the Convex functions and the React app.

/** A viewer who is still watching at this point counts as "stayed". */
export const WATCH_CAP_MS = 15_000;

/** The opening this app is named after. */
export const HOOK_MS = 3_000;

export type TimedWord = { text: string; start: number; end: number };

/**
 * The word being said, or the last one said, at a moment in the video.
 * Null when nothing has been spoken yet.
 */
export function wordAt<W extends TimedWord>(words: W[], ms: number): W | null {
  let found: W | null = null;
  for (const w of words) {
    if (w.start > ms) break;
    found = w;
  }
  return found;
}
