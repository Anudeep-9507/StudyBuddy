<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## StudyBuddy conventions

- Read `docs/DESIGN.md` before changing UI. Build screens from `@/components/ui` and the `sb-*` classes in `src/styles`;
  do not add Tailwind, a component library or generic dashboard templates.
- The kit in `src/components/ui` mirrors the design system one for one (names, props, markup). Change it only to match
  an updated design system.
- When you build or change something a student sees or does, follow `.agents/skills/buddy-mascot/SKILL.md`, so Buddy reacts
  with a fitting emotion, action, message and animation (Anudeep, 25 Dec 2026).
- `cacheComponents` is on: keep navigation hooks, `Date.now()` and `Math.random()` out of render in client components
  (use effects, event handlers or a Suspense boundary).
- Opened screens are reused for up to 60 seconds (`staleTimes` in `next.config.ts`, `use cache: private` on Syllabus, Revision
  and Calendar). Every Server Action that saves must call `revalidatePath()` or `refresh()`; a screen that saves straight from
  the browser sets `unstable_dynamicStaleTime = 0`. Start independent reads together (`alongside()` in
  `src/lib/study-loop/server/read.ts`), not one after another.
- Supabase clients belong in `src/lib/supabase` (see its README). Never deploy to production without the owner's approval.
- Google login is built but switched off (`GOOGLE_LOGIN` in `src/lib/auth/google.ts`) until Anudeep buys a domain. Don't
  delete it, rebuild it or turn it on before then; the steps to resume are in `handoff.md`, "Google login".
- Agent skills are pinned in `skills-lock.json` and not committed, except Caveman (terse replies,
  `/caveman`), which is committed in `.claude/skills/` and `.agents/skills/`. If the others are missing, run
  `npx skills install` (about 30 s). Design skills (ui-ux-pro-max, web-design-guidelines, impeccable,
  design-taste-frontend, taste-copywriting, MengTo's set) are for reviewing and refining work inside the existing
  design system; `docs/DESIGN.md` and the kit win over their defaults.
