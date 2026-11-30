/*
  Column sets: which columns each entity has and how each is encoded.
  Every field of the record appears here — encoded, embedded or excluded with a reason.
*/
import type { Exercise } from '../ontology/exercise.js';
import * as V from '../ontology/vocabularies.js';
import type { ColumnSet } from './encode.js';

export const EXERCISE_COLUMNS: ColumnSet = {
  entity: 'exercise',
  columns: [
    { name: 'id', kind: 'excluded', reason: 'identity' },
    { name: 'name', kind: 'embedding', fields: ['name', 'aliases'], get: (x: Exercise) => [x.name, ...x.aliases].join('; ') },
    { name: 'aliases', kind: 'excluded', reason: 'embedded with name' },
    { name: 'patterns', kind: 'multihot', vocab: V.MOVEMENT_PATTERNS, weight: 3, get: (x: Exercise) => x.patterns },
    { name: 'vector', kind: 'onehot', vocab: V.MOVEMENT_VECTORS, weight: 1.5, get: (x: Exercise) => x.vector },
    { name: 'qualities', kind: 'multihot', vocab: V.MOVEMENT_QUALITIES, weight: 1, get: (x: Exercise) => x.qualities },
    { name: 'planes', kind: 'multihot', vocab: V.PLANES, weight: 0.5, get: (x: Exercise) => x.planes },
    { name: 'laterality', kind: 'onehot', vocab: V.LATERALITY, weight: 0.75, get: (x: Exercise) => x.laterality },
    { name: 'modality', kind: 'onehot', vocab: V.MODALITIES, weight: 0.75, get: (x: Exercise) => x.modality },
    { name: 'primaryMuscles', kind: 'multihot', vocab: V.MUSCLES, weight: 2, get: (x: Exercise) => x.primaryMuscles },
    { name: 'secondaryMuscles', kind: 'multihot', vocab: V.MUSCLES, weight: 0.75, get: (x: Exercise) => x.secondaryMuscles },
    { name: 'primaryGroups', kind: 'multihot', vocab: V.MUSCLE_GROUPS, weight: 2.5, get: (x: Exercise) => x.muscleGroups.primary },
    { name: 'secondaryGroups', kind: 'multihot', vocab: V.MUSCLE_GROUPS, weight: 1, get: (x: Exercise) => x.muscleGroups.secondary },
    { name: 'jointActions', kind: 'multihot', vocab: V.JOINT_ACTIONS, weight: 2, get: (x: Exercise) => x.jointActions },
    { name: 'equipment', kind: 'multihot', vocab: V.EQUIPMENT, weight: 1, get: (x: Exercise) => x.equipment },
    { name: 'equipmentAnyOf', kind: 'multihot', vocab: V.EQUIPMENT, weight: 0.25, get: (x: Exercise) => x.equipmentAnyOf },
    { name: 'loadType', kind: 'onehot', vocab: V.LOAD_TYPES, weight: 1, get: (x: Exercise) => x.loadType },
    { name: 'skill', kind: 'ordinal', vocab: V.SKILL_LEVELS, weight: 0.75, get: (x: Exercise) => x.skill },
    { name: 'impact', kind: 'ordinal', vocab: V.IMPACT_LEVELS, weight: 0.75, get: (x: Exercise) => x.impact },
    { name: 'fatigue', kind: 'ordinal', vocab: V.FATIGUE_LEVELS, weight: 0.75, get: (x: Exercise) => x.fatigue },
    { name: 'contraction', kind: 'onehot', vocab: V.CONTRACTION_EMPHASES, weight: 0.75, get: (x: Exercise) => x.contraction },
    { name: 'intentions', kind: 'multihot', vocab: V.INTENTIONS, weight: 1, get: (x: Exercise) => x.intentions },
    { name: 'tracking', kind: 'multihot', vocab: V.TRACKING_INPUTS, weight: 0.5, get: (x: Exercise) => x.tracking },
    { name: 'regressionCount', kind: 'numeric', min: 0, max: 10, scale: 'linear', weight: 0, get: (x: Exercise) => x.regressions.length },
    { name: 'progressionCount', kind: 'numeric', min: 0, max: 10, scale: 'linear', weight: 0, get: (x: Exercise) => x.progressions.length },
    { name: 'maxTestable', kind: 'boolean', weight: 0.25, get: (x: Exercise) => x.maxTestable },
    { name: 'instructions', kind: 'embedding', fields: ['instructions', 'cue'], get: (x: Exercise) => [x.cue ?? '', ...x.instructions].join(' ') },
    { name: 'progressionSource', kind: 'excluded', reason: 'review status of the easier/harder links, not a training feature' },
    { name: 'cue', kind: 'excluded', reason: 'embedded with instructions' },
    { name: 'mediaCount', kind: 'numeric', min: 0, max: 10, scale: 'linear', weight: 0, get: (x: Exercise) => x.media.images.length + x.media.videos.length },
    { name: 'provenance', kind: 'excluded', reason: 'source and license, not a training feature' },
    { name: 'confidence', kind: 'numeric', min: 0, max: 1, scale: 'linear', weight: 0, get: (x: Exercise) => x.classification.confidence },
  ],
};

/** Session and program vectors: how the work is distributed, not what it is called. */
export type WorkloadProfile = {
  patternSets: Partial<Record<V.MovementPattern, number>>;
  muscleGroupSets: Partial<Record<V.MuscleGroup, number>>;
  intentionSets: Partial<Record<V.Intention, number>>;
  formatCounts: Partial<Record<V.BlockFormat, number>>;
  loadPrescriptionCounts: Partial<Record<V.LoadPrescription, number>>;
  equipment: V.Equipment[];
  totalSets: number;
  estimatedMinutes: number;
  meanFatigue: number;
  highImpactShare: number;
  sessions: number;
  weeks: number;
};

export const WORKLOAD_COLUMNS: ColumnSet = {
  entity: 'workload',
  columns: [
    { name: 'patternSets', kind: 'distribution', vocab: V.MOVEMENT_PATTERNS, weight: 3, get: (w: WorkloadProfile) => w.patternSets },
    { name: 'muscleGroupSets', kind: 'distribution', vocab: V.MUSCLE_GROUPS, weight: 2.5, get: (w: WorkloadProfile) => w.muscleGroupSets },
    { name: 'intentionSets', kind: 'distribution', vocab: V.INTENTIONS, weight: 2, get: (w: WorkloadProfile) => w.intentionSets },
    { name: 'formatCounts', kind: 'distribution', vocab: V.BLOCK_FORMATS, weight: 1.5, get: (w: WorkloadProfile) => w.formatCounts },
    { name: 'loadPrescriptionCounts', kind: 'distribution', vocab: V.LOAD_PRESCRIPTIONS, weight: 1, get: (w: WorkloadProfile) => w.loadPrescriptionCounts },
    { name: 'equipment', kind: 'multihot', vocab: V.EQUIPMENT, weight: 1, get: (w: WorkloadProfile) => w.equipment },
    { name: 'totalSets', kind: 'numeric', min: 0, max: 2000, scale: 'log', weight: 0.5, get: (w: WorkloadProfile) => w.totalSets },
    { name: 'estimatedMinutes', kind: 'numeric', min: 0, max: 6000, scale: 'log', weight: 0.5, get: (w: WorkloadProfile) => w.estimatedMinutes },
    { name: 'meanFatigue', kind: 'numeric', min: 0, max: 1, scale: 'linear', weight: 0.5, get: (w: WorkloadProfile) => w.meanFatigue },
    { name: 'highImpactShare', kind: 'numeric', min: 0, max: 1, scale: 'linear', weight: 0.5, get: (w: WorkloadProfile) => w.highImpactShare },
    { name: 'sessions', kind: 'numeric', min: 0, max: 400, scale: 'log', weight: 0.25, get: (w: WorkloadProfile) => w.sessions },
    { name: 'weeks', kind: 'numeric', min: 0, max: 104, scale: 'log', weight: 0.25, get: (w: WorkloadProfile) => w.weeks },
  ],
};
