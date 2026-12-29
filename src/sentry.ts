import * as Sentry from '@sentry/react'
import { scrub } from './scrub.ts'

/** Starts error reporting when a DSN was given at build time. */
export function initSentry(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined
  if (!dsn) return

  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    // Errors only. Nothing about the person or their requests rides along.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend: (event) => scrub(event),
    beforeBreadcrumb: (breadcrumb) => scrub(breadcrumb),
  })
}

/** For failures the app already handled but someone should hear about. */
export function reportError(error: unknown): void {
  Sentry.captureException(error)
}
