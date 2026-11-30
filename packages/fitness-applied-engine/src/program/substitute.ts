/*
  Substitution: when an exercise doesn't suit a client (equipment, avoid
  rules, impact limit), rank replacements by vector similarity among the
  exercises that do suit them. Coach-approved substitutes are tried first.
*/
import type { Exercise, ExerciseCatalog } from '../ontology/exercise.js';
import { IMPACT_LEVELS, SKILL_LEVELS, type Equipment } from '../ontology/vocabularies.js';
import { encodeExercise, exerciseManifest, similarExercises, type ExerciseVectorStore } from '../vectors/store.js';
import type { ClientProfile } from './schema.js';

export type FitIssue = { code: 'equipment_unavailable' | 'avoided_exercise' | 'avoided_pattern' | 'avoided_joint_action' | 'impact_limit' | 'skill_above_level'; detail: string; blocking: boolean };

/** Equipment everyone has. */
const ALWAYS: ReadonlySet<Equipment> = new Set<Equipment>(['none', 'track_or_road', 'mat']);

export function fitIssues(x: Exercise, client: ClientProfile): FitIssue[] {
  const issues: FitIssue[] = [];
  if (client.equipment.length > 0) {
    const have = new Set<Equipment>([...client.equipment, ...ALWAYS]);
    const anyOf = x.equipmentAnyOf ?? [];
    const missing = x.equipment.filter((e) => !anyOf.includes(e) && !have.has(e));
    if (anyOf.length && !anyOf.some((e) => have.has(e))) missing.push(anyOf.join(' or ') as Equipment);
    if (missing.length) issues.push({ code: 'equipment_unavailable', detail: `needs ${missing.join(', ')}`, blocking: true });
  }
  if (client.avoid.exercises.includes(x.id)) issues.push({ code: 'avoided_exercise', detail: 'on the client\'s avoid list', blocking: true });
  const pats = x.patterns.filter((p) => client.avoid.patterns.includes(p));
  if (pats.length) issues.push({ code: 'avoided_pattern', detail: `${pats.join(', ')} pattern is on the avoid list`, blocking: true });
  const ja = x.jointActions.filter((j) => client.avoid.jointActions.includes(j));
  if (ja.length) issues.push({ code: 'avoided_joint_action', detail: `${ja.join(', ')} is on the avoid list`, blocking: true });
  if (client.avoid.maxImpact && IMPACT_LEVELS.indexOf(x.impact) > IMPACT_LEVELS.indexOf(client.avoid.maxImpact)) issues.push({ code: 'impact_limit', detail: `${x.impact} impact is above the client's ${client.avoid.maxImpact} limit`, blocking: true });
  if (SKILL_LEVELS.indexOf(x.skill) > SKILL_LEVELS.indexOf(client.level)) issues.push({ code: 'skill_above_level', detail: `${x.skill} skill for a ${client.level} client`, blocking: false });
  return issues;
}

/** Structured-only store built from the catalog, for when no prebuilt store is supplied. */
export function structuredStore(catalog: ExerciseCatalog): ExerciseVectorStore {
  const manifest = exerciseManifest();
  return {
    schema: 'fitness-applied-exercise-vectors-v1',
    manifest,
    embedding: { provider: 'none', model: 'none', dimensions: 1, fields: [] },
    ids: catalog.exercises.map((x) => x.id),
    structured: catalog.exercises.map((x) => encodeExercise(x, manifest)),
    text: catalog.exercises.map(() => [0]),
  };
}

export type SubstituteOption = { exerciseId: string; name: string; score: number; why: string[]; coachApproved: boolean };

export function findSubstitutes(x: Exercise, client: ClientProfile, byId: Map<string, Exercise>, store: ExerciseVectorStore, approved: string[], limit = 3): SubstituteOption[] {
  const fits = (id: string) => { const e = byId.get(id); return !!e && fitIssues(e, client).every((i) => !i.blocking); };
  /** A swap must train the same thing: same pattern (or primary muscle group), same kind of work. */
  const sameJob = (id: string) => {
    const e = byId.get(id)!;
    if (x.modality === 'monostructural') return e.modality === 'monostructural';
    if (e.modality === 'monostructural' || e.modality === 'stretching' || e.modality === 'mobility') return x.modality === e.modality;
    if ((x.contraction === 'isometric') !== (e.contraction === 'isometric')) return false;
    if (x.patterns.length) return e.patterns.some((p) => x.patterns.includes(p));
    return e.muscleGroups.primary.some((g) => x.muscleGroups.primary.includes(g)) || e.qualities.some((q) => x.qualities.includes(q) && q !== 'isolation');
  };
  const ok = (id: string) => fits(id) && sameJob(id);
  const out: SubstituteOption[] = [];
  for (const id of approved) {
    if (fits(id)) out.push({ exerciseId: id, name: byId.get(id)!.name, score: 1, why: ['coach-approved substitute'], coachApproved: true });
  }
  if (out.length < limit && store.ids.includes(x.id)) {
    const textWeight = store.embedding.provider === 'none' ? 0 : 0.15;
    // Pattern and muscles matter most for a swap; equipment matters least (it's the reason for the swap).
    const sims = similarExercises(store, x.id, { limit: limit * 3, textWeight, columnWeights: { equipment: 0.2, loadType: 0.5, modality: 0.3 }, filter: (id) => ok(id) && !approved.includes(id) });
    for (const s of sims) {
      if (out.length >= limit) break;
      const top = Object.entries(s.structured.byColumn).filter(([, v]) => v >= 0.99).map(([k]) => k);
      const why = ['patterns', 'primaryGroups', 'jointActions', 'vector', 'primaryMuscles'].filter((k) => top.includes(k)).map((k) => `same ${k.replace(/([A-Z])/g, ' $1').toLowerCase()}`);
      out.push({ exerciseId: s.id, name: byId.get(s.id)!.name, score: Math.round(s.score * 1000) / 1000, why: why.length ? why : ['closest overall match'], coachApproved: false });
    }
  }
  return out;
}
