// The creator link carries a secret key in its path. Nothing that leaves the
// browser for error reporting may contain it.

const OWNER_KEY_IN_PATH = /\/t\/[a-z0-9]{12,}/g

export function scrubText(text: string): string {
  return text.replace(OWNER_KEY_IN_PATH, '/t/[key]')
}

/** A copy of any JSON-shaped value with every creator key removed. */
export function scrub<T>(value: T): T {
  return JSON.parse(scrubText(JSON.stringify(value))) as T
}
