/*
  Program file v2.

  A coach (or the Fitness Applied team) writes a ProgramDraft. The compiler
  turns it plus a ClientProfile into a ResolvedProgram that every runtime reads
  (app, coach portal, website, print). Every categorical value comes from the
  controlled vocabularies; there are no free-form `unknown` fields.

    program → phases → (weeks) → sessions → blocks → items → sets
*/
import { z } from 'zod';
import * as V from '../ontology/vocabularies.js';

const en = <U extends string, T extends Readonly<[U, ...U[]]>>(values: T) => z.enum(values);
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, 'ids use letters, digits, - _ .');
const pos = z.number().positive();
const nonneg = z.number().min(0);
const posInt = z.number().int().positive();

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/* ---------- set prescription ---------- */

export const RepsSchema = z.object({
  type: en(V.REP_TYPES),
  value: posInt.optional(),
  min: posInt.optional(),
  max: posInt.optional(),
  /** Per-round reps for per_round_scheme, e.g. 21-15-9. */
  scheme: z.array(posInt).min(1).optional(),
  seconds: pos.optional(),
  /** Distance in the program's authored distance unit. */
  distance: pos.optional(),
  calories: pos.optional(),
}).superRefine((r, ctx) => {
  const need = (cond: boolean, msg: string) => { if (!cond) ctx.addIssue({ code: 'custom', message: msg }); };
  switch (r.type) {
    case 'fixed': case 'each_side': need(r.value !== undefined || r.seconds !== undefined, `${r.type} reps need value (or seconds for a hold)`); break;
    case 'range': need(r.min !== undefined && r.max !== undefined && r.min <= r.max, 'range needs min ≤ max'); break;
    case 'amrap_with_minimum': need(r.min !== undefined, 'amrap_with_minimum needs min'); break;
    case 'duration': need(r.seconds !== undefined, 'duration needs seconds'); break;
    case 'distance': case 'max_distance': if (r.type === 'distance') need(r.distance !== undefined, 'distance needs distance'); break;
    case 'calories': need(r.calories !== undefined, 'calories needs calories'); break;
    case 'per_round_scheme': need(!!r.scheme, 'per_round_scheme needs scheme'); break;
    default: break;
  }
});
export type Reps = z.infer<typeof RepsSchema>;

export const LoadSchema = z.object({
  type: en(V.LOAD_PRESCRIPTIONS),
  /** Meaning depends on type: absolute load (authored unit), percent (0–150), RPE (1–10), RIR (0–10), percent of bodyweight, assistance load. */
  value: z.number().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  /** rx_by_sex: loads in the authored unit. */
  men: pos.optional(),
  women: pos.optional(),
  /** relative_to_previous: change from the previous set of the same item. */
  deltaPercent: z.number().optional(),
  deltaAbsolute: z.number().optional(),
  band: z.string().optional(),
}).superRefine((l, ctx) => {
  const need = (cond: boolean, msg: string) => { if (!cond) ctx.addIssue({ code: 'custom', message: msg }); };
  switch (l.type) {
    case 'absolute': case 'assistance': case 'percent_bodyweight': case 'top_set_percent': need(l.value !== undefined && l.value > 0, `${l.type} needs a positive value`); break;
    case 'percent_1rm': case 'percent_training_max': need((l.value ?? l.min) !== undefined, `${l.type} needs value or min/max`); if (l.value !== undefined) need(l.value > 0 && l.value <= 150, 'percent must be 0–150'); break;
    case 'rpe': need((l.value ?? l.min) !== undefined, 'rpe needs value'); if (l.value !== undefined) need(l.value >= 1 && l.value <= 10, 'RPE must be 1–10'); break;
    case 'rir': need(l.value !== undefined && l.value >= 0 && l.value <= 10, 'RIR must be 0–10'); break;
    case 'rx_by_sex': need(l.men !== undefined || l.women !== undefined, 'rx_by_sex needs men and/or women loads'); break;
    case 'relative_to_previous': need(l.deltaPercent !== undefined || l.deltaAbsolute !== undefined, 'relative_to_previous needs deltaPercent or deltaAbsolute'); break;
    case 'band': need(!!l.band, 'band needs a band label'); break;
    default: break;
  }
});
export type Load = z.infer<typeof LoadSchema>;

export const IntensitySchema = z.object({
  type: en(V.INTENSITY_TARGETS),
  zone: z.number().int().min(1).max(5).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  /** Pace in seconds per authored distance unit. */
  paceSeconds: pos.optional(),
  watts: pos.optional(),
}).superRefine((i, ctx) => {
  if (i.type === 'hr_zone' && i.zone === undefined) ctx.addIssue({ code: 'custom', message: 'hr_zone needs zone' });
  if ((i.type === 'percent_hr_max' || i.type === 'percent_hr_reserve' || i.type === 'percent_max_effort' || i.type === 'rpe_cr10') && i.min === undefined) ctx.addIssue({ code: 'custom', message: `${i.type} needs min (and optional max)` });
  if (i.type === 'pace' && i.paceSeconds === undefined) ctx.addIssue({ code: 'custom', message: 'pace needs paceSeconds' });
  if (i.type === 'power' && i.watts === undefined) ctx.addIssue({ code: 'custom', message: 'power needs watts' });
});
export type Intensity = z.infer<typeof IntensitySchema>;

export const SetKinds = ['working', 'warmup', 'top', 'backoff', 'drop', 'cluster', 'test', 'amrap'] as const;

export const SetSchema = z.object({
  kind: z.enum(SetKinds).default('working'),
  reps: RepsSchema,
  load: LoadSchema.default({ type: 'none' }),
  intensity: IntensitySchema.optional(),
  restSeconds: nonneg.optional(),
  tempo: z.string().regex(/^[0-9X]-?[0-9X]-?[0-9X]-?[0-9X]$/i).optional(),
  cluster: z.object({ repsPerCluster: posInt, restSeconds: nonneg }).optional(),
  /** drop_set: reduce load by this percent from the previous set. */
  dropPercent: z.number().min(1).max(90).optional(),
  notes: z.string().optional(),
});
export type SetPrescription = z.infer<typeof SetSchema>;

/* ---------- progression (coach-selected) ---------- */

const repsLoad = z.object({ reps: posInt, percent: z.number().optional(), rpe: z.number().optional(), sets: posInt.optional() });

export const ProgressionSchema = z.discriminatedUnion('model', [
  z.object({ model: z.literal('none') }),
  z.object({ model: z.literal('linear_load'), increment: z.number().optional(), incrementPercent: z.number().optional(), incrementRpe: z.number().optional(), everyWeeks: posInt.default(1) }),
  z.object({ model: z.literal('linear_reps'), repIncrement: posInt, everyWeeks: posInt.default(1), maxReps: posInt.optional() }),
  z.object({ model: z.literal('double_progression'), repRange: z.tuple([posInt, posInt]), loadIncrement: pos, loadIncrementPercent: z.number().optional() }),
  z.object({ model: z.literal('triple_progression'), repRange: z.tuple([posInt, posInt]), setRange: z.tuple([posInt, posInt]), loadIncrement: pos }),
  z.object({ model: z.literal('step_loading'), stepPercent: pos, steps: posInt, resetPercent: z.number() }),
  z.object({ model: z.literal('daily_undulating'), days: z.array(repsLoad).min(2) }),
  z.object({ model: z.literal('weekly_undulating'), weeks: z.array(repsLoad).min(2) }),
  z.object({ model: z.literal('wave_loading'), wave: z.array(z.object({ reps: posInt, percentDelta: z.number() })).min(2), waves: posInt.default(2), waveIncrementPercent: z.number().default(2.5), weeklyPercent: z.number().default(0) }),
  z.object({ model: z.literal('block_periodization'), byPhase: z.record(z.string(), repsLoad) }),
  z.object({ model: z.literal('percentage_table'), weeks: z.array(z.object({ sets: z.array(z.object({ reps: posInt, percent: pos, amrap: z.boolean().optional() })).min(1) })).min(1), basis: z.enum(['percent_1rm', 'percent_training_max']).default('percent_training_max') }),
  z.object({ model: z.literal('rpe_autoregulation'), top: z.object({ reps: posInt, rpe: z.number().min(5).max(10) }), backoff: z.object({ sets: posInt, reps: posInt.optional(), percentOfTop: z.number().min(50).max(100) }), weeklyRpe: z.number().default(0) }),
  z.object({ model: z.literal('volume_ramp'), setIncrement: posInt, everyWeeks: posInt.default(1), maxSets: posInt }),
  z.object({ model: z.literal('density_progression'), restReductionSeconds: nonneg.default(0), extraRounds: nonneg.default(0), capReductionSeconds: nonneg.default(0), minRestSeconds: nonneg.default(0) }),
  z.object({ model: z.literal('duration_progression'), secondsIncrement: pos, everyWeeks: posInt.default(1), maxSeconds: pos.optional() }),
  z.object({ model: z.literal('distance_progression'), distanceIncrement: z.number().optional(), percentIncrement: z.number().optional(), everyWeeks: posInt.default(1) }),
  z.object({ model: z.literal('pace_progression'), secondsFasterPerWeek: pos, floorSeconds: pos.optional() }),
  z.object({ model: z.literal('custom_table'), weeks: z.array(z.object({ week: posInt, sets: z.array(SetSchema).min(1) })).min(1) }),
]);
export type Progression = z.infer<typeof ProgressionSchema>;

/* ---------- structure ---------- */

export const ItemSchema = z.object({
  id,
  exerciseId: z.string().min(1),
  label: z.string().optional(),
  sets: z.array(SetSchema).min(1),
  side: z.enum(['both', 'each', 'left', 'right', 'alternating']).default('both'),
  restSeconds: nonneg.optional(),
  progression: ProgressionSchema.optional(),
  /** Coach-approved swaps, tried first when the exercise doesn't suit a client. */
  substitutes: z.array(z.string()).default([]),
  notes: z.string().optional(),
});
export type Item = z.infer<typeof ItemSchema>;

export const BlockSchema = z.object({
  id,
  name: z.string().optional(),
  role: en(V.BLOCK_ROLES),
  format: en(V.BLOCK_FORMATS),
  intentions: z.array(en(V.INTENTIONS)).default([]),
  rounds: posInt.optional(),
  /** Reps per round across the whole block (21-15-9; ladders), when every item follows it. */
  roundScheme: z.array(posInt).optional(),
  timeCapSeconds: pos.optional(),
  durationSeconds: pos.optional(),
  /** EMOM / every-x-minutes window. */
  everySeconds: pos.optional(),
  workSeconds: pos.optional(),
  restSeconds: nonneg.optional(),
  restBetweenRoundsSeconds: nonneg.optional(),
  /** ladder and death_by. */
  ladder: z.object({ start: posInt, step: z.number().int(), end: posInt.optional() }).optional(),
  partner: z.object({ mode: z.enum(['you_go_i_go', 'split_reps', 'synchro', 'relay']), size: posInt.default(2) }).optional(),
  score: en(V.SCORE_TYPES).optional(),
  progression: ProgressionSchema.optional(),
  items: z.array(ItemSchema),
  /** Original whiteboard text when the block was imported from it. */
  sourceText: z.string().optional(),
  notes: z.string().optional(),
}).superRefine((b, ctx) => {
  const need = (cond: boolean, msg: string) => { if (!cond) ctx.addIssue({ code: 'custom', message: `block ${b.id}: ${msg}` }); };
  if (b.format !== 'free_text' && b.format !== 'flow') need(b.items.length > 0, 'needs at least one item');
  switch (b.format) {
    case 'amrap': case 'density': need(b.durationSeconds !== undefined, `${b.format} needs durationSeconds`); break;
    case 'emom': case 'alternating_emom': case 'every_x_minutes': need(b.everySeconds !== undefined && (b.rounds !== undefined || b.durationSeconds !== undefined), `${b.format} needs everySeconds and rounds or durationSeconds`); break;
    case 'intervals': need(b.workSeconds !== undefined && b.rounds !== undefined, 'intervals need workSeconds and rounds'); break;
    case 'rounds_for_time': need(b.rounds !== undefined || b.roundScheme !== undefined, 'rounds_for_time needs rounds or roundScheme'); break;
    case 'ladder': case 'death_by': need(b.ladder !== undefined, `${b.format} needs ladder`); break;
    case 'superset': need(b.items.length === 2, 'superset needs exactly two items'); break;
    case 'giant_set': need(b.items.length >= 3, 'giant_set needs three or more items'); break;
    case 'partner': need(b.partner !== undefined, 'partner block needs partner'); break;
    case 'steady_state': case 'zone_cardio': case 'timed_holds': need(b.items.every((i) => i.sets.every((s) => s.reps.seconds !== undefined || s.reps.distance !== undefined || s.reps.calories !== undefined)) || b.durationSeconds !== undefined, `${b.format} needs seconds, distance or calories`); break;
    default: break;
  }
});
export type Block = z.infer<typeof BlockSchema>;

export const SessionSchema = z.object({
  id,
  name: z.string().min(1),
  /** fixed_weekdays: the weekday; rolling_sequence: position in the sequence. */
  day: z.union([z.enum(WEEKDAYS), posInt]).optional(),
  intentions: z.array(en(V.INTENTIONS)).default([]),
  blocks: z.array(BlockSchema).min(1),
  notes: z.string().optional(),
});
export type Session = z.infer<typeof SessionSchema>;

export const DeloadSchema = z.object({
  strategy: en(V.DELOAD_STRATEGIES),
  /** Percent of normal volume (sets) and intensity (load) to keep. */
  volumePercent: z.number().min(0).max(100).default(60),
  intensityPercent: z.number().min(0).max(100).default(90),
});

export const PhaseSchema = z.object({
  id,
  name: z.string().min(1),
  type: en(V.PHASE_TYPES),
  weeks: posInt,
  sessions: z.array(SessionSchema).min(1),
  /** Replace one week's sessions entirely (test weeks, special weeks). Week is 1-based within the phase. */
  weekOverrides: z.array(z.object({ week: posInt, sessions: z.array(SessionSchema).min(1) })).default([]),
  deload: DeloadSchema.optional(),
});
export type Phase = z.infer<typeof PhaseSchema>;

export const TargetSchema = z.object({
  mode: en(V.TARGETING_MODES),
  value: z.string().min(1),
  /** Working sets per week the program should land in. */
  weeklySets: z.object({ min: nonneg, max: nonneg.optional() }).optional(),
  priority: z.enum(['primary', 'secondary', 'maintain']).default('primary'),
}).superRefine((t, ctx) => {
  const vocab: Record<string, readonly string[] | undefined> = {
    movement_pattern: V.MOVEMENT_PATTERNS, muscle_group: V.MUSCLE_GROUPS, muscle: V.MUSCLES, intention: V.INTENTIONS, joint_action: V.JOINT_ACTIONS,
  };
  const list = vocab[t.mode];
  if (list && !list.includes(t.value)) ctx.addIssue({ code: 'custom', message: `target ${t.mode} "${t.value}" is not in the vocabulary` });
});
export type Target = z.infer<typeof TargetSchema>;

export const SubWorkoutSchema = z.object({
  relationshipType: z.enum(['warmup', 'cooldown', 'discovery']),
  programId: z.string(),
  version: z.string(),
  launchPosition: z.enum(['before_workout', 'after_workout', 'program_setup']),
  required: z.boolean(),
  returnBehavior: z.enum(['return_to_parent_workout', 'return_to_parent_completion', 'return_to_parent_program']),
  displayLabel: z.string(),
});

export const ProgramDraftSchema = z.object({
  schema: z.literal('fitness-applied-program-v2'),
  id,
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  description: z.string().optional(),
  author: z.object({ kind: z.enum(['coach', 'team', 'system']), id: z.string(), name: z.string() }),
  intentions: z.array(en(V.INTENTIONS)).min(1),
  targets: z.array(TargetSchema).default([]),
  audience: z.object({ level: en(V.SKILL_LEVELS), equipment: z.array(en(V.EQUIPMENT)).optional() }),
  units: z.object({ load: en(V.LOAD_UNITS), distance: en(V.DISTANCE_UNITS) }),
  settings: z.object({
    oneRmFormula: en(V.ONE_RM_FORMULAS).default('blended'),
    hrMaxFormula: en(V.HR_MAX_FORMULAS).default('tanaka'),
    rounding: z.enum(['nearest', 'down', 'up']).default('nearest'),
    trainingMaxPercent: z.number().min(50).max(100).default(90),
    missingMax: z.enum(['rpe', 'leave_open']).default('rpe'),
    substitution: z.enum(['suggest', 'auto']).default('suggest'),
    /** Evidence notes for the coach. Never block anything; switch off per program. */
    advisories: z.object({
      enabled: z.boolean().default(true),
      /** Optional ceiling the coach sets: note any day that gives one muscle group more sets than this. No default — there is no published threshold. */
      sessionSetsPerGroup: z.number().positive().optional(),
    }).default({}),
  }).default({}),
  schedule: z.object({
    mode: en(V.SCHEDULING_MODES),
    daysPerWeek: z.number().int().min(1).max(14).optional(),
  }),
  phases: z.array(PhaseSchema).min(1),
  deload: DeloadSchema.extend({ everyWeeks: posInt }).optional(),
  subWorkouts: z.array(SubWorkoutSchema).default([]),
  access: z.object({ tier: z.enum(['free', 'paid', 'assigned']), priceCents: z.number().int().min(0).optional() }).default({ tier: 'assigned' }),
});
export type ProgramDraft = z.infer<typeof ProgramDraftSchema>;
export type ProgramDraftInput = z.input<typeof ProgramDraftSchema>;

/* ---------- client profile ---------- */

export const ClientProfileSchema = z.object({
  id: z.string().optional(),
  units: z.object({ load: en(V.LOAD_UNITS), distance: en(V.DISTANCE_UNITS) }),
  level: en(V.SKILL_LEVELS).default('beginner'),
  sex: z.enum(['female', 'male', 'unspecified']).default('unspecified'),
  ageYears: z.number().int().min(18).max(110).optional(),
  bodyweightKg: pos.optional(),
  restingHr: z.number().int().min(25).max(120).optional(),
  measuredHrMax: z.number().int().min(100).max(230).optional(),
  maxes: z.record(z.string(), z.object({
    oneRmKg: pos.optional(),
    trainingMaxKg: pos.optional(),
    fromSet: z.object({ loadKg: pos, reps: posInt, rpe: z.number().optional(), rir: z.number().optional() }).optional(),
    testedOn: z.string().optional(),
  })).default({}),
  /** Equipment the client has. Empty means everything. */
  equipment: z.array(en(V.EQUIPMENT)).default([]),
  /** Non-medical notes in the client's or coach's words, plus structured avoid rules. */
  avoid: z.object({
    exercises: z.array(z.string()).default([]),
    patterns: z.array(en(V.MOVEMENT_PATTERNS)).default([]),
    jointActions: z.array(en(V.JOINT_ACTIONS)).default([]),
    maxImpact: en(V.IMPACT_LEVELS).optional(),
    notes: z.string().optional(),
  }).default({}),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export type ClientProfile = z.infer<typeof ClientProfileSchema>;
export type ClientProfileInput = z.input<typeof ClientProfileSchema>;
