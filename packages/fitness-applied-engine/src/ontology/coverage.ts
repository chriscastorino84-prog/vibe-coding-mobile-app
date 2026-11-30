/*
  Movement coverage reference: the complete list of movements the catalog must
  be able to program, independent of what the catalog currently holds.

  Each requirement resolves to one of three states:
    covered           at least `min` exercises satisfy it
    gap               the ontology can express it, but too few exercises do
    not_representable the vocabulary has no value for it yet (the engine
                      cannot even tag an exercise with it)

  "Every movement is coverable" is true only when no requirement is in the
  second or third state. scripts/coverage-audit.ts writes the report.
*/
import type { Exercise } from './exercise.js';
import { STANDALONE } from './progressions.js';
import {
  JOINT_ACTIONS, MOVEMENT_PATTERNS, MOVEMENT_QUALITIES, MUSCLES, MUSCLE_GROUPS,
  type JointAction, type LoadType, type MovementPattern, type MovementVector,
} from './vocabularies.js';

export type CoverageState = 'covered' | 'gap' | 'not_representable' | 'not_applicable';
export type CoverageRow = { section: string; requirement: string; state: CoverageState; count: number; min: number; examples: string[]; note?: string };

/** Every action at every joint (standard kinesiology), mapped to the vocabulary value that expresses it — or null. */
export const JOINT_ACTION_REFERENCE: Array<{ joint: string; action: string; vocab: JointAction | null; note?: string }> = [
  { joint: 'Neck', action: 'flexion', vocab: 'neck_flexion' },
  { joint: 'Neck', action: 'extension', vocab: 'neck_extension' },
  { joint: 'Neck', action: 'lateral flexion', vocab: 'neck_lateral_flexion' },
  { joint: 'Neck', action: 'rotation', vocab: 'neck_rotation' },
  { joint: 'Scapula', action: 'elevation', vocab: 'scapular_elevation' },
  { joint: 'Scapula', action: 'depression', vocab: 'scapular_depression' },
  { joint: 'Scapula', action: 'retraction', vocab: 'scapular_retraction' },
  { joint: 'Scapula', action: 'protraction', vocab: 'scapular_protraction' },
  { joint: 'Scapula', action: 'upward rotation', vocab: 'scapular_upward_rotation' },
  { joint: 'Scapula', action: 'downward rotation', vocab: 'scapular_downward_rotation' },
  { joint: 'Shoulder', action: 'flexion', vocab: 'shoulder_flexion' },
  { joint: 'Shoulder', action: 'extension', vocab: 'shoulder_extension' },
  { joint: 'Shoulder', action: 'abduction', vocab: 'shoulder_abduction' },
  { joint: 'Shoulder', action: 'adduction', vocab: 'shoulder_adduction' },
  { joint: 'Shoulder', action: 'horizontal abduction', vocab: 'shoulder_horizontal_abduction' },
  { joint: 'Shoulder', action: 'horizontal adduction', vocab: 'shoulder_horizontal_adduction' },
  { joint: 'Shoulder', action: 'internal rotation', vocab: 'shoulder_internal_rotation' },
  { joint: 'Shoulder', action: 'external rotation', vocab: 'shoulder_external_rotation' },
  { joint: 'Elbow', action: 'flexion', vocab: 'elbow_flexion' },
  { joint: 'Elbow', action: 'extension', vocab: 'elbow_extension' },
  { joint: 'Forearm', action: 'pronation', vocab: 'forearm_pronation' },
  { joint: 'Forearm', action: 'supination', vocab: 'forearm_supination' },
  { joint: 'Wrist', action: 'flexion', vocab: 'wrist_flexion' },
  { joint: 'Wrist', action: 'extension', vocab: 'wrist_extension' },
  { joint: 'Wrist', action: 'radial deviation', vocab: 'wrist_radial_deviation' },
  { joint: 'Wrist', action: 'ulnar deviation', vocab: 'wrist_ulnar_deviation' },
  { joint: 'Hand', action: 'grip', vocab: 'grip' },
  { joint: 'Spine', action: 'flexion', vocab: 'spinal_flexion' },
  { joint: 'Spine', action: 'extension', vocab: 'spinal_extension' },
  { joint: 'Spine', action: 'lateral flexion', vocab: 'spinal_lateral_flexion' },
  { joint: 'Spine', action: 'rotation', vocab: 'spinal_rotation' },
  { joint: 'Spine', action: 'stabilization (bracing)', vocab: 'spinal_stabilization' },
  { joint: 'Hip', action: 'flexion', vocab: 'hip_flexion' },
  { joint: 'Hip', action: 'extension', vocab: 'hip_extension' },
  { joint: 'Hip', action: 'abduction', vocab: 'hip_abduction' },
  { joint: 'Hip', action: 'adduction', vocab: 'hip_adduction' },
  { joint: 'Hip', action: 'internal rotation', vocab: 'hip_internal_rotation' },
  { joint: 'Hip', action: 'external rotation', vocab: 'hip_external_rotation' },
  { joint: 'Knee', action: 'flexion', vocab: 'knee_flexion' },
  { joint: 'Knee', action: 'extension', vocab: 'knee_extension' },
  { joint: 'Ankle', action: 'plantarflexion', vocab: 'ankle_plantarflexion' },
  { joint: 'Ankle', action: 'dorsiflexion', vocab: 'ankle_dorsiflexion' },
  { joint: 'Ankle', action: 'inversion', vocab: 'ankle_inversion' },
  { joint: 'Ankle', action: 'eversion', vocab: 'ankle_eversion' },
];

const LOAD_FAMILIES: Array<{ name: string; types: LoadType[] }> = [
  { name: 'bodyweight', types: ['bodyweight', 'assisted_bodyweight'] },
  { name: 'free weight', types: ['external_free_weight', 'implement'] },
  { name: 'machine or cable', types: ['external_machine'] },
  { name: 'band', types: ['band'] },
];

const PATTERN_VARIANTS: Array<{ pattern: MovementPattern; vector?: MovementVector; label: string }> = [
  { pattern: 'squat', label: 'Squat' }, { pattern: 'hinge', label: 'Hinge' }, { pattern: 'lunge', label: 'Lunge' },
  { pattern: 'push', vector: 'horizontal', label: 'Push — horizontal' }, { pattern: 'push', vector: 'vertical', label: 'Push — vertical' },
  { pattern: 'pull', vector: 'horizontal', label: 'Pull — horizontal' }, { pattern: 'pull', vector: 'vertical', label: 'Pull — vertical' },
  { pattern: 'rotate', label: 'Rotate' }, { pattern: 'carry_gait', label: 'Carry / gait' },
];

const pretty = (s: string) => s.replace(/_/g, ' ');

/**
 * Requirements that do not make sense for a given body part, with the reason. Listed so the report shows
 * them openly instead of padding the catalog with exercises nobody would program. Owner can overrule any of these.
 */
export const NOT_APPLICABLE: Record<string, string> = {
  'Muscle groups|neck — compound': 'Neck training is single-joint work; the only multi-joint options (bridges) are not exercises to offer by default.',
};

export function auditCoverage(exercises: Exercise[], min = 3): CoverageRow[] {
  const rows: CoverageRow[] = [];
  const row = (section: string, requirement: string, hits: Exercise[], need = min, note?: string): void => {
    const exempt = NOT_APPLICABLE[`${section}|${requirement}`];
    if (exempt && hits.length < need) { rows.push({ section, requirement, state: 'not_applicable', count: hits.length, min: need, examples: [], note: exempt }); return; }
    rows.push({ section, requirement, state: hits.length >= need ? 'covered' : 'gap', count: hits.length, min: need, examples: hits.slice(0, 3).map((x) => x.name), ...(note ? { note } : {}) });
  };

  // 1. Every action at every joint.
  for (const j of JOINT_ACTION_REFERENCE) {
    if (j.vocab === null) {
      rows.push({ section: 'Joint actions', requirement: `${j.joint} ${j.action}`, state: 'not_representable', count: 0, min, examples: [], note: j.note ?? 'no vocabulary value' });
      continue;
    }
    row('Joint actions', `${j.joint} ${j.action}`, exercises.filter((x) => x.jointActions.includes(j.vocab!)));
  }
  const referenced = new Set(JOINT_ACTION_REFERENCE.map((j) => j.vocab));
  for (const v of JOINT_ACTIONS) if (!referenced.has(v)) row('Joint actions', `${pretty(v)} (combined value)`, exercises.filter((x) => x.jointActions.includes(v)), min, 'combined value; should be split into the two directions');

  // 2. Every pattern variation, one-sided and two-sided, across every kind of resistance.
  for (const p of PATTERN_VARIANTS) {
    const base = exercises.filter((x) => x.patterns.includes(p.pattern) && (p.vector ? x.vector === p.vector : true));
    row('Movement patterns', p.label, base);
    row('Movement patterns', `${p.label} — one side at a time`, base.filter((x) => x.laterality !== 'bilateral'), 1);
    for (const f of LOAD_FAMILIES) {
      if (p.pattern === 'carry_gait' && (f.name === 'machine or cable' || f.name === 'band')) continue;
      row('Movement patterns', `${p.label} — ${f.name}`, base.filter((x) => f.types.includes(x.loadType)), 1);
    }
    row('Movement patterns', `${p.label} — beginner`, base.filter((x) => x.skill === 'beginner'), 1);
  }
  for (const p of MOVEMENT_PATTERNS) if (!PATTERN_VARIANTS.some((v) => v.pattern === p)) row('Movement patterns', pretty(p), exercises.filter((x) => x.patterns.includes(p)));

  // 3. Every movement quality (anti-rotation, jump, throw, crawl…).
  for (const q of MOVEMENT_QUALITIES) row('Movement qualities', pretty(q), exercises.filter((x) => x.qualities.includes(q)));

  // 4. Every muscle group: direct work, compound and isolation, with and without equipment, for strength and for a beginner.
  for (const g of MUSCLE_GROUPS) {
    const direct = exercises.filter((x) => x.muscleGroups.primary.includes(g) && x.modality !== 'stretching' && x.modality !== 'mobility');
    const label = pretty(g);
    row('Muscle groups', `${label} — direct exercises`, direct, 5);
    row('Muscle groups', `${label} — compound`, direct.filter((x) => !x.qualities.includes('isolation')), 1);
    row('Muscle groups', `${label} — isolation`, direct.filter((x) => x.qualities.includes('isolation')), 1);
    row('Muscle groups', `${label} — no equipment`, direct.filter((x) => x.equipment.every((e) => e === 'none')), 1);
    row('Muscle groups', `${label} — loadable (can be progressed with weight)`, direct.filter((x) => ['external_free_weight', 'external_machine', 'implement', 'band'].includes(x.loadType)), 1);
    row('Muscle groups', `${label} — beginner`, direct.filter((x) => x.skill === 'beginner'), 1);
    row('Muscle groups', `${label} — stretch or mobility`, exercises.filter((x) => (x.modality === 'stretching' || x.modality === 'mobility') && (x.muscleGroups.primary.includes(g) || x.muscleGroups.secondary.includes(g))), 1);
  }

  // 5. Every individual muscle appears as a primary mover somewhere.
  for (const m of MUSCLES) row('Muscles', pretty(m), exercises.filter((x) => x.primaryMuscles.includes(m)), 1);

  // 6. Every exercise has an easier and a harder version to move to.
  const linkable = exercises.filter((x) => x.modality !== 'stretching' && x.modality !== 'mobility' && !STANDALONE[x.id]);
  const standalone = exercises.filter((x) => STANDALONE[x.id]).length;
  row('Progression paths', 'exercises with an easier or harder version linked', linkable.filter((x) => x.regressions.length + x.progressions.length > 0), linkable.length,
    `Links are a first pass derived from the data and still need review (progression-review.md). ${standalone} exercises are listed as standalone with a reason.`);
  return rows;
}

export function coverageSummary(rows: CoverageRow[]): Record<CoverageState, number> & { total: number } {
  const s = { covered: 0, gap: 0, not_representable: 0, not_applicable: 0, total: rows.length };
  for (const r of rows) s[r.state] += 1;
  return s;
}
