import { useEffect, useState } from 'react'
import { exitsBetween, percent, summarize, watchingAt, type Outcome } from '../../shared/dropoff.ts'
import { HOOK_MS, WATCH_CAP_MS, wordAt } from '../../shared/watch.ts'
import DropoffChart from './DropoffChart.tsx'

const STATUS_TEXT = {
  queued: 'Queued',
  fetching: 'Reading the video page',
  transcribing: 'Timing every word',
  ready: 'Ready',
  failed: 'Failed',
} as const

// A viewer who started this recently and has not finished is mid-watch.
// Older than that, the tab was closed before it could say so.
const LIVE_WINDOW_MS = WATCH_CAP_MS + 15_000

type Word = { text: string; start: number; end: number; confidence: number }

export type ReportTest = {
  slug: string
  status: keyof typeof STATUS_TEXT
  error?: string
  title?: string
  words: Word[]
}

export type ReportViewers = {
  sessions: Array<{
    outcome: Outcome
    leftAtMs?: number
    startedAt: number
    seeded: boolean
  }>
  more: boolean
}

function useNow(everyMs: number, active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => setNow(Date.now()), everyMs)
    return () => window.clearInterval(timer)
  }, [everyMs, active])
  return now
}

function ShareLink({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false)
  const path = `/w/${slug}`
  const link = `${window.location.origin}${path}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard access can be refused. The link is on screen to copy by hand.
    }
  }

  return (
    <section>
      <h2>Viewer link</h2>
      <div className="share">
        <input readOnly value={link} aria-label="Viewer link" onFocus={(e) => e.target.select()} />
        <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
        <a href={path} target="_blank" rel="noreferrer">Open</a>
      </div>
    </section>
  )
}

/** One test's results. The creator page and the sample page both show this. */
export default function Report({
  test,
  viewers,
  sample = false,
}: {
  test: ReportTest
  viewers: ReportViewers | undefined
  sample?: boolean
}) {
  const sessions = viewers?.sessions ?? []
  const unfinished = sessions.filter((s) => s.outcome === 'watching')
  const now = useNow(5_000, unfinished.length > 0)

  const words = test.words
  const heard = words.filter((w) => w.start < HOOK_MS)
  const dropoff = summarize(sessions, WATCH_CAP_MS, HOOK_MS)
  const hasViewers = dropoff.finished > 0
  const live = unfinished.filter((s) => now - s.startedAt < LIVE_WINDOW_MS).length
  const stale = unfinished.length - live
  const madeUp = sessions.filter((s) => s.seeded).length

  // How many viewers left on each word, keyed by the word's start time.
  const leftOnWord = new Map<number, number>()
  for (const ms of dropoff.exits) {
    const w = wordAt(words, ms)
    if (w !== null) leftOnWord.set(w.start, (leftOnWord.get(w.start) ?? 0) + 1)
  }

  // One row per second: every second viewers were measured in, and every
  // later second that has words.
  const lastWordSecond = words.length > 0 ? Math.floor(words[words.length - 1].start / 1000) : -1
  const measuredSeconds = hasViewers ? WATCH_CAP_MS / 1000 : 0
  const rows: Array<{ second: number; words: Word[] }> = []
  for (let second = 0; second <= Math.max(lastWordSecond, measuredSeconds - 1); second += 1) {
    const said = words.filter((w) => Math.floor(w.start / 1000) === second)
    if (said.length > 0 || second < measuredSeconds) rows.push({ second, words: said })
  }

  const counts = [
    `${dropoff.finished}${viewers?.more ? '+' : ''} ${dropoff.finished === 1 ? 'viewer' : 'viewers'}`,
    madeUp > 0 ? `${madeUp} made up` : null,
    live > 0 ? `${live} watching now` : null,
    stale > 0 ? `${stale} unfinished` : null,
  ].filter((part) => part !== null)

  return (
    <main className="page">
      <p className="muted">{sample ? 'Sample' : STATUS_TEXT[test.status]}</p>
      <h1>{test.title ?? 'Untitled video'}</h1>
      {test.error !== undefined &&
        (test.status === 'failed' ? (
          <p className="error" role="alert">{test.error}</p>
        ) : (
          <p className="muted">{test.error}</p>
        ))}

      {test.status !== 'failed' && <ShareLink slug={test.slug} />}

      {test.status !== 'failed' && (
        <section>
          <h2>Still watching</h2>
          {hasViewers && (
            <>
              <p className="hero">
                <strong>{percent(dropoff.leftInHook / dropoff.finished)}</strong>
                <span>left in the first 3 seconds</span>
              </p>
              <DropoffChart dropoff={dropoff} words={words} capMs={WATCH_CAP_MS} />
            </>
          )}
          <p className="muted counts">
            {hasViewers || unfinished.length > 0 ? counts.join(' · ') : 'No viewers yet'}
          </p>
        </section>
      )}

      {test.status === 'ready' && (
        <>
          {words.length > 0 && (
            <section className="hook">
              <h2>Heard in the first 3 seconds</h2>
              <p className="hook-words">
                {heard.length > 0 ? heard.map((w) => w.text).join(' ') : 'Nothing spoken yet.'}
              </p>
            </section>
          )}

          <section hidden={rows.length === 0}>
            <h2>Every word, by second</h2>
            <table className="timeline">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Said</th>
                  {hasViewers && <th scope="col" className="num">Left</th>}
                  {hasViewers && <th scope="col" className="num">Watching</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const from = row.second * 1000
                  const measured = from < WATCH_CAP_MS
                  const leftHere = exitsBetween(dropoff, from, from + 1000)
                  return (
                    <tr key={row.second} className={from < HOOK_MS ? 'in-hook' : undefined}>
                      <th scope="row">{row.second}s</th>
                      <td className="said">
                        {row.words.map((w) => {
                          const n = leftOnWord.get(w.start)
                          return n === undefined ? (
                            <span key={w.start}>{w.text} </span>
                          ) : (
                            <span key={w.start}>
                              <mark title={`${n} left here`}>{w.text}</mark>{' '}
                            </span>
                          )
                        })}
                      </td>
                      {hasViewers && (
                        <td className="num">{measured && leftHere > 0 ? leftHere : ''}</td>
                      )}
                      {hasViewers && (
                        <td className="num">
                          {measured ? percent(watchingAt(dropoff, from + 999)) : ''}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        </>
      )}

      {sample && <p className="back"><a href="/">Test your own</a></p>}
    </main>
  )
}
