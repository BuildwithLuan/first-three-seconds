import { v } from "convex/values";
import { internal } from "./_generated/api";
import { env, internalAction } from "./_generated/server";
import { parseIsoDuration, watchUrl } from "../shared/youtube";
import { reportFailure } from "./report";

const FIRECRAWL_SCRAPE = "https://api.firecrawl.dev/v2/scrape";
const ASSEMBLYAI = "https://api.assemblyai.com/v2/transcript";

// Shorts run up to three minutes. Longer videos are refused before any
// transcription is paid for.
const MAX_DURATION_SEC = 185;
const POLL_EVERY_MS = 3000;
const MAX_POLLS = 100;
const NO_WORDS = "Words could not be timed. Exit times still work.";

type FirecrawlScrape = {
  success?: boolean;
  error?: string;
  data?: {
    audio?: string;
    metadata?: Record<string, unknown>;
  };
};

type AssemblyTranscript = {
  id?: string;
  status?: "queued" | "processing" | "completed" | "error";
  error?: string;
  language_code?: string;
  words?: Array<{
    text: string;
    start: number;
    end: number;
    confidence: number;
  }> | null;
};

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * Step 1. Firecrawl reads the YouTube page: title, thumbnail, duration and a
 * short-lived link to the audio track. Then hand the audio to AssemblyAI.
 */
export const fetchSource = internalAction({
  args: { testId: v.id("tests") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const test = await ctx.runQuery(internal.tests.getInternal, {
      testId: args.testId,
    });
    if (test === null) return null;

    await ctx.runMutation(internal.tests.setStatus, {
      testId: args.testId,
      status: "fetching",
    });

    const fail = async (error: string) => {
      await ctx.runMutation(internal.tests.fail, { testId: args.testId, error });
      return null;
    };
    // For failures that are ours or a partner's, not the creator's. The
    // creator gets a short line; the detail goes to the logs and to Sentry.
    const failAndReport = async (step: string, shown: string, detail: string) => {
      console.error(`${step}: ${detail}`);
      await reportFailure(step, detail, { videoId: test.videoId });
      return await fail(shown);
    };
    // The transcript is the only thing missing: carry on without words.
    const goWithoutWords = async (step: string, detail: string) => {
      console.error(`${step}: ${detail}`);
      await reportFailure(step, detail, { videoId: test.videoId });
      await ctx.runMutation(internal.tests.readyWithoutWords, {
        testId: args.testId,
        note: NO_WORDS,
      });
      return null;
    };

    // Firecrawl answers without a key on its keyless tier. A key raises the
    // rate limit, so production sets FIRECRAWL_API_KEY.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const firecrawlKey = env.FIRECRAWL_API_KEY;
    if (firecrawlKey) headers.Authorization = `Bearer ${firecrawlKey}`;

    let scrape: FirecrawlScrape;
    try {
      const res = await fetch(FIRECRAWL_SCRAPE, {
        method: "POST",
        headers,
        body: JSON.stringify({
          url: watchUrl(test.videoId),
          formats: ["audio"],
        }),
      });
      scrape = (await res.json()) as FirecrawlScrape;
      if (!res.ok || scrape.success !== true) {
        return await failAndReport(
          "firecrawl",
          "Could not read that video. Is it public?",
          `Firecrawl answered ${res.status}${scrape.error ? `: ${scrape.error}` : ""}`,
        );
      }
    } catch (e) {
      return await failAndReport(
        "firecrawl",
        "Could not read that video. Try again.",
        `Could not reach Firecrawl: ${String(e)}`,
      );
    }

    const meta = scrape.data?.metadata ?? {};
    const duration = text(meta.duration);
    const durationSec =
      duration === undefined ? undefined : (parseIsoDuration(duration) ?? undefined);

    await ctx.runMutation(internal.tests.setSource, {
      testId: args.testId,
      title: text(meta.ogTitle) ?? text(meta["og:title"]) ?? text(meta.title),
      thumbnailUrl: text(meta.ogImage) ?? text(meta["og:image"]),
      durationSec,
    });

    if (durationSec !== undefined && durationSec > MAX_DURATION_SEC) {
      return await fail("That video is longer than three minutes.");
    }

    const audioUrl = scrape.data?.audio;
    if (!audioUrl) {
      return await failAndReport(
        "firecrawl",
        "That video has no sound to read.",
        "Firecrawl returned no audio link.",
      );
    }

    const assemblyKey = env.ASSEMBLYAI_API_KEY;
    if (!assemblyKey) {
      return await goWithoutWords(
        "config",
        "ASSEMBLYAI_API_KEY is not set on this deployment.",
      );
    }

    try {
      const res = await fetch(ASSEMBLYAI, {
        method: "POST",
        headers: {
          authorization: assemblyKey,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          audio_url: audioUrl,
          language_detection: true,
        }),
      });
      const created = (await res.json()) as AssemblyTranscript;
      if (!res.ok || !created.id) {
        return await goWithoutWords(
        "assemblyai",
        `AssemblyAI refused the audio (${res.status}${created.error ? `: ${created.error}` : ""})`,
        );
      }
      await ctx.runMutation(internal.tests.setTranscribing, {
        testId: args.testId,
        transcriptId: created.id,
      });
    } catch (e) {
      return await goWithoutWords(
        "assemblyai",
        `Could not reach AssemblyAI: ${String(e)}`,
      );
    }

    await ctx.scheduler.runAfter(POLL_EVERY_MS, internal.ingest.pollTranscript, {
      testId: args.testId,
    });
    return null;
  },
});

/**
 * Step 2. Ask AssemblyAI whether the transcript is done. Polling keeps the
 * pipeline working on a local backend, which cannot receive webhooks.
 */
export const pollTranscript = internalAction({
  args: { testId: v.id("tests") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const test = await ctx.runQuery(internal.tests.getInternal, {
      testId: args.testId,
    });
    if (test === null || test.status !== "transcribing") return null;

    const assemblyKey = env.ASSEMBLYAI_API_KEY;
    if (!assemblyKey || !test.transcriptId) return null;

    // The transcript is the only thing missing: carry on without words.
    const goWithoutWords = async (step: string, detail: string) => {
      console.error(`${step}: ${detail}`);
      await reportFailure(step, detail, { videoId: test.videoId });
      await ctx.runMutation(internal.tests.readyWithoutWords, {
        testId: args.testId,
        note: NO_WORDS,
      });
      return null;
    };

    let transcript: AssemblyTranscript;
    try {
      const res = await fetch(`${ASSEMBLYAI}/${test.transcriptId}`, {
        headers: { authorization: assemblyKey },
      });
      transcript = (await res.json()) as AssemblyTranscript;
      if (!res.ok) {
        return await goWithoutWords(
        "assemblyai",
        `AssemblyAI lookup answered ${res.status}`,
        );
      }
    } catch (e) {
      return await goWithoutWords(
        "assemblyai",
        `Could not reach AssemblyAI: ${String(e)}`,
      );
    }

    if (transcript.status === "error") {
      return await goWithoutWords(
        "assemblyai",
        `AssemblyAI could not transcribe: ${transcript.error ?? "unknown"}`,
      );
    }

    if (transcript.status === "completed") {
      const words = (transcript.words ?? []).map((w) => ({
        text: w.text,
        start: w.start,
        end: w.end,
        confidence: w.confidence,
      }));
      await ctx.runMutation(internal.tests.saveTranscript, {
        testId: args.testId,
        language: transcript.language_code,
        words,
      });
      return null;
    }

    const attempts = await ctx.runMutation(internal.tests.countPoll, {
      testId: args.testId,
    });
    if (attempts >= MAX_POLLS) {
      return await goWithoutWords(
        "assemblyai",
        "AssemblyAI did not finish within the polling limit.",
      );
    }
    await ctx.scheduler.runAfter(POLL_EVERY_MS, internal.ingest.pollTranscript, {
      testId: args.testId,
    });
    return null;
  },
});
