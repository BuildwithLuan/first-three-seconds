// The small part of the YouTube IFrame Player API this app uses.

export const PlayerState = {
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
} as const

export type YTPlayer = {
  pauseVideo(): void
  getCurrentTime(): number
  destroy(): void
}

type PlayerOptions = {
  videoId: string
  width: string
  height: string
  playerVars: Record<string, number | string>
  events: {
    onReady?: () => void
    onStateChange?: (event: { data: number }) => void
    onError?: (event: { data: number }) => void
  }
}

type YTNamespace = {
  Player: new (element: HTMLElement, options: PlayerOptions) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let loading: Promise<YTNamespace> | null = null

/** Load the IFrame API script once and resolve when it is usable. */
export function loadYouTube(): Promise<YTNamespace> {
  if (loading !== null) return loading
  loading = new Promise((resolve) => {
    if (window.YT?.Player) {
      resolve(window.YT)
      return
    }
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve(window.YT as YTNamespace)
    }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    document.head.append(script)
  })
  return loading
}
