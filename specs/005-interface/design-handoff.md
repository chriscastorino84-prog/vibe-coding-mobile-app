# Interface design handoff

**Status**: Design complete for the launch scope, ready for the software build. Owner sign-off on the open decisions below is the last step.
**Designs**: canvas "Fitness Applied App Redesign", https://claude.ai/artifact/QjKMb55NTdk8hD5afXSjic — pages *Coach portal*, *Client app*, *Coach on the phone*, *Early directions* (history only).
**Date**: 2026-11-30. **Look**: Game Day. **Lead mode**: dark.

Every screen below is drawn. The name in the "Board" column is the artboard to build from.

## 1. What is being built

| App | Who | Where | Stack (recommended in interface-research.md) |
|---|---|---|---|
| Coach portal | Coaches | Web, desktop first, works at phone width | `apps/coach`, Next.js |
| Client app | Clients and self-guided users | iOS and Android | `apps/mobile`, Expo Router |
| Coach on the phone | Coaches | Same mobile app, coach role | `apps/mobile` |

Shared: `packages/fitness-applied-engine` (program file, compiler, Excel export) and `packages/design-tokens` (themes).

## 2. The design layer (themes)

Owner requirement: the design layer must be swappable, so coaches can use their own brand later.

- Screens never name a colour, font or corner. They use the token names in `packages/design-tokens/themes.json`.
- A theme is one block of values for those tokens, including the brand name. Three are defined: `gameday` (launch default), `fitness-applied`, `light`.
- `action` is the fill of the one main button on a screen and of selected toggles. `accent` is for highlights and for anything that needs the user. In Game Day they are the same yellow.
- **Contrast gate** (a theme cannot be saved unless all pass, WCAG 2.2 AA): `fg` on `bg` and on `panel` at 4.5:1 or more; `muted` on `bg` and on `panel` at 4.5:1; `actionInk` on `action` at 4.5:1; `accent` on `bg` at 4.5:1; `line3` on `bg` at 3:1 (input and control borders).
- **Known fix for the build:** the boards draw input borders in `line2`, which is only 1.7:1 on the Game Day background. Build input and control borders with `line3` (3.7:1 in Game Day) so they pass. `line` and `line2` stay for dividers, which carry no meaning on their own.
- Type scale (Game Day): display face weight 800, sizes 96 / 80 / 56 / 44 / 32 / 24; body 16 with 14 for captions and 18 for lead text. Numbers in tiles use the display face.
- Shape: 2px rules, corners from `radius`. Touch targets at least 48px high on phone and web.
- Launch: every coach uses `gameday`. The Brand screen (board `Brand`) is drawn for the later paid tier.

## 3. Coach portal screens

Menu on every screen: Programs, Clients, Exercises, Forms, Billing, Brand.

| # | Screen | Board | Reads / writes |
|---|---|---|---|
| C1 | Programs list | `Programs` | Program drafts and compiled programs; status Draft (cut sheet, exercises n of m, to confirm) or Confirmed |
| C2 | Build part 1, program cut sheet | test build (`apps/preview`); boards `Step1`–`Step4` are superseded | One form with every setting: name and length; cycles (name, type, weeks, lighter last week, training days); and for each training day its style and structure (number of exercises, sets, reps, intensity, rest, change each week; or WOD format, movements and clock; or activity, time and heart-rate zone; or holds). Writes `ProgramDraft` with open slots |
| C3 | Blank program | test build | `compileProgram` on the cut sheet alone; every line is an open slot (`program/openSlot.ts`). "Download blank Excel file" exports it (`src/export/excel.ts`, blank mode) |
| C4 | Build part 2, exercises | test build; boards `Step5`, `Step5Wod`, `Step5Endurance` are superseded | One workout at a time: each line gets an exercise; the cut-sheet numbers can be changed per line. Progress count; copy exercises from another workout |
| C5 | Build part 3, confirm | test build | The whole program read back before it is final: settings, every workout with its exercises (week 1 of each cycle, from `programRows`), warnings and advisories. Nothing is final until "Confirm the program" |
| C6–C8 | (merged into C2–C5) | | |
| C9 | Final program | `Finish` | `compileProgram` result and file ID (`contentHash`); Excel file to print; send to the client app. The client gets a copy, so later edits do not reach clients until confirmed and sent again |
| C10 | Assign to clients | `Assign` | compile per client; block when PAR-Q+ needs clearance or the client has not joined |
| C11 | Clients list | `Clients` | relationships, last workout, forms, payment status; "needs you" first |
| C12 | Client view | `Client` | this week, weight lifted, best lifts, forms, billing, coach notes |
| C13 | Exercise library | `Library` | `content/engine/exercises.json`; coach-created exercises |
| C14 | Forms | `Documents` | templates, uploads, signatures, PAR-Q+ clearance |
| C15 | Billing | `Billing` | Stripe Connect: payout account, prices, payments |
| C16 | Brand (later tier) | `Brand` | theme block for the coach, with the contrast gate |

Build flow rules (owner-specified order): length, then cycles, then days per cycle, then workout type per day, then workout design. The step bar always shows what is done and what is not set. Work saves as a draft on every change. "Build the program" is available only when every workout is built.

## 4. Client app screens

Tabs: Today, Program, Progress, You.

| # | Screen | Board | Notes |
|---|---|---|---|
| A1 | Welcome | `ClientWelcome` | Invite path or self-guided path |
| A2 | Join a coach | `ClientJoin` | Invite code; consent to coach visibility before joining |
| A3 | About you | `ClientBasics` | Units per user; sex and bodyweight optional |
| A4 | Health check | `ClientParq` | PAR-Q+ shown whole and unchanged, one question per screen |
| A5 | Sign a form | `ClientSign` | ESIGN/UETA: read, consent to electronic records, typed name, timestamp, copy to the signer |
| A6 | Best lifts | `ClientMaxes` | Missing max falls back to effort (engine `missingMax: rpe`) |
| A7 | Today | `ClientToday` | Today's workout and the week strip |
| A8 | Program dashboard | `ClientProgram` | Cycles, weeks, weight lifted so far |
| A9 | Week | `ClientWeek` | Day cards with status |
| A10 | Workout overview | `ClientWorkout` | Blocks, sets, minutes, equipment |
| A11 | Log a set | `ClientLog` | One set at a time (owner decision): target, reps done, weight used, effort |
| A12 | Rest timer | `ClientRest` | Keeps running when the phone is locked |
| A13 | Every-minute and interval clock | `ClientEmom` | Round counter advances on its own |
| A14 | For time and AMRAP | `ClientForTime` | Stopwatch or countdown, round counter, as written or scaled |
| A15 | Endurance | `ClientCardio` | Clock and target; distance and heart rate on finish |
| A16 | Workout done | `ClientDone` | Weight lifted, sets done, session effort, note |
| A17 | Exercise | `ClientExercise` | Video, muscles, how-to, easier and harder swap |
| A18 | Progress | `ClientProgress` | Weight lifted by week, best lifts, workouts done |
| A19 | Browse programs | `ClientBrowse` | Self-guided: free and paid programs |
| A20 | You | `ClientProfile` | Coach, units, look (Auto, Light, Dark), forms, billing, sign out, delete account |

## 5. Coach on the phone

| # | Screen | Board |
|---|---|---|
| P1 | Clients, needs-you first | `CoachPhoneClients` |
| P2 | One client | `CoachPhoneClient` |
| P3 | Workout result: planned against done | `CoachPhoneReview` |
| P4 | Invite a client | `CoachPhoneInvite` |

Program building stays on the web portal.

## 6. The tools layer: from the program to the workout screen

The compiled program already carries what the app needs for each block. The app picks the screen and the fields from it:

| In the compiled block | Screen | Tools shown |
|---|---|---|
| `timer.mode: none` (sets with rest, supersets, circuits and the other set styles) | `ClientLog`, then `ClientRest` | Rest timer from `restSeconds`; fields from the exercise's `tracking` list (reps, weight, effort, time, distance) |
| `timer.mode: emom`, `interval`, `tabata` | `ClientEmom` | Interval clock, round counter, miss-a-round |
| `timer.mode: stopwatch` (for time, chipper, time trial, max test) | `ClientForTime` | Stopwatch with optional cap, round counter, score from `score` |
| `timer.mode: countdown` (AMRAP, density, steady cardio with a set time) | `ClientForTime` or `ClientCardio` | Countdown, rounds and reps or distance |
| `format: free_text`, `flow` with no items | Text card inside the workout | Done button, note |

Every block also gets a notes field. `score` decides the result the client records. A load with `dependsOnLog` is filled in on the day from what the client just lifted.

## 7. States every screen must handle

Drawn: the filled, working state. To build from the same parts: loading (skeleton rows in `panel`), empty (one line saying what goes here and one action), error (what went wrong and how to fix it, never colour alone), offline (logging keeps working and syncs later; the repo's offline database and sync engine stay).

## 8. Acceptance

- WCAG 2.2 AA: contrast as in section 2, visible focus ring, real buttons and links, labels on every input, status never by colour alone.
- Reading level: about 5th grade. Plain labels. No codes or abbreviations a client has not been taught.
- Every number on a client's screen comes from the compiled program for that client.
- A theme change touches no screen code.

## 9. Decisions still open (owner)

1. App name and store listing name.
2. Coach portal stack: Next.js (recommended) or one Expo codebase.
3. Messaging between coach and client: not designed. Notes on a workout are designed (`ClientDone`, `CoachPhoneReview`).
4. Invite codes: how long they last and how many uses (drawn as 7 days, one client).
5. Payments: confirm with counsel that coaching is paid on the web and self-guided programs by in-app purchase.
6. Revenue share percentage and cap (placeholders on `Billing`).
7. Video library vendor (placeholder on `ClientExercise`).
8. Light mode for Game Day: the `light` theme stands in; a tuned Game Day light theme is not drawn.

## 10. Not designed (out of the launch scope)

Coach directory and certification review, white-label beyond the Brand screen, coach-to-client chat, Apple Watch and Wear OS screens, tablet layouts.
