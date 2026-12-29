import { expect, test } from 'vitest'
import { scrub, scrubText } from './scrub.ts'

const KEY = 'abcdefghjkmnpqrstuvwxyz2'

test('removes the creator key from a URL', () => {
  expect(scrubText(`https://example.test/t/${KEY}`)).toBe('https://example.test/t/[key]')
  expect(scrubText(`/t/${KEY}?x=1`)).toBe('/t/[key]?x=1')
})

test('leaves viewer links and other paths alone', () => {
  expect(scrubText('https://example.test/w/293bc9q6')).toBe('https://example.test/w/293bc9q6')
  expect(scrubText('/sample')).toBe('/sample')
  expect(scrubText('/t/short')).toBe('/t/short')
})

test('reaches every string inside an event', () => {
  const event = {
    request: { url: `https://example.test/t/${KEY}` },
    breadcrumbs: [{ data: { from: '/', to: `/t/${KEY}` } }],
    message: 'plain',
  }
  const clean = scrub(event)
  expect(JSON.stringify(clean).includes(KEY)).toBe(false)
  expect(clean.breadcrumbs[0].data.to).toBe('/t/[key]')
  expect(clean.message).toBe('plain')
})
