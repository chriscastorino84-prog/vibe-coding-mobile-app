# Feature Specification: Coaching platform and programming engine v2

**Feature Branch**: `003-coaching-engine-v2`
**Created**: 2026-11-30
**Status**: Draft — decisions captured from the owner Q&A on 2026-11-30
**Supersedes**: the "consumer-only, no coaching" scope in `specs/002-mobile-wellness-platform/spec.md`

## Overview

Fitness Applied becomes a coaching and client platform that also works as a
fully independent training app. Coaches (the Fitness Applied team and outside
trainers) build programs with the programming engine, assign them to clients
and bill them. People without a coach use the same app on their own with free
and purchased programs.

The programming engine is the core of the product. It categorizes and codifies
every exercise, applies every programming tool (load, effort, heart rate,
units, rounding, progression), and compiles a single, validated program file
that the app, the website and the printed editions can all read. The owner's
bar: **every programming scenario is covered before this ships.**

## Owner decisions (2026-11-30)

| Area | Decision |
|---|---|
| Coaches | Both: the Fitness Applied team and outside trainers |
| Self-guided users | Yes — both paths: self-guided (free + purchased programs) and coached |
| Coach launch features | Build and assign programs with the engine; bill clients |
| Where coaches work | Web dashboard for programming and client management, plus the phone app; clients use the phone app |
| Matching | Invite links/codes at launch, plus a directory |
| Vetting | Anyone may coach clients they invite; a recognized certification is required only to be listed in the directory |
| Outside-coach pricing | Free for coaches; the platform takes a revenue share of what clients pay them. The percentage is a setting, decided before launch |
| Branding | Single Fitness Applied brand at launch; full coach white-label is a later premium tier |
| JRNL app | Unrelated; no integration planned |
| Movement taxonomy | The 7 functional patterns (squat, hinge, lunge, push, pull, rotate, carry/gait), with push/pull also tagged horizontal or vertical — **and** programming by muscle group and by other intentions |
| Goals | Every programming scenario covered before launch (see `scenario-matrix.md`) |
| Progression | The coach chooses the progression model and metrics when building; the engine applies them. Authored self-guided programs carry the author's choices |
| Intake and legal | Platform supplies standard, attorney-reviewed documents (PAR-Q+, health history questionnaire, liability release, informed consent, goal setting and others); coaches may also upload their own; clients e-sign in the app and signed copies are stored |
| Coach visibility | Everything the client records, including photos and body metrics — disclosed and agreed to by the client when they accept a coach |
| WOD dataset | Used only to build and test the parser. Not shipped. Coaches can author WOD-style workouts (and identical ones) because the format is fully supported |
| Vectors | Both layers: a consistent encoding of every column, and meaning-based text embeddings. Computed at build time; free-text search goes through a small server endpoint |
| Units | Per user: lb or kg, mi or km. The coach writes in their units, the client sees theirs |
| Exercise media | A licensed exercise video library until the Fitness Applied shoot replaces it; coaches may attach their own demo videos; open (public-domain) images available as an option |
| Launch region | United States only (US English, US legal documents, US normative data) |
| Engine location | Built in this repository (`packages/fitness-applied-engine`); the owner ports it to the Fitness-Applied repo for the website afterwards |

## User stories

### US1 — Coach builds a program with the engine (P1)
A coach picks a client (or "no client" for a reusable template), chooses the
program's intention(s), structure and progression, and builds sessions from
blocks. The engine resolves every prescription for the client, flags problems
and produces the program file.

**Acceptance**
1. Every format, load type, rep type, progression model, targeting mode and
   scheduling mode in `scenario-matrix.md` can be authored and compiles.
2. A percentage-based prescription for a client with a known max resolves to a
   rounded load in the client's units; with no max it compiles with a stated
   fallback (RPE target) and a warning, never a silent guess.
3. The coach sees weekly volume per movement pattern and per muscle, intensity
   distribution and estimated session length before assigning.
4. When an exercise doesn't suit the client's equipment or limitations, the
   engine offers ranked substitutes with the reason for each.

### US2 — Coach assigns and bills (P1)
A coach invites a client, the client accepts (and agrees to the coach seeing
their data), signs the required documents, and the coach assigns a program and
a price. The client pays; the platform keeps its share.

**Acceptance**
1. A client cannot be assigned a program until required documents are signed.
2. A PAR-Q+ answer that calls for medical clearance blocks assignment until
   the coach records that clearance was provided (the app makes no medical
   judgement).
3. Payment, payout and the platform share are recorded per invoice.

### US3 — Client trains (P1)
The client sees today's session, logs it (offline included), and the record
feeds the coach's view and the client's analytics.

### US4 — Self-guided user (P1)
A user without a coach browses free and purchased programs and follows them;
programs are compiled for them from their own intake.

### US5 — Directory (P2)
Certified coaches can list themselves; clients browse and request.

### US6 — Coach white-label (later)
Coach-branded builds as a premium tier.

## Functional requirements — engine

- **FR-E1 Ontology.** Every exercise carries the same columns: movement
  pattern(s), push/pull vector, plane(s), laterality, modality, primary and
  secondary muscles (fine-grained, mapped to coarse groups), joint actions,
  equipment, skill level, impact, load type, contraction emphasis, fatigue
  cost, intentions it serves, regressions/progressions, tracking inputs, and
  provenance. Values come only from controlled vocabularies.
- **FR-E2 Classifier.** All 876 catalog exercises and all 180 WOD movements are
  classified into the ontology with a confidence and review flags; nothing is
  dropped.
- **FR-E3 Column vectors.** Every column has a declared encoding (one-hot,
  multi-hot, ordinal, scaled numeric, boolean, text embedding). A versioned
  manifest records each column's offset, width and labels, so any vector can
  be read back. Exercises, workouts/sessions and programs each get a vector.
- **FR-E4 Embeddings.** Text columns (name, cues, instructions, notes) get
  meaning-based vectors from a pluggable provider, computed at build time.
  A deterministic offline provider exists for tests.
- **FR-E5 Tools applied at compile time.** 1RM estimation (named formulas,
  coach-selectable), %1RM↔reps↔RPE/RIR, training max, heart-rate max and zones,
  pace, unit conversion, plate and dumbbell rounding, bodyweight-relative loads.
  Every computed value records its method and version.
- **FR-E6 Program file v2.** One validated, versioned schema:
  program → phases → weeks → sessions → blocks → items → sets, with targeting,
  progression rules, sub-workouts (warm-up/cool-down) and attribution. No
  `unknown` fields. Compiled output carries a content hash.
- **FR-E7 Compiler.** Draft + client profile → resolved program: progression
  expanded week by week, loads resolved and rounded, substitutions applied or
  suggested, analytics attached, warnings listed. Deterministic: same input,
  same bytes.
- **FR-E8 Scenario coverage.** A test fails if any value in the format, load,
  rep, progression, targeting or scheduling vocabularies is not exercised by a
  compiled fixture.
- **FR-E9 Movement coverage.** A reference list of every joint action, pattern
  variation, movement quality, muscle group and muscle — independent of the
  catalog — is audited against the catalog, and a test fails if any item
  cannot be programmed. Exemptions are listed with a written reason.
- **FR-E10 Easier and harder versions.** Every exercise links to easier and
  harder versions (stored on both ends) or is listed as standalone with a
  reason. Links carry a status: `derived` (first pass) or `reviewed`.
- **FR-E11 Advisories.** The compiled program carries evidence notes for the
  coach, separate from warnings, each with its source and version. They never
  block a program and can be switched off per program. Weekly analytics give
  fractional and direct sets, days trained and the biggest day for each
  muscle group.

- **FR-E12 Excel export.** A compiled program exports to an Excel file. The
  program file stays the master copy; the Excel file is never read back. A
  coach must be able to open it and know what every sheet, row, column and
  cell is: a guide sheet, a title and one-line description on every sheet, a
  note on every column header, plain words instead of codes, and no empty
  cell inside a table ("—" means "does not apply").
- **FR-E13 Blank programs.** A coach sets a program up in two parts: the
  settings first (length, cycles, training days, and each workout's style and
  structure), the exercises second. A line with no exercise yet is an open
  slot (`OPEN_SLOT_ID`). A program with open slots compiles with every week,
  workout, set and rest in place, counts its sets and minutes, trains no
  muscle group on those lines, and carries an `open_slot` error so it is
  never taken for a finished program. It exports to a blank Excel file: the
  Exercise cells of open lines are empty and blue, the guide says what is
  blank and how to finish it, the weight shows what the coach wrote ("80% of
  max"), and a "Still to choose" sheet replaces the sheets that need
  exercises to mean anything.

## Functional requirements — platform (later phases)

- **FR-P1 Roles.** user, client, coach, team coach, admin. A person may be
  both a coach and a client.
- **FR-P2 Relationships.** Invites, accept/decline, end relationship (ends
  coach access going forward; signed documents and invoices retained per
  retention policy).
- **FR-P3 Documents.** Versioned templates; coach uploads; e-signature with
  timestamp, document hash and signer identity; client gets a copy.
- **FR-P4 Billing.** Stripe Connect for coach payouts; platform share as a
  setting. **Open:** Apple allows outside payment only for real-time one-to-one
  services, and treats message-based coaching as not real-time, so the iOS
  purchase path for programming-style coaching (web checkout, in-app purchase,
  or both) must be decided with counsel before build. Self-guided program
  purchases in the app use in-app purchase.
- **FR-P5 Directory.** Certification upload and review; listing only after
  approval.
- **FR-P6 Privacy.** Coach visibility of everything is shown before the client
  accepts; consent is recorded with version. Health questionnaires are
  consumer health data — US state health-data laws apply; counsel to confirm.

## Legal documents (platform templates — drafts for counsel)

PAR-Q+ (must be used complete and unmodified; confirm digital-use permission
with the PAR-Q+ Collaboration), health history questionnaire, informed consent
for exercise participation, release of liability and assumption of risk,
goal-setting questionnaire, coaching services agreement (scope, payment,
cancellation, refunds), photo and media consent, emergency contact, client
data-sharing consent, platform terms of service (with arbitration) and privacy
policy, coach platform agreement (independent contractor, insurance
recommendation, conduct). None of these make medical claims. All require
review by a licensed attorney before use; Claude is not a lawyer.

## Out of scope for this spec
Messaging and check-ins, coach log review tooling beyond read access, white
label builds, JRNL integration, non-US launch.

## Open items
1. Revenue-share percentage.
2. iOS payment path for coaching (see FR-P4).
3. Licensed video library vendor.
4. Embedding provider and the server endpoint host.
5. Counsel review of every legal template; PAR-Q+ digital permission.
6. Owner review of the 60 authored exercises and the easier/harder links (`content/engine/progression-review.md`).
7. Read the full ACSM 2026 position stand and confirm the advisory ranges (current numbers come from ACSM's published summary).
