/*
  Progression: the coach picks the model and its numbers; this applies them
  week by week to produce the planned prescription. Models that depend on
  logged performance (double/triple progression, RPE autoregulation) are
  compiled to their planned path and flagged `adaptive`, so the app can
  adjust the next session from what the client actually did.
*/
import type { Block, Item, Progression, SetPrescription } from './schema.js';

export type WeekContext = {
  /** 0-based week within the phase. */
  phaseWeek: number;
  /** 0-based week within the program. */
  programWeek: number;
  phaseId: string;
  /** 0-based count of earlier sessions this week that contain the same exercise (for daily undulation). */
  occurrence: number;
};

export type ProgressedItem = { sets: SetPrescription[]; adaptive: boolean; note?: string };

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function withLoad(set: SetPrescription, f: (value: number) => number): SetPrescription {
  if (set.load.value === undefined) return set;
  return { ...set, load: { ...set.load, value: f(set.load.value) } };
}

function bump(set: SetPrescription, amount: number, kind: 'absolute' | 'percent' | 'rpe'): SetPrescription {
  const t = set.load.type;
  if (kind === 'absolute' && (t === 'absolute' || t === 'assistance')) return withLoad(set, (v) => (t === 'assistance' ? Math.max(0, v - amount) : v + amount));
  if (kind === 'absolute' && t === 'rx_by_sex') return { ...set, load: { ...set.load, men: set.load.men && set.load.men + amount, women: set.load.women && set.load.women + amount } };
  if (kind === 'percent' && (t === 'percent_1rm' || t === 'percent_training_max' || t === 'percent_bodyweight' || t === 'top_set_percent')) return withLoad(set, (v) => v + amount);
  if (kind === 'percent' && t === 'absolute') return withLoad(set, (v) => v * (1 + amount / 100));
  if (kind === 'rpe' && t === 'rpe') return withLoad(set, (v) => Math.min(10, v + amount));
  if (kind === 'rpe' && t === 'rir') return withLoad(set, (v) => Math.max(0, v - amount));
  return set;
}

const working = (s: SetPrescription) => s.kind !== 'warmup';

function setFromRepsLoad(base: SetPrescription, x: { reps: number; percent?: number; rpe?: number }): SetPrescription {
  const load = x.percent !== undefined
    ? { ...base.load, type: base.load.type === 'percent_training_max' ? 'percent_training_max' as const : 'percent_1rm' as const, value: x.percent }
    : x.rpe !== undefined ? { type: 'rpe' as const, value: x.rpe } : base.load;
  return { ...base, reps: { type: 'fixed', value: x.reps }, load };
}

function resize(sets: SetPrescription[], count: number): SetPrescription[] {
  const warm = sets.filter((s) => !working(s));
  const work = sets.filter(working);
  if (work.length === 0) return sets;
  const out = [...work];
  while (out.length < count) out.push(clone(out[out.length - 1]!));
  return [...warm, ...out.slice(0, Math.max(1, count))];
}

export function applyProgression(item: Item, p: Progression | undefined, ctx: WeekContext): ProgressedItem {
  let sets = clone(item.sets);
  if (!p || p.model === 'none') return { sets, adaptive: false };
  const w = ctx.phaseWeek;
  switch (p.model) {
    case 'linear_load': {
      const steps = Math.floor(w / p.everyWeeks);
      sets = sets.map((s) => {
        if (!working(s)) return s;
        let out = s;
        if (p.increment) out = bump(out, p.increment * steps, 'absolute');
        if (p.incrementPercent) out = bump(out, p.incrementPercent * steps, 'percent');
        if (p.incrementRpe) out = bump(out, p.incrementRpe * steps, 'rpe');
        return out;
      });
      return { sets, adaptive: false };
    }
    case 'linear_reps': {
      const add = p.repIncrement * Math.floor(w / p.everyWeeks);
      sets = sets.map((s) => {
        if (!working(s) || s.reps.value === undefined) return s;
        const v = s.reps.value + add;
        return { ...s, reps: { ...s.reps, value: p.maxReps ? Math.min(p.maxReps, v) : v } };
      });
      return { sets, adaptive: false };
    }
    case 'double_progression': {
      const [lo, hi] = p.repRange;
      const span = hi - lo + 1;
      const reps = lo + (w % span);
      const cycles = Math.floor(w / span);
      sets = sets.map((s) => {
        if (!working(s)) return s;
        let out: SetPrescription = { ...s, reps: { type: 'fixed', value: reps } };
        if (cycles) out = p.loadIncrementPercent ? bump(out, p.loadIncrementPercent * cycles, 'percent') : bump(out, p.loadIncrement * cycles, 'absolute');
        return out;
      });
      return { sets, adaptive: true, note: `Planned path: reps climb ${lo}→${hi}, then load rises; the app advances early or holds from logged reps.` };
    }
    case 'triple_progression': {
      const [rlo, rhi] = p.repRange;
      const [slo, shi] = p.setRange;
      const rs = rhi - rlo + 1;
      const ss = shi - slo + 1;
      const cycle = rs * ss;
      const inCycle = w % cycle;
      const reps = rlo + (inCycle % rs);
      const setCount = slo + Math.floor(inCycle / rs);
      const cycles = Math.floor(w / cycle);
      sets = resize(sets, setCount).map((s) => (working(s) ? bump({ ...s, reps: { type: 'fixed', value: reps } }, p.loadIncrement * cycles, 'absolute') : s));
      return { sets, adaptive: true, note: 'Planned path: reps, then sets, then load.' };
    }
    case 'step_loading': {
      const cycleLen = p.steps + 1;
      const cycle = Math.floor(w / cycleLen);
      const pos = w % cycleLen;
      const delta = pos < p.steps ? p.stepPercent * pos : p.resetPercent;
      const base = cycle * p.stepPercent;
      sets = sets.map((s) => (working(s) ? bump(s, base + delta, 'percent') : s));
      return { sets, adaptive: false };
    }
    case 'daily_undulating': {
      const day = p.days[ctx.occurrence % p.days.length]!;
      const base = sets.find(working) ?? sets[0]!;
      const count = day.sets ?? sets.filter(working).length;
      return { sets: [...sets.filter((s) => !working(s)), ...Array.from({ length: count }, () => setFromRepsLoad(base, day))], adaptive: false };
    }
    case 'weekly_undulating': {
      const wk = p.weeks[w % p.weeks.length]!;
      const base = sets.find(working) ?? sets[0]!;
      const count = wk.sets ?? sets.filter(working).length;
      return { sets: [...sets.filter((s) => !working(s)), ...Array.from({ length: count }, () => setFromRepsLoad(base, wk))], adaptive: false };
    }
    case 'wave_loading': {
      const base = sets.find(working) ?? sets[0]!;
      const out: SetPrescription[] = sets.filter((s) => !working(s));
      for (let wave = 0; wave < p.waves; wave += 1) {
        for (const step of p.wave) {
          out.push(bump({ ...base, reps: { type: 'fixed', value: step.reps } }, step.percentDelta + wave * p.waveIncrementPercent + p.weeklyPercent * w, 'percent'));
        }
      }
      return { sets: out, adaptive: false, note: 'Second wave runs heavier than the first.' };
    }
    case 'block_periodization': {
      const spec = p.byPhase[ctx.phaseId];
      if (!spec) return { sets, adaptive: false };
      const base = sets.find(working) ?? sets[0]!;
      const count = spec.sets ?? sets.filter(working).length;
      return { sets: [...sets.filter((s) => !working(s)), ...Array.from({ length: count }, () => setFromRepsLoad(base, spec))], adaptive: false };
    }
    case 'percentage_table': {
      const wk = p.weeks[w % p.weeks.length]!;
      const base = sets.find(working) ?? sets[0]!;
      return {
        sets: [...sets.filter((s) => !working(s)), ...wk.sets.map((x) => ({
          ...base,
          kind: x.amrap ? 'amrap' as const : 'working' as const,
          reps: x.amrap ? { type: 'amrap_with_minimum' as const, min: x.reps } : { type: 'fixed' as const, value: x.reps },
          load: { type: p.basis, value: x.percent },
        }))],
        adaptive: false,
      };
    }
    case 'rpe_autoregulation': {
      const base = sets.find(working) ?? sets[0]!;
      const rpe = Math.min(10, p.top.rpe + p.weeklyRpe * w);
      const top: SetPrescription = { ...base, kind: 'top', reps: { type: 'fixed', value: p.top.reps }, load: { type: 'rpe', value: rpe } };
      const backoffs = Array.from({ length: p.backoff.sets }, (): SetPrescription => ({
        ...base, kind: 'backoff', reps: { type: 'fixed', value: p.backoff.reps ?? p.top.reps }, load: { type: 'top_set_percent', value: p.backoff.percentOfTop },
      }));
      return { sets: [...sets.filter((s) => !working(s)), top, ...backoffs], adaptive: true, note: 'Back-off loads follow the top set the client actually logs.' };
    }
    case 'volume_ramp': {
      const count = Math.min(p.maxSets, sets.filter(working).length + p.setIncrement * Math.floor(w / p.everyWeeks));
      return { sets: resize(sets, count), adaptive: false };
    }
    case 'density_progression': {
      sets = sets.map((s) => (s.restSeconds !== undefined ? { ...s, restSeconds: Math.max(p.minRestSeconds, s.restSeconds - p.restReductionSeconds * w) } : s));
      return { sets, adaptive: false };
    }
    case 'duration_progression': {
      const add = p.secondsIncrement * Math.floor(w / p.everyWeeks);
      sets = sets.map((s) => (s.reps.seconds !== undefined ? { ...s, reps: { ...s.reps, seconds: p.maxSeconds ? Math.min(p.maxSeconds, s.reps.seconds + add) : s.reps.seconds + add } } : s));
      return { sets, adaptive: false };
    }
    case 'distance_progression': {
      const steps = Math.floor(w / p.everyWeeks);
      sets = sets.map((s) => {
        if (s.reps.distance === undefined) return s;
        const d = p.percentIncrement ? s.reps.distance * (1 + (p.percentIncrement / 100) * steps) : s.reps.distance + (p.distanceIncrement ?? 0) * steps;
        return { ...s, reps: { ...s.reps, distance: Math.round(d * 100) / 100 } };
      });
      return { sets, adaptive: false };
    }
    case 'pace_progression': {
      sets = sets.map((s) => (s.intensity?.type === 'pace' && s.intensity.paceSeconds !== undefined
        ? { ...s, intensity: { ...s.intensity, paceSeconds: Math.max(p.floorSeconds ?? 1, s.intensity.paceSeconds - p.secondsFasterPerWeek * w) } }
        : s));
      return { sets, adaptive: false };
    }
    case 'custom_table': {
      const row = [...p.weeks].reverse().find((r) => r.week <= w + 1);
      return { sets: row ? clone(row.sets) : sets, adaptive: false };
    }
  }
}

/** Block-level effects of density progression (more rounds, shorter caps). */
export function applyBlockProgression(block: Block, ctx: WeekContext): Block {
  const p = block.progression;
  if (!p || p.model !== 'density_progression') return block;
  const w = ctx.phaseWeek;
  return {
    ...block,
    ...(block.rounds !== undefined && p.extraRounds ? { rounds: block.rounds + Math.floor(p.extraRounds * w) } : {}),
    ...(block.timeCapSeconds !== undefined && p.capReductionSeconds ? { timeCapSeconds: Math.max(60, block.timeCapSeconds - p.capReductionSeconds * w) } : {}),
    ...(block.durationSeconds !== undefined && block.format === 'density' && p.capReductionSeconds ? { durationSeconds: Math.max(60, block.durationSeconds - p.capReductionSeconds * w) } : {}),
  };
}

/** Deload: keep a share of the working sets and scale load targets down. */
export function applyDeload(sets: SetPrescription[], d: { strategy: string; volumePercent: number; intensityPercent: number }): SetPrescription[] {
  if (d.strategy === 'none') return sets;
  const keepVolume = d.strategy === 'reduce_volume' || d.strategy === 'reduce_both' || d.strategy === 'active_recovery';
  const cutIntensity = d.strategy === 'reduce_intensity' || d.strategy === 'reduce_both' || d.strategy === 'active_recovery';
  let out = sets;
  if (keepVolume) {
    const work = sets.filter(working);
    const keep = Math.max(1, Math.round((work.length * d.volumePercent) / 100));
    out = [...sets.filter((s) => !working(s)), ...work.slice(0, keep)];
  }
  if (cutIntensity) {
    const f = d.intensityPercent / 100;
    out = out.map((s) => {
      switch (s.load.type) {
        case 'absolute': case 'percent_1rm': case 'percent_training_max': case 'percent_bodyweight': return withLoad(s, (v) => v * f);
        case 'rx_by_sex': return { ...s, load: { ...s.load, men: s.load.men && s.load.men * f, women: s.load.women && s.load.women * f } };
        case 'rpe': return withLoad(s, (v) => Math.max(5, v - (1 - f) * 20));
        case 'rir': return withLoad(s, (v) => Math.min(6, v + (1 - f) * 20));
        default: return s;
      }
    });
  }
  return out;
}
