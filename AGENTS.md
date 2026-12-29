<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

## Project rules

- This is a Build Break entry. Every line of app code must be written in this
  repository on or after 2026-12-14. Do not copy code from older projects.
- The repository is public. Keep keys, tokens, personal names, email addresses
  and private host names out of every file, including `hackathon.md`.
- API keys live on the Convex deployment (`npx convex env set`), never in a
  file here.
- Committing is fine when asked. Pushing, deploying and submitting each need
  the owner's go-ahead.
- Keep `hackathon.md` current with `.claude/skills/buildbreak/SKILL.md`.
- Scratch files go under `.work-tmp/` (ignored by Git).
- Screen text is English and short: one or two words on a button, no
  explanatory paragraphs.
