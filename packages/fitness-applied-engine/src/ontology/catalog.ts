import { createHash } from 'node:crypto';
import { ExerciseCatalogSchema, type Exercise, type ExerciseCatalog } from './exercise.js';
import { classify, fromCatalog, fromLexicon, normaliseName, type CatalogRecord, type LexiconRecord } from './classify.js';
import { VOCABULARIES } from './vocabularies.js';
import { linkProgressions, type ProgressionReport } from './progressions.js';

/** Hash of every vocabulary in order — changes whenever a slot is added, removed or moved. */
export function vocabularyHash(): string {
  return createHash('sha256').update(JSON.stringify(VOCABULARIES)).digest('hex').slice(0, 16);
}

export type MuscleTableMovements = Record<string, { target: string[]; secondary: string[] }>;

export type CatalogBuildReport = {
  counts: { catalog: number; lexicon: number; lexiconMerged: number; lexiconStandalone: number; authored: number; exercises: number; nonExercises: number };
  progressions: ProgressionReport;
  /** Lexicon movement id → exercise id (so parsed WODs resolve to ontology records). */
  lexiconMap: Record<string, string>;
  nonExercises: Array<{ id: string; reason: string }>;
  needsReview: Array<{ id: string; name: string; confidence: number; review: Exercise['classification']['review'] }>;
  confidenceBuckets: { high: number; medium: number; low: number };
  unpatterned: string[];
  /** WOD movements whose linked catalog exercise uses different equipment (the link may be wrong). */
  lexiconEquipmentMismatch: Array<{ movement: string; exercise: string; movementEquipment: string[]; exerciseEquipment: string[]; action: 'split' | 'merged' }>;
};

/** Equipment that defines the movement — a different one makes it a different exercise. */
const HARD = new Set(['barbell', 'dumbbell', 'kettlebell', 'rings', 'trap_bar', 'bike', 'rower', 'ski_erg', 'treadmill']);
/** Folds look-alike equipment together so the report shows real differences only. */
function normEq(e: string): string | null {
  if (e === 'bench' || e === 'track_or_road' || e === 'none' || e === 'other' || e === 'machine') return null;
  if (e === 'plyo_box') return 'box';
  if (e === 'air_bike') return 'bike';
  if (e === 'wall_ball' || e === 'slam_ball') return 'medicine_ball';
  return e;
}

/** Movement entries that are not exercises: they become block structure, not catalog rows. */
const NON_EXERCISES: Record<string, string> = {
  rest: 'rest is block structure (a rest interval), not an exercise',
  'skills-practice': 'open skill practice is a block format, not an exercise',
  'cindy-round': 'a benchmark round is a block of three exercises, not an exercise',
};

export function buildCatalog(input: {
  catalog: CatalogRecord[];
  lexicon: LexiconRecord[];
  lexiconMuscles: MuscleTableMovements;
  /** Fitness Applied authored exercises (owned), already in ontology form. */
  authored?: Exercise[];
  catalogRevision?: string;
  generatedAt?: string;
}): { catalog: ExerciseCatalog; report: CatalogBuildReport } {
  const exercises = new Map<string, Exercise>();
  const byCatalogId = new Map<string, string>();
  const catalogById = new Map(input.catalog.map((r) => [r.id, r]));
  for (const r of input.catalog) {
    const x = classify(fromCatalog(r, input.catalogRevision));
    if (exercises.has(x.id)) throw new Error(`duplicate exercise id ${x.id}`);
    exercises.set(x.id, x);
    byCatalogId.set(r.id, x.id);
  }

  const lexiconMap: Record<string, string> = {};
  const nonExercises: CatalogBuildReport['nonExercises'] = [];
  const mismatch: CatalogBuildReport['lexiconEquipmentMismatch'] = [];
  let merged = 0;
  let standalone = 0;
  for (const m of input.lexicon) {
    if (NON_EXERCISES[m.id]) { nonExercises.push({ id: m.id, reason: NON_EXERCISES[m.id]! }); continue; }
    const target = m.catalog ? byCatalogId.get(m.catalog) : undefined;
    if (target) {
      const ex = exercises.get(target)!;
      const lexEq = new Set<string>(classify(fromLexicon(m, { target: [], secondary: [] })).equipment.map(normEq).filter(Boolean) as string[]);
      const exEq = new Set<string>(ex.equipment.map(normEq).filter(Boolean) as string[]);
      const lexHard = [...lexEq].filter((e) => HARD.has(e));
      const exHard = [...exEq].filter((e) => HARD.has(e));
      const hard = lexHard.length + exHard.length > 0 && !lexHard.some((e) => exHard.includes(e));
      const soft = !hard && ([...exEq].some((e) => !lexEq.has(e)) || [...lexEq].some((e) => !exEq.has(e)));
      if (hard || soft) mismatch.push({ movement: m.id, exercise: target, movementEquipment: [...lexEq], exerciseEquipment: [...exEq], action: hard ? 'split' : 'merged' });
      if (!hard) {
        const names = [m.name, ...m.aliases].map((a) => a.toLowerCase()).filter((a) => a !== ex.name.toLowerCase());
        ex.aliases = [...new Set([...ex.aliases, ...names])];
        if (!ex.cue) ex.cue = m.note;
        lexiconMap[m.id] = target;
        merged += 1;
        continue;
      }
      // Equipment conflict: the WOD movement becomes its own exercise, borrowing the catalog record's muscles only.
      const src = catalogById.get(m.catalog!)!;
      const x = classify({ ...fromLexicon(m, { target: src.primaryMuscles, secondary: src.secondaryMuscles }), review: [
        { column: 'instructions', reason: `split from ${target} (different equipment); needs full instructions` },
      ] });
      let id = x.id;
      if (exercises.has(id)) id = `${id}-wod`;
      exercises.set(id, { ...x, id });
      lexiconMap[m.id] = id;
      standalone += 1;
      continue;
    }
    const muscles = input.lexiconMuscles[m.id] ?? { target: [], secondary: [] };
    const x = classify(fromLexicon(m, muscles));
    let id = x.id;
    if (exercises.has(id)) id = `${id}-wod`;
    exercises.set(id, { ...x, id });
    lexiconMap[m.id] = id;
    standalone += 1;
  }

  for (const a of input.authored ?? []) {
    if (exercises.has(a.id)) throw new Error(`authored exercise id ${a.id} already exists in the catalog`);
    exercises.set(a.id, structuredClone(a));
  }

  const list = [...exercises.values()].sort((a, b) => a.id.localeCompare(b.id));
  const progressions = linkProgressions(list);
  const catalog = ExerciseCatalogSchema.parse({
    schemaVersion: 'fitness-applied-exercise-catalog-v2',
    vocabularyHash: vocabularyHash(),
    generatedAt: input.generatedAt ?? new Date(0).toISOString(),
    exercises: list,
  });

  const buckets = { high: 0, medium: 0, low: 0 };
  for (const x of list) {
    const c = x.classification.confidence;
    if (c >= 0.85) buckets.high += 1; else if (c >= 0.7) buckets.medium += 1; else buckets.low += 1;
  }
  return {
    catalog,
    report: {
      counts: {
        catalog: input.catalog.length,
        lexicon: input.lexicon.length,
        lexiconMerged: merged,
        lexiconStandalone: standalone,
        authored: (input.authored ?? []).length,
        exercises: list.length,
        nonExercises: nonExercises.length,
      },
      progressions,
      lexiconMap,
      nonExercises,
      needsReview: list.filter((x) => x.classification.review.length > 0)
        .map((x) => ({ id: x.id, name: x.name, confidence: x.classification.confidence, review: x.classification.review }))
        .sort((a, b) => a.confidence - b.confidence),
      confidenceBuckets: buckets,
      unpatterned: list.filter((x) => x.patterns.length === 0).map((x) => x.id),
      lexiconEquipmentMismatch: mismatch,
    },
  };
}

/** Name/alias lookup used by the WOD-text importer and the coach search box. */
export function exerciseNameIndex(catalog: ExerciseCatalog): Map<string, string> {
  const idx = new Map<string, string>();
  for (const x of catalog.exercises) {
    for (const name of [x.name, ...x.aliases]) {
      const key = normaliseName(name).trim();
      if (!idx.has(key)) idx.set(key, x.id);
    }
  }
  return idx;
}
