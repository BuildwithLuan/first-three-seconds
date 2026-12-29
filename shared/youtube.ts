// Shared by the Convex functions and the React app.

const ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Pull the 11-character video id out of any common YouTube link:
 * /shorts/ID, watch?v=ID, youtu.be/ID, /embed/ID, /live/ID.
 * Returns null when the text is not a YouTube video link.
 */
export function parseVideoId(input: string): string | null {
  const text = input.trim();
  if (ID.test(text)) return text;

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^(www|m|music)\./, "").toLowerCase();
  let candidate: string | null = null;

  if (host === "youtu.be") {
    candidate = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "watch") {
      candidate = url.searchParams.get("v");
    } else if (["shorts", "embed", "live", "v"].includes(parts[0] ?? "")) {
      candidate = parts[1] ?? null;
    }
  }

  return candidate !== null && ID.test(candidate) ? candidate : null;
}

/** The form every downstream call uses, whatever the creator pasted. */
export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/** Parse an ISO 8601 duration such as PT1M5S into seconds. */
export function parseIsoDuration(value: string): number | null {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(value);
  if (m === null) return null;
  const [, h, min, s] = m;
  if (h === undefined && min === undefined && s === undefined) return null;
  return Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(s ?? 0);
}
