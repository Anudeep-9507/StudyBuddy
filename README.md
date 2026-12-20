# StudyBuddy

A calm, focused study tracker: syllabus coverage, spaced revision, a focus timer, a daily planner, accountability with
friends and live study rooms, with Buddy, a living book, keeping you company.

Built with Next.js 16 (App Router, TypeScript) and Supabase (Postgres, Auth, RLS). Live rooms are sample data until
LiveKit and Supabase Realtime are wired in.

## Getting started

Needs Node 22.13 or later (the tests don't start on older versions). Copy `.env.example` to `.env.local` and fill it in.

```bash
npm install
npm run dev        # http://localhost:3000 (redirects to /today)
```

Checks, also run in CI on every pull request:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Layout

```
src/
  app/
    layout.tsx            Root: Plus Jakarta Sans via next/font, theme script, global styles
    (app)/layout.tsx      AppShell around every app screen
    (app)/today/          Goal, focus timer and today's schedule
    (app)/syllabus|revision|planner|rooms/   The other screens (planner is the Calendar tab; rooms is sample data)
    (app)/settings/       Theme and Buddy preferences
  components/
    ui/                   The design-system kit, ported to typed React (import from "@/components/ui")
    buddy/                Buddy and BuddyCompanion
    shell/                AppShell, TopBar, MainNav and TabBar, Screen, ZoneHead, Buddy placements
  lib/
    navigation.ts         The five destinations
    preferences/          Theme and Buddy preferences (localStorage)
    supabase/             The Supabase clients and database types (see its README)
    study-loop/           Timer, revision and calendar logic, with loaders and Server Actions in server/
  styles/
    tokens.css            Design tokens as CSS variables, light and dark (generated from the design system)
    kit.css, desk.css, buddy.css   Component, layout and mascot styles, ported verbatim from the design system
    app.css               The few shell additions the kit doesn't cover
docs/
  DESIGN.md               The design spec: read it before building UI
  design-system/          tokens.json and the original component type definitions
```

## Design rules that matter most

- Use the kit in `src/components/ui`; don't hand-build a control or add a UI library or dashboard template.
- Every colour is a CSS variable from `tokens.css`, switched by `data-theme` on `<html>`. No hex values in components.
- Five destinations (Today, Syllabus, Revision, Calendar, Rooms): top tabs from 1100px, a bottom tab bar below.
- Breakpoints: desktop 1100px and up, tablet 720 to 1099px, mobile under 720px.
- One primary button per screen or zone, beads instead of charts, and everything still under reduced motion.
