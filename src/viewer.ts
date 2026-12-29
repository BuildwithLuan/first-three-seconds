const KEY = 'fts.viewer'
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'

/**
 * A random id kept in this browser. It separates one viewer from another
 * and says nothing about who they are.
 */
export function getViewerId(): string {
  const saved = window.localStorage.getItem(KEY)
  if (saved !== null && /^[a-z0-9]{16,40}$/.test(saved)) return saved

  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  let id = ''
  for (const b of bytes) id += ALPHABET[b % ALPHABET.length]
  window.localStorage.setItem(KEY, id)
  return id
}
