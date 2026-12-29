# Hackathon log

- **Project:** First Three Seconds
- **Event:** Build Break
- **What it does:** Shows a creator the second, and the spoken word, at which each viewer swiped away from their YouTube Short.
- **Live app:** https://cheery-roadrunner-983.convex.site
- **Repo:** https://github.com/BuildwithLuan/first-three-seconds
- **Frontend:** Convex static hosting, same address
- **Convex deployment:** https://cheery-roadrunner-983.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/static-hosting
- **Partner stack:** convex, firecrawl, assemblyai, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, actions, scheduled functions, realtime queries, components, typed environment variables
- **Auth:** none
- **AI models:** AssemblyAI speech-to-text, account default model
- **Started:** 2026-12-29T09:12:48Z
- **Last updated:** 2026-12-29T14:52:20Z

## Partner evidence

- **Convex:** schema, queries, mutations, actions, scheduler, live queries (`convex/schema.ts`, `convex/tests.ts`, `convex/ingest.ts`, `convex/sessions.ts`)
- **Firecrawl:** reads the YouTube page for title, duration and an audio link (`convex/ingest.ts`)
- **AssemblyAI:** word-level transcript of that audio, polled until done (`convex/ingest.ts`)
- **Sentry:** browser errors through the React SDK with creator keys removed, failed ingests reported from Convex actions. On for the live deployment, where both paths were checked with real events (`src/sentry.ts`, `src/main.tsx`, `convex/report.ts`)

## Log

### 2026-12-29 - 3b88762
Started the app from an empty Vite and Convex project. A creator pastes a Shorts
link, a mutation stores the test and schedules the ingest, and the creator
screen shows status, title and every word grouped by second with a rule at three
seconds. The Firecrawl step ran end to end on a local backend. The AssemblyAI
step is written but has not run yet: no key is set, so a test stops there with a
clear message. Then added the viewer side. A viewer opens a link, plays the
YouTube embed, and swipes up, scrolls, presses the down arrow or taps Skip to
leave; the moment is stored once per browser and capped at fifteen seconds. The
creator screen now shows the viewer link and a live list of where each viewer
left, by time and by word. Checked in a real browser against the video element:
recorded times were within a tenth of a second. Last, the drop-off curve. The
creator screen leads with the share of viewers gone in the first three seconds,
then a step line of who is still watching over fifteen seconds with the
three-second mark on it; pointing at the line, or moving along it with the arrow
keys, names the word being said at that moment. The word table gained a count of
exits and the share still watching for each second, and underlines each word a
viewer left on. All of it comes from one live query and redraws as viewers
finish. The numbers on screen were checked against a separate calculation from
the stored rows. Switching away from the tab mid-watch now counts as leaving.
Then the parts that make it safe to put online. The rate limiter component caps
new tests for the whole deployment, since each one costs a scrape and a
transcript, and caps new viewers per test; a test stops at 500 viewers. A viewer
turned away by a limit still sees their own time and is not counted. A public
sample page shows one chosen test so the app can be looked at without recruiting
anyone; it can be given made-up viewers, which are flagged in the data and
counted as made up on the page. Replay redraws the curve at the speed the video
played. Sentry is wired on both sides: the React SDK in the browser, with the
secret creator key stripped from every event, and a small sender in Convex
actions for failed ingests, which now show the creator a short line and keep the
detail for the logs. Both were checked against a stand-in server on this
machine; no real Sentry project is connected yet. Phone pass: no zoom on focus,
taps at least 44 pixels tall, clear of the notch, no pull-to-refresh under the
swipe. Getting ready to go online: the static hosting component now serves the
built screens from the same Convex deployment as the backend, so one command
ships both and there is no second host. Tried against the local backend: every
screen loads from the served build, links to a creator or viewer page survive a
reload, a test made there took three viewers and the curve moved without a
reload. A test no longer dies when the words cannot be timed. The creator gets a
note and the exit times and curve work without the transcript, since the video
and the swipes do not depend on it. Then the first cloud deploy, to a Convex
project made without an account and claimed into a team later the same day, with
the address and data unchanged. On the
live address a new test read its video and went ready, three browser viewers
were timed and the creator screen moved without a reload. The sample page there
shows a test with twenty made-up viewers, counted as made up on the page. With
an AssemblyAI key set on the deployment the whole path ran for the first time
outside this machine: Firecrawl found the audio, AssemblyAI returned 38 timed
words in English, a viewer who left at 5.7 seconds was told the word they left
on, and the creator's curve named the word under the cursor. Not done: the test
with five to ten real viewers was dropped for this week, so every viewer so far
is a browser driven by a script or a made-up one on the sample page. Convex
features: schema, indexes, query, mutation, action, scheduled functions,
realtime queries, components (`convex/schema.ts`, `convex/tests.ts`,
`convex/ingest.ts`, `convex/sessions.ts`, `convex/limits.ts`,
`convex/sample.ts`, `convex/report.ts`, `convex/convex.config.ts`,
`shared/dropoff.ts`, `src/components/DropoffChart.tsx`,
`src/components/Report.tsx`, `src/pages/Sample.tsx`, `src/pages/Viewer.tsx`,
`src/sentry.ts`).

### 2026-12-29 - e7b0ec0
Connected a real Sentry project. The DSN is set on the Convex deployment for
failed ingests and built into the browser bundle, and the app was redeployed to
static hosting. Checked on the live address: an error thrown on purpose on the
sample page arrived as an issue; the same on a creator page arrived with the
link's key replaced by `/t/[key]`; a test made with a video address that does
not exist failed at the Firecrawl step, and the action's report arrived tagged
`step: firecrawl`. Sentry was keeping a city and country worked out from the
sender's address, so the project now stores neither the address nor that
location, and a fourth event arrived with both empty. No code changed
(`README.md`).
