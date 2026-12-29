import { useState, type FormEvent } from 'react'
import { useMutation } from 'convex/react'
import { ConvexError } from 'convex/values'
import { api } from '../../convex/_generated/api'
import { parseVideoId } from '../../shared/youtube.ts'
import { navigate } from '../router.ts'

export default function Home() {
  const create = useMutation(api.tests.create)
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (parseVideoId(url) === null) {
      setError('That is not a YouTube video link.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const { ownerKey } = await create({ url })
      navigate(`/t/${ownerKey}`)
    } catch (e) {
      setError(
        e instanceof ConvexError && typeof e.data === 'string'
          ? e.data
          : 'Could not start the test.',
      )
      setBusy(false)
    }
  }

  return (
    <main className="page">
      <h1>First Three Seconds</h1>
      <p className="lede">See the word where viewers swipe away.</p>
      <form className="start" onSubmit={submit}>
        <input
          type="url"
          inputMode="url"
          aria-label="YouTube Shorts link"
          placeholder="YouTube Shorts link"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          required
        />
        <button type="submit" disabled={busy}>
          {busy ? 'Starting' : 'Test'}
        </button>
      </form>
      {error !== null && <p className="error" role="alert">{error}</p>}
      <p className="back"><a href="/sample">See a sample</a></p>
    </main>
  )
}
