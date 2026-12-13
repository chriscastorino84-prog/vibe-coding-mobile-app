/*
  Program compiler: ProgramDraft + ClientProfile → ResolvedProgram.

  Deterministic: the same draft, client, catalog and compiledAt give the same
  bytes and the same content hash. Problems never stop the compile silently —
  they are listed as warnings (errors when the program can't be followed).
*/
import { createHash } from 'node:crypto';
import type { Exercise, ExerciseCatalog } from '../ontology/exercise.js';
import { vocabularyHash } from '../ontology/catalog.js';
import {
  FATIGUE_LEVELS, MUSCLE_TO_GROUP, type BlockFormat, type Equipment, type Intention, type LoadPrescription, type MovementPattern,
  type MuscleGroup, type ScoreType, type TimerMode, type TrackingInput,
} from '../ontology/vocabularies.js';
import { WORKLOAD_COLUMNS, type WorkloadProfile } from '../vectors/columns.js';
import { buildManifest, encode, round } from '../vectors/encode.js';
import type { ExerciseVectorStore } from '../vectors/store.js';
import { ADVISORY_VERSION, VOLUME_METHOD, buildAdvisories, type Advisory, type WeekEvidence } from './advisories.js';
import { describeProgression } from './describe.js';
import { OPEN_SLOT_EXERCISE, OPEN_SLOT_ID } from './openSlot.js';
import { applyBlockProgression, applyDeload, applyProgression } from './progression.js';
import { resolveSets, type ResolvedSet, type Warning } from './resolve.js';
import {
  ClientProfileSchema, ProgramDraftSchema, WEEKDAYS,
  type Block, type ClientProfile, type ClientProfileInput, type ProgramDraft, type ProgramDraftInput, type Session,
} from './schema.js';
import { findSubstitutes, fitIssues, structuredStore, type SubstituteOption } from './substitute.js';

export const ENGINE_VERSION = 'fitness-applied-engine-2.0.0-alpha.0';

export type ResolvedItem = {
  id: string;
  label?: string;
  exerciseId: string;
  name: string;
  /** The exercise for this line has not been chosen yet (see program/openSlot.ts). */
  open?: true;
  substitutedFrom?: { exerciseId: string; name: string; reason: string };
  side: 'both' | 'each' | 'left' | 'right' | 'alternating';
  sets: ResolvedSet[];
  tracking: TrackingInput[];
  patterns: MovementPattern[];
  primaryGroups: MuscleGroup[];
  cue?: string;
  instructions: string[];
  media: Exercise['media'];
  adaptive: boolean;
  /** What changes from week to week, in plain words. */
  progression: string;
  progressionNote?: string;
  notes?: string;
};

export type ResolvedTimer = { mode: TimerMode; durationSeconds?: number; capSeconds?: number; everySeconds?: number; workSeconds?: number; restSeconds?: number; rounds?: number };

export type ResolvedBlock = {
  id: string;
  name?: string;
  role: Block['role'];
  format: BlockFormat;
  intentions: Intention[];
  timer: ResolvedTimer;
  score: ScoreType;
  rounds?: number;
  roundScheme?: number[];
  /** Rest after each pass through a superset, circuit or other grouped block. */
  restBetweenRoundsSeconds?: number;
  ladder?: Block['ladder'];
  partner?: Block['partner'];
  items: ResolvedItem[];
  estimatedSeconds: number;
  sourceText?: string;
  notes?: string;
};

export type ResolvedSession = { id: string; name: string; dayLabel: string; date?: string; intentions: Intention[]; blocks: ResolvedBlock[]; estimatedMinutes: number; notes?: string };
export type ResolvedWeek = { index: number; phaseId: string; phaseName: string; phaseType: string; deload: boolean; sessions: ResolvedSession[] };

export type WeekAnalytics = {
  week: number;
  deload: boolean;
  totalSets: number;
  patternSets: Partial<Record<MovementPattern, number>>;
  /** Fractional sets: 1 for a muscle group trained directly, 0.5 for one trained indirectly. */
  muscleGroupSets: Partial<Record<MuscleGroup, number>>;
  /** Direct sets only (the exercise's primary muscle groups). */
  muscleGroupDirectSets: Partial<Record<MuscleGroup, number>>;
  /** Days in the week on which the group gets at least one fractional set. */
  muscleGroupDays: Partial<Record<MuscleGroup, number>>;
  /** The most fractional sets the group gets on any one day. */
  muscleGroupPeakSessionSets: Partial<Record<MuscleGroup, number>>;
  trainingDays: number;
  intentionSets: Partial<Record<Intention, number>>;
  tonnageKg: number;
  intensity: { under70: number; from70to85: number; over85: number; unknown: number };
  estimatedMinutes: number;
};

export type ResolvedProgram = {
  schema: 'fitness-applied-resolved-program-v2';
  engineVersion: string;
  vocabularyHash: string;
  program: { id: string; name: string; version: string; author: ProgramDraft['author']; intentions: Intention[]; access: ProgramDraft['access'] };
  client: { id?: string; units: ClientProfile['units'] };
  compiledAt: string;
  schedule: ProgramDraft['schedule'];
  subWorkouts: ProgramDraft['subWorkouts'];
  weeks: ResolvedWeek[];
  analytics: {
    methods: { volume: string; advisories: string };
    weeks: WeekAnalytics[];
    workload: { manifestHash: string; profile: WorkloadProfile; vector: number[] };
  };
  substitutions: Array<{ path: string; exerciseId: string; issues: string[]; options: SubstituteOption[]; applied?: string }>;
  warnings: Array<Warning & { count: number }>;
  /** Evidence notes for the coach: how the program compares with published guidelines. Never errors. */
  advisories: Advisory[];
  contentHash: string;
};

export type CompileOptions = {
  catalog: ExerciseCatalog;
  store?: ExerciseVectorStore;
  compiledAt?: string;
};

/* ---------- block defaults ---------- */

export function blockTimer(b: Block): ResolvedTimer {
  const rounds = b.rounds ?? (b.everySeconds && b.durationSeconds ? Math.round(b.durationSeconds / b.everySeconds) : undefined);
  const cap = b.timeCapSeconds !== undefined ? { capSeconds: b.timeCapSeconds } : {};
  switch (b.format) {
    case 'emom': case 'alternating_emom': case 'every_x_minutes': return { mode: 'emom', everySeconds: b.everySeconds!, ...(rounds !== undefined ? { rounds } : {}) };
    case 'death_by': return { mode: 'emom', everySeconds: b.everySeconds ?? 60, ...(b.ladder?.end ? { rounds: Math.floor((b.ladder.end - b.ladder.start) / b.ladder.step) + 1 } : {}) };
    case 'amrap': case 'density': return { mode: 'countdown', durationSeconds: b.durationSeconds! };
    case 'tabata': return { mode: 'tabata', workSeconds: b.workSeconds ?? 20, restSeconds: b.restSeconds ?? 10, rounds: b.rounds ?? 8 };
    case 'intervals': return { mode: 'interval', workSeconds: b.workSeconds!, restSeconds: b.restSeconds ?? 0, rounds: b.rounds! };
    case 'for_time': case 'rounds_for_time': case 'chipper': case 'max_effort_test': case 'time_trial': return { mode: 'stopwatch', ...cap };
    case 'ladder': return b.everySeconds ? { mode: 'emom', everySeconds: b.everySeconds, ...(rounds !== undefined ? { rounds } : {}) } : { mode: 'stopwatch', ...cap };
    case 'steady_state': case 'zone_cardio': case 'timed_holds': case 'flow': case 'skill_practice':
      return b.durationSeconds ? { mode: 'countdown', durationSeconds: b.durationSeconds } : { mode: b.format === 'skill_practice' ? 'none' : 'stopwatch' };
    case 'partner': return b.durationSeconds ? { mode: 'countdown', durationSeconds: b.durationSeconds } : { mode: 'stopwatch', ...cap };
    default: return { mode: 'none' };
  }
}

export function blockScore(b: Block, hasLoad: boolean): ScoreType {
  if (b.score) return b.score;
  switch (b.format) {
    case 'for_time': case 'rounds_for_time': case 'chipper': case 'time_trial': return 'time';
    case 'amrap': case 'death_by': case 'density': case 'ladder': return 'rounds_reps';
    case 'tabata': return 'reps';
    case 'max_effort_test': return 'load';
    case 'steady_state': case 'zone_cardio': return 'distance';
    case 'emom': case 'alternating_emom': case 'every_x_minutes': case 'intervals': case 'timed_holds': case 'flow': case 'skill_practice': return 'completed';
    case 'free_text': return 'none';
    case 'partner': return b.timeCapSeconds ? 'time' : 'rounds_reps';
    default: return hasLoad ? 'load' : 'reps';
  }
}

const DEFAULT_REST: Partial<Record<Block['role'], number>> = { primary: 150, secondary: 120, accessory: 75, core: 45, activation: 30, skill: 90, test: 180 };
const SET_FORMATS = new Set<BlockFormat>(['straight_sets', 'superset', 'giant_set', 'circuit', 'complex', 'cluster', 'rest_pause', 'drop_set', 'myo_reps', 'pyramid', 'reverse_pyramid', 'wave', 'contrast']);

/** Typical metres per second, by kind of cardio — for time estimates only. */
function speedFor(x: Exercise | undefined): number {
  if (!x) return 3;
  const eq = new Set(x.equipment);
  if (eq.has('bike') || eq.has('air_bike')) return 7;
  if (eq.has('rower') || eq.has('ski_erg')) return 4;
  if (eq.has('pool')) return 1;
  if (x.loadType === 'implement' || x.qualities.includes('grip')) return 1;
  if (x.qualities.includes('crawl')) return 0.7;
  return 3;
}

function setWorkSeconds(s: ResolvedSet, speed = 3): number {
  const r = s.reps;
  if (r.seconds) return r.seconds;
  if (r.metres && s.intensity?.paceSeconds && s.intensity.unit) return (r.metres / (s.intensity.unit === 'mi' ? 1609.344 : s.intensity.unit === 'km' ? 1000 : 1)) * s.intensity.paceSeconds;
  if (r.metres) return r.metres / speed;
  if (r.calories) return r.calories * 4;
  const reps = r.value ?? r.max ?? r.min ?? (r.scheme ? r.scheme.reduce((a, b) => a + b, 0) : 10);
  return reps * 3.5 * (r.display.includes('each side') ? 2 : 1);
}

function estimateBlockSeconds(b: Block, t: ResolvedTimer, items: ResolvedItem[], byId: Map<string, Exercise>): number {
  if (t.durationSeconds) return t.durationSeconds;
  if (t.mode === 'emom' && t.everySeconds && t.rounds) return t.everySeconds * t.rounds;
  if (b.format === 'death_by') return (t.everySeconds ?? 60) * (t.rounds ?? 10);
  if ((t.mode === 'interval' || t.mode === 'tabata') && t.workSeconds && t.rounds) return (t.workSeconds + (t.restSeconds ?? 0)) * t.rounds;
  if (b.format === 'ladder' && b.ladder) {
    const end = b.ladder.end ?? b.ladder.start + b.ladder.step * 9;
    let reps = 0;
    for (let v = b.ladder.start; b.ladder.step > 0 ? v <= end : v >= end; v += b.ladder.step || 1) reps += v;
    const est = reps * items.length * 3.5;
    return t.capSeconds ? Math.min(t.capSeconds, est) : est;
  }
  const roundWork = items.reduce((s, i) => s + i.sets.reduce((a, x) => a + setWorkSeconds(x, speedFor(byId.get(i.exerciseId))), 0), 0);
  if (SET_FORMATS.has(b.format)) {
    const grouped = b.format !== 'straight_sets' && b.format !== 'cluster' && b.format !== 'rest_pause' && b.format !== 'drop_set' && b.format !== 'myo_reps' && b.format !== 'pyramid' && b.format !== 'reverse_pyramid' && b.format !== 'wave';
    const passes = b.rounds ?? 1;
    const rest = grouped
      ? Math.max(...items.map((i) => i.sets.length)) * passes * (b.restBetweenRoundsSeconds ?? items[items.length - 1]?.sets[0]?.restSeconds ?? 90)
      : items.reduce((s, i) => s + i.sets.reduce((a, x) => a + (x.restSeconds ?? 0) + (x.cluster ? x.cluster.restSeconds * 2 : 0), 0), 0);
    return roundWork * passes + rest;
  }
  const rounds = b.roundScheme ? 1 : (b.rounds ?? 1);
  const est = roundWork * rounds + (b.restBetweenRoundsSeconds ?? 0) * Math.max(0, rounds - 1);
  return t.capSeconds ? Math.min(t.capSeconds, est) : est;
}

/* ---------- compile ---------- */

function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stableStringify((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

const addTo = <K extends string>(m: Partial<Record<K, number>>, k: K, n: number) => { m[k] = round((m[k] ?? 0) + n, 2); };

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function compileProgram(draftInput: ProgramDraftInput, clientInput: ClientProfileInput, options: CompileOptions): ResolvedProgram {
  const program = ProgramDraftSchema.parse(draftInput);
  const client = ClientProfileSchema.parse(clientInput);
  const byId = new Map(options.catalog.exercises.map((x) => [x.id, x]));
  const store = options.store ?? structuredStore(options.catalog);
  const rawWarnings: Warning[] = [];
  const warn = (w: Warning) => rawWarnings.push(w);
  const substitutions: ResolvedProgram['substitutions'] = [];

  // Structural checks.
  const allSessions = program.phases.flatMap((p) => [...p.sessions, ...p.weekOverrides.flatMap((o) => o.sessions)]);
  if (program.schedule.mode === 'fixed_weekdays') {
    for (const s of allSessions) if (typeof s.day !== 'string') warn({ code: 'session_day_missing', severity: 'error', path: `session ${s.id}`, message: 'fixed_weekdays sessions need a weekday' });
  }
  if (program.schedule.mode === 'single_session' && (program.phases.length !== 1 || program.phases[0]!.weeks !== 1 || program.phases[0]!.sessions.length !== 1)) {
    warn({ code: 'single_session_shape', severity: 'error', path: 'schedule', message: 'single_session programs have one phase, one week, one session' });
  }
  for (const p of program.phases) for (const o of p.weekOverrides) if (o.week > p.weeks) warn({ code: 'override_out_of_range', severity: 'error', path: `phase ${p.id}`, message: `week override ${o.week} is past the phase's ${p.weeks} weeks` });
  for (const x of program.subWorkouts) if (!x.programId) warn({ code: 'sub_workout_missing', severity: 'error', path: 'subWorkouts', message: 'sub-workout without a program id' });

  const weeks: ResolvedWeek[] = [];
  let programWeek = 0;
  for (const phase of program.phases) {
    for (let w = 0; w < phase.weeks; w += 1, programWeek += 1) {
      const planned: Session[] = phase.weekOverrides.find((o) => o.week === w + 1)?.sessions ?? phase.sessions;
      const periodic = program.deload && (programWeek + 1) % program.deload.everyWeeks === 0;
      const phaseEnd = phase.deload && w === phase.weeks - 1 && phase.type !== 'deload';
      const deload = phase.type === 'deload' ? (phase.deload ?? { strategy: 'reduce_both' as const, volumePercent: 60, intensityPercent: 90 })
        : phaseEnd ? phase.deload! : periodic ? program.deload! : undefined;
      const progressWeek = deload && phase.type !== 'deload' ? Math.max(0, w - 1) : w;
      // A full-rest deload is a week off: no sessions.
      const sessions: Session[] = deload?.strategy === 'full_rest' ? [] : planned;
      const occurrences = new Map<string, number>();
      const resolvedSessions: ResolvedSession[] = sessions.map((session, si) => {
        const blocks: ResolvedBlock[] = session.blocks.map((raw) => {
          const ctxBase = { phaseWeek: progressWeek, programWeek, phaseId: phase.id, occurrence: 0 };
          const block = applyBlockProgression(raw, ctxBase);
          const path = `w${programWeek + 1}.${session.id}.${block.id}`;
          const items: ResolvedItem[] = block.items.map((item) => {
            const open = item.exerciseId === OPEN_SLOT_ID;
            const original = open ? OPEN_SLOT_EXERCISE : byId.get(item.exerciseId);
            const ipath = `${path}.${item.id}`;
            if (open) warn({ code: 'open_slot', severity: 'error', path: ipath, message: 'No exercise has been chosen for this line yet' });
            if (!original) {
              warn({ code: 'unknown_exercise', severity: 'error', path: ipath, message: `exercise "${item.exerciseId}" is not in the catalog` });
              return { id: item.id, exerciseId: item.exerciseId, name: item.exerciseId, side: item.side, sets: [], tracking: [], patterns: [], primaryGroups: [], instructions: [], media: { images: [], videos: [] }, adaptive: false, progression: describeProgression(item.progression ?? block.progression, program.units) };
            }
            let exercise = original;
            let substitutedFrom: ResolvedItem['substitutedFrom'];
            const issues = fitIssues(original, client);
            for (const i of issues.filter((x) => !x.blocking)) warn({ code: i.code, severity: 'info', path: ipath, message: `${original.name}: ${i.detail}` });
            const blocking = issues.filter((i) => i.blocking);
            if (blocking.length) {
              const options2 = findSubstitutes(original, client, byId, store, item.substitutes);
              const entry: ResolvedProgram['substitutions'][number] = { path: ipath, exerciseId: original.id, issues: blocking.map((i) => `${i.code}: ${i.detail}`), options: options2 };
              if (program.settings.substitution === 'auto' && options2[0]) {
                exercise = byId.get(options2[0].exerciseId)!;
                substitutedFrom = { exerciseId: original.id, name: original.name, reason: blocking.map((i) => i.detail).join('; ') };
                entry.applied = exercise.id;
              } else {
                warn({ code: blocking[0]!.code, severity: 'warning', path: ipath, message: `${original.name}: ${blocking.map((i) => i.detail).join('; ')}${options2.length ? ` — try ${options2.map((o) => o.name).join(', ')}` : ' — no substitute found'}` });
              }
              substitutions.push(entry);
            }
            // Daily undulation counts only the earlier sessions this week that undulate the same exercise.
            const progression = item.progression ?? block.progression;
            const occKey = `${original.id}|${progression?.model ?? 'none'}`;
            const occurrence = occurrences.get(occKey) ?? 0;
            occurrences.set(occKey, occurrence + 1);
            const progressed = applyProgression(item, progression, { ...ctxBase, occurrence });
            const sets = deload ? applyDeload(progressed.sets, deload) : progressed.sets;
            const defaultRest = item.restSeconds ?? (SET_FORMATS.has(block.format) && (block.format === 'straight_sets' || block.format === 'pyramid' || block.format === 'reverse_pyramid' || block.format === 'wave' || block.format === 'cluster' || block.format === 'drop_set' || block.format === 'rest_pause' || block.format === 'myo_reps') ? DEFAULT_REST[block.role] : undefined);
            const resolved = resolveSets(sets, { program, client, exercise, maxKey: substitutedFrom ? null : exercise.id, side: item.side, path: ipath, warn: open ? () => undefined : warn }, defaultRest);
            return {
              id: item.id,
              ...(item.label ? { label: item.label } : {}),
              exerciseId: exercise.id,
              name: exercise.name,
              ...(open ? { open: true as const } : {}),
              ...(substitutedFrom ? { substitutedFrom } : {}),
              side: item.side,
              sets: resolved,
              tracking: exercise.tracking,
              patterns: exercise.patterns,
              primaryGroups: exercise.muscleGroups.primary,
              ...(exercise.cue ? { cue: exercise.cue } : {}),
              instructions: exercise.instructions,
              media: exercise.media,
              adaptive: progressed.adaptive,
              progression: describeProgression(progression, program.units),
              ...(progressed.note ? { progressionNote: progressed.note } : {}),
              ...(item.notes ? { notes: item.notes } : {}),
            };
          });
          const timer = blockTimer(block);
          const hasLoad = items.some((i) => i.sets.some((s) => s.load.kg !== undefined || s.load.type !== 'none'));
          return {
            id: block.id,
            ...(block.name ? { name: block.name } : {}),
            role: block.role,
            format: block.format,
            intentions: block.intentions.length ? block.intentions : session.intentions.length ? session.intentions : program.intentions,
            timer,
            score: blockScore(block, hasLoad),
            ...(block.rounds !== undefined ? { rounds: block.rounds } : {}),
            ...(block.roundScheme ? { roundScheme: block.roundScheme } : {}),
            ...(block.restBetweenRoundsSeconds !== undefined ? { restBetweenRoundsSeconds: block.restBetweenRoundsSeconds } : {}),
            ...(block.ladder ? { ladder: block.ladder } : {}),
            ...(block.partner ? { partner: block.partner } : {}),
            items,
            estimatedSeconds: Math.round(estimateBlockSeconds(block, timer, items, byId)),
            ...(block.sourceText ? { sourceText: block.sourceText } : {}),
            ...(block.notes ? { notes: block.notes } : {}),
          };
        });
        const dayLabel = program.schedule.mode === 'fixed_weekdays' && typeof session.day === 'string'
          ? session.day[0]!.toUpperCase() + session.day.slice(1)
          : program.schedule.mode === 'single_session' ? 'Session' : program.schedule.mode === 'flexible_per_week' ? `Session ${si + 1}` : `Day ${typeof session.day === 'number' ? session.day : si + 1}`;
        let date: string | undefined;
        if (client.startDate && program.schedule.mode === 'fixed_weekdays' && typeof session.day === 'string') {
          const start = new Date(`${client.startDate}T00:00:00Z`);
          const startDow = (start.getUTCDay() + 6) % 7;
          date = addDays(client.startDate, programWeek * 7 + ((WEEKDAYS.indexOf(session.day) - startDow + 7) % 7));
        } else if (client.startDate && program.schedule.mode === 'single_session') date = client.startDate;
        return {
          id: session.id,
          name: session.name,
          dayLabel,
          ...(date ? { date } : {}),
          intentions: session.intentions.length ? session.intentions : program.intentions,
          blocks,
          estimatedMinutes: Math.round(blocks.reduce((s, b) => s + b.estimatedSeconds, 0) / 60),
          ...(session.notes ? { notes: session.notes } : {}),
        };
      });
      weeks.push({ index: programWeek + 1, phaseId: phase.id, phaseName: phase.name, phaseType: phase.type, deload: !!deload, sessions: resolvedSessions });
    }
  }

  // Analytics.
  const weekAnalytics: WeekAnalytics[] = [];
  const profile: WorkloadProfile = { patternSets: {}, muscleGroupSets: {}, intentionSets: {}, formatCounts: {}, loadPrescriptionCounts: {}, equipment: [], totalSets: 0, estimatedMinutes: 0, meanFatigue: 0, highImpactShare: 0, sessions: 0, weeks: weeks.length };
  const equipment = new Set<Equipment>();
  let fatigueSum = 0; let highImpact = 0;
  const evidence: WeekEvidence[] = [];
  const NOT_RESISTANCE = new Set(['monostructural', 'mobility', 'stretching']);
  for (const wk of weeks) {
    const dayGroups = new Map<string, Partial<Record<MuscleGroup, number>>>();
    const ev: WeekEvidence = { week: wk.index, phaseType: wk.phaseType, deload: wk.deload, days: 0, resistanceSets: 0, groupSets: {}, groupDirectSets: {}, groupDays: {}, groupPeakSessionSets: {}, strength: { percentSum: 0, percentSets: 0, setsByExercise: [] }, power: { percentSum: 0, percentSets: 0 } };
    const a: WeekAnalytics = { week: wk.index, deload: wk.deload, totalSets: 0, patternSets: {}, muscleGroupSets: {}, muscleGroupDirectSets: {}, muscleGroupDays: {}, muscleGroupPeakSessionSets: {}, trainingDays: 0, intentionSets: {}, tonnageKg: 0, intensity: { under70: 0, from70to85: 0, over85: 0, unknown: 0 }, estimatedMinutes: 0 };
    for (const s of wk.sessions) {
      profile.sessions += 1;
      a.estimatedMinutes += s.estimatedMinutes;
      const day = dayGroups.get(s.dayLabel) ?? {};
      dayGroups.set(s.dayLabel, day);
      for (const b of s.blocks) {
        addTo(profile.formatCounts, b.format, 1);
        const multiplier = SET_FORMATS.has(b.format) ? (b.rounds ?? 1) : (b.roundScheme?.length ?? b.rounds ?? b.timer.rounds ?? 1);
        for (const it of b.items) {
          // A line with no exercise yet still counts its sets and minutes; it just trains no muscle group.
          const x = it.open ? OPEN_SLOT_EXERCISE : byId.get(it.exerciseId);
          if (!x) continue;
          if (!it.open) x.equipment.forEach((e) => equipment.add(e));
          const strengthBlock = b.intentions.includes('max_strength');
          const powerBlock = b.intentions.includes('power') && !strengthBlock;
          const resistance = !NOT_RESISTANCE.has(x.modality);
          let strengthSets = 0;
          for (const set of it.sets) {
            if (set.kind === 'warmup') continue;
            const n = multiplier;
            if (resistance) ev.resistanceSets += n;
            if (set.kind !== 'test') {
              if (strengthBlock) strengthSets += n;
              if (set.load.percentOf1Rm !== undefined) {
                if (strengthBlock) { ev.strength.percentSum += set.load.percentOf1Rm * n; ev.strength.percentSets += n; }
                if (powerBlock) { ev.power.percentSum += set.load.percentOf1Rm * n; ev.power.percentSets += n; }
              }
            }
            a.totalSets += n;
            for (const p of x.patterns) addTo(a.patternSets, p, n);
            for (const g of x.muscleGroups.primary) { addTo(a.muscleGroupSets, g, n); addTo(a.muscleGroupDirectSets, g, n); if (resistance) addTo(day, g, n); }
            for (const g of x.muscleGroups.secondary) { addTo(a.muscleGroupSets, g, n * 0.5); if (resistance) addTo(day, g, n * 0.5); }
            for (const i of b.intentions) addTo(a.intentionSets, i, n);
            addTo(profile.loadPrescriptionCounts, set.load.type as LoadPrescription, n);
            fatigueSum += (FATIGUE_LEVELS.indexOf(x.fatigue) / (FATIGUE_LEVELS.length - 1)) * n;
            if (x.impact === 'high') highImpact += n;
            const reps = set.reps.value ?? set.reps.min ?? (set.reps.scheme ? set.reps.scheme.reduce((p, q) => p + q, 0) : 0);
            if (set.load.kg && set.load.kg > 0 && reps) a.tonnageKg += set.load.kg * reps * n * (set.reps.display.includes('each side') ? 2 : 1);
            const pct = set.load.percentOf1Rm;
            if (pct === undefined) a.intensity.unknown += n; else if (pct < 0.7) a.intensity.under70 += n; else if (pct <= 0.85) a.intensity.from70to85 += n; else a.intensity.over85 += n;
          }
          if (strengthSets > 0 && resistance) ev.strength.setsByExercise.push({ name: x.name, sets: strengthSets });
        }
      }
    }
    a.tonnageKg = Math.round(a.tonnageKg);
    a.trainingDays = dayGroups.size;
    for (const groups of dayGroups.values()) {
      for (const [g, n] of Object.entries(groups) as Array<[MuscleGroup, number]>) {
        if (n >= 1) a.muscleGroupDays[g] = (a.muscleGroupDays[g] ?? 0) + 1;
        a.muscleGroupPeakSessionSets[g] = Math.max(a.muscleGroupPeakSessionSets[g] ?? 0, n);
      }
    }
    Object.assign(ev, { days: a.trainingDays, groupSets: a.muscleGroupSets, groupDirectSets: a.muscleGroupDirectSets, groupDays: a.muscleGroupDays, groupPeakSessionSets: a.muscleGroupPeakSessionSets });
    evidence.push(ev);
    profile.totalSets += a.totalSets;
    profile.estimatedMinutes += a.estimatedMinutes;
    for (const [k, v] of Object.entries(a.patternSets)) addTo(profile.patternSets, k as MovementPattern, v!);
    for (const [k, v] of Object.entries(a.muscleGroupSets)) addTo(profile.muscleGroupSets, k as MuscleGroup, v!);
    for (const [k, v] of Object.entries(a.intentionSets)) addTo(profile.intentionSets, k as Intention, v!);
    weekAnalytics.push(a);

    // Targets.
    if (!wk.deload) {
      for (const t of program.targets) {
        if (!t.weeklySets) continue;
        let actual = 0;
        if (t.mode === 'movement_pattern') actual = a.patternSets[t.value as MovementPattern] ?? 0;
        else if (t.mode === 'muscle_group') actual = a.muscleGroupSets[t.value as MuscleGroup] ?? 0;
        else if (t.mode === 'intention') actual = a.intentionSets[t.value as Intention] ?? 0;
        else {
          for (const s of wk.sessions) for (const b of s.blocks) for (const it of b.items) {
            const x = byId.get(it.exerciseId);
            if (!x) continue;
            const hit = t.mode === 'exercise' ? x.id === t.value : t.mode === 'muscle' ? (x.primaryMuscles as string[]).includes(t.value) : (x.jointActions as string[]).includes(t.value);
            if (hit) actual += it.sets.filter((z) => z.kind !== 'warmup').length * (b.rounds ?? 1);
          }
        }
        if (actual < t.weeklySets.min) warn({ code: 'target_below_min', severity: 'warning', path: `week ${wk.index}`, message: `${t.value}: ${round(actual, 1)} weekly sets, target at least ${t.weeklySets.min}` });
        if (t.weeklySets.max !== undefined && actual > t.weeklySets.max) warn({ code: 'target_above_max', severity: 'warning', path: `week ${wk.index}`, message: `${t.value}: ${round(actual, 1)} weekly sets, target at most ${t.weeklySets.max}` });
      }
    }
  }
  profile.equipment = [...equipment].sort();
  profile.meanFatigue = profile.totalSets ? round(fatigueSum / profile.totalSets, 3) : 0;
  profile.highImpactShare = profile.totalSets ? round(highImpact / profile.totalSets, 3) : 0;
  const manifest = buildManifest(WORKLOAD_COLUMNS);
  const vector = encode(WORKLOAD_COLUMNS, manifest, profile).map((v) => round(v, 4));

  // Fold repeated warnings (the same issue every week) into one line with a count.
  const folded = new Map<string, Warning & { count: number }>();
  for (const w of rawWarnings) {
    const key = `${w.code}|${w.message}`;
    const f = folded.get(key);
    if (f) f.count += 1; else folded.set(key, { ...w, count: 1 });
  }
  const uniqueSubs = new Map<string, ResolvedProgram['substitutions'][number]>();
  for (const s of substitutions) { const k = `${s.exerciseId}|${s.path.split('.').slice(1).join('.')}`; if (!uniqueSubs.has(k)) uniqueSubs.set(k, s); }

  const body: Omit<ResolvedProgram, 'contentHash'> = {
    schema: 'fitness-applied-resolved-program-v2',
    engineVersion: ENGINE_VERSION,
    vocabularyHash: vocabularyHash(),
    program: { id: program.id, name: program.name, version: program.version, author: program.author, intentions: program.intentions, access: program.access },
    client: { ...(client.id ? { id: client.id } : {}), units: client.units },
    compiledAt: options.compiledAt ?? new Date().toISOString(),
    schedule: program.schedule,
    subWorkouts: program.subWorkouts,
    weeks,
    analytics: { methods: { volume: VOLUME_METHOD, advisories: ADVISORY_VERSION }, weeks: weekAnalytics, workload: { manifestHash: manifest.hash, profile, vector } },
    substitutions: [...uniqueSubs.values()],
    warnings: [...folded.values()].sort((a, b) => ['error', 'warning', 'info'].indexOf(a.severity) - ['error', 'warning', 'info'].indexOf(b.severity) || a.code.localeCompare(b.code)),
    advisories: buildAdvisories(evidence, {
      enabled: program.settings.advisories.enabled,
      ...(program.settings.advisories.sessionSetsPerGroup !== undefined ? { sessionSetsPerGroup: program.settings.advisories.sessionSetsPerGroup } : {}),
      programIntentions: program.intentions,
      singleSession: program.schedule.mode === 'single_session',
    }),
  };
  const contentHash = createHash('sha256').update(stableStringify(body)).digest('hex');
  return { ...body, contentHash };
}

export const hasErrors = (r: ResolvedProgram) => r.warnings.some((w) => w.severity === 'error');

/** Muscle-group set counts for one exercise list — handy for the coach builder's live tally. */
export function groupTally(exercises: Exercise[]): Partial<Record<MuscleGroup, number>> {
  const out: Partial<Record<MuscleGroup, number>> = {};
  for (const x of exercises) for (const m of x.primaryMuscles) addTo(out, MUSCLE_TO_GROUP[m], 1);
  return out;
}
