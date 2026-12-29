import assert from 'node:assert/strict'
import { test } from 'vitest'
import { exitsBetween, percent, steps, summarize, watchingAt } from './dropoff.ts'

const CAP = 15_000
const HOOK = 3_000

test('nobody yet', () => {
  const d = summarize([], CAP, HOOK)
  assert.deepEqual(d, { finished: 0, exits: [], leftInHook: 0 })
  assert.equal(watchingAt(d, 5_000), 1)
  assert.deepEqual(steps(d), [{ ms: 0, share: 1 }])
})

test('viewers still watching are not counted', () => {
  const d = summarize(
    [{ outcome: 'watching' }, { outcome: 'stayed' }, { outcome: 'left', leftAtMs: 1_000 }],
    CAP,
    HOOK,
  )
  assert.equal(d.finished, 2)
  assert.equal(watchingAt(d, 1_000), 0.5)
})

test('the hook ends just before three seconds', () => {
  const d = summarize(
    [
      { outcome: 'left', leftAtMs: 2_999 },
      { outcome: 'left', leftAtMs: 3_000 },
      { outcome: 'stayed' },
      { outcome: 'stayed' },
    ],
    CAP,
    HOOK,
  )
  assert.equal(d.leftInHook, 1)
  assert.equal(watchingAt(d, 2_998), 1)
  assert.equal(watchingAt(d, 2_999), 0.75)
  assert.equal(watchingAt(d, 3_000), 0.5)
  assert.equal(exitsBetween(d, 2_000, 3_000), 1)
  assert.equal(exitsBetween(d, 3_000, 4_000), 1)
})

test('a swipe at the cap is the same as staying', () => {
  const d = summarize([{ outcome: 'left', leftAtMs: CAP }, { outcome: 'left', leftAtMs: 500 }], CAP, HOOK)
  assert.equal(d.finished, 2)
  assert.deepEqual(d.exits, [500])
  assert.equal(watchingAt(d, CAP), 0.5)
})

test('steps come out in time order and merge ties', () => {
  const d = summarize(
    [
      { outcome: 'left', leftAtMs: 4_000 },
      { outcome: 'left', leftAtMs: 1_000 },
      { outcome: 'left', leftAtMs: 1_000 },
      { outcome: 'stayed' },
    ],
    CAP,
    HOOK,
  )
  assert.deepEqual(steps(d), [
    { ms: 0, share: 1 },
    { ms: 1_000, share: 0.5 },
    { ms: 4_000, share: 0.25 },
  ])
})

test('everyone left', () => {
  const d = summarize([{ outcome: 'left', leftAtMs: 100 }], CAP, HOOK)
  assert.equal(watchingAt(d, 100), 0)
  assert.equal(percent(watchingAt(d, 100)), '0%')
})

test('percent rounds to a whole number', () => {
  assert.equal(percent(2 / 3), '67%')
  assert.equal(percent(1), '100%')
})
