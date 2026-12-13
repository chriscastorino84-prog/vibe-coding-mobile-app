/*
  Resolution: one planned set → what this client sees and does.
  Applies the tools (1RM, RPE chart, heart rate, units, rounding) and records
  how every number was reached.
*/
import type { Exercise } from '../ontology/exercise.js';
import type { DistanceUnit, LoadUnit, RepType } from '../ontology/vocabularies.js';
import { bpmRange, HR_ZONES, hrMax } from '../tools/heartRate.js';
import { roundLoad, type RoundingMode } from '../tools/rounding.js';
import { estimateOneRm, percentForRpe, rpeForPercent } from '../tools/strength.js';
import { formatDistance, formatDuration, formatLoad, formatPace, paceToUnit, toKg, toMetres } from '../tools/units.js';
import type { ClientProfile, ProgramDraft, SetPrescription } from './schema.js';

export type Warning = { code: string; severity: 'error' | 'warning' | 'info'; path: string; message: string };

export type ResolvedReps = {
  type: RepType;
  value?: number; min?: number; max?: number; scheme?: number[]; seconds?: number; metres?: number; calories?: number;
  display: string;
};

export type ResolvedLoad = {
  type: SetPrescription['load']['type'];
  kg?: number;
  display: string;
  basis?: string;
  percentOf1Rm?: number;
  rpe?: number;
  rir?: number;
  method?: string;
  /** The planned target could not be met as written and a fallback was used. */
  fallback?: boolean;
  /** With a fallback: the percentage the coach wrote, and what it is a percentage of. */
  planned?: { percent: number; of: '1RM' | 'training max' };
  /** The app finishes this number from what the client logs (top-set percentages, adaptive models). */
  dependsOnLog?: boolean;
};

export type ResolvedIntensity = { type: string; display: string; bpm?: { low: number; high: number }; paceSeconds?: number; unit?: DistanceUnit; watts?: number; method?: string };

export type ResolvedSet = {
  index: number;
  kind: SetPrescription['kind'];
  reps: ResolvedReps;
  load: ResolvedLoad;
  intensity?: ResolvedIntensity;
  restSeconds?: number;
  tempo?: string;
  cluster?: { repsPerCluster: number; restSeconds: number };
  notes?: string;
};

export type ResolveContext = {
  program: ProgramDraft;
  client: ClientProfile;
  exercise: Exercise;
  /** The max to use — undefined when the exercise was substituted (the original's max doesn't transfer). */
  maxKey: string | null;
  side: 'both' | 'each' | 'left' | 'right' | 'alternating';
  path: string;
  warn: (w: Warning) => void;
};

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ''));

export function resolveReps(s: SetPrescription, programDistance: DistanceUnit, clientDistance: DistanceUnit, side: ResolveContext['side']): ResolvedReps {
  const r = s.reps;
  const sideText = side === 'each' || r.type === 'each_side' ? ' each side' : side === 'alternating' ? ' alternating' : side === 'left' ? ' left' : side === 'right' ? ' right' : '';
  const metres = r.distance !== undefined ? toMetres(r.distance, programDistance) : undefined;
  const base: ResolvedReps = { type: r.type, ...(r.value !== undefined ? { value: r.value } : {}), ...(r.min !== undefined ? { min: r.min } : {}), ...(r.max !== undefined ? { max: r.max } : {}), ...(r.scheme ? { scheme: r.scheme } : {}), ...(r.seconds !== undefined ? { seconds: r.seconds } : {}), ...(metres !== undefined ? { metres } : {}), ...(r.calories !== undefined ? { calories: r.calories } : {}), display: '' };
  switch (r.type) {
    case 'fixed': case 'each_side': base.display = r.value !== undefined ? `${r.value}${sideText}` : `${formatDuration(r.seconds!)}${sideText}`; break;
    case 'range': base.display = `${r.min}–${r.max}${sideText}`; break;
    case 'amrap': base.display = `AMRAP${sideText}`; break;
    case 'amrap_with_minimum': base.display = `${r.min}+${sideText}`; break;
    case 'to_failure': base.display = `to failure${sideText}`; break;
    case 'duration': base.display = `${formatDuration(r.seconds!)}${sideText}`; break;
    case 'distance': base.display = formatDistance(metres!, clientDistance); break;
    case 'calories': base.display = `${fmt(r.calories!)} cal`; break;
    case 'per_round_scheme': base.display = r.scheme!.join('-'); break;
    case 'max_height': base.display = 'max height'; break;
    case 'max_distance': base.display = 'max distance'; break;
  }
  return base;
}

function repsForEffort(s: SetPrescription): number | undefined {
  const r = s.reps;
  if (r.type === 'fixed' || r.type === 'each_side') return r.value;
  if (r.type === 'range') return r.min;
  if (r.type === 'amrap_with_minimum') return r.min;
  return undefined;
}

export function clientMaxes(ctx: ResolveContext): { oneRmKg?: number; trainingMaxKg?: number; method?: string } {
  if (!ctx.maxKey) return {};
  const m = ctx.client.maxes[ctx.maxKey];
  if (!m) return {};
  let oneRm = m.oneRmKg;
  let method = oneRm !== undefined ? (m.testedOn ? `tested ${m.testedOn}` : 'entered') : undefined;
  if (oneRm === undefined && m.fromSet) {
    const e = estimateOneRm(m.fromSet.loadKg, m.fromSet.reps, ctx.program.settings.oneRmFormula, { ...(m.fromSet.rpe !== undefined ? { rpe: m.fromSet.rpe } : {}), ...(m.fromSet.rir !== undefined ? { rir: m.fromSet.rir } : {}) });
    oneRm = e.oneRm;
    method = `estimated (${e.note}) from ${fmt(m.fromSet.loadKg)} kg × ${m.fromSet.reps}`;
  }
  const tm = m.trainingMaxKg ?? (oneRm !== undefined ? (oneRm * ctx.program.settings.trainingMaxPercent) / 100 : undefined);
  return { ...(oneRm !== undefined ? { oneRmKg: oneRm } : {}), ...(tm !== undefined ? { trainingMaxKg: tm } : {}), ...(method ? { method } : {}) };
}

export function resolveLoad(s: SetPrescription, ctx: ResolveContext, prev: ResolvedSet | undefined, top: ResolvedSet | undefined): ResolvedLoad {
  const { program, client, exercise } = ctx;
  const unit: LoadUnit = client.units.load;
  const mode = program.settings.rounding as RoundingMode;
  const round = (kg: number) => roundLoad(kg, unit, exercise.equipment, mode).kg;
  const L = s.load;
  const maxes = clientMaxes(ctx);
  const percentLoad = (pct: number, basisKg: number | undefined, basisName: '1RM' | 'training max'): ResolvedLoad => {
    const reps = repsForEffort(s);
    if (basisKg !== undefined) {
      const kg = round((pct / 100) * basisKg);
      const p1 = basisName === '1RM' ? pct / 100 : (pct / 100) * (basisKg / (maxes.oneRmKg ?? basisKg / (program.settings.trainingMaxPercent / 100)));
      return { type: L.type, kg, display: formatLoad(kg, unit), basis: `${fmt(pct)}% of ${basisName} ${formatLoad(basisKg, unit)}`, percentOf1Rm: p1, method: maxes.method };
    }
    if (!exercise.maxTestable) ctx.warn({ code: 'max_not_testable', severity: 'warning', path: ctx.path, message: `${exercise.name} isn't a lift people usually max; a percentage target may not suit it` });
    ctx.warn({ code: 'missing_max', severity: 'warning', path: ctx.path, message: `No ${basisName} for ${exercise.name}${ctx.maxKey === null ? ' (substituted exercise)' : ''}; ${program.settings.missingMax === 'rpe' ? 'prescribed by RPE instead' : 'load left for the client to choose'}` });
    if (program.settings.missingMax === 'rpe' && reps !== undefined) {
      const rpe = rpeForPercent(reps, pct / 100);
      return { type: L.type, display: `RPE ${fmt(rpe)} (${fmt(pct)}% target)`, rpe, fallback: true, basis: `no ${basisName} on file`, planned: { percent: pct, of: basisName } };
    }
    return { type: L.type, display: `${fmt(pct)}% of ${basisName} (choose a load)`, fallback: true, planned: { percent: pct, of: basisName } };
  };
  switch (L.type) {
    case 'none': return { type: 'none', display: '' };
    case 'absolute': {
      const kg = round(toKg(L.value!, program.units.load));
      return { type: L.type, kg, display: formatLoad(kg, unit) };
    }
    case 'percent_1rm': {
      const pct = L.value ?? ((L.min! + (L.max ?? L.min!)) / 2);
      const r = percentLoad(pct, maxes.oneRmKg, '1RM');
      if (L.value === undefined && L.max !== undefined) r.basis = `${fmt(L.min!)}–${fmt(L.max)}% of 1RM${r.basis ? ` · ${r.basis}` : ''}`;
      return r;
    }
    case 'percent_training_max': return percentLoad(L.value ?? L.min!, maxes.trainingMaxKg, 'training max');
    case 'rpe': case 'rir': {
      const rpe = L.type === 'rpe' ? (L.value ?? L.min!) : 10 - L.value!;
      const reps = repsForEffort(s);
      const label = L.type === 'rpe' ? `RPE ${fmt(rpe)}` : `${fmt(L.value!)} in reserve`;
      if (reps !== undefined && maxes.oneRmKg !== undefined) {
        const pc = percentForRpe(reps, rpe);
        const kg = round(pc.percent * maxes.oneRmKg);
        return { type: L.type, kg, display: `${label} (≈ ${formatLoad(kg, unit)})`, rpe, rir: 10 - rpe, percentOf1Rm: pc.percent, method: pc.method, basis: `suggested from 1RM ${formatLoad(maxes.oneRmKg, unit)}` };
      }
      return { type: L.type, display: label, rpe, rir: 10 - rpe };
    }
    case 'percent_bodyweight': {
      if (!client.bodyweightKg) {
        ctx.warn({ code: 'bodyweight_missing', severity: 'warning', path: ctx.path, message: 'Load is a share of bodyweight but the client has no bodyweight on file' });
        return { type: L.type, display: `${fmt(L.value!)}% of bodyweight`, fallback: true };
      }
      const kg = round((L.value! / 100) * client.bodyweightKg);
      return { type: L.type, kg, display: formatLoad(kg, unit), basis: `${fmt(L.value!)}% of bodyweight ${formatLoad(client.bodyweightKg, unit)}` };
    }
    case 'bodyweight': return { type: L.type, display: 'Bodyweight' };
    case 'assistance': {
      const kg = toKg(L.value!, program.units.load);
      return { type: L.type, kg: -kg, display: `${formatLoad(kg, unit)} assistance` };
    }
    case 'band': return { type: L.type, display: `${L.band} band` };
    case 'as_heavy_as_possible': return { type: L.type, display: 'As heavy as possible' };
    case 'rx_by_sex': {
      const pick = client.sex === 'female' ? L.women : client.sex === 'male' ? L.men : undefined;
      if (pick !== undefined) { const kg = round(toKg(pick, program.units.load)); return { type: L.type, kg, display: formatLoad(kg, unit), basis: 'Rx' }; }
      if (client.sex === 'unspecified') ctx.warn({ code: 'rx_needs_sex', severity: 'info', path: ctx.path, message: 'Rx loads are listed for both divisions; the client picks' });
      const both = [L.men, L.women].filter((x): x is number => x !== undefined).map((x) => formatLoad(round(toKg(x, program.units.load)), unit).replace(` ${unit}`, ''));
      return { type: L.type, display: `${both.join('/')} ${unit}`, basis: 'Rx (men/women)' };
    }
    case 'relative_to_previous': {
      if (L.deltaPercent === 0 || L.deltaAbsolute === 0) {
        return prev?.load.kg !== undefined
          ? { type: L.type, kg: prev.load.kg, display: formatLoad(prev.load.kg, unit), basis: 'same load as the previous set' }
          : { type: L.type, display: 'same load as the previous set', dependsOnLog: true };
      }
      if (prev?.load.kg !== undefined) {
        const kg = round(L.deltaPercent !== undefined ? prev.load.kg * (1 + L.deltaPercent / 100) : prev.load.kg + toKg(L.deltaAbsolute!, program.units.load));
        return { type: L.type, kg, display: formatLoad(kg, unit), basis: L.deltaPercent !== undefined ? `${L.deltaPercent > 0 ? '+' : ''}${fmt(L.deltaPercent)}% from the previous set` : `${L.deltaAbsolute! > 0 ? '+' : ''}${fmt(L.deltaAbsolute!)} ${program.units.load} from the previous set` };
      }
      return { type: L.type, display: L.deltaPercent !== undefined ? `${L.deltaPercent > 0 ? '+' : ''}${fmt(L.deltaPercent)}% from the previous set` : `${L.deltaAbsolute! > 0 ? '+' : ''}${fmt(L.deltaAbsolute!)} ${program.units.load} from the previous set`, dependsOnLog: true };
    }
    case 'top_set_percent': {
      if (top?.load.kg !== undefined) {
        const kg = round((L.value! / 100) * top.load.kg);
        return { type: L.type, kg, display: formatLoad(kg, unit), basis: `${fmt(L.value!)}% of the top set` };
      }
      return { type: L.type, display: `${fmt(L.value!)}% of today's top set`, dependsOnLog: true };
    }
  }
}

export function resolveIntensity(s: SetPrescription, ctx: ResolveContext): ResolvedIntensity | undefined {
  const i = s.intensity;
  if (!i || i.type === 'none') return undefined;
  const { client, program } = ctx;
  const max = hrMax(program.settings.hrMaxFormula, { ...(client.ageYears !== undefined ? { ageYears: client.ageYears } : {}), ...(client.measuredHrMax !== undefined ? { measuredHrMax: client.measuredHrMax } : {}) });
  const needHr = () => ctx.warn({ code: 'hr_profile_missing', severity: 'info', path: ctx.path, message: 'Heart-rate targets need age or a measured max heart rate; shown as zones only' });
  switch (i.type) {
    case 'hr_zone': {
      const z = i.zone as 1 | 2 | 3 | 4 | 5;
      if (!max) { needHr(); return { type: i.type, display: `Zone ${z}` }; }
      const r = bpmRange(max.bpm, HR_ZONES[z], client.restingHr);
      return { type: i.type, display: `Zone ${z} (${r.low}–${r.high} bpm)`, bpm: { low: r.low, high: r.high }, method: `${r.method}, HRmax ${max.method}` };
    }
    case 'percent_hr_max': case 'percent_hr_reserve': {
      const lo = i.min! / 100; const hi = (i.max ?? i.min!) / 100;
      if (!max) { needHr(); return { type: i.type, display: `${fmt(i.min!)}${i.max ? `–${fmt(i.max)}` : ''}% of ${i.type === 'percent_hr_max' ? 'max HR' : 'HR reserve'}` }; }
      const reserve = i.type === 'percent_hr_reserve' ? client.restingHr : undefined;
      if (i.type === 'percent_hr_reserve' && !reserve) ctx.warn({ code: 'resting_hr_missing', severity: 'info', path: ctx.path, message: 'Heart-rate reserve needs a resting heart rate; using % of max instead' });
      const r = bpmRange(max.bpm, [lo, hi], reserve);
      return { type: i.type, display: `${r.low}–${r.high} bpm`, bpm: { low: r.low, high: r.high }, method: r.method };
    }
    case 'pace': {
      const sec = paceToUnit(i.paceSeconds!, program.units.distance, client.units.distance);
      return { type: i.type, display: formatPace(sec, client.units.distance), paceSeconds: sec, unit: client.units.distance };
    }
    case 'power': return { type: i.type, display: `${fmt(i.watts!)} W`, watts: i.watts! };
    case 'rpe_cr10': return { type: i.type, display: `Effort ${fmt(i.min!)}${i.max ? `–${fmt(i.max)}` : ''}/10` };
    case 'talk_test': return { type: i.type, display: 'Conversational — you can talk in full sentences' };
    case 'percent_max_effort': return { type: i.type, display: `${fmt(i.min!)}${i.max ? `–${fmt(i.max)}` : ''}% effort` };
    default: return undefined;
  }
}

export function resolveSets(sets: SetPrescription[], ctx: ResolveContext, defaultRest: number | undefined): ResolvedSet[] {
  const out: ResolvedSet[] = [];
  let top: ResolvedSet | undefined;
  sets.forEach((s, index) => {
    const prev = out[out.length - 1];
    let load = resolveLoad(s, { ...ctx, path: `${ctx.path}.sets[${index}]` }, prev, top);
    if (s.dropPercent !== undefined && prev?.load.kg !== undefined && (s.load.type === 'none' || s.kind === 'drop')) {
      const kg = roundLoad(prev.load.kg * (1 - s.dropPercent / 100), ctx.client.units.load, ctx.exercise.equipment, ctx.program.settings.rounding).kg;
      load = { type: 'relative_to_previous', kg, display: formatLoad(kg, ctx.client.units.load), basis: `−${fmt(s.dropPercent)}% drop` };
    } else if (s.dropPercent !== undefined && prev && prev.load.kg === undefined) {
      load = { type: 'relative_to_previous', display: `drop ${fmt(s.dropPercent)}%`, dependsOnLog: true };
    }
    const intensity = resolveIntensity(s, { ...ctx, path: `${ctx.path}.sets[${index}]` });
    const rest = s.restSeconds ?? defaultRest;
    const r: ResolvedSet = {
      index, kind: s.kind,
      reps: resolveReps(s, ctx.program.units.distance, ctx.client.units.distance, ctx.side),
      load,
      ...(intensity ? { intensity } : {}),
      ...(rest !== undefined ? { restSeconds: rest } : {}),
      ...(s.tempo ? { tempo: s.tempo } : {}),
      ...(s.cluster ? { cluster: s.cluster } : {}),
      ...(s.notes ? { notes: s.notes } : {}),
    };
    if (s.kind === 'top' || (top === undefined && s.kind !== 'warmup')) top = r;
    out.push(r);
  });
  return out;
}
