# First Three Seconds

Paste a YouTube Short and get a link to send to a few people. They watch it and
swipe away when they get bored. You see the second, and the spoken word, where
each of them left.

Built for [Build Break](https://buildbreak.sh). The build log is in
[hackathon.md](hackathon.md).

Live: https://cheery-roadrunner-983.convex.site

## How it works

1. The creator pastes a link. A Convex mutation stores the test and schedules
   the ingest.
2. **Firecrawl** reads the YouTube page and returns the title, thumbnail,
   duration and a short-lived link to the audio track (`convex/ingest.ts`).
3. **AssemblyAI** transcribes that audio with a start and end time for every
   word. The action polls until the transcript is done.
4. A viewer opens `/w/<slug>`, plays the YouTube embed, and leaves by swiping
   up, scrolling, pressing the down arrow or tapping Skip. The moment is stored
   once per browser (`convex/sessions.ts`). Watching past fifteen seconds counts
   as staying.
5. The creator screen at `/t/<key>` is a live Convex query. It shows the share
   of viewers gone in the first three seconds, a curve of who is still
   watching, and each word a viewer left on. It redraws as viewers finish.

6. `/sample` shows one chosen test to anyone, so the app can be tried without
   viewers of your own.

Limits: new tests share one budget for the whole deployment, new viewers are
capped per test, and a test stops at 500 viewers (`convex/limits.ts`).

The video itself is never downloaded or stored. Viewers are not asked who they
are; a random id in their browser keeps one person from counting twice.

## Run it locally

```bash
npm install
npx convex dev
```

In a second terminal:

```bash
npm run dev
```

`npx convex dev` runs a Convex backend on your machine. No account is needed.

Transcription needs an AssemblyAI key on the deployment:

```bash
npx convex env set ASSEMBLYAI_API_KEY <your key>
```

`npm test` runs the checks on the drop-off arithmetic.

To fill the sample page, pick a finished test by the slug in its viewer link:

```bash
npx convex run sample:mark '{"slug":"<slug>"}'
```

`sample:seed` with the same argument adds twenty made-up viewers, flagged as
such and counted as "made up" on the page. `sample:unseed` removes them.

## Putting it online

The built screens are served by the same Convex deployment as the backend,
through the static hosting component. Once the project is linked to a Convex
account:

```bash
npm run deploy
```

It builds the screens, deploys the functions and uploads the build. The app is
then at the deployment's `.convex.site` address. Set the keys on that deployment
first (`npx convex env set ... --prod`). Without an AssemblyAI key a test still
runs, but shows exit times only, with no words.

Error reporting is off until it is given a Sentry DSN: `VITE_SENTRY_DSN` at
build time for the browser, `npx convex env set SENTRY_DSN <dsn>` for failed
ingests. The live deployment has both set. The creator link's secret key is
removed from everything sent.

Sentry works out a city and country from the sender's address on its own side.
The live project stores neither: "Prevent Storing of IP Addresses" is on, and an
advanced data scrubbing rule removes `user.geo.**`.

`FIRECRAWL_API_KEY` is optional. Without it Firecrawl answers on its keyless
tier, which has a lower rate limit. See `.env.example` for the full list.

## Layout

| Path | What is in it |
| --- | --- |
| `convex/schema.ts` | Tables: tests, transcripts, sessions |
| `convex/tests.ts` | Create a test, creator and viewer queries |
| `convex/ingest.ts` | Firecrawl and AssemblyAI calls |
| `convex/sessions.ts` | Where each viewer left |
| `convex/limits.ts` | Rate limits |
| `convex/sample.ts` | Choosing and seeding the sample test |
| `convex/report.ts` | Failed ingests to Sentry |
| `shared/` | Link parsing, timing rules and the drop-off arithmetic |
| `src/components/` | The curve and the report both result pages share |
| `src/pages/` | Start, creator, viewer and sample screens |
