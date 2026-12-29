import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server";
import { parseVideoId } from "../shared/youtube";
import { rateLimiter } from "./limits";
import { testStatus, word } from "./schema";

const MAX_URL_LENGTH = 300;

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function randomId(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

/** Creator pastes a link. Returns the two links the app hands back. */
export const create = mutation({
  args: { url: v.string() },
  returns: v.object({ slug: v.string(), ownerKey: v.string() }),
  handler: async (ctx, args) => {
    const videoId =
      args.url.length > MAX_URL_LENGTH ? null : parseVideoId(args.url);
    if (videoId === null) {
      throw new ConvexError("That is not a YouTube video link.");
    }

    const { ok } = await rateLimiter.limit(ctx, "createTest");
    if (!ok) {
      throw new ConvexError("Too many new tests right now. Try again in a few minutes.");
    }

    const slug = randomId(8);
    const ownerKey = randomId(24);
    const testId = await ctx.db.insert("tests", {
      slug,
      ownerKey,
      videoId,
      status: "queued",
    });
    await ctx.scheduler.runAfter(0, internal.ingest.fetchSource, { testId });
    return { slug, ownerKey };
  },
});

const report = v.object({
  slug: v.string(),
  videoId: v.string(),
  status: testStatus,
  error: v.optional(v.string()),
  title: v.optional(v.string()),
  thumbnailUrl: v.optional(v.string()),
  durationSec: v.optional(v.number()),
  language: v.optional(v.string()),
  words: v.array(word),
});

/** A test with its word timings and without its owner key. */
async function reportFor(ctx: QueryCtx, test: Doc<"tests">) {
  const transcript = await ctx.db
    .query("transcripts")
    .withIndex("by_test", (q) => q.eq("testId", test._id))
    .unique();

  return {
    slug: test.slug,
    videoId: test.videoId,
    status: test.status,
    error: test.error,
    title: test.title,
    thumbnailUrl: test.thumbnailUrl,
    durationSec: test.durationSec,
    language: test.language,
    words: transcript?.words ?? [],
  };
}

/** Everything the creator screen needs, word timings included. */
export const getForOwner = query({
  args: { ownerKey: v.string() },
  returns: v.union(v.null(), report),
  handler: async (ctx, args) => {
    const test = await ctx.db
      .query("tests")
      .withIndex("by_ownerKey", (q) => q.eq("ownerKey", args.ownerKey))
      .unique();
    return test === null ? null : await reportFor(ctx, test);
  },
});

/** The same report for the one test marked as the public sample. */
export const getSample = query({
  args: {},
  returns: v.union(v.null(), report),
  handler: async (ctx) => {
    const test = await ctx.db
      .query("tests")
      .withIndex("by_sample", (q) => q.eq("sample", true))
      .first();
    return test === null ? null : await reportFor(ctx, test);
  },
});

/** What a viewer may see before watching: enough to play, nothing more. */
export const getForViewer = query({
  args: { slug: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      videoId: v.string(),
      status: testStatus,
    }),
  ),
  handler: async (ctx, args) => {
    const test = await ctx.db
      .query("tests")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    if (test === null) return null;
    return { videoId: test.videoId, status: test.status };
  },
});

// ---- Internal: used by the ingest actions -------------------------------

export const getInternal = internalQuery({
  args: { testId: v.id("tests") },
  handler: async (ctx, args) => {
    return await ctx.db.get("tests", args.testId);
  },
});

export const setStatus = internalMutation({
  args: { testId: v.id("tests"), status: testStatus },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch("tests", args.testId, { status: args.status });
    return null;
  },
});

export const setSource = internalMutation({
  args: {
    testId: v.id("tests"),
    title: v.optional(v.string()),
    thumbnailUrl: v.optional(v.string()),
    durationSec: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { testId, ...source } = args;
    await ctx.db.patch("tests", testId, source);
    return null;
  },
});

export const setTranscribing = internalMutation({
  args: { testId: v.id("tests"), transcriptId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch("tests", args.testId, {
      status: "transcribing",
      transcriptId: args.transcriptId,
      pollAttempts: 0,
    });
    return null;
  },
});

export const countPoll = internalMutation({
  args: { testId: v.id("tests") },
  returns: v.number(),
  handler: async (ctx, args) => {
    const test = await ctx.db.get("tests", args.testId);
    const attempts = (test?.pollAttempts ?? 0) + 1;
    await ctx.db.patch("tests", args.testId, { pollAttempts: attempts });
    return attempts;
  },
});

export const saveTranscript = internalMutation({
  args: {
    testId: v.id("tests"),
    language: v.optional(v.string()),
    words: v.array(word),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("transcripts")
      .withIndex("by_test", (q) => q.eq("testId", args.testId))
      .unique();
    if (existing === null) {
      await ctx.db.insert("transcripts", {
        testId: args.testId,
        words: args.words,
      });
    } else {
      await ctx.db.patch("transcripts", existing._id, { words: args.words });
    }
    await ctx.db.patch("tests", args.testId, {
      status: "ready",
      language: args.language,
      error: undefined,
    });
    return null;
  },
});

/**
 * The video can be watched and exits timed even when its words could not be.
 * The test goes ahead without them, with a note saying so.
 */
export const readyWithoutWords = internalMutation({
  args: { testId: v.id("tests"), note: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch("tests", args.testId, { status: "ready", error: args.note });
    return null;
  },
});

export const fail = internalMutation({
  args: { testId: v.id("tests"), error: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch("tests", args.testId, { status: "failed", error: args.error });
    return null;
  },
});
