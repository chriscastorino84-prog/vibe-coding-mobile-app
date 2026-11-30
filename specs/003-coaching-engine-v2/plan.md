# Implementation plan: coaching platform and programming engine v2

## Architecture

```
catalog exercises (876) ─┐
WOD movements (180) ─────┼─▶ classify ─▶ exercise ontology ─▶ column encoder ─▶ exercise vectors
coach-authored exercises ┘      (controlled vocabularies)     + text embeddings   (manifest-versioned)
                                                                    │
coach draft (program file v2) ─┐                                    ▼
client profile (intake, maxes, ├─▶ compiler ── applies tools ──▶ resolved program file v2
units, equipment, limitations) ┘    (prescription, progression,     + analytics + warnings
                                     substitution, analysis)        + content hash
                                                                    │
                          ┌─────────────────────┬───────────────────┼──────────────┐
                          ▼                     ▼                   ▼              ▼
                     mobile app            coach web portal       website      print/PDF
```

## Package layout — `packages/fitness-applied-engine`

| Module | Purpose |
|---|---|
| `src/ontology/vocabularies.ts` | Every controlled vocabulary, one place, typed |
| `src/ontology/exercise.ts` | Exercise schema (zod) |
| `src/ontology/classify.ts` | Catalog + WOD movement → ontology, with confidence and review flags |
| `src/vectors/columns.ts` | Column specs and the encoding manifest |
| `src/vectors/encode.ts` | Record → vector, vector → readable columns, similarity |
| `src/vectors/embeddings.ts` | Embedding provider interface; deterministic local provider; HTTP provider |
| `src/tools/*.ts` | 1RM formulas, effort tables, heart rate, units, rounding |
| `src/program/schema.ts` | Program file v2 (zod) |
| `src/program/progression.ts` | Coach-selected progression models applied week by week |
| `src/program/resolve.ts` | Load, rep and intensity resolution for one client |
| `src/program/analysis.ts` | Volume by pattern and muscle, intensity distribution, duration |
| `src/program/substitute.ts` | Vector-ranked substitutes under equipment and limitation constraints |
| `src/program/compile.ts` | Draft + profile → resolved program file with hash |
| `scripts/build-catalog.ts` | Builds `content/engine/exercises.json`, vectors and manifest |
| `test/scenarios/*` | One fixture per scenario family; coverage test over vocabularies |

The existing `@fitness-applied/tools` (BMR, HR zones, WOD parser) stays; the
engine reuses its WOD parser so coaches can paste whiteboard text and get
structured blocks.

## Canonical units
Stored: kilograms, metres, seconds. Displayed and authored per user. Rounding
happens once, at resolution, in the client's units.

## Phases
- **A — Engine core (this branch):** ontology, classifier, vectors, tools,
  schema, compiler, scenario coverage.
- **B — Platform data:** Supabase roles, coach–client relationships, invites,
  assignments, document templates/signatures, consent, coach RLS, directory.
- **C — Coach web portal:** program builder on the engine, client list,
  assignment, billing setup.
- **D — Client app:** intake and signing, assigned-program flow on program file
  v2, self-guided purchase.
- **E — Billing:** Stripe Connect, platform share, iOS path decided with counsel.
- **F — Search endpoint:** pgvector in Supabase plus an edge function for
  free-text queries.
- **G — Legal and launch:** counsel review, store listings, device testing.
