import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { WATCH_CAP_MS } from '../../shared/watch.ts'
import { ConvexError } from 'convex/values'
import { reportError } from '../sentry.ts'
import { getViewerId } from '../viewer.ts'
import { PlayerState, loadYouTube, type YTPlayer } from '../youtube-player.ts'

const SWIPE_PX = 50
const TICK_MS = 100

type Phase = 'loading' | 'ready' | 'watching' | 'done' | 'blocked'
type Verdict = { outcome: 'left' | 'stayed'; leftAtMs?: number; lastWord?: string }

// A refused write (a full test, too many viewers at once) is expected and
// only means this viewer is not counted. Anything else is worth hearing about.
function unlessRefused(error: unknown) {
  if (!(error instanceof ConvexError)) reportError(error)
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`
}

export default function Viewer({ slug }: { slug: string }) {
  const [viewerId] = useState(getViewerId)
  const test = useQuery(api.tests.getForViewer, { slug })
  const result = useQuery(api.sessions.mine, { slug, viewerId })
  const start = useMutation(api.sessions.start)
  const finish = useMutation(api.sessions.finish)

  const [phase, setPhase] = useState<Phase>('loading')
  // What this browser saw, shown at once and whether or not it was stored.
  const [local, setLocal] = useState<Verdict | null>(null)
  const phaseRef = useRef<Phase>('loading')
  const mount = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  // The API reports the position a few times a second. Keeping the moment of
  // each report lets a swipe be placed between two reports.
  const clock = useRef({ time: 0, at: 0, playing: false })
  const swipeFrom = useRef<number | null>(null)

  const go = useCallback((next: Phase) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const positionMs = useCallback(() => {
    const c = clock.current
    const drift = c.playing ? performance.now() - c.at : 0
    return c.time * 1000 + drift
  }, [])

  const end = useCallback(
    (outcome: 'left' | 'stayed') => {
      if (phaseRef.current !== 'watching') return
      const leftAtMs = outcome === 'left' ? positionMs() : undefined
      go('done')
      setLocal({ outcome, leftAtMs })
      player.current?.pauseVideo()
      finish({ slug, viewerId, outcome, leftAtMs }).catch(unlessRefused)
    },
    [finish, go, positionMs, slug, viewerId],
  )

  const alreadyWatched = result !== undefined && result !== null && result.outcome !== 'watching'
  const videoId = test?.videoId
  const playable = test !== undefined && test !== null && test.status !== 'failed'
  // Decided once the first answers arrive, so finishing does not rebuild the player.
  const showPlayer = playable && result !== undefined && (phase !== 'loading' || !alreadyWatched)

  useEffect(() => {
    if (!showPlayer || videoId === undefined || mount.current === null) return
    let cancelled = false
    const target = document.createElement('div')
    mount.current.append(target)

    void loadYouTube().then((YT) => {
      if (cancelled) return
      player.current = new YT.Player(target, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, controls: 0, rel: 0, fs: 0, disablekb: 1 },
        events: {
          onReady: () => {
            if (phaseRef.current === 'loading') go('ready')
          },
          onStateChange: ({ data }) => {
            const c = clock.current
            const t = player.current?.getCurrentTime()
            if (typeof t === 'number') c.time = t
            c.playing = data === PlayerState.PLAYING
            c.at = performance.now()
            if (data === PlayerState.PLAYING && phaseRef.current === 'ready') {
              go('watching')
              start({ slug, viewerId }).catch(unlessRefused)
            }
            if (data === PlayerState.ENDED) end('stayed')
          },
          onError: () => go('blocked'),
        },
      })
    })

    return () => {
      cancelled = true
      player.current?.destroy()
      player.current = null
      target.remove()
    }
    // Built once per video: the callbacks above are stable, and a rebuild
    // mid-watch would restart the video.
  }, [showPlayer, videoId, slug, viewerId, start, end, go])

  // Follow the playhead while watching, and stop at the cap.
  useEffect(() => {
    if (phase !== 'watching') return
    const timer = window.setInterval(() => {
      const t = player.current?.getCurrentTime()
      if (typeof t === 'number' && t !== clock.current.time) {
        clock.current.time = t
        clock.current.at = performance.now()
      }
      if (positionMs() >= WATCH_CAP_MS) end('stayed')
    }, TICK_MS)
    return () => window.clearInterval(timer)
  }, [phase, end, positionMs])

  // Desktop: the down arrow is the swipe. Pressing play left the keyboard
  // inside YouTube's frame, so it is brought back here first.
  useEffect(() => {
    if (phase !== 'watching') return
    layer.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') end('left')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, end])

  // Switching apps or closing the tab is leaving too. A closed tab may not
  // get its message out; that viewer then stays out of the numbers.
  useEffect(() => {
    if (phase !== 'watching') return
    const onHide = () => {
      if (document.visibilityState === 'hidden') end('left')
    }
    const onPageHide = () => end('left')
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [phase, end])

  if (test === undefined || result === undefined) {
    return <main className="stage"><p className="stage-note">Loading</p></main>
  }
  if (test === null) {
    return <main className="stage"><p className="stage-note">Test not found</p></main>
  }
  if (!playable) {
    return <main className="stage"><p className="stage-note">This test is not available</p></main>
  }

  if (phase === 'done' || (phase === 'loading' && alreadyWatched)) {
    // The stored answer knows the word. Until it arrives, or if this viewer
    // was not stored, the browser's own measurement is shown.
    const stored: Verdict | null =
      result !== null && result.outcome !== 'watching'
        ? { outcome: result.outcome, leftAtMs: result.leftAtMs, lastWord: result.lastWord }
        : null
    const verdict = stored ?? local
    return (
      <main className="stage">
        <div className="verdict">
          {verdict === null ? (
            <p className="stage-note">Saving</p>
          ) : verdict.outcome === 'stayed' ? (
            <>
              <p className="verdict-time">{seconds(WATCH_CAP_MS)}</p>
              <p>You stayed.</p>
            </>
          ) : (
            <>
              <p className="verdict-time">{seconds(verdict.leftAtMs ?? 0)}</p>
              <p>
                {verdict.lastWord !== undefined
                  ? <>You left at <q>{verdict.lastWord}</q></>
                  : 'You left.'}
              </p>
            </>
          )}
        </div>
      </main>
    )
  }

  const onDown = (e: PointerEvent) => {
    swipeFrom.current = e.clientY
  }
  const onUp = (e: PointerEvent) => {
    const from = swipeFrom.current
    swipeFrom.current = null
    if (from !== null && from - e.clientY > SWIPE_PX) end('left')
  }

  return (
    <main className="stage">
      <div className="frame">
        <div className="player" ref={mount} />
        {/* While watching, this layer takes the swipe that the player would
            otherwise swallow. Before that, the tap must reach YouTube's own
            play button so the video may start with sound. */}
        {phase === 'watching' && (
          <div
            ref={layer}
            tabIndex={-1}
            className="swipe-layer"
            onPointerDown={onDown}
            onPointerUp={onUp}
            onPointerCancel={() => { swipeFrom.current = null }}
            onWheel={(e) => { if (e.deltaY > 30) end('left') }}
          >
            <button type="button" className="skip" onClick={() => end('left')}>
              Skip
            </button>
          </div>
        )}
      </div>
      {phase === 'loading' && <p className="stage-note">Loading</p>}
      {phase === 'ready' && <p className="stage-note">Tap play. Swipe up when bored.</p>}
      {phase === 'blocked' && <p className="stage-note">This video cannot be played here</p>}
    </main>
  )
}
