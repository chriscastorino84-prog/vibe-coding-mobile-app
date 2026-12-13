# Fitness Applied programming engine (v2)

Categorizes and codifies every exercise, applies every programming tool, and
compiles one validated program file that the app, the coach portal, the
website and the print editions all read. Spec: `specs/003-coaching-engine-v2/`.

```
catalog (876) + WOD movements (180) + authored (60) ─▶ classify ─▶ ontology (997 exercises) ─▶ column vectors + text embeddings
coach draft + client profile ─▶ compile (tools · progression · substitution · analysis) ─▶ resolved program + hash
whiteboard text ("21-15-9 thrusters 95/65, pull-ups") ─▶ block ─▶ compile
```

## Commands

```
npm install
npm test                  # 136 tests, including the scenario coverage suite and the movement coverage gate
npm run typecheck
npm run build:catalog -- --exercises <free-exercise-db exercises.json> [--embeddings http]
npm run scenario-matrix   # regenerates specs/003-coaching-engine-v2/scenario-matrix.md
npm run coverage-audit    # regenerates specs/003-coaching-engine-v2/movement-coverage.md
npx tsx scripts/export-xlsx.ts strengthLinear out.xlsx   # sample Excel export of a scenario program
```

`build:catalog` writes `content/engine/`: `exercises.json` (the ontology),
`exercise-vectors.json` (structured + text vectors and the manifest),
`catalog-report.json`, `catalog-review.md` (classifications a human should check)
and `progression-review.md` (the easier/harder links, for review).
Get the public-domain source with:
`curl -L -o yuhonas-exercises.json https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json`

## What's in it

| Part | Where | Notes |
|---|---|---|
| Vocabularies | `src/ontology/vocabularies.ts` | 31 controlled lists; the 7 functional patterns plus vectors, 18 muscle groups / 50 muscles, 44 joint actions, equipment, 34 block formats, 12 rep types, 14 load prescriptions, 18 progression models… |
| Exercise ontology | `src/ontology/exercise.ts`, `classify.ts`, `catalog.ts` | Every exercise gets the same 30 columns, a confidence and review flags. WOD movements whose catalog link uses different equipment are split into their own exercise. |
| Authored exercises | `src/ontology/authored.ts` | 60 exercises Fitness Applied owns, written to fill movements the public catalog lacks (ankle, hip rotation, neck, forearm, scapula, hip flexion…). Each is flagged for review. |
| Easier / harder versions | `src/ontology/progressions.ts` | Every exercise links to easier and harder versions, stored on both ends. First pass from the vectors plus hand-written staples; marked `derived` until reviewed. Four exercises are listed as standalone with a reason. |
| Movement coverage | `src/ontology/coverage.ts`, `test/coverage-gate.test.ts` | A reference list of every joint action, pattern, quality and muscle, independent of the catalog. The build fails if any item cannot be programmed. |
| Column vectors | `src/vectors/` | Every column encoded (one-hot, multi-hot, distribution, ordinal, numeric, boolean), embedded (text) or excluded with a reason; versioned manifest; explainable per-column similarity. |
| Embeddings | `src/vectors/embeddings.ts` | `local` (deterministic, offline, tests) or `http` (any OpenAI-compatible endpoint via `EMBEDDINGS_URL`, `EMBEDDINGS_API_KEY`, `EMBEDDINGS_MODEL`, `EMBEDDINGS_DIMENSIONS`). |
| Tools | `src/tools/` | 1RM (Epley, Brzycki, Lander, Lombardi, Mayhew, O'Conner, Wathan, blended), RTS RPE chart, HRmax (Tanaka, Fox, Gellish, Nes, measured), Karvonen zones, units, plate/dumbbell/kettlebell rounding. |
| Program file v2 | `src/program/schema.ts` | program → phases → weeks → sessions → blocks → items → sets; targets by pattern, muscle group, muscle, intention, exercise or joint action. |
| Progression | `src/program/progression.ts` | The coach picks the model and numbers; adaptive models are flagged so the app adjusts from logs. |
| Compiler | `src/program/compile.ts` | Loads, effort, HR, pace, units, rounding, deloads, dates, substitutions, weekly analytics, target checks, workload vector, content hash. |
| Advisories | `src/program/advisories.ts` | Evidence notes for the coach (ACSM 2026: strength ~80% 1RM and 2–3 sets, growth ~10 weekly sets per group, power 30–70% 1RM, each major group twice a week). Never block; switch off per program; each names its source and version. Analytics also give days per week and the biggest day for each muscle group. |
| Excel export | `src/export/` | `rows.ts` turns a compiled program into a flat table (one row per exercise line, no empty cells, no codes). `excel.ts` writes the workbook: a Read me guide, overview, the full filterable table, one sheet per week, muscles by week, exercises and coach notes. Every header has a note. The file is an export; nothing reads it back. `excel.ts` is not in `src/index.ts`, so apps that never export do not load the spreadsheet library. |
| Blank programs | `src/program/openSlot.ts` | A line with no exercise yet is an open slot. A program with open slots compiles (sets, rest and minutes in place, no muscles trained, an `open_slot` error on each line) and exports to a blank workbook: empty blue Exercise cells, the weight as the coach wrote it, and a "Still to choose" sheet. |
| Whiteboard import | `src/program/wodImport.ts` | Uses the shared parser in `@fitness-applied/tools`. |

## Rules it keeps

- Warnings mean something is wrong; advisories mean "here is how this compares with a guideline". They are separate lists.
- No silent guesses: a missing max, bodyweight or heart-rate profile produces a stated fallback and a warning.
- Same input, same bytes: compiled output is deterministic and hashed.
- The engine never makes medical judgements; avoid rules are non-medical notes the coach or client enters.
