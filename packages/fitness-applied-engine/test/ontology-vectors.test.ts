import { describe, expect, it } from 'vitest';
import { buildCatalog, vocabularyHash } from '../src/ontology/catalog.js';
import { ExerciseSchema } from '../src/ontology/exercise.js';
import { EXERCISE_COLUMNS, WORKLOAD_COLUMNS } from '../src/vectors/columns.js';
import { buildManifest, decode, encode, structuredSimilarity } from '../src/vectors/encode.js';
import { localHashingProvider } from '../src/vectors/embeddings.js';
import { buildExerciseVectors, encodeExercise, exerciseManifest, searchByText, similarExercises } from '../src/vectors/store.js';
import { loadCatalog, readJson } from './helpers.js';

const catalog = loadCatalog();
const byId = new Map(catalog.exercises.map((x) => [x.id, x]));
const get = (id: string) => { const x = byId.get(id); if (!x) throw new Error(`missing ${id}`); return x; };

describe('committed content is current', () => {
  it('catalog and vectors were built with the current vocabularies and columns', () => {
    expect(catalog.vocabularyHash, 'rerun npm run build:catalog').toBe(vocabularyHash());
    expect(readJson('content/engine/exercise-vectors.json').manifest.hash, 'rerun npm run build:catalog').toBe(exerciseManifest().hash);
  });
});

describe('exercise ontology', () => {
  it('every catalog exercise and WOD movement is classified — nothing dropped', () => {
    const report = readJson('content/engine/catalog-report.json');
    expect(report.counts.catalog).toBe(876);
    expect(report.counts.lexiconMerged + report.counts.lexiconStandalone + report.counts.nonExercises).toBe(report.counts.lexicon);
    expect(catalog.exercises.length).toBe(report.counts.exercises);
    expect(Object.keys(report.lexiconMap).length).toBe(report.counts.lexicon - report.counts.nonExercises);
  });

  it('every record validates and uses only vocabulary values', () => {
    for (const x of catalog.exercises) expect(() => ExerciseSchema.parse(x)).not.toThrow();
  });

  it('classifies the reference lifts correctly', () => {
    expect(get('barbell-full-squat').patterns).toEqual(['squat']);
    expect(get('barbell-bench-press-medium-grip')).toMatchObject({ patterns: ['push'], vector: 'horizontal' });
    expect(get('standing-military-press')).toMatchObject({ patterns: ['push'], vector: 'vertical' });
    expect(get('pullups')).toMatchObject({ patterns: ['pull'], vector: 'vertical' });
    expect(get('bent-over-barbell-row')).toMatchObject({ patterns: ['pull'], vector: 'horizontal' });
    expect(get('barbell-deadlift').patterns).toContain('hinge');
    expect(get('dumbbell-lunges')).toMatchObject({ patterns: ['lunge'], laterality: 'unilateral' });
    expect(get('farmers-walk').patterns).toContain('carry_gait');
    expect(get('pallof-press')).toMatchObject({ patterns: ['rotate'] });
    expect(get('pallof-press').qualities).toContain('anti_rotation');
    expect(get('rowing-stationary')).toMatchObject({ modality: 'monostructural', loadType: 'cardio_machine' });
    expect(get('plank').contraction).toBe('isometric');
  });

  it('splits WOD movements whose catalog link uses different equipment', () => {
    const report = readJson('content/engine/catalog-report.json');
    expect(report.lexiconMap.thruster).toBe('thruster');
    expect(get('thruster').equipment).toContain('barbell');
    expect(get(report.lexiconMap.bike).modality).toBe('monostructural');
    expect(get('air-bike').equipment).toEqual(['none']); // the catalog's "Air Bike" is an ab exercise
  });

  it('lists alternative equipment as any-one-of', () => {
    const report = readJson('content/engine/catalog-report.json');
    const farmers = get(report.lexiconMap['farmers-carry']);
    expect(farmers.equipmentAnyOf.sort()).toEqual(['dumbbell', 'farmers_handles', 'kettlebell']);
  });

  it('rebuilds deterministically from source', () => {
    const lex = readJson('scripts/wod-compiler/movements.json').movements;
    const muscles = readJson('scripts/wod-compiler/muscles.json').movements;
    const a = buildCatalog({ catalog: [], lexicon: lex, lexiconMuscles: muscles });
    const b = buildCatalog({ catalog: [], lexicon: lex, lexiconMuscles: muscles });
    expect(JSON.stringify(a.catalog)).toBe(JSON.stringify(b.catalog));
  });
});

describe('column vectors', () => {
  const manifest = exerciseManifest();

  it('accounts for every column of the exercise record', () => {
    const named = new Set(EXERCISE_COLUMNS.columns.map((c) => c.name));
    const covered = (k: string) => named.has(k) || (k === 'muscleGroups' && named.has('primaryGroups')) || (k === 'regressions' && named.has('regressionCount'))
      || (k === 'progressions' && named.has('progressionCount')) || (k === 'media' && named.has('mediaCount')) || (k === 'classification' && named.has('confidence'));
    for (const k of Object.keys(ExerciseSchema.shape)) expect(covered(k), k).toBe(true);
  });

  it('round-trips every exercise through encode → decode', () => {
    for (const x of catalog.exercises) {
      const d = decode(manifest, encodeExercise(x, manifest));
      expect(new Set(d.patterns as string[])).toEqual(new Set(x.patterns));
      expect(d.vector).toBe(x.vector);
      expect(new Set(d.equipment as string[])).toEqual(new Set(x.equipment));
      expect(new Set(d.primaryMuscles as string[])).toEqual(new Set(x.primaryMuscles));
      expect(d.skill).toBe(x.skill);
      expect(d.fatigue).toBe(x.fatigue);
      expect(d.maxTestable).toBe(x.maxTestable);
    }
  });

  it('manifest hash is stable and changes when a column changes', () => {
    expect(buildManifest(EXERCISE_COLUMNS).hash).toBe(manifest.hash);
    const altered = { ...EXERCISE_COLUMNS, columns: EXERCISE_COLUMNS.columns.slice(1) };
    expect(buildManifest(altered).hash).not.toBe(manifest.hash);
  });

  it('rejects values outside the vocabulary', () => {
    expect(() => encodeExercise({ ...get('pullups'), patterns: ['jump' as never] }, manifest)).toThrow(/not in the vocabulary/);
  });

  it('distribution columns sum to one', () => {
    const m = buildManifest(WORKLOAD_COLUMNS);
    const v = encode(WORKLOAD_COLUMNS, m, { patternSets: { squat: 6, push: 3, pull: 3 }, muscleGroupSets: {}, intentionSets: {}, formatCounts: {}, loadPrescriptionCounts: {}, equipment: [], totalSets: 12, estimatedMinutes: 60, meanFatigue: 0.5, highImpactShare: 0, sessions: 3, weeks: 1 });
    const col = m.columns.find((c) => c.name === 'patternSets')!;
    expect(v.slice(col.offset, col.offset + col.width).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });

  it('nearest neighbours share the movement pattern', () => {
    const store = { schema: 'fitness-applied-exercise-vectors-v1' as const, manifest, embedding: { provider: 'none', model: 'none', dimensions: 1, fields: [] }, ids: catalog.exercises.map((x) => x.id), structured: catalog.exercises.map((x) => encodeExercise(x, manifest)), text: catalog.exercises.map(() => [0]) };
    for (const id of ['barbell-full-squat', 'pullups', 'barbell-bench-press-medium-grip', 'barbell-deadlift']) {
      const top = similarExercises(store, id, { limit: 5, textWeight: 0 });
      const p = get(id).patterns[0]!;
      expect(top.filter((t) => get(t.id).patterns.includes(p)).length, id).toBeGreaterThanOrEqual(4);
    }
    const s = structuredSimilarity(manifest, store.structured[0]!, store.structured[0]!);
    expect(s.score).toBeCloseTo(1, 6);
  });

  it('local text embeddings are deterministic and find name matches', async () => {
    const provider = localHashingProvider(128);
    const small = { ...catalog, exercises: catalog.exercises.filter((x) => /squat|curl|row/i.test(x.name)).slice(0, 60) };
    const a = await buildExerciseVectors(small, provider);
    const b = await buildExerciseVectors(small, provider);
    expect(a.text).toEqual(b.text);
    const [q] = await provider.embed(['dumbbell bicep curl']);
    const hits = searchByText(a, q!, 3).map((h) => byId.get(h.id)!.name.toLowerCase());
    expect(hits.some((n) => n.includes('curl'))).toBe(true);
  });
});
