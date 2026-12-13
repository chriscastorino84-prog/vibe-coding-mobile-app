/*
  Open slots: a line of a workout whose exercise has not been chosen yet.

  A coach sets a program up in two parts. Part one fixes the settings: length,
  cycles, training days, and the style and structure of every workout. Part
  two picks the exercises. Between the two the program is "blank": every week,
  workout, set and rest is known, but the exercise on each line is not.

  A blank line is written with OPEN_SLOT_ID as its exercise. The compiler
  treats it as a line with no muscles, no equipment and no max, keeps its sets,
  and flags it, so a blank program can be compiled, shown and exported but is
  never mistaken for a finished one.
*/
import type { Exercise } from '../ontology/exercise.js';

export const OPEN_SLOT_ID = 'open-slot';

export const OPEN_SLOT_EXERCISE: Exercise = {
  id: OPEN_SLOT_ID,
  name: 'Exercise not chosen yet',
  aliases: [],
  patterns: [],
  vector: 'none',
  qualities: [],
  planes: ['sagittal'],
  laterality: 'bilateral',
  modality: 'strength_training',
  primaryMuscles: [],
  secondaryMuscles: [],
  muscleGroups: { primary: [], secondary: [] },
  jointActions: [],
  equipment: ['none'],
  equipmentAnyOf: [],
  loadType: 'none',
  skill: 'beginner',
  impact: 'none',
  fatigue: 'very_low',
  contraction: 'dynamic',
  intentions: [],
  tracking: ['completed'],
  regressions: [],
  progressions: [],
  progressionSource: 'none',
  maxTestable: true,
  instructions: [],
  media: { images: [], videos: [] },
  provenance: { source: 'fitness-applied-engine', recordId: OPEN_SLOT_ID, revision: 'v1', license: 'Fitness Applied (owned)' },
  classification: { confidence: 1, method: 'authored', methodVersion: 'open-slot-v1', review: [] },
};
