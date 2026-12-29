import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const testStatus = v.union(
  v.literal("queued"),
  v.literal("fetching"),
  v.literal("transcribing"),
  v.literal("ready"),
  v.literal("failed"),
);

export const word = v.object({
  text: v.string(),
  // Milliseconds from the start of the video.
  start: v.number(),
  end: v.number(),
  confidence: v.number(),
});

export default defineSchema({
  // One test = one Short that a creator wants watched.
  tests: defineTable({
    // Public id used in the viewer link.
    slug: v.string(),
    // Secret id used in the creator link. Never returned by viewer queries.
    ownerKey: v.string(),
    videoId: v.string(),
    status: testStatus,
    error: v.optional(v.string()),
    title: v.optional(v.string()),
    thumbnailUrl: v.optional(v.string()),
    durationSec: v.optional(v.number()),
    language: v.optional(v.string()),
    transcriptId: v.optional(v.string()),
    pollAttempts: v.optional(v.number()),
    // Viewers who have started watching. Checked against the per-test cap.
    viewers: v.optional(v.number()),
    // True on the one test shown on the public sample page.
    sample: v.optional(v.boolean()),
  })
    .index("by_slug", ["slug"])
    .index("by_ownerKey", ["ownerKey"])
    .index("by_sample", ["sample"]),

  // Word timings live apart from the test so status updates stay small.
  transcripts: defineTable({
    testId: v.id("tests"),
    words: v.array(word),
  }).index("by_test", ["testId"]),

  // One viewer watching one test. Written by the viewer screen.
  sessions: defineTable({
    testId: v.id("tests"),
    viewerId: v.string(),
    outcome: v.union(
      v.literal("watching"),
      v.literal("left"),
      v.literal("stayed"),
    ),
    // Player position when the viewer swiped away, in milliseconds.
    leftAtMs: v.optional(v.number()),
    // True for the made-up viewers that fill the sample page.
    seeded: v.optional(v.boolean()),
  })
    .index("by_test", ["testId"])
    .index("by_test_and_viewer", ["testId", "viewerId"]),
});
