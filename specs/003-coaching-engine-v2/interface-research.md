# Interface research: what is needed to start building

**Date**: 2026-11-30 · **Scope**: client phone app, coach web portal, coach screens on the phone · Claude is not a lawyer; legal items are for counsel.

## 1. Where the interface stands today

| Item | State in the repo |
|---|---|
| Screens | 18 screen files and 7 components, about 3,500 lines; the workout screen alone is 930 lines |
| Navigation | One `App.tsx` switching screens with a `useState` string. No router, no deep links, no tabs. `apps/mobile/AGENTS.md` already requires Expo Router with routes in `src/app/` |
| Styling | Hand-written `StyleSheet` with tokens in `src/theme/theme.ts` (dark navy background, teal accent, gold, purple) |
| UI libraries | Five installed and unused (NativeBase, UI Kitten, Paper, Elements, vector-icons) |
| Data shape | Screens read the old `seedPrograms` / `ContentProgram` shape, not the engine's program file v2 |
| Design rules | `.github/instructions/fitness-applied-mobile-design.instructions.md` and three design skills (workout flow, session recap, ad UX). These stay in force |
| Platform | Expo SDK 57, React Native 0.86, React 19.2 |
| Coach side | Nothing exists: no web app, no coach screens, no roles in the UI |

**Conclusion**: the current screens are a prototype of a single-user app on an old data shape. The interface is a rebuild on program file v2, keeping the design rules, the offline database and sync engine, and whichever screen ideas survive.

## 2. Stack recommendations

| # | Decision | Recommendation | Why |
|---|---|---|---|
| U1 | Repo layout | One monorepo: `apps/mobile` (Expo), `apps/coach` (web), `packages/fitness-applied-engine`, new `packages/design-tokens` | Engine, schemas and tokens shared; each app keeps its own components |
| U2 | Coach portal framework | **Next.js** on Vercel, separate from the Expo app | The builder is a dense desktop tool that needs web-only pieces (drag-and-drop, Stripe's embedded components); it matches the website and the Design Lead target stack. Alternative considered: one universal Expo app for web + phone — less code to maintain for a solo builder, but the builder's desktop needs fit it poorly |
| U3 | Phone navigation | Migrate to **Expo Router**; native tabs on iOS | Required by the repo's own rules; gives deep links (invite links, "open today's session") and the system tab bar |
| U4 | Styling and components | Shared Tailwind token file; **NativeWind + React Native Reusables** on the phone, **shadcn/ui** on the web; remove the five unused libraries | Same token names and component vocabulary on both sides without sharing component code |
| U5 | Charts | **Victory Native** (Skia) on the phone; **Recharts** on the web | GPU-drawn charts on the phone; standard dashboard charts on the web |
| U6 | Timers outside the app | **expo-widgets** Live Activities for rest and interval clocks (iOS) | Stable since SDK 56; no native code to write |
| U7 | Drag-and-drop (builder) | **dnd-kit**, plus move-up/move-down buttons on every draggable row | Keyboard-accessible; WCAG 2.2 requires a non-drag alternative |
| U8 | Coach payouts UI | **Stripe Connect embedded components** (onboarding, account management, payouts) | Keeps coaches inside the portal; Stripe maintains the compliance forms |
| U9 | Forms | The engine's zod schemas validate builder and intake forms directly | One definition of "valid" for the compiler and the UI |
| U10 | SDK | Stay on SDK 57 to start; plan the SDK 58 upgrade (native tabs leaves `unstable-` there) | Avoids an upgrade in the middle of the rebuild |

Notes on the evidence
- Expo describes SDK 57 as a small, non-breaking release that moves React Native 0.85 → 0.86 with React unchanged at 19.2. https://expo.dev/changelog/sdk-57
- Native tabs: `expo-router/unstable-native-tabs` in SDK 54–57, `expo-router/native-tabs` from SDK 58; on iOS 26 the system draws the tab bar background. https://docs.expo.dev/router/advanced/native-tabs/
- 2026 round-ups converge on NativeWind for styling with React Native Reusables or gluestack-ui for components; gluestack-ui v5 dropped Next.js support, one more reason not to bet on sharing components with the web. https://motionary.dev/blog/best-react-native-ui-libraries-2026 · https://medium.com/@khalidxv/the-best-react-native-ui-libraries-in-2026-and-how-to-actually-pick-one-4e52a27c9f77
- Universal Expo (one codebase for web and phone) is proven for small teams: a single-developer product merged a 40-screen Expo app and a Next.js app that way. It remains the fallback if maintaining two front ends proves too heavy. https://expo.dev/blog/from-a-brownfield-react-native-and-next-js-stack-to-one-expo-app
- expo-widgets builds widgets and Live Activities as React components; stable from SDK 56; not available in Expo Go (needs a development build). https://expo.dev/blog/ios-widgets-and-live-activities-in-expo · https://docs.expo.dev/versions/v57.0.0/sdk/widgets/
- dnd-kit is the common default for React drag-and-drop in 2026 and supports keyboard use. https://www.pkgpulse.com/guides/dnd-kit-vs-react-beautiful-dnd-vs-pragmatic-drag-drop-2026
- Stripe's embedded components cover account onboarding, account management and payouts as React components. https://docs.stripe.com/connect/supported-embedded-components
- Victory Native draws with Skia and needs Reanimated, Gesture Handler and Skia installed. https://github.com/FormidableLabs/victory-native-xl

**Could not verify this session**: the versioned Expo docs index (`docs.expo.dev/llms.txt`) needed an approval that was not answered. Before installing anything, run `npx expo install` (it resolves SDK-57-compatible versions) and read the SDK 57 pages for Router, Widgets and NativeWind setup.

## 3. What the engine requires the interface to render

**Seven workout runtime modes cover all 34 block formats**

| Runtime mode | Block formats | Screen behaviour |
|---|---|---|
| Set by set | straight sets, pyramid, reverse pyramid, wave, cluster, rest-pause, drop set, myo-reps | One active set in focus; save set → rest timer → next set |
| Grouped rounds | superset, giant set, circuit, complex, contrast | Round counter; items shown as A1/A2…; rest after the round |
| Interval clock | EMOM, alternating EMOM, every-x-minutes, tabata, intervals, death by | Auto-advancing clock; current slot's exercise; log at the end or per round |
| Countdown | AMRAP, density, timed partner work | Countdown; tap to count rounds; enter extra reps at the buzzer |
| Stopwatch | for time, rounds for time, chipper, ladder, time trial, max-effort test | Stopwatch with cap; checklist of work; stop → score |
| Duration / steady | steady state, zone cardio, timed holds, flow | Timer with heart-rate, pace or effort target shown |
| Text only | free text, skill practice | Notes and a "done" action |

**Inputs the logger needs** (from the 15 tracking inputs): load, reps, duration, distance, calories, rounds, RPE, RIR, heart rate, pace, power, height, tempo, side, completed. Each needs a control, a unit label from the client's settings, and "prescribed vs actual" shown separately (existing design rule).

**Prescriptions the app must display** (already resolved to text by the compiler): 12 rep types, 14 load types, 9 intensity targets — e.g. "5 @ 265 lb", "8–12 @ RPE 8", "21-15-9 @ 95 lb", "45 min · Zone 2 (134–146 bpm)", "90% of today's top set". Fields marked `dependsOnLog` are filled in live from what the client just logged; `adaptive` items adjust next session from the log.

**Scores**: time, rounds + reps, reps, load, distance, calories, points, completed.

**Coach builder must author**: phases and weeks; sessions; blocks (role, format, timing, rounds, ladders, partner mode); items (exercise, sets, side, rest, approved substitutes); every rep, load and intensity type; 18 progression models with their own small forms; deloads; targets by pattern, muscle group, muscle, intention, exercise or joint action; live analytics (weekly sets by pattern and muscle, intensity split, session length); compiler warnings and substitution suggestions; whiteboard paste.

## 4. Screen inventory

**Client phone app (about 28 screens)**
- *Getting in*: welcome, sign in / sign up, verify email, reset password, 18+ gate, consent (health data; coach sharing), accept coach invite.
- *Intake*: profile and units, equipment, things to avoid, PAR-Q+ (fixed form), health history, document signing, goals.
- *Today*: home (today's session, next up, coach note), program overview (phases, weeks), session preview.
- *Workout*: the seven runtime modes, exercise detail (video, cues, swap), rest timer, session summary, reflection.
- *Progress*: dashboard, exercise history, maxes, measurements, photos, trophies.
- *Programs (self-guided)*: browse, program detail, purchase, my programs.
- *Account*: settings, units, notifications, documents, data export, delete account, coach relationship (end / consent).

**Coach web portal (about 16 screens)**
- Sign in; onboarding (profile, certification upload, Stripe); dashboard (clients needing attention).
- Clients list; client profile (intake, documents, maxes, logs, photos, measurements); invite client.
- Program library; **program builder**; exercise library and search; custom exercise editor; whiteboard import.
- Assign program (compile preview, warnings, substitutions, price); documents and templates; billing and payouts; directory listing; settings.

**Coach on the phone (about 5 screens, inside the same app)**: client list, client summary, today's sessions across clients, quick program edits, invite.

## 5. Patterns from the market

- The two strength loggers people compare most (Strong and Hevy) share three behaviours: last session's weights and reps are pre-filled, a rest timer starts by itself when a set is marked done, and logging stays on one screen. Reviews single out logging speed between sets as what matters most. https://repreturn.com/strong-app-vs-hevy/ · https://www.hevyapp.com/how-to-track-workouts/
- Both use a **table of sets** per exercise. This repo's design rule says **one active set in focus**, with no competing full-workout table during capture. That is a deliberate difference, not a settled one: prototype both with the same realistic session and keep the faster.
- Whatever the layout: save every set immediately (nothing lost if the app closes), persist the timer's end time rather than counting in memory, and show the previous performance next to the prescription.

*Not done*: I did not pull reference screenshots from Mobbin because tool approvals were going unanswered at the time; that is the first step of the design phase.

## 6. Accessibility and platform rules

- Target **WCAG 2.2 AA**. Its target-size rule is 24 × 24 CSS px minimum (44 × 44 is the stricter AAA level); the repo already requires 44 pt on iOS and 48 dp on Android, which exceeds it. https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- WCAG 2.2 also requires that anything done by dragging can be done with a single tap or click (2.5.7) — hence move buttons in the builder. https://www.deque.com/blog/what-wcag-2-2-means-for-native-mobile-accessibility/
- Carry over the repo's rules: screen-reader labels and roles, text scaling, contrast, reduced motion, errors announced and never shown by colour alone; every surface designed for empty, loading, error, retry, disabled and completed states.
- iOS 26 "Liquid Glass": use the system tab bar and toolbars (they pick it up automatically) and keep custom glass effects for a later polish pass; `GlassView` falls back to a normal view below iOS 26. https://docs.expo.dev/versions/v57.0.0/sdk/glass-effect/

## 7. Signing documents in the app

US e-signature law (ESIGN and UETA) rests on four things the signing screens must capture: intent to sign, consent to do business electronically, a record tying the signature to the signer and document, and retention with accurate reproduction for both parties. For consumers, consent to electronic records needs its own disclosure, affirmative agreement, and a way to withdraw.

Build: a separate "use electronic records" consent step before the first document; a deliberate signing action (typed name plus an explicit button, not a pre-ticked box); store signer id, timestamp, document version and hash, and the consent record; give the client a copy they can open and download; coaches see status, not an editable document. Counsel to review.

Sources: https://docusign.com/learn/esign-act-ueta · https://www.dlapiper.com/en-au/insights/publications/2019/04/so-you-want-to-go-digital

## 8. Decisions needed before design starts

1. **Brand**: the app's current tokens (near-black navy, teal accent) differ from the website (cream page, dark "Iron Ledger" bands, one orange-red button colour, gold logo, Auto/Light/Dark). Unify on the website's brand, keep the app's, or define a third?
2. **Coach portal stack**: Next.js (recommended) or one universal Expo app.
3. **Logger layout**: one-active-set focus (current rule), a set table like Strong/Hevy, or prototype both.
4. **Light and dark**: both from day one, or dark-first for the gym with light later.
5. **Names**: app name stays "Fitness Applied"? The Expo project slug is still `chris-castorino`.

## 9. Build order once those are answered

1. `packages/design-tokens` and the two component kits (phone, web) from the chosen brand.
2. Expo Router skeleton with auth, consent and tabs; data layer reading program file v2.
3. Workout runtime — set-by-set mode first, then the other six — against the seven scenario programs.
4. Coach portal shell, client list, then the program builder (largest single piece).
5. Intake, PAR-Q+ and signing; assignment flow; then billing screens.
6. Progress dashboards; self-guided store; Live Activities; watch export.

Engine prerequisites that the interface depends on: close the 49 movement-coverage items (the builder's exercise picker and swap suggestions read from the catalog), and Phase B's Supabase tables (roles, relationships, assignments, documents).
