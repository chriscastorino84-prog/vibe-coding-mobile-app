# Tasks: coaching platform and programming engine v2

## Phase A — Engine core (this branch)
- [x] A1 Controlled vocabularies (7 functional patterns + vectors, muscles, joint actions, equipment, formats, reps, loads, intensity, progression, deloads, phases, roles, scheduling, targeting, scores, timers)
- [x] A2 Exercise ontology schema and rule-based classifier with confidence and review flags
- [x] A3 Catalog build over all 876 catalog exercises + 180 WOD movements; nothing dropped; equipment-conflict splits; any-one-of equipment
- [x] A4 Column vector layer (every column encoded, embedded or excluded) with versioned manifest and explainable similarity
- [x] A5 Embedding providers (local deterministic; HTTP for build-time and the search endpoint)
- [x] A6 Tools: 1RM formulas, RTS RPE chart, HRmax formulas, Karvonen zones, units, rounding
- [x] A7 Program file v2 schema with validation rules per format, rep type, load type and intensity
- [x] A8 All 18 coach-selected progression models; deloads (periodic, end-of-phase, deload phases, full rest)
- [x] A9 Compiler: resolution, substitution, analytics, targets, dates, workload vector, content hash
- [x] A10 Whiteboard (WOD text) → block import
- [x] A11 Scenario programs A–I and a coverage test over every programming vocabulary
- [x] A12 Fixed shared WOD parser: inline loads ("Thrusters (95/65 lb)", "Thrusters, 95/65 lb") were tied to the next movement
- [ ] A13 Owner review of `content/engine/catalog-review.md` (lowest-confidence classifications and the WOD-link mismatches)
- [ ] A14 Owner sign-off on `scenario-matrix.md`; add any missing scenario as vocabulary + fixture
- [ ] A15 Choose the embedding provider; rebuild with `--embeddings http`
- [ ] A16 Port the engine to the Fitness-Applied repo for the website (owner)
- [x] A17 Movement coverage reference + audit (`src/ontology/coverage.ts`, `movement-coverage.md`): 302/302, one written exemption
- [x] A18 Added the 14 missing joint actions to the vocabulary (split combined rotations); 5 muscles added
- [x] A19 Classifier fixes: hip flexors, suspension equipment, strength intention for loadable isolation, eccentric emphasis, anti-movement core work, banded barbell lifts
- [x] A20 Authored 60 owned exercises for uncovered movements (`src/ontology/authored.ts`)
- [ ] A20a Owner review of the 60 authored exercises (names, instructions, classification)
- [x] A21 Easier/harder exercise graph: first pass (867 linked, 4 standalone with reasons, 38 hand-written entries)
- [ ] A21a Owner review of `content/engine/progression-review.md`; mark confirmed links `reviewed`
- [x] A22 Coverage audit is a failing test (`test/coverage-gate.test.ts`)
- [x] A23 Advisories (ACSM 2026 ranges, fractional-set method version), days per week per muscle group, biggest day per muscle group (per-day ceiling is a coach setting; no published threshold)
- [ ] A23a Read the full ACSM 2026 position stand and confirm the ranges and the "major muscle group" list (numbers so far are from ACSM's own summary)
- [x] A24 Power and muscular-endurance scenario programs (H, I)
- [ ] A25 Export adapters: Apple WorkoutKit, Android Health Connect training plans
- [x] A26 Excel export of a compiled program (`src/export/`): self-explaining workbook, plain-language labels, tests over every scenario
- [x] A28 Blank programs (`src/program/openSlot.ts`): open slots compile, are flagged, and export to a blank workbook with a "Still to choose" sheet; tests over every scenario
- [ ] A27 Tools layer as its own step: per block, the timers, counters and logging fields the app shows (the compiler already sets timer, score and tracking fields)

## Phase B — Platform data (Supabase)
- [ ] B1 Roles: user, client, coach, team coach, admin (one person can be coach and client)
- [ ] B2 Coach–client relationships, invite links/codes, accept/decline, end relationship
- [ ] B3 Consent records (coach sees everything; versioned; shown before accepting)
- [ ] B4 Document templates, coach uploads, e-signatures (signer, timestamp, document hash), client copies
- [ ] B5 PAR-Q+ flow: complete form; clearance-required answers block assignment until the coach records clearance
- [ ] B6 Program drafts, compiled programs (content hash), assignments, per-client copies
- [ ] B7 Coach RLS: a coach reads only their clients' records; audit log
- [ ] B8 Directory listings with certification upload and review
- [ ] B9 pgvector tables for exercise and program vectors

## Phase C — Coach web portal
- [ ] C1 Program builder on the engine (blocks, formats, progression pickers, live analytics and warnings)
- [ ] C2 Whiteboard paste box; exercise search (vector + text); substitution review
- [ ] C3 Client list, intake view, documents status, assignment and pricing

## Phase D — Client app
- [ ] D1 Intake, PAR-Q+ and document signing
- [ ] D2 Assigned-program runtime on program file v2 (timers per block, set logging, adaptive progression from logs)
- [ ] D3 Self-guided programs: browse, buy, compile from own intake

## Phase E — Billing
- [ ] E1 Decide the iOS purchase path for coaching with counsel (Apple 3.1.3(d) covers real-time 1:1 only)
- [ ] E2 Stripe Connect onboarding and payouts; platform share as a setting
- [ ] E3 In-app purchase for self-guided programs

## Phase F — Search endpoint
- [ ] F1 Edge function: embed query with the build provider, search pgvector, return ranked exercises/programs

## Phase G — Legal and launch
- [ ] G1 Counsel review of every template; PAR-Q+ digital-use permission
- [ ] G2 Terms with arbitration, privacy policy (consumer health data), coach platform agreement
- [ ] G3 Licensed video library contract; media pipeline
- [ ] G4 Store listings, device testing, release
