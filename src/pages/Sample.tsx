import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import Report from '../components/Report.tsx'

/** The one test anyone may look at, so the app can be judged without viewers. */
export default function Sample() {
  const test = useQuery(api.tests.getSample, {})
  const viewers = useQuery(api.sessions.listForSample, {})

  if (test === undefined) {
    return <main className="page"><p className="muted">Loading</p></main>
  }
  if (test === null) {
    return (
      <main className="page">
        <h1>No sample yet</h1>
        <a href="/">Home</a>
      </main>
    )
  }
  return <Report test={test} viewers={viewers} sample />
}
