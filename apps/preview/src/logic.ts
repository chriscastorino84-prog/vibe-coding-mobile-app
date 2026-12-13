/*
  The coach's plan, and how it becomes an engine program draft.

  The builder has three parts, and the Plan holds all of them:
  1. The cut sheet: one form with every setting. Program length, the cycles,
     the training days in each cycle, and the style and structure of every
     workout (how many exercises, the sets, reps, intensity and rest).
  2. The exercises: the coach fills each line of each workout.
  3. The confirmation: the whole program, read back before it is made final.

  After part 1 the program is "blank": toDraft() writes the engine's open-slot
  marker on every line with no exercise, so the engine can compile it and
  export the blank Excel file. No programming rules live here.
*/
import type { PhaseType } from '../../../packages/fitness-applied-engine/src/ontology/vocabularies.ts';
import { OPEN_SLOT_ID } from '../../../packages/fitness-applied-engine/src/program/openSlot.ts';
import type { ClientProfileInput, ProgramDraftInput } from '../../../packages/fitness-applied-engine/src/program/schema.ts';

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export const DAY_LABEL: Record<Weekday, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };

export const DAY_TYPES = [
  { id: 'strength', label: 'Strength', intent: 'max_strength', asks: 'Sets, reps, weight, rest. Heavy, low reps.' },
  { id: 'muscle', label: 'Muscle building', intent: 'hypertrophy', asks: 'Sets, reps, weight, rest. More sets, more reps.' },
  { id: 'power', label: 'Power', intent: 'power', asks: 'Fast, light sets. Jumps and throws.' },
  { id: 'wod', label: 'WOD', intent: 'conditioning', asks: 'A clock and a score: AMRAP, EMOM, for time.' },
  { id: 'endurance', label: 'Endurance', intent: 'aerobic_endurance', asks: 'Time, with a heart-rate zone.' },
  { id: 'mobility', label: 'Mobility', intent: 'mobility', asks: 'Timed holds.' },
] as const;
export type DayType = (typeof DAY_TYPES)[number]['id'];

export const CYCLE_TYPES: Array<[PhaseType, string]> = [
  ['accumulation', 'Build up (more work)'], ['intensification', 'Go heavier'], ['realization', 'Peak'], ['hypertrophy', 'Muscle building'], ['strength', 'Strength'],
  ['power', 'Power'], ['base', 'Endurance base'], ['testing', 'Test week'], ['general', 'General training'],
];

/** The numbers every line of a lifting workout starts from. Set once on the cut sheet. */
export type Base = { sets: number; reps: number; value: number; unit: 'pct' | 'lb' | 'effort' | 'bw'; rest: number; weekly: 'none' | 'pct' | 'lb' | 'rep' };
/** One line of a lifting workout. `own` means the coach changed its numbers by hand, so the cut sheet no longer overwrites them. */
export type Line = Base & { exerciseId: string; own?: boolean };
export type Wod = { format: 'for_time' | 'amrap' | 'emom'; scheme: string; minutes: number; reps: number; moves: Array<{ exerciseId: string; reps: number; lb: number }> };
export type Endurance = { exerciseId: string; minutes: number; zone: number; addMinutes: number };
export type HoldBase = { sets: number; seconds: number };
export type Hold = HoldBase & { exerciseId: string; own?: boolean };
/** `slots` is how many exercises (or movements, or holds) the workout has. */
export type Day = { day: Weekday; type: DayType; name: string; slots: number; base: Base; hold: HoldBase; lines: Line[]; wod: Wod; endurance: Endurance; holds: Hold[] };
export type Cycle = { id: string; name: string; type: PhaseType; weeks: number; lighter: boolean; days: Day[] };
/** `part` is where the coach is: 1 cut sheet, 2 exercises, 3 confirmation. `built` means confirmed. */
export type Plan = { id: string; name: string; weeks: number; cycles: Cycle[]; part: 1 | 2 | 3; built: boolean };

export type Kind = 'lift' | 'wod' | 'endurance' | 'mobility';
export const kindOf = (t: DayType): Kind => (t === 'wod' || t === 'endurance' || t === 'mobility' ? t : 'lift');
export const styleLabel = (t: DayType) => DAY_TYPES.find((x) => x.id === t)!.label;

/** Where each workout style starts. The coach changes any of it on the cut sheet. */
export const STYLE: Record<DayType, { slots: number; base: Base }> = {
  strength: { slots: 4, base: { sets: 5, reps: 5, value: 80, unit: 'pct', rest: 180, weekly: 'pct' } },
  muscle: { slots: 5, base: { sets: 3, reps: 10, value: 8, unit: 'effort', rest: 90, weekly: 'none' } },
  power: { slots: 4, base: { sets: 5, reps: 3, value: 60, unit: 'pct', rest: 120, weekly: 'none' } },
  wod: { slots: 3, base: { sets: 1, reps: 10, value: 0, unit: 'bw', rest: 0, weekly: 'none' } },
  endurance: { slots: 0, base: { sets: 1, reps: 1, value: 0, unit: 'bw', rest: 0, weekly: 'none' } },
  mobility: { slots: 5, base: { sets: 2, reps: 1, value: 0, unit: 'bw', rest: 0, weekly: 'none' } },
};

export const newDay = (day: Weekday, type: DayType = 'strength'): Day => ({ day, type, name: '', slots: STYLE[type].slots, base: { ...STYLE[type].base }, hold: { sets: 2, seconds: 30 }, lines: [], wod: { format: 'for_time', scheme: '21-15-9', minutes: 12, reps: 10, moves: [] }, endurance: { exerciseId: 'run', minutes: 30, zone: 2, addMinutes: 5 }, holds: [] });
/** Changing the style resets the structure to that style's starting point. Exercises already chosen are kept. */
export const setStyle = (d: Day, type: DayType): Day => ({ ...d, type, slots: STYLE[type].slots, base: { ...STYLE[type].base } });
export const newPlan = (): Plan => ({ id: `p${Date.now().toString(36)}`, name: '', weeks: 8, part: 1, built: false, cycles: [{ id: 'c1', name: 'Cycle 1', type: 'accumulation', weeks: 8, lighter: false, days: [] }] });

function fit<T extends { exerciseId: string }>(list: T[], n: number, make: () => T): T[] {
  let out = [...list];
  for (let i = out.length - 1; i >= 0 && out.length > n; i -= 1) if (!out[i]!.exerciseId) out.splice(i, 1);
  if (out.length > n) out = out.slice(0, n);
  while (out.length < n) out.push(make());
  return out;
}

/** Makes every workout's lines match its cut-sheet structure: the right number of lines, and the cut-sheet numbers on every line the coach has not changed by hand. */
export function sync(plan: Plan): Plan {
  return { ...plan, cycles: plan.cycles.map((c) => ({ ...c, days: c.days.map((d) => {
    const k = kindOf(d.type);
    if (k === 'lift') return { ...d, lines: fit<Line>(d.lines, d.slots, () => ({ ...d.base, exerciseId: '' })).map((l) => (l.own ? l : { ...l, ...d.base })) };
    if (k === 'wod') return { ...d, wod: { ...d.wod, moves: fit(d.wod.moves, d.slots, () => ({ exerciseId: '', reps: d.wod.reps, lb: 0 })) } };
    if (k === 'mobility') return { ...d, holds: fit<Hold>(d.holds, d.slots, () => ({ ...d.hold, exerciseId: '' })).map((h) => (h.own ? h : { ...h, ...d.hold })) };
    return { ...d, slots: 0 };
  }) })) };
}

/** The exercise on each line of a workout, in order. '' is a line with no exercise yet. */
export const picks = (d: Day): string[] => { const k = kindOf(d.type); return k === 'lift' ? d.lines.map((l) => l.exerciseId) : k === 'wod' ? d.wod.moves.map((m) => m.exerciseId) : k === 'mobility' ? d.holds.map((h) => h.exerciseId) : []; };
export const openCount = (d: Day) => picks(d).filter((id) => !id).length;

export function totals(plan: Plan) {
  const days = plan.cycles.flatMap((c) => c.days);
  const lines = days.reduce((s, d) => s + picks(d).length, 0);
  const open = days.reduce((s, d) => s + openCount(d), 0);
  return { weeks: plan.weeks, cycles: plan.cycles.length, workouts: plan.cycles.reduce((s, c) => s + c.days.length * c.weeks, 0), layouts: days.length, lines, open, chosen: lines - open };
}

const mmss = (sec: number) => (sec % 60 === 0 ? `${sec / 60} min` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
const intensityText = (b: Base) => (b.unit === 'pct' ? `${b.value}% of max` : b.unit === 'lb' ? `${b.value} lb` : b.unit === 'effort' ? `effort ${b.value} of 10` : 'bodyweight');
const weeklyText = { none: 'the same every week', pct: 'add 2.5% each week', lb: 'add 5 lb each week', rep: 'add a rep each week' } as const;
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** A workout's structure in one line of plain words, as set on the cut sheet. */
export function structureText(d: Day): string {
  const k = kindOf(d.type);
  if (k === 'lift') return `${many(d.slots, 'exercise')} · ${many(d.base.sets, 'set')} of ${d.base.reps} · ${intensityText(d.base)} · rest ${mmss(d.base.rest)} · ${weeklyText[d.base.weekly]}`;
  if (k === 'wod') return d.wod.format === 'for_time' ? `For time · ${many(d.slots, 'movement')} · ${d.wod.scheme} reps · stop at ${d.wod.minutes} min` : d.wod.format === 'amrap' ? `As many rounds as possible in ${d.wod.minutes} min · ${many(d.slots, 'movement')}` : `Every minute for ${d.wod.minutes} min · ${many(d.slots, 'movement')}`;
  if (k === 'mobility') return `${many(d.slots, 'hold')} · ${many(d.hold.sets, 'set')} of ${d.hold.seconds} seconds`;
  const act = { run: 'Run', 'rowing-stationary': 'Row', 'bicycling-stationary': 'Bike' }[d.endurance.exerciseId] ?? 'Cardio';
  return `${act} · ${d.endurance.minutes} min · heart-rate zone ${d.endurance.zone}${d.endurance.addMinutes > 0 ? ` · add ${d.endurance.addMinutes} min each week` : ''}`;
}

/** A filled-in plan, so the whole flow can be tested in one click. */
export function examplePlan(): Plan {
  const L = (exerciseId: string, sets: number, reps: number, value: number, unit: Line['unit'], rest: number, weekly: Line['weekly'] = 'none'): Line => ({ exerciseId, sets, reps, value, unit, rest, weekly });
  const d = (day: Weekday, name: string, type: DayType, lines: Line[]): Day => {
    const { exerciseId: _, ...base } = lines[0]!;
    return { ...newDay(day, type), name, slots: lines.length, base, lines: lines.map((l, i) => (i === 0 || JSON.stringify({ ...l, exerciseId: '' }) === JSON.stringify({ ...lines[0]!, exerciseId: '' }) ? l : { ...l, own: true })) };
  };
  return {
    id: `p${Date.now().toString(36)}`, name: 'Linear Strength', weeks: 9, part: 1, built: false,
    cycles: [
      { id: 'c1', name: 'Build', type: 'accumulation', weeks: 4, lighter: true, days: [
        d('mon', 'Squat + bench', 'strength', [L('barbell-full-squat', 5, 5, 75, 'pct', 150, 'pct'), L('barbell-bench-press-medium-grip', 5, 5, 75, 'pct', 150, 'pct'), L('bent-over-barbell-row', 3, 10, 95, 'lb', 75, 'lb')]),
        d('wed', 'Deadlift + press', 'strength', [L('barbell-deadlift', 1, 5, 80, 'pct', 150, 'pct'), L('standing-military-press', 5, 5, 70, 'pct', 150)]),
        d('fri', 'Squat + bench, lighter', 'muscle', [L('barbell-full-squat', 3, 8, 67.5, 'pct', 150), L('barbell-bench-press-medium-grip', 3, 8, 67.5, 'pct', 150)]),
      ] },
      { id: 'c2', name: 'Get heavy', type: 'intensification', weeks: 3, lighter: false, days: [
        d('mon', 'Heavy', 'strength', [L('barbell-full-squat', 4, 3, 85, 'pct', 180, 'pct'), L('barbell-bench-press-medium-grip', 4, 3, 85, 'pct', 180)]),
        { ...newDay('thu', 'wod'), name: 'Pull + WOD', slots: 2, wod: { format: 'for_time', scheme: '21-15-9', minutes: 10, reps: 10, moves: [{ exerciseId: 'thruster', reps: 0, lb: 95 }, { exerciseId: 'pullups', reps: 0, lb: 0 }] } },
      ] },
      { id: 'c3', name: 'Peak', type: 'realization', weeks: 2, lighter: false, days: [
        d('mon', 'Peak', 'strength', [L('barbell-full-squat', 2, 1, 92.5, 'pct', 180)]),
        { ...newDay('sat', 'endurance'), name: 'Easy run', endurance: { exerciseId: 'run', minutes: 30, zone: 2, addMinutes: 5 } },
      ] },
    ],
  };
}

/** Brings a plan saved by an older test build up to this shape. */
export function upgrade(raw: unknown): Plan {
  const p = raw as Plan;
  const hasPicks = (p.cycles ?? []).some((c) => c.days.some((d) => (d.lines ?? []).length + (d.wod?.moves ?? []).length + (d.holds ?? []).length > 0));
  return sync({ ...p, part: p.part ?? (hasPicks ? 2 : 1), cycles: (p.cycles ?? []).map((c) => ({ ...c, days: c.days.map((d) => {
    if (d.base && d.hold && typeof d.slots === 'number') return d;
    const fresh = newDay(d.day, d.type);
    const k = kindOf(d.type);
    const first = d.lines?.[0];
    return { ...fresh, ...d, base: first ? { sets: first.sets, reps: first.reps, value: first.value, unit: first.unit, rest: first.rest, weekly: first.weekly } : fresh.base,
      hold: d.holds?.[0] ? { sets: d.holds[0].sets, seconds: d.holds[0].seconds } : fresh.hold, wod: { ...fresh.wod, ...d.wod },
      lines: (d.lines ?? []).map((l) => ({ ...l, own: true })), holds: (d.holds ?? []).map((h) => ({ ...h, own: true })),
      slots: k === 'lift' ? (d.lines?.length || fresh.slots) : k === 'wod' ? (d.wod?.moves?.length || fresh.slots) : k === 'mobility' ? (d.holds?.length || fresh.slots) : 0 };
  }) })) });
}

/** What still needs doing before each part is complete. Empty list = ready. Part 1 is the cut sheet, part 2 the exercises. */
export function problems(plan: Plan, part: 1 | 2 | 3): string[] {
  const out: string[] = [];
  if (!plan.name.trim()) out.push('Give the program a name.');
  if (plan.weeks < 1) out.push('The program needs at least 1 week.');
  const used = plan.cycles.reduce((s, c) => s + c.weeks, 0);
  if (used !== plan.weeks) out.push(`The cycles add up to ${used} weeks. The program is ${plan.weeks} weeks.`);
  if (plan.cycles.some((c) => !c.name.trim())) out.push('Name every cycle.');
  for (const c of plan.cycles) {
    if (c.days.length === 0) out.push(`Pick at least one training day for ${c.name || 'each cycle'}.`);
    for (const d of c.days) {
      const where = `${c.name}, ${DAY_LABEL[d.day]}`;
      const k = kindOf(d.type);
      if (k !== 'endurance' && d.slots < 1) out.push(`${where}: a ${styleLabel(d.type).toLowerCase()} workout needs at least 1 ${k === 'wod' ? 'movement' : k === 'mobility' ? 'hold' : 'exercise'}.`);
      if (k === 'wod' && d.wod.format === 'for_time' && !/^\d+(-\d+)*$/.test(d.wod.scheme.trim())) out.push(`${where}: write the reps for each round like 21-15-9.`);
    }
  }
  if (part >= 2) for (const c of plan.cycles) for (const d of c.days) { const n = openCount(d); if (n > 0) out.push(`${c.name}, ${DAY_LABEL[d.day]}: ${many(n, 'exercise')} still to choose.`); }
  return out;
}

const intent = (t: DayType) => DAY_TYPES.find((x) => x.id === t)!.intent;

/** The engine's program draft. A line with no exercise yet is written as an open slot, so a blank or half-filled plan still compiles. */
export function toDraft(plan: Plan, coachName = 'Test coach'): ProgramDraftInput {
  const phases = plan.cycles.map((c) => ({
    id: c.id, name: c.name, type: c.type, weeks: c.weeks,
    ...(c.lighter && c.weeks > 1 ? { deload: { strategy: 'reduce_volume' as const, volumePercent: 60 } } : {}),
    sessions: [...c.days].sort((a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day)).map((d) => {
      const base = { id: `${c.id}-${d.day}`, name: d.name.trim() || `${DAY_LABEL[d.day]} workout`, day: d.day, intentions: [intent(d.type)] };
      if (d.type === 'wod') {
        const w = d.wod;
        const scheme = w.scheme.split('-').map(Number).filter((n) => n > 0);
        const load = (lb: number) => (lb > 0 ? { type: 'absolute' as const, value: lb } : { type: 'bodyweight' as const });
        const items = w.moves.map((m, i) => ({ id: `m${i + 1}`, exerciseId: m.exerciseId || OPEN_SLOT_ID, sets: [{ reps: w.format === 'for_time' ? { type: 'per_round_scheme' as const, scheme } : { type: 'fixed' as const, value: Math.max(1, m.reps) }, load: load(m.lb) }] }));
        const block = w.format === 'for_time' ? { id: 'b1', role: 'conditioning' as const, format: 'for_time' as const, items, roundScheme: scheme, timeCapSeconds: w.minutes * 60 }
          : w.format === 'amrap' ? { id: 'b1', role: 'conditioning' as const, format: 'amrap' as const, items, durationSeconds: w.minutes * 60 }
            : { id: 'b1', role: 'conditioning' as const, format: (items.length > 1 ? 'alternating_emom' : 'emom') as 'emom', items, everySeconds: 60, rounds: w.minutes };
        return { ...base, blocks: [block] };
      }
      if (d.type === 'endurance') {
        const e = d.endurance;
        return { ...base, blocks: [{ id: 'b1', role: 'conditioning' as const, format: 'zone_cardio' as const, items: [{ id: 'e1', exerciseId: e.exerciseId, sets: [{ reps: { type: 'duration' as const, seconds: e.minutes * 60 }, load: { type: 'none' as const }, intensity: { type: 'hr_zone' as const, zone: e.zone } }], ...(e.addMinutes > 0 ? { progression: { model: 'duration_progression' as const, secondsIncrement: e.addMinutes * 60 } } : {}) }] }] };
      }
      if (d.type === 'mobility') {
        return { ...base, blocks: [{ id: 'b1', role: 'mobility' as const, format: 'timed_holds' as const, items: d.holds.map((h, i) => ({ id: `h${i + 1}`, exerciseId: h.exerciseId || OPEN_SLOT_ID, sets: Array.from({ length: Math.max(1, h.sets) }, () => ({ reps: { type: 'duration' as const, seconds: Math.max(5, h.seconds) } })) })) }] };
      }
      return { ...base, blocks: d.lines.map((l, i) => ({
        id: `b${i + 1}`, role: (i === 0 ? 'primary' : i === 1 ? 'secondary' : 'accessory') as 'primary', format: 'straight_sets' as const,
        items: [{
          id: `x${i + 1}`, exerciseId: l.exerciseId || OPEN_SLOT_ID, restSeconds: l.rest,
          sets: Array.from({ length: Math.max(1, l.sets) }, () => ({ reps: { type: 'fixed' as const, value: Math.max(1, l.reps) }, load: l.unit === 'pct' ? { type: 'percent_1rm' as const, value: l.value } : l.unit === 'lb' ? { type: 'absolute' as const, value: l.value } : l.unit === 'effort' ? { type: 'rpe' as const, value: Math.min(10, Math.max(1, l.value)) } : { type: 'bodyweight' as const } })),
          ...(l.weekly === 'pct' ? { progression: { model: 'linear_load' as const, incrementPercent: 2.5 } } : l.weekly === 'lb' ? { progression: { model: 'linear_load' as const, increment: 5 } } : l.weekly === 'rep' ? { progression: { model: 'linear_reps' as const, repIncrement: 1 } } : {}),
        }],
      })) };
    }),
  }));
  const goals = [...new Set(plan.cycles.flatMap((c) => c.days.map((d) => intent(d.type))))];
  return {
    schema: 'fitness-applied-program-v2', id: plan.id, name: plan.name.trim() || 'Untitled program', version: '1.0.0',
    author: { kind: 'coach', id: 'coach-test', name: coachName }, audience: { level: 'intermediate' }, units: { load: 'lb', distance: 'mi' },
    intentions: goals.length ? goals : ['general_health'], schedule: { mode: 'fixed_weekdays', daysPerWeek: Math.max(1, ...plan.cycles.map((c) => c.days.length)) }, phases,
  } as ProgramDraftInput;
}

export type TestClient = { name: string; ageYears: number; maxesLb: Record<string, number>; theme: 'gameday' | 'fitness-applied' | 'light' };
export const defaultClient = (): TestClient => ({ name: 'Test client', ageYears: 35, theme: 'gameday', maxesLb: { 'barbell-full-squat': 315, 'barbell-bench-press-medium-grip': 225, 'barbell-deadlift': 405, 'standing-military-press': 135 } });

export function toProfile(c: TestClient, startDate: string): ClientProfileInput {
  return { id: 'test-client', units: { load: 'lb', distance: 'mi' }, level: 'intermediate', ageYears: c.ageYears, startDate,
    maxes: Object.fromEntries(Object.entries(c.maxesLb).filter(([, v]) => v > 0).map(([k, v]) => [k, { oneRmKg: v / 2.2046226218 }])) } as ClientProfileInput;
}

export function nextMonday(from = new Date()): string {
  const d = new Date(Date.UTC(from.getFullYear(), from.getMonth(), from.getDate()));
  d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
}
