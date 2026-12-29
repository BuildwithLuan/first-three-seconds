import { env } from "./_generated/server";

// Convex functions do not run in Node, so the Sentry Node SDK is not an
// option here. One error event is small enough to send by hand.

type Dsn = { endpoint: string; publicKey: string };

function parseDsn(dsn: string): Dsn | null {
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\/+|\/+$/g, "");
    if (url.username === "" || projectId === "") return null;
    return {
      endpoint: `${url.protocol}//${url.host}/api/${projectId}/envelope/`,
      publicKey: url.username,
    };
  } catch {
    return null;
  }
}

function eventId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/**
 * Report a failed step to Sentry. Does nothing without SENTRY_DSN, and never
 * throws: a reporting problem must not change what the creator sees.
 */
export async function reportFailure(
  step: string,
  message: string,
  extra: Record<string, string | number | undefined> = {},
): Promise<void> {
  const dsn = env.SENTRY_DSN ? parseDsn(env.SENTRY_DSN) : null;
  if (dsn === null) return;

  const id = eventId();
  const now = new Date();
  const event = {
    event_id: id,
    timestamp: now.getTime() / 1000,
    platform: "javascript",
    level: "error",
    logger: "convex",
    message: { formatted: message },
    tags: { step },
    extra,
  };
  const envelope =
    JSON.stringify({ event_id: id, sent_at: now.toISOString() }) +
    "\n" +
    JSON.stringify({ type: "event" }) +
    "\n" +
    JSON.stringify(event) +
    "\n";

  try {
    await fetch(dsn.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_client=first-three-seconds/0.1, sentry_key=${dsn.publicKey}`,
      },
      body: envelope,
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Unreachable or slow. Nothing to do about it from here.
  }
}
