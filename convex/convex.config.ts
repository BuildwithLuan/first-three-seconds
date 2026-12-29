import { defineApp } from "convex/server";
import { v } from "convex/values";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config";

const app = defineApp({
  // The built site is served from the root of the deployment's .convex.site
  // address. Any HTTP actions added later live under /api.
  httpPrefix: "/api",
  env: {
    // Optional: Firecrawl answers without a key on its keyless tier.
    FIRECRAWL_API_KEY: v.optional(v.string()),
    // Optional so the app still deploys before a key exists. Without it a
    // test stops after the page is read, with a clear message.
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    // Optional: where failed ingests are reported.
    SENTRY_DSN: v.optional(v.string()),
  },
});
app.use(rateLimiter);
app.use(staticHosting, { httpPrefix: "/" });

export default app;
