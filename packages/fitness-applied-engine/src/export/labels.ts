/*
  Plain-language names for everything a coach sees in an export.

  The engine stores short codes ("emom", "accessory", "rpe"). A coach opening
  a spreadsheet should never have to decode one. Each map is typed against its
  vocabulary, so adding a value without a label fails the type check.
*/
import type { BlockFormat, BlockRole, Intention, MuscleGroup, PhaseType, ScoreType } from '../ontology/vocabularies.js';
import type { SetPrescription } from '../program/schema.js';

export const BLOCK_ROLE_LABELS: Record<BlockRole, string> = {
  warm_up: 'Warm-up', activation: 'Activation', skill: 'Skill practice', primary: 'Main lift', secondary: 'Second lift',
  accessory: 'Extra work', conditioning: 'Conditioning', finisher: 'Finisher', core: 'Core', mobility: 'Mobility',
  cool_down: 'Cool-down', test: 'Test',
};

/** Name and one-line meaning for each way a block can be run. */
export const BLOCK_FORMAT_LABELS: Record<BlockFormat, { name: string; meaning: string }> = {
  straight_sets: { name: 'Sets with rest', meaning: 'Do every set of one exercise, resting between sets, before moving on.' },
  superset: { name: 'Superset', meaning: 'Two exercises back to back, then rest. Repeat for each set.' },
  giant_set: { name: 'Giant set', meaning: 'Three or more exercises back to back, then rest. Repeat for each set.' },
  circuit: { name: 'Circuit', meaning: 'Go through every exercise once in order. That is one round. Repeat for the rounds listed.' },
  complex: { name: 'Complex', meaning: 'Several lifts in a row with the same weight, without putting it down.' },
  cluster: { name: 'Cluster sets', meaning: 'One set broken into small groups of reps with very short rests inside the set.' },
  rest_pause: { name: 'Rest-pause', meaning: 'Go close to failure, rest a few breaths, and go again with the same weight.' },
  drop_set: { name: 'Drop set', meaning: 'After a set, lower the weight and keep going with no rest.' },
  myo_reps: { name: 'Myo-reps', meaning: 'One longer set, then several very short sets with a few breaths between.' },
  pyramid: { name: 'Pyramid', meaning: 'The weight goes up and the reps go down each set.' },
  reverse_pyramid: { name: 'Reverse pyramid', meaning: 'The heaviest set comes first. The weight goes down and the reps go up.' },
  wave: { name: 'Wave', meaning: 'Sets rise in weight, drop back, then rise again a little higher.' },
  contrast: { name: 'Contrast pair', meaning: 'A heavy lift followed by a fast, light or jumping move.' },
  emom: { name: 'Every minute (EMOM)', meaning: 'Start the listed work at the top of each time window. Rest for whatever time is left.' },
  alternating_emom: { name: 'Alternating EMOM', meaning: 'A different exercise each time window, taking turns in order.' },
  every_x_minutes: { name: 'Every few minutes', meaning: 'Start the listed work at the top of each time window. The window is longer than a minute.' },
  amrap: { name: 'AMRAP', meaning: 'As many rounds or reps as possible before the clock runs out.' },
  for_time: { name: 'For time', meaning: 'Finish all the work as fast as possible. The score is the time.' },
  rounds_for_time: { name: 'Rounds for time', meaning: 'Finish the listed rounds as fast as possible. The score is the time.' },
  chipper: { name: 'Chipper', meaning: 'A long list of work done once through, in order, for time.' },
  ladder: { name: 'Ladder', meaning: 'Reps climb or fall by a set step each round.' },
  death_by: { name: 'Death by', meaning: 'Add reps every minute until the work no longer fits in the minute.' },
  tabata: { name: 'Tabata', meaning: 'Short hard work and shorter rest, repeated. The classic is 20 seconds on, 10 off, 8 times.' },
  intervals: { name: 'Intervals', meaning: 'Timed work, timed rest, repeated for the rounds listed.' },
  density: { name: 'Density block', meaning: 'As much quality work as possible inside a fixed time.' },
  max_effort_test: { name: 'Max test', meaning: 'Work up to the heaviest weight possible for the reps listed.' },
  time_trial: { name: 'Time trial', meaning: 'Cover the distance as fast as possible, or go as far as possible in the time.' },
  steady_state: { name: 'Steady cardio', meaning: 'One even effort for the whole time or distance.' },
  zone_cardio: { name: 'Heart-rate zone cardio', meaning: 'Hold the heart-rate zone listed for the whole time or distance.' },
  flow: { name: 'Mobility flow', meaning: 'Move through the positions without stopping.' },
  timed_holds: { name: 'Timed holds', meaning: 'Hold each position for the time listed.' },
  skill_practice: { name: 'Skill practice', meaning: 'Practice for quality. Stop before form breaks down.' },
  partner: { name: 'Partner workout', meaning: 'Done with a partner, sharing or taking turns at the work.' },
  free_text: { name: 'Written instructions', meaning: 'The coach wrote this part out in words. See the Notes column.' },
};

export const PHASE_TYPE_LABELS: Record<PhaseType, string> = {
  general: 'General training', accumulation: 'Build up (more work)', intensification: 'Go heavier', realization: 'Peak',
  hypertrophy: 'Muscle building', strength: 'Strength', power: 'Power', peaking: 'Peak', taper: 'Taper (ease off before a test or event)',
  deload: 'Lighter weeks', testing: 'Testing', transition: 'Transition (easy weeks between programs)', base: 'Endurance base',
  build: 'Build', maintenance: 'Maintenance',
};

export const INTENTION_LABELS: Record<Intention, string> = {
  max_strength: 'Strength', hypertrophy: 'Muscle building', power: 'Power', speed: 'Speed', muscular_endurance: 'Muscular endurance',
  aerobic_endurance: 'Endurance', anaerobic_capacity: 'Hard intervals', conditioning: 'Conditioning', mobility: 'Mobility',
  flexibility: 'Flexibility', stability: 'Stability', balance: 'Balance', skill: 'Skill', body_composition: 'Body composition',
  general_health: 'General health', warm_up: 'Warm-up', cool_down: 'Cool-down', recovery: 'Recovery', testing: 'Testing',
  sport_specific: 'Sport practice',
};

export const SCORE_LABELS: Record<ScoreType, string> = {
  none: 'Not scored', time: 'Time to finish', rounds_reps: 'Rounds and reps finished', reps: 'Total reps', load: 'Weight lifted',
  distance: 'Distance covered', calories: 'Calories', points: 'Points', completed: 'Done or not done',
};

export const SET_KIND_LABELS: Record<SetPrescription['kind'], string> = {
  working: 'Working set', warmup: 'Warm-up set', top: 'Top set (heaviest)', backoff: 'Back-off set (lighter, after the top set)',
  drop: 'Drop set', cluster: 'Cluster set', test: 'Test', amrap: 'As many reps as possible',
};

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Chest', upper_back: 'Upper back', lats: 'Lats', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms',
  core: 'Core', lower_back: 'Lower back', glutes: 'Glutes', quadriceps: 'Quads', hamstrings: 'Hamstrings', adductors: 'Inner thigh',
  abductors: 'Outer hip', calves: 'Calves', neck: 'Neck', hip_flexors: 'Hip flexors', shins: 'Shins',
};

/** "resistance_band" → "Resistance band". For open lists (equipment, movement patterns) that read fine once tidied. */
export const tidy = (code: string): string => { const s = code.replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };

/** The mark used in every sheet for "this does not apply here". Never an empty cell. */
export const NA = '—';
