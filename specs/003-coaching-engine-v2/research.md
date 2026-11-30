# Research: best implementation for the programming engine

**Date**: 2026-11-30 · **Status**: recommendations for owner decision · Claude is not a lawyer; legal items are for counsel.

## Summary of recommendations

| # | Question | Recommendation |
|---|---|---|
| R1 | How should the engine decide things? | Keep the current design: controlled vocabularies → coach-authored draft → deterministic compiler. Evidence-based ranges are **advisories** the coach can override, never hard rules. |
| R2 | How do we know every movement is coverable? | A fixed reference list of movements (`src/ontology/coverage.ts`) audited against the catalog (`movement-coverage.md`). Today 251 of 300 requirements pass. Close the 49, then make the audit a build gate. |
| R3 | How is volume counted? | "Fractional sets": a set counts 1 for the muscle it trains directly and 0.5 for one it trains indirectly. The engine already does this; name and version it. |
| R4 | Where do missing exercises come from? | Author them in-house (owned). Do not merge wger data into the owned catalog. |
| R5 | Demo media | Licensed library mapped by exercise id; check the white-label clause before buying. |
| R6 | Meaning-based search | Supabase's built-in `gte-small` model in an Edge Function + pgvector. Embed the catalog through the same function so stored and query vectors match. |
| R7 | Watches and health platforms | Export compiled sessions to Apple WorkoutKit and Android Health Connect training plans. |
| R8 | Coach billing | Web checkout for coaching (Stripe Connect destination charges); in-app purchase for self-guided programs; no purchase links for coaching inside the apps until counsel confirms. |
| R9 | Revenue share | Offer it with a monthly cap, because flat-fee competitors are far cheaper for established coaches. |
| R10 | Legal build requirements | PAR-Q+ used whole and unmodified; state-aware waiver; separate opt-in consents for collecting health data and for sharing it with a coach; breach-notification process. |

---

## R1 — Engine design

The 2026 ACSM position stand (an overview of 137 systematic reviews, 30,000+ participants; replaces the 2009 "progression models" stand) concludes that consistency and individualization matter more than any one "perfect" program, and that many popular training concepts are not strictly necessary for general fitness. That supports the owner's decision that **the coach chooses** the progression and the engine applies it, and argues against an engine that auto-optimizes toward one model.

Sources: https://acsm.org/resistance-training-guidelines-update-2026/ · https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823 (full text; could not be machine-read this session — read before finalizing advisory ranges)

**Advisory ranges to encode** (shown to the coach as notes, with the source and version, never blocking):

| Goal | Advisory | Source |
|---|---|---|
| Strength | Heavy loads, around 80% 1RM, 2–3 sets per exercise | ACSM 2026 |
| Hypertrophy | About 10 weekly sets per muscle group | ACSM 2026 |
| Power | 30–70% 1RM, moved as fast as possible on the way up | ACSM 2026 |
| All | Each major muscle group trained at least twice a week | ACSM 2026 |
| Hypertrophy | Sets taken closer to failure grow more; strength gains are similar across a wide range of reps-in-reserve | Robinson et al. meta-regression |
| Volume | Diminishing returns as weekly and per-session sets rise | Pelland et al.; Remmert et al. (preprint) |

**New engine work this implies**
- A per-muscle-group **weekly frequency** count in the analytics (the engine counts sets today, not how many days a group is trained).
- A per-session volume note per muscle group.
- An `advisories` list on the compiled program, separate from `warnings` (warnings = something is wrong; advisories = evidence-based context).
- A `power` scenario program and a `muscular_endurance` scenario program (currently thin or missing).

## R2 — Knowing every movement is coverable

"Coverable" is defined by a reference list that does not depend on the catalog:

1. every action at every joint (44 actions across neck, scapula, shoulder, elbow, forearm, wrist, hand, spine, hip, knee, ankle);
2. every movement pattern variation — the seven patterns, push/pull split horizontal and vertical — each two-sided and one-sided, and each with bodyweight, free weight, machine/cable and band, plus a beginner option;
3. every movement quality (anti-rotation, jump, throw, crawl, carry grip…);
4. every muscle group with direct work, a compound and an isolation option, a no-equipment option, a loadable option, a beginner option and a stretch;
5. every individual muscle as a prime mover somewhere;
6. every exercise linked to an easier or harder version.

**Audit result today: 251 covered · 35 gaps · 14 cannot be tagged yet** (full table in `movement-coverage.md`).

- *Cannot be tagged (14)*: the vocabulary lacks neck lateral flexion and rotation; scapular upward/downward rotation; shoulder and hip internal vs external rotation (only combined values exist); forearm pronation/supination; wrist radial/ulnar deviation; ankle inversion/eversion.
- *Gaps (35)*: hip flexors and shins have no exercises; abductors are thin; no-equipment options are missing for lats, biceps, forearms and abductors; anti-flexion, anti-rotation, anti-lateral-flexion and climbing are thin; no easier/harder links exist for any exercise.

**Plan to reach zero**
1. Add the 14 joint actions to the vocabulary (splitting the two combined rotation values).
2. Fix the classifier: leg raises, L-sits and similar → hip flexors; tag suspension-trainer exercises; strength intention for loadable isolation work; eccentric emphasis.
3. Author about 50 owned exercises for what the source data does not contain (tibialis raises, banded hip flexion, pronation/supination, wrist deviation, neck work, ankle inversion/eversion, towel and doorway pulling options for no-equipment lats and biceps, more anti-rotation and anti-flexion work, band lunges).
4. Build the easier/harder graph: first pass from the vectors (same pattern and muscles, adjacent skill level or load type), then owner review.
5. Turn the audit into a test that fails the build when any requirement is uncovered.
6. Coach-created exercises pass through the same schema and vectors, so anything a coach needs beyond the catalog is still programmable.

## R3 — Volume counting

Pelland and colleagues (67 studies, 2,058 participants) compared three ways of counting sets — total, direct-only and "fractional" — and the fractional method (indirect sets at half value) best predicted both muscle growth and strength. The compiler already counts secondary muscle groups at 0.5; adopt the name, record the method version in the analytics, and offer direct-only as an alternative view for strength.

Sources: https://sportrxiv.org/index.php/server/preprint/view/460 · https://sportrxiv.org/index.php/server/preprint/view/537 · https://sportrxiv.org/index.php/server/preprint/view/295

Deloads: the 2023 Delphi consensus describes deloading as widespread but under-researched, with no evidence-settled recipe. Keeps the decision with the coach (already built). Source: https://pmc.ncbi.nlm.nih.gov/articles/PMC10511399/

## R4 — Exercise data sources

| Source | License | Use |
|---|---|---|
| free-exercise-db (current base) | Unlicense (public domain) | Keep as base |
| wger | App is AGPL-3; exercise data under Creative Commons licenses that vary per exercise (CC-BY-SA) | Do not merge: share-alike terms would attach to derived catalog content |
| exercemus/exercises | Curated from wger and exercises.json | Same caution as wger |
| WOD lexicon and new authored exercises | Fitness Applied (owned) | Fill all gaps here |

Sources: https://directory.fsf.org/wiki/Wger · https://github.com/exercemus/exercises

## R5 — Demo media

Commercial options found (terms to verify directly before purchase):

| Vendor | What | Licensing note |
|---|---|---|
| Your Move (ymove.app) | 2,200+ filmed HD videos, API or licensed library | White-label on paid plans |
| MoveKit | 588 looping 3D animations | One-time license; each separately branded app needs its own license — matters for the later coach white-label tier |
| exercisevideoapi.com | 300 HD videos | Perpetual license, self-hosted |
| Hyperhuman | Filmed library with content API | Platform plans |

The exercise schema already carries `media.videos[{provider, ref, license}]`, so media stays a replaceable layer: licensed library now, Fitness Applied shoot later, coach uploads alongside. Selection criterion: coverage against our 937 ids (run the vendor's list through the name index and report matches before buying).

Sources: https://ymove.app/exercise-video-library · https://movekit.com/ · https://exercisevideoapi.com/ · https://hyperhuman.cc/exercise-library

## R6 — Meaning-based search

Supabase Edge Functions run the `gte-small` embedding model natively, with no outside API or per-token cost, and the documented pattern is: embed the query in the function, then call a Postgres function that searches a pgvector column. That fits the owner's "computed at build time + server endpoint" choice and adds no new vendor.

Implementation notes
- Embed the catalog **through the same Edge Function** used for queries. A user report shows the edge runtime's output can differ from the same model run elsewhere, so mixing two runtimes risks mismatched vectors.
- Keep the structured column vector (364 dims) for filtering, swaps and "similar"; use the text vector for free-text search; blend the two as the store already does.
- Record provider, model and dimensions with the vectors (already in the store format) so a model change forces a rebuild.

Sources: https://supabase.com/docs/guides/functions/examples/semantic-search · https://supabase.com/docs/guides/functions/ai-models.md · https://huggingface.co/Supabase/gte-small/discussions/6

## R7 — Watches and health platforms

- **Apple WorkoutKit**: apps can build custom workouts made of work and recovery steps with goals and alerts, group steps into repeatable blocks, and — with the user's permission — schedule them so they appear in the Watch's Workout app under the app's name.
- **Android Health Connect**: a planned-exercise ("training plan") record holds blocks and steps with performance targets such as a heart-rate range, and completed sessions can be linked back to the plan.

Both map onto the compiled program's block → item → set structure (timers, intervals, HR and pace targets). Strength sets with loads have less native support than cardio intervals, so the app remains the primary strength logger. Add `export/workoutkit` and `export/healthconnect` adapters that read the resolved program; both need native modules in the Expo build.

Sources: https://developer.apple.com/documentation/workoutkit · https://developer.apple.com/wwdc23/10016 · https://developer.android.com/health-and-fitness/health-connect/features/training-plans

## R8 — Payments

- **Apple**: guideline 3.1.3(d) lets apps take outside payment for real-time one-to-one services (fitness training is a named example); one-to-few and one-to-many must use in-app purchase, and Apple has told developers that message-based coaching answered later is not "real-time".
- **Google Play**: Play Billing is required for digital subscription services (fitness is a named example); physical services such as gym memberships are outside it.
- **Result**: programming-and-feedback coaching is, on both stores, most likely a digital service. Safest structure: coaches invoice and clients pay on the web (coach portal / hosted checkout), the apps contain no purchase path for coaching, and self-guided program purchases inside the apps use in-app purchase. Live one-to-one sessions could use outside payment on iOS. Counsel to confirm, including the current state of US external-link rules.
- **Stripe Connect**: destination charges with an application fee move the client's payment to the coach and keep the platform's cut; the platform is responsible for Stripe's processing fees and disputes. When the platform sets pricing, Connect adds $2 per monthly active account and 0.25% + 25¢ per payout. The revenue share must clear those costs on small invoices.

Sources: https://developer.apple.com/news/?id=xqk627qu · https://support.google.com/googleplay/android-developer/answer/9858738 · https://docs.stripe.com/connect/marketplace/tasks/app-fees · https://stripe.com/connect/pricing

## R9 — Revenue share against the market

Competitors charge flat monthly tiers by client count: at about 50 clients, published 2026 prices run roughly $75–165 a month (TrainHeroic, Everfit, Trainerize, TrueCoach); at 5 clients, $18–30; Everfit and Trainerize have free entry tiers.

Worked example (ours): a coach with 20 clients paying $150 a month bills $3,000. A 10% share is $300 a month, against $45–80 on a flat plan. Revenue share wins new coaches (nothing to pay until they earn) and loses established ones. Options: (a) share with a monthly cap (for example 10% capped at $99), (b) coach chooses share or flat, (c) share only on clients the directory brought them. Recommendation: (a), revisit with data.

Sources: https://adiletix.com/blog/personal-training-software-pricing-compared-2026 · https://trainera.fit/blogs/fitness-software-pricing-index-2026

## R10 — Legal requirements that shape the build

- **PAR-Q+**: the form states it must be used in full with no changes. Build it as a fixed, versioned form (no per-coach edits), keep the copyright line, and send "yes" follow-ups to the ePARmed-X+ / qualified-professional path the form names. Ask the PAR-Q+ Collaboration (contact on the form) for written permission for in-app digital use.
- **Liability waivers**: three states — Louisiana, Montana and Virginia — refuse to enforce pre-injury waivers of personal-injury claims, and other states restrict them. The release cannot be the only protection: keep informed consent / assumption of risk, the PAR-Q+ record, and coach insurance guidance; make the template state-aware by the client's state.
- **Washington My Health My Data Act**: fitness and wellness data counts as consumer health data; collecting it and sharing it each need opt-in consent; a separate consumer-health-data privacy policy must be linked inside the app and on the download page; violations are enforceable by the Attorney General and by private lawsuit. Build: two separate consent records (collection; sharing with a named coach), each versioned and revocable.
- **FTC Health Breach Notification Rule**: since July 29, 2024 it expressly covers health and fitness apps outside HIPAA, and treats unauthorized disclosure as a breach requiring notice. Build: no advertising or analytics SDK receives health data; an incident-response path exists before launch.

Sources: https://vancouver.ca/files/cov/parq-plus.pdf · https://www.bclplaw.com/en-US/insights/liability-waivers-related-to-covid-19-in-the-united-states.html · https://perkinscoie.com/insights/update/consumer-rights-and-business-obligations · https://atg.wa.gov/protecting-washingtonians-personal-health-data-and-privacy · https://hoganlovells.com/en/publications/ftc-finalizes-revised-health-breach-notification-rule-expanding-its-scope-and-updating-companies-obligations

## Not yet researched
Endurance-specific evidence (intensity distribution, weekly load increases), accuracy limits of 1RM and RPE estimates by population, velocity-based training, youth/older-adult/pregnancy programming rules (the app is 18+; special populations need their own advisories), and vendor quotes for media.
