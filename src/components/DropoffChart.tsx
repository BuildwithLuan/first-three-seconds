import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { percent, steps, watchingAt, type Dropoff } from '../../shared/dropoff.ts'
import { HOOK_MS, wordAt, type TimedWord } from '../../shared/watch.ts'

const X_TICKS_EVERY_MS = 3_000
const Y_TICKS = [1, 0.5, 0]
const SNAP_MS = 100

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`
}

/** Step line as an SVG path in a 100 by 100 box, plus the area under it. */
function paths(dropoff: Dropoff, capMs: number): { line: string; area: string } {
  const x = (ms: number) => ((ms / capMs) * 100).toFixed(3)
  const y = (share: number) => ((1 - share) * 100).toFixed(3)
  let line = ''
  for (const step of steps(dropoff)) {
    line += line === '' ? `M0 ${y(step.share)}` : `H${x(step.ms)}V${y(step.share)}`
  }
  line += 'H100'
  return { line, area: `${line}V100H0Z` }
}

export default function DropoffChart({
  dropoff,
  words,
  capMs,
}: {
  dropoff: Dropoff
  words: TimedWord[]
  capMs: number
}) {
  const plot = useRef<HTMLDivElement>(null)
  const clipId = useId()
  const [cursor, setCursor] = useState<number | null>(null)
  // Replay: the curve is drawn again at the speed the video played.
  const [playMs, setPlayMs] = useState<number | null>(null)
  const playing = playMs !== null

  useEffect(() => {
    if (!playing) return
    const startedAt = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const elapsed = now - startedAt
      if (elapsed >= capMs) {
        setPlayMs(null)
        return
      }
      setPlayMs(elapsed)
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, capMs])

  const { line, area } = paths(dropoff, capMs)
  // With nothing pointed at, the readout sits on the three-second line.
  const at = playMs ?? cursor ?? HOOK_MS
  const share = watchingAt(dropoff, at)
  const word = wordAt(words, at)?.text
  const endShare = playing ? share : watchingAt(dropoff, capMs)
  const left = (ms: number) => `${(ms / capMs) * 100}%`

  const xTicks: number[] = []
  for (let ms = 0; ms <= capMs; ms += X_TICKS_EVERY_MS) xTicks.push(ms)

  function fromPointer(e: PointerEvent) {
    const box = plot.current?.getBoundingClientRect()
    if (box === undefined || box.width === 0) return
    const ratio = Math.min(Math.max((e.clientX - box.left) / box.width, 0), 1)
    setCursor(Math.round((ratio * capMs) / SNAP_MS) * SNAP_MS)
  }

  function onKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 1_000 : SNAP_MS
    let next: number
    if (e.key === 'ArrowLeft') next = at - step
    else if (e.key === 'ArrowRight') next = at + step
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = capMs
    else return
    e.preventDefault()
    setCursor(Math.min(Math.max(next, 0), capMs))
  }

  const readout = `${seconds(at)}, ${percent(share)} watching${word !== undefined ? `, at “${word}”` : ''}`

  return (
    <figure className="chart">
      <div className="chart-grid">
        <div className="chart-y" aria-hidden="true">
          {Y_TICKS.map((t) => (
            <span key={t} style={{ top: `${(1 - t) * 100}%` }}>{percent(t)}</span>
          ))}
        </div>

        <div
          ref={plot}
          className="chart-plot"
          role="slider"
          tabIndex={0}
          aria-label="Moment in the video"
          aria-valuemin={0}
          aria-valuemax={capMs / 1000}
          aria-valuenow={Math.round(at / 100) / 10}
          aria-valuetext={readout}
          onPointerMove={fromPointer}
          onPointerDown={fromPointer}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setCursor(null) }}
          onKeyDown={onKey}
          onBlur={() => setCursor(null)}
        >
          {Y_TICKS.map((t) => (
            <i key={t} className="chart-gridline" style={{ top: `${(1 - t) * 100}%` }} />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <clipPath id={clipId}>
              <rect x="0" y="-5" width={playing ? (at / capMs) * 100 : 100} height="110" />
            </clipPath>
            <g clipPath={`url(#${clipId})`}>
              <path className="chart-area" d={area} />
              <path className="chart-line" d={line} />
            </g>
          </svg>
          <i className="chart-hook" style={{ left: left(HOOK_MS) }} />
          {(playing || cursor !== null) && <i className="chart-cursor" style={{ left: left(at) }} />}
        </div>

        <div className="chart-end" aria-hidden="true">
          <span style={{ top: `${(1 - endShare) * 100}%` }}>{percent(endShare)}</span>
        </div>

        <div className="chart-x" aria-hidden="true">
          {xTicks.map((ms) => (
            <span key={ms} style={{ left: left(ms) }}>{ms / 1000}s</span>
          ))}
        </div>
      </div>

      <figcaption className="chart-foot">
        <p className="chart-readout">
          <strong>{percent(share)}</strong>
          <span>watching at {seconds(at)}</span>
          {word !== undefined && <q>{word}</q>}
        </p>
        <button type="button" onClick={() => setPlayMs(playing ? null : 0)}>
          {playing ? 'Stop' : 'Replay'}
        </button>
      </figcaption>
    </figure>
  )
}
