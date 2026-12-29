// Turns a list of viewer sessions into the numbers behind the drop-off curve.
// No clock and no I/O, so the same answers come out on the server, in the
// browser and in the tests.

export type Outcome = 'watching' | 'left' | 'stayed'
export type SessionLike = { outcome: Outcome; leftAtMs?: number }

export type Dropoff = {
  /** Viewers who either swiped away or reached the cap. */
  finished: number
  /** When each viewer who swiped away did so, earliest first. */
  exits: number[]
  /** How many of them left before the hook was over. */
  leftInHook: number
}

/**
 * Viewers still mid-watch are left out: nobody knows yet how they end.
 * A swipe at or past the cap is the same as staying.
 */
export function summarize(
  sessions: SessionLike[],
  capMs: number,
  hookMs: number,
): Dropoff {
  let finished = 0
  const exits: number[] = []
  for (const s of sessions) {
    if (s.outcome === 'watching') continue
    finished += 1
    if (s.outcome === 'left' && s.leftAtMs !== undefined && s.leftAtMs < capMs) {
      exits.push(s.leftAtMs)
    }
  }
  exits.sort((a, b) => a - b)
  return {
    finished,
    exits,
    leftInHook: exits.filter((ms) => ms < hookMs).length,
  }
}

/** Exits in the half-open span [fromMs, toMs). */
export function exitsBetween(d: Dropoff, fromMs: number, toMs: number): number {
  let n = 0
  for (const ms of d.exits) {
    if (ms >= toMs) break
    if (ms >= fromMs) n += 1
  }
  return n
}

/** Share of finished viewers still watching at a moment, 0 to 1. */
export function watchingAt(d: Dropoff, ms: number): number {
  if (d.finished === 0) return 1
  return (d.finished - exitsBetween(d, 0, ms + 1)) / d.finished
}

/**
 * The curve as steps: each entry is a moment and the share still watching
 * from that moment on. Starts at 0 with everyone.
 */
export function steps(d: Dropoff): Array<{ ms: number; share: number }> {
  const out = [{ ms: 0, share: 1 }]
  if (d.finished === 0) return out
  let gone = 0
  for (let i = 0; i < d.exits.length; i += 1) {
    gone += 1
    // Several viewers leaving in the same instant make one step.
    if (d.exits[i + 1] === d.exits[i]) continue
    out.push({ ms: d.exits[i], share: (d.finished - gone) / d.finished })
  }
  return out
}

export function percent(share: number): string {
  return `${Math.round(share * 100)}%`
}
