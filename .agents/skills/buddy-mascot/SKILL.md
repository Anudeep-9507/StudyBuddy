---
name: buddy-mascot
description: Use when building or changing anything in StudyBuddy that a student sees or does, or Buddy himself, so the mascot reacts with a fitting emotion, action, message, sound and animation.
---

# Buddy, the StudyBuddy mascot

Buddy is a living book who studies next to the student. With every feature or change, decide what he makes of it, then
wire that in as part of the same work. Reuse what he can already do; add a new move only when nothing he has fits.

If the StudyBuddy folder has its own copy of this file (`.agents/skills/buddy-mascot/SKILL.md`), that copy wins. The code
wins over both: names here can be out of date, so check them in the files listed below.

## Steps

1. **Name the situation.** What just happened, how does the student feel, and is a focus timer running?
2. **Choose the size** of his reaction (next section). "Nothing" is a valid answer.
3. **Look for what exists** in the situations table, then in the code.
4. **Pick where to wire it**: a cue, an event, a scene in a pop-up, or a still Buddy.
5. **Write the lines**, including what he says while strict.
6. **Add a new act only if step 3 found nothing** that tells the same story.
7. **Check it** with the list at the end, and update the docs.

Keep the reactions he has. Add beside them; don't remove, replace or reword one unless Anudeep asks.

## Size of a reaction

| Size | For | What he does |
| --- | --- | --- |
| Nothing | Navigation, filters, sorting, settings, anything done many times a minute, deleting | Carries on. The toast is enough |
| Small | A tick, a save, a start, an error | A short mood or one act, a line some of the time (`talk` 0.3 to 0.7) |
| Medium | Real progress: a topic mastered, a revision round, a slot finished | `celebrate`, hops over to it, always a line, a second beat |
| Big | Once a day or rarer: a day gained, a goal reached | A pop-up scene with a held act, sound and confetti |

One reaction per event. When two things happen at once, the bigger one speaks. A big moment shows once, ever, for that event.

## Situations

"Wired" means it works today. The rest are ideas for when that feature is touched.

| Situation | Emotion | Act | How he puts it | State |
| --- | --- | --- | --- | --- |
| Something ticked, saved or added | happy, `cheer` | `spin`, `hop`, `flap` | "One down!" | Wired: `tick`, `success` |
| Something failed | `sad`, then `cheer` | none | "Try once more. You've got this." | Wired: `error` |
| A form or dialog opens, typing | `curious` | `read` | "I'll read along." | Wired: `dialog`, `typing` |
| Topic started | `cheer` | none | "New topic! Let's learn it." | Wired: `topic-started` |
| Topic mastered, revision done | `celebrate` | `spin` after a topic | "Mastered! That's real progress." | Wired: `topic-done`, `revision-done` |
| Analysis page opened | `happy`; `celebrate` when it beats the time before; `curious` when empty | `read`; then `dance` or `nod` | "Every bar is time you put in." | Wired: `report`, `report-good`, `report-empty`, his note in `buddyNote` (`analysis.ts`) |
| Focus starts | `focused`, strict | specs, pointer | "Let's do this. I'll keep quiet." | Wired: `session-start` |
| Tab left while focusing | `angry` at the distraction | faster taps | "Eyes back on the page, please." | Wired: `distracted` |
| On another page while focusing | strict | none | "Quick look, then back to Today." | Wired: `away-lines.ts` |
| On another site, in the floating timer | strict in focus, `happy` on a break | `nod`, `stretch`, `dance` | "I'll keep the time right here." | Wired: `FLOAT_BEATS` in `components/floating-timer/float-lines.ts` |
| Break | `happy` | none | "Look away from the screen for a bit." | Wired: `break` |
| Slot finished | `celebrate` | none | "Session done. 50 min logged." | Wired: `session-done` |
| 30 minutes in, day gained | wonder, then joy | `torch`, `climb`, `dance` | "Day one! Look, it's lit!" | Wired: `GainedStage`, `CloserStage` |
| Freeze used | fear, then relief | `worry`, `startle`, `giggle` | "Phew! It's still burning!" | Wired: `StreakMoment` |
| Day granted, close to the daily goal | worry, then warmth | `worry`, `umbrella`, `nod` | "Your hard work won't wash away!" | Wired: `StreakMoment` |
| Streak goal picked, reached | determined, proud | `plant`, `hoist` | "You said a week. You did it!" | Wired: `StreakMoment` |
| Daily goal reached | proud | `snap`, `dance` | "This one's for the album!" | Wired: `DaySnapshot` |
| Went well past the goal | awe, then care | `snap`, `cape` | "Now rest. You earned it." | Wired: `DaySnapshot` |
| Goal missed | calm, helpful | `jot` | "Let me check my notes…" | Wired: `DaySnapshot` |
| Poked, dragged, left alone | playful, sleepy | `POKES`, `carried` | "Not the spine! Hehe!" | Wired: `pokes.ts`, `BuddyRoamer` |
| Suggesting to share, invite or bookmark | playful, warm | `wave`, `gift`, `look`, `nod` | "I'm a book, so… would you bookmark me?" | Wired: `components/share` (bubble, corner card and window take turns; rules in `lib/share/reminders.ts`) |
| Shared, bookmarked, or "Not now" | love, happy | `dance`, `spin`, `nod` | "Two readers are better than one." | Wired: `shared`, `kept`, `reminder-no` |
| Deleting the account | heartbroken | `startle`, `wail`, `plead`, `farewell` | "One more page? Please?" | Wired: `Goodbye` |
| A whole chapter or subject done | proud | `celebrate`, then `dance` | "That's the whole chapter!" | Idea |
| Something is due or late | `curious`, helpful | `look`, `think` | "Psst. Vectors is due today." | Idea |
| Exam is close | steady, warm | `nod` | "3 days to go. One page at a time." | Idea |
| Good test result | proud | `celebrate` | "All that work, right there!" | Idea |
| Test went badly | kind | `sad`, then `cheer` | "One test. Let's see what to revise." | Idea |
| A study mate joins or cheers | warm | `wave`, `love` | "Look who's here!" | Idea: `RoomCues`, `RoomNews` |
| Empty page | inviting | `wave`, `look` | "A fresh page! I'll hold it open." | Wired: `empty-page`, sent once per visit by `useEmptyPage` |
| Long wait or offline | patient | `tinker`, `think` | "Still trying. Your work is safe here." | Idea, only if the work is safe |

For anything not listed, start from the feeling:

| The student feels | Mood | Acts that suit |
| --- | --- | --- |
| Glad about a small win | `happy`, `cheer` | `hop`, `flap`, `spin`, `nod` |
| Proud of something big | `celebrate` | `hoist`, `cape`, `plant`, `dance`, `gift` |
| Unsure or new here | `curious` | `wave`, `look`, `think`, `point` |
| Let down | `sad` first, then `cheer` | `sniffle`, `worry`, then `nod` or `gift` |
| Tired | `sleepy`, `love` | `stretch`, `nod` |
| Playful | `happy`, `love` | `giggle`, `juggle`, `peekaboo`, `boop` |

Every sad or grumpy moment ends with a way back. Grumpiness is aimed at the distraction, never at the student.

## Where things live

All in `src/`:

| What | File |
| --- | --- |
| Moods, acts, faces, timings (`FACE`, `ACTS`, `STRICT_ACTIONS`) | `components/buddy/Buddy.tsx` |
| Hands and what they hold (`HandPose`, `POSES`) | `components/buddy/BuddyHands.tsx` |
| Movement and keyframes | `styles/buddy.css` |
| Cues from the page (`BuddyStimulus`, `emitBuddy`) | `components/buddy/buddyBus.ts` |
| His answer to each cue, and stern lines (`CUES`, `STRICT_CUE_LINES`, `STRICT_LINES`) | `components/buddy/reactions.ts` |
| Timer events, idle lines, fidgets (`EVENTS`, `LINES`, `FIDGETS`) | `components/buddy/BuddyCompanion.tsx` |
| Pokes, inspecting, copter, other pages during focus | `pokes.ts`, `inspect-thoughts.ts`, `copter-lines.ts`, `away-lines.ts` in `components/buddy` |
| How he roams, walks, talks and gets carried | `components/buddy/BuddyRoamer.tsx`, `components/shell/RoamingBuddy.tsx` |
| Pop-up scenes | `components/streak/`: `useScript.ts`, `MomentFrame.tsx`, `StreakMoments.tsx` (when they open) |
| Sounds and his babble | `lib/buddy-sounds.ts` |
| Welcome, tour, landing page | `app/welcome/lines.ts`, `lib/tour/stops.ts`, `components/landing/guide-bus.ts` |

The rules for his look and voice are in `docs/DESIGN.md` ("Buddy, the study companion"), and his behaviour is in `handoff.md`.

## Wiring it in

**A cue**, for something the student did on a page. This is the usual choice. Example, the last topic of a chapter:

```ts
// buddyBus.ts: add "chapter-done" to BuddyStimulus
// reactions.ts, in CUES (TypeScript asks for it):
"chapter-done": {
  mood: "celebrate", ms: 3000, talk: 1, go: true,
  lines: ["All of it, mastered!", "That\u2019s a big one off the list."],
  then: { mood: "happy", acts: ["dance"], ms: 0, talk: 0, lines: [] },
},
// reactions.ts, in STRICT_CUE_LINES, or he reacts without a word during focus:
"chapter-done": ["All mastered. On to the next."],
// The screen, after the save worked, in place of the smaller cue:
emitBuddy(wholeChapter ? "chapter-done" : "topic-done", { target: row });
```

- Every toast already sends `success`, `error` or `info`. Don't add a cue that says the same. Send a special cue
  **after** the toast, because the last one wins.
- `target` is where he hops to. Take the row before the save, since focus may have moved.
- `say` replaces his lines, is always spoken and is **not** made stern during focus. Use it for real numbers and names.

**An event**, for the timer on Today: `emit(type, say)` in `TodayStudio.tsx`, with its mood and lines in `EVENTS`. Events
have moods only, no acts. `welcome`, `goal-done`, `missed-day`, `behind`, `revision-due` and `streak` have lines there, but
nothing sends them (25 Dec 2026). Check that a pop-up doesn't cover the moment already before you use one.

**A scene**, for a big moment: a list of beats for `useScript`, each with a time, mood, act, line, voice and sound, inside
`MomentFrame`. Let `StreakMoments` decide when it opens, so it never lands on a form, the tour, typing or a ringing alarm.
Words and buttons are there from the first moment. Add a preview address that saves nothing, like `?snapshot=done`.

**A still Buddy**, for empty and error pages: `<Buddy mood="curious" size={96} />`.

## What he says

- Under about 12 words, sentence case, plain English, no emoji. Curly quotes as `\u2019`, `\u2026`.
- Warm, a bit bookish, funny about being a book: pages, spine, chapters, bookmarks.
- Say what they did, not how great they are: "Another topic down!" beats "You're amazing!".
- Only true things and real numbers from the app. No made-up percentages, statistics or people.
- Never guilt, scolding, comparing or "don't break your streak". The one plea is on the Delete account screen.
- After a lot of work he says to rest, never to do more.
- Names of parts change with the student's aim ("topic", "lesson", "task"). Use `useAimWords()`, or leave the word out.
- Two to four lines per situation, so he doesn't repeat himself. A line that fits only one hour or number needs a check for it.
- He is never the only one to say something that matters. He can be muted or hidden, so the page or toast says it too.

## While focus runs

He wears his glasses, holds the pointer and stays by the timer buttons. Lines are short and stern but kind, and he speaks only
when something happens. No games, and no sounds from him except when a day is gained. Only `adjust`, `look`, `nod` and `read` play as fidgets. Of the big moments,
only a day gained may show over a running timer.

## Adding a new act

Only when no existing act tells this story. Change what he holds, not who he is: his body, face, colours, feet, white mittens,
glasses and pointer stay as they are.

1. **`Buddy.tsx`**: add the name to `BuddyAction` and an entry to `ACTS` with its length, hands and face. One-shot acts last
   about 1 to 3 seconds. A held act, for scenes only, uses `ms: 600000`.
2. **`BuddyHands.tsx`**: reuse a pose if you can. Otherwise add it to `HandPose` and `POSES`. The drawing is 120 by 120: eyes at
   (54, 68) and (80, 65), mouth at (67, 83), feet at y 110.
3. **`Buddy.tsx`**: draw anything he doesn't hold where `cape` or `sneeze` is drawn, inside `bd-float` so it moves with him.
4. **`buddy.css`**: move `.bd-anim.bd-act-<name> .bd-float`, with the same length as in `ACTS`, `transform-box: view-box` and
   `transform-origin: 64px 110px`. Prefix keyframes with `bd-` and check the name is free. A `lateMouth` stays invisible until you
   animate `.bd-mouth` and `.bd-mouth-late`.
5. **Give it life**: a crouch before, a squash after, one clear idea. It must read at 44 pixels and not look like another act.
6. **Sound**, if it needs one: a short one in `buddy-sounds.ts`, so it follows the mute and volume. No audio files.
7. If something else has to happen at one moment of the act, export that time from `Buddy.tsx`, as `SNAP_MS` does.
8. **Use it**: in a cue, a scene, `FIDGETS` for any time, or `POKES` for pokes. A poke's act also needs its sound in `POKED`.
9. Add it to the tables in `docs/DESIGN.md`.

## Easy to get wrong

- **Acts only play in the moods `idle` and `happy`.** With `celebrate` or `cheer` the act is ignored. Use two beats.
- **Never put a held act in `acts` of a cue or in `POKES`.** He would be stuck in it for ten minutes. Held: `worry`, `highfive`,
  `shake`, `point`, `plant`, `hoist`, `snap`, `jot`, `cape`, `umbrella`, `wail`, `plead`, `farewell`, `carried`.
- **Acts don't play with reduced motion.** Only the mood shows, and a cue's `acts` show as `happy`, so give a sad or worried cue a
  mood instead. A scene opens on its last beat, so that beat and its line must make sense alone.
- **The same act twice in a row doesn't restart.** Put another beat between them.
- **No `Math.random()` or `Date.now()` while rendering.** Pick lines in an effect or handler, or by date as `dayLine` does.
- **He must not cover a button** or the text being read, above all on phones. He stays small while roaming and walks more than he flies.
- **Settings matter**: hidden, muted, no roaming, no reactions, quiet. Nothing may depend on him being there.

## Check before finishing

- Run `npm run typecheck`, `npm run lint` and `npx vitest run src/components/buddy src/lib/buddy-sounds.test.ts`.
- Do the real thing in the browser and watch him: light and dark, desktop and 390 pixels wide, during focus, with reduced motion,
  muted and hidden.
- Ask: would this still be nice the twentieth time? If not, lower `talk`, add lines or make it rarer.
- Update `docs/DESIGN.md` for a new act or reaction, and `handoff.md` if his behaviour changed.
- Tell Anudeep in a line or two how Buddy reacts now, what is new, and how to see it.
