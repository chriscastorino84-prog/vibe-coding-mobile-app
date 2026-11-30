import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ExerciseCatalogSchema, type ExerciseCatalog } from '../src/ontology/exercise.js';
import type { ClientProfileInput, ProgramDraftInput } from '../src/program/schema.js';

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = join(here, '../../..');

let cached: ExerciseCatalog | undefined;
export function loadCatalog(): ExerciseCatalog {
  cached ??= ExerciseCatalogSchema.parse(JSON.parse(readFileSync(join(repoRoot, 'content/engine/exercises.json'), 'utf8')));
  return cached;
}
export const readJson = (rel: string) => JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'));

/* ---------- draft builders ---------- */

type AnySet = Record<string, unknown>;
export const fixed = (value: number) => ({ type: 'fixed' as const, value });
export const range = (min: number, max: number) => ({ type: 'range' as const, min, max });
export const set = (reps: unknown, load: unknown = { type: 'none' }, extra: AnySet = {}) => ({ reps, load, ...extra });
export const sets = (n: number, reps: unknown, load?: unknown, extra: AnySet = {}) => Array.from({ length: n }, () => set(reps, load, extra));
export const pct = (value: number) => ({ type: 'percent_1rm' as const, value });
export const lb = (value: number) => ({ type: 'absolute' as const, value });
export const rpe = (value: number) => ({ type: 'rpe' as const, value });
export const item = (id: string, exerciseId: string, s: unknown[], extra: AnySet = {}) => ({ id, exerciseId, sets: s, ...extra });
export const block = (id: string, role: string, format: string, items: unknown[], extra: AnySet = {}) => ({ id, role, format, items, ...extra });
export const session = (id: string, name: string, blocks: unknown[], extra: AnySet = {}) => ({ id, name, blocks, ...extra });

export function draft(id: string, rest: Partial<Record<keyof ProgramDraftInput, unknown>>): ProgramDraftInput {
  return {
    schema: 'fitness-applied-program-v2',
    id,
    name: id,
    version: '1.0.0',
    author: { kind: 'coach', id: 'coach-1', name: 'Test Coach' },
    audience: { level: 'intermediate' },
    units: { load: 'lb', distance: 'mi' },
    intentions: ['general_health'],
    schedule: { mode: 'rolling_sequence' },
    ...rest,
  } as ProgramDraftInput;
}

/* ---------- clients ---------- */

export const fullClient: ClientProfileInput = {
  id: 'client-full',
  units: { load: 'lb', distance: 'mi' },
  level: 'advanced',
  sex: 'male',
  ageYears: 35,
  bodyweightKg: 85,
  restingHr: 58,
  maxes: {
    'barbell-full-squat': { oneRmKg: 160, testedOn: '2026-11-01' },
    'barbell-bench-press-medium-grip': { oneRmKg: 110 },
    'barbell-deadlift': { oneRmKg: 190 },
    'standing-military-press': { oneRmKg: 70 },
    'front-barbell-squat': { oneRmKg: 130 },
    'romanian-deadlift': { fromSet: { loadKg: 100, reps: 8, rpe: 8 } },
    'power-clean': { oneRmKg: 100 },
    'push-press': { oneRmKg: 85 },
  },
  startDate: '2026-12-07',
};

export const minimalClient: ClientProfileInput = {
  id: 'client-minimal',
  units: { load: 'kg', distance: 'km' },
  level: 'beginner',
  equipment: ['dumbbell', 'kettlebell', 'resistance_band', 'pull_up_bar', 'bench', 'box', 'jump_rope'],
  avoid: { maxImpact: 'moderate' },
};
