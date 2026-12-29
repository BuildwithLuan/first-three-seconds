import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";

// The public sample page shows one real test. These are run by hand from the
// CLI or the dashboard to choose that test and to give it some viewers before
// real ones arrive. Seeded rows are flagged, and the page says how many of
// its viewers are made up.

/** Exit times in milliseconds for the made-up viewers. */
const SEED_EXITS_MS = [
  400, 700, 900, 1200, 1500, 1800, 2100, 2600, 3400, 4200, 5600, 7300, 9800,
];
const SEED_STAYED = 7;

async function testBySlug(ctx: MutationCtx, slug: string) {
  const test = await ctx.db
    .query("tests")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
  if (test === null) throw new ConvexError("Test not found.");
  return test;
}

async function removeSeeded(ctx: MutationCtx, test: { _id: Id<"tests"> }) {
  const rows = await ctx.db
    .query("sessions")
    .withIndex("by_test", (q) => q.eq("testId", test._id))
    .take(1000);
  let removed = 0;
  for (const row of rows) {
    if (row.seeded !== true) continue;
    await ctx.db.delete("sessions", row._id);
    removed += 1;
  }
  return removed;
}

/** Make this test the one on the sample page. */
export const mark = internalMutation({
  args: { slug: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const test = await testBySlug(ctx, args.slug);
    const current = await ctx.db
      .query("tests")
      .withIndex("by_sample", (q) => q.eq("sample", true))
      .take(10);
    for (const other of current) {
      if (other._id !== test._id) {
        await ctx.db.patch("tests", other._id, { sample: undefined });
      }
    }
    await ctx.db.patch("tests", test._id, { sample: true });
    return null;
  },
});

/** Replace this test's made-up viewers with a fresh set. */
export const seed = internalMutation({
  args: { slug: v.string() },
  returns: v.object({ removed: v.number(), added: v.number() }),
  handler: async (ctx, args) => {
    const test = await testBySlug(ctx, args.slug);
    const removed = await removeSeeded(ctx, test);

    let added = 0;
    for (const leftAtMs of SEED_EXITS_MS) {
      await ctx.db.insert("sessions", {
        testId: test._id,
        viewerId: `seed${added}`,
        outcome: "left",
        leftAtMs,
        seeded: true,
      });
      added += 1;
    }
    for (let i = 0; i < SEED_STAYED; i += 1) {
      await ctx.db.insert("sessions", {
        testId: test._id,
        viewerId: `seed${added}`,
        outcome: "stayed",
        seeded: true,
      });
      added += 1;
    }
    await ctx.db.patch("tests", test._id, {
      viewers: Math.max(0, (test.viewers ?? 0) - removed) + added,
    });
    return { removed, added };
  },
});

/** Take the made-up viewers away again. */
export const unseed = internalMutation({
  args: { slug: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const test = await testBySlug(ctx, args.slug);
    const removed = await removeSeeded(ctx, test);
    await ctx.db.patch("tests", test._id, {
      viewers: Math.max(0, (test.viewers ?? 0) - removed),
    });
    return removed;
  },
});
