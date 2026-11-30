import { z } from 'zod';
import * as V from './vocabularies.js';

const e = <U extends string, T extends Readonly<[U, ...U[]]>>(values: T) => z.enum(values);

export const ProvenanceSchema = z.object({
  source: z.string().min(1),
  recordId: z.string().min(1),
  revision: z.string().min(1),
  license: z.string().min(1),
  attribution: z.string().optional(),
});

export const ClassificationSchema = z.object({
  /** 0–1: how sure the classifier is. Coach-authored or reviewed records are 1. */
  confidence: z.number().min(0).max(1),
  method: z.enum(['rules', 'authored', 'reviewed', 'coach']),
  methodVersion: z.string(),
  /** Columns a human should check, with the reason. */
  review: z.array(z.object({ column: z.string(), reason: z.string() })),
});

/**
 * One exercise in the ontology. Every categorical column comes from a
 * controlled vocabulary; every column is encoded in the exercise vector.
 */
export const ExerciseSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/),
  name: z.string().min(1),
  aliases: z.array(z.string()),
  patterns: z.array(e(V.MOVEMENT_PATTERNS)),
  vector: e(V.MOVEMENT_VECTORS),
  qualities: z.array(e(V.MOVEMENT_QUALITIES)),
  planes: z.array(e(V.PLANES)).min(1),
  laterality: e(V.LATERALITY),
  modality: e(V.MODALITIES),
  primaryMuscles: z.array(e(V.MUSCLES)),
  secondaryMuscles: z.array(e(V.MUSCLES)),
  muscleGroups: z.object({
    primary: z.array(e(V.MUSCLE_GROUPS)),
    secondary: z.array(e(V.MUSCLE_GROUPS)),
  }),
  jointActions: z.array(e(V.JOINT_ACTIONS)),
  equipment: z.array(e(V.EQUIPMENT)).min(1),
  /** When non-empty, any one of these satisfies the requirement ("kettlebell or dumbbell"); the rest of `equipment` is still required. */
  equipmentAnyOf: z.array(e(V.EQUIPMENT)),
  loadType: e(V.LOAD_TYPES),
  skill: e(V.SKILL_LEVELS),
  impact: e(V.IMPACT_LEVELS),
  fatigue: e(V.FATIGUE_LEVELS),
  contraction: e(V.CONTRACTION_EMPHASES),
  intentions: z.array(e(V.INTENTIONS)),
  tracking: z.array(e(V.TRACKING_INPUTS)).min(1),
  /** Ids of easier and harder versions, when known. */
  regressions: z.array(z.string()),
  progressions: z.array(z.string()),
  /** Where the easier/harder links came from: none yet, derived from the vectors (needs review), or confirmed by a person. */
  progressionSource: z.enum(['none', 'derived', 'reviewed']),
  /** Whether %1RM / training-max prescriptions make sense for this exercise. */
  maxTestable: z.boolean(),
  instructions: z.array(z.string()),
  cue: z.string().optional(),
  media: z.object({
    images: z.array(z.string()),
    videos: z.array(z.object({ provider: z.string(), ref: z.string(), license: z.string() })),
  }),
  provenance: ProvenanceSchema,
  classification: ClassificationSchema,
});
export type Exercise = z.infer<typeof ExerciseSchema>;

export const ExerciseCatalogSchema = z.object({
  schemaVersion: z.literal('fitness-applied-exercise-catalog-v2'),
  vocabularyHash: z.string(),
  generatedAt: z.string(),
  exercises: z.array(ExerciseSchema),
});
export type ExerciseCatalog = z.infer<typeof ExerciseCatalogSchema>;
