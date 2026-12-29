import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { WATCH_CAP_MS, wordAt } from "../shared/watch";
import { MAX_VIEWERS_PER_TEST, rateLimiter } from "./limits";

// Made in the browser and kept in localStorage. It only separates one
// viewer from another; it identifies nobody.
const VIEWER_ID = /^[a-z0-9]{16,40}$/;

const outcome = v.union(
  v.literal("watching"),
  v.literal("left"),
  v.literal("stayed"),
);

async function testBySlug(ctx: QueryCtx, slug: string) {
  return await ctx.db
    .query("tests")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
}

async function sessionFor(ctx: QueryCtx, slug: string, viewerId: string) {
  const test = await testBySlug(ctx, slug);
  if (test === null) return { test: null, session: null };
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_test_and_viewer", (q) =>
      q.eq("testId", test._id).eq("viewerId", viewerId),
    )
    .unique();
  return { test, session };
}

/** Called once, when the video first starts playing for this viewer. */
export const start = mutation({
  args: { slug: v.string(), viewerId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!VIEWER_ID.test(args.viewerId)) {
      throw new ConvexError("Bad viewer id.");
    }
    const { test, session } = await sessionFor(ctx, args.slug, args.viewerId);
    if (test === null) throw new ConvexError("Test not found.");
    // A first impression happens once. A second visit changes nothing.
    if (session !== null) return null;

    const viewers = test.viewers ?? 0;
    if (viewers >= MAX_VIEWERS_PER_TEST) {
      throw new ConvexError("This test is full.");
    }
    const { ok } = await rateLimiter.limit(ctx, "startWatching", {
      key: test.slug,
    });
    if (!ok) throw new ConvexError("Too many viewers at once.");

    await ctx.db.patch("tests", test._id, { viewers: viewers + 1 });
    await ctx.db.insert("sessions", {
      testId: test._id,
      viewerId: args.viewerId,
      outcome: "watching",
    });
    return null;
  },
});

/** Called when the viewer swipes away, or is still there at the cap. */
export const finish = mutation({
  args: {
    slug: v.string(),
    viewerId: v.string(),
    outcome: v.union(v.literal("left"), v.literal("stayed")),
    leftAtMs: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { session } = await sessionFor(ctx, args.slug, args.viewerId);
    if (session === null || session.outcome !== "watching") return null;

    if (args.outcome === "stayed") {
      await ctx.db.patch("sessions", session._id, { outcome: "stayed" });
      return null;
    }

    const ms = args.leftAtMs;
    if (ms === undefined || !Number.isFinite(ms)) {
      throw new ConvexError("A swipe needs a time.");
    }
    await ctx.db.patch("sessions", session._id, {
      outcome: "left",
      leftAtMs: Math.round(Math.min(Math.max(ms, 0), WATCH_CAP_MS)),
    });
    return null;
  },
});

/** What this viewer did, shown back to them after they finish. */
export const mine = query({
  args: { slug: v.string(), viewerId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      outcome,
      leftAtMs: v.optional(v.number()),
      lastWord: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const { test, session } = await sessionFor(ctx, args.slug, args.viewerId);
    if (test === null || session === null) return null;

    let lastWord: string | undefined;
    if (session.outcome === "left" && session.leftAtMs !== undefined) {
      const transcript = await ctx.db
        .query("transcripts")
        .withIndex("by_test", (q) => q.eq("testId", test._id))
        .unique();
      lastWord = wordAt(transcript?.words ?? [], session.leftAtMs)?.text;
    }
    return {
      outcome: session.outcome,
      leftAtMs: session.leftAtMs,
      lastWord,
    };
  },
});

const viewerList = v.object({
  sessions: v.array(
    v.object({
      id: v.id("sessions"),
      outcome,
      leftAtMs: v.optional(v.number()),
      startedAt: v.number(),
      seeded: v.boolean(),
    }),
  ),
  more: v.boolean(),
});

/** Every viewer of one test. No viewer ids leave the server. */
async function viewersOf(ctx: QueryCtx, testId: Id<"tests">) {
  const rows = await ctx.db
    .query("sessions")
    .withIndex("by_test", (q) => q.eq("testId", testId))
    .take(MAX_VIEWERS_PER_TEST + 1);
  return {
    sessions: rows.slice(0, MAX_VIEWERS_PER_TEST).map((s) => ({
      id: s._id,
      outcome: s.outcome,
      leftAtMs: s.leftAtMs,
      startedAt: s._creationTime,
      seeded: s.seeded === true,
    })),
    more: rows.length > MAX_VIEWERS_PER_TEST,
  };
}

export const listForOwner = query({
  args: { ownerKey: v.string() },
  returns: viewerList,
  handler: async (ctx, args) => {
    const test = await ctx.db
      .query("tests")
      .withIndex("by_ownerKey", (q) => q.eq("ownerKey", args.ownerKey))
      .unique();
    if (test === null) return { sessions: [], more: false };
    return await viewersOf(ctx, test._id);
  },
});

export const listForSample = query({
  args: {},
  returns: viewerList,
  handler: async (ctx) => {
    const test = await ctx.db
      .query("tests")
      .withIndex("by_sample", (q) => q.eq("sample", true))
      .first();
    if (test === null) return { sessions: [], more: false };
    return await viewersOf(ctx, test._id);
  },
});
