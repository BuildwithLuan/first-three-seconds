import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ConvexProvider, ConvexReactClient } from 'convex/react'
import { ErrorBoundary } from '@sentry/react'
import './index.css'
import App from './App.tsx'
import { initSentry } from './sentry.ts'

initSentry()

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string)

const broken = (
  <main className="page">
    <h1>Something broke</h1>
    <a href="/">Home</a>
  </main>
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fallback={broken}>
      <ConvexProvider client={convex}>
        <App />
      </ConvexProvider>
    </ErrorBoundary>
  </StrictMode>,
)
