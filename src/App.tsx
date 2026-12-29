import { usePath } from './router.ts'
import Home from './pages/Home.tsx'
import Creator from './pages/Creator.tsx'
import Viewer from './pages/Viewer.tsx'
import Sample from './pages/Sample.tsx'

export default function App() {
  const path = usePath()

  const creator = /^\/t\/([a-z0-9]+)\/?$/.exec(path)
  if (creator !== null) return <Creator ownerKey={creator[1]} />

  const viewer = /^\/w\/([a-z0-9]+)\/?$/.exec(path)
  if (viewer !== null) return <Viewer slug={viewer[1]} />

  if (path === '/sample' || path === '/sample/') return <Sample />

  if (path === '/') return <Home />

  return (
    <main className="page">
      <h1>Not found</h1>
      <a href="/">Home</a>
    </main>
  )
}
