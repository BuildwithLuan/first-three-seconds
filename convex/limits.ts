import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

// Nobody signs in, so there is no user to count against. The limits protect
// the two things that can be run up from outside: paid ingests and rows.
export const rateLimiter = new RateLimiter(components.rateLimiter, {
  // Every new test costs one Firecrawl scrape and one AssemblyAI transcript.
  // One shared budget for the whole deployment.
  createTest: { kind: "token bucket", rate: 30, period: HOUR, capacity: 10 },
  // New viewers of one test, keyed by its slug.
  startWatching: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 30 },
});

/** A test stops taking new viewers here. The creator screen reads this many. */
export const MAX_VIEWERS_PER_TEST = 500;
