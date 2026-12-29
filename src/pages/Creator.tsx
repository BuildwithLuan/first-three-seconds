import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import Report from '../components/Report.tsx'

export default function Creator({ ownerKey }: { ownerKey: string }) {
  const test = useQuery(api.tests.getForOwner, { ownerKey })
  const viewers = useQuery(api.sessions.listForOwner, { ownerKey })

  if (test === undefined) {
    return <main className="page"><p className="muted">Loading</p></main>
  }
  if (test === null) {
    return (
      <main className="page">
        <h1>Test not found</h1>
        <a href="/">Home</a>
      </main>
    )
  }
  return <Report test={test} viewers={viewers} />
}
