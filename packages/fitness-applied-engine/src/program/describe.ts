/*
  Says in plain words what a coach-chosen progression does from week to week.
  Used wherever a person reads the program: exports, the coach portal, the app.
*/
import type { DistanceUnit, LoadUnit } from '../ontology/vocabularies.js';
import { formatDuration } from '../tools/units.js';
import type { Progression } from './schema.js';

const n = (v: number) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100));
const every = (weeks: number) => (weeks === 1 ? 'every week' : `every ${weeks} weeks`);
const plural = (count: number, word: string) => `${n(count)} ${word}${count === 1 ? '' : 's'}`;
const target = (t: { reps: number; percent?: number; rpe?: number; sets?: number }) =>
  `${t.sets ? `${t.sets} × ` : ''}${t.reps}${t.percent !== undefined ? ` at ${n(t.percent)}%` : ''}${t.rpe !== undefined ? ` at effort ${n(t.rpe)} of 10` : ''}`;

export function describeProgression(p: Progression | undefined, units: { load: LoadUnit; distance: DistanceUnit }): string {
  if (!p) return 'Stays the same every week';
  switch (p.model) {
    case 'none': return 'Stays the same every week';
    case 'linear_load':
      if (p.incrementPercent !== undefined) return `Add ${n(p.incrementPercent)}% ${every(p.everyWeeks)}`;
      if (p.increment !== undefined) return `Add ${n(p.increment)} ${units.load} ${every(p.everyWeeks)}`;
      if (p.incrementRpe !== undefined) return `Raise the effort by ${n(p.incrementRpe)} ${every(p.everyWeeks)}`;
      return 'Stays the same every week';
    case 'linear_reps': return `Add ${plural(p.repIncrement, 'rep')} ${every(p.everyWeeks)}${p.maxReps ? `, up to ${p.maxReps}` : ''}`;
    case 'double_progression':
      return `Build from ${p.repRange[0]} to ${p.repRange[1]} reps. Then add ${p.loadIncrementPercent !== undefined ? `${n(p.loadIncrementPercent)}%` : `${n(p.loadIncrement)} ${units.load}`} and start again at ${p.repRange[0]}. Moves on when the client hits the reps.`;
    case 'triple_progression':
      return `Build reps (${p.repRange[0]} to ${p.repRange[1]}), then sets (${p.setRange[0]} to ${p.setRange[1]}), then add ${n(p.loadIncrement)} ${units.load}. Moves on when the client hits the reps.`;
    case 'step_loading': return `Add ${n(p.stepPercent)}% a week for ${plural(p.steps, 'week')}, then step back ${n(Math.abs(p.resetPercent))}% and climb again`;
    case 'daily_undulating': return `Changes each workout in the week: ${p.days.map(target).join(', then ')}`;
    case 'weekly_undulating': return `Changes each week, then repeats: ${p.weeks.map(target).join(', then ')}`;
    case 'wave_loading':
      return `Waves of ${p.wave.map((w) => w.reps).join(', ')} reps. ${plural(p.waves, 'wave')}, each ${n(p.waveIncrementPercent)}% heavier than the last${p.weeklyPercent ? `. Add ${n(p.weeklyPercent)}% each week` : ''}`;
    case 'block_periodization': return `Set for each cycle: ${Object.entries(p.byPhase).map(([phase, t]) => `${phase}: ${target(t)}`).join('; ')}`;
    case 'percentage_table': return `Follows a set table of percentages of the ${p.basis === 'percent_1rm' ? 'max' : 'training max'}, one row per week (${plural(p.weeks.length, 'week')}, then it repeats)`;
    case 'rpe_autoregulation':
      return `Top set of ${p.top.reps} at effort ${n(p.top.rpe)} of 10, then ${plural(p.backoff.sets, 'back-off set')} at ${n(p.backoff.percentOfTop)}% of the top set${p.weeklyRpe ? `. Effort rises ${n(p.weeklyRpe)} each week` : ''}`;
    case 'volume_ramp': return `Add ${plural(p.setIncrement, 'set')} ${every(p.everyWeeks)}, up to ${p.maxSets}`;
    case 'density_progression': {
      const parts = [
        p.restReductionSeconds ? `${formatDuration(p.restReductionSeconds)} less rest${p.minRestSeconds ? ` (never under ${formatDuration(p.minRestSeconds)})` : ''}` : '',
        p.extraRounds ? (p.extraRounds >= 1 ? plural(p.extraRounds, 'more round') : `1 more round every ${Math.round(1 / p.extraRounds)} weeks`) : '',
        p.capReductionSeconds ? `${formatDuration(p.capReductionSeconds)} less time allowed` : '',
      ].filter(Boolean);
      return parts.length ? `Each week: ${parts.join(', ')}` : 'Stays the same every week';
    }
    case 'duration_progression': return `Add ${formatDuration(p.secondsIncrement)} ${every(p.everyWeeks)}${p.maxSeconds ? `, up to ${formatDuration(p.maxSeconds)}` : ''}`;
    case 'distance_progression':
      return p.percentIncrement !== undefined ? `Add ${n(p.percentIncrement)}% distance ${every(p.everyWeeks)}` : `Add ${n(p.distanceIncrement ?? 0)} ${units.distance} ${every(p.everyWeeks)}`;
    case 'pace_progression': return `${formatDuration(p.secondsFasterPerWeek)} faster per ${units.distance} each week${p.floorSeconds ? `, no faster than ${formatDuration(p.floorSeconds)} per ${units.distance}` : ''}`;
    case 'custom_table': return `Follows the coach's own week-by-week table (${plural(p.weeks.length, 'entry')})`;
    default: { const never: never = p; return String(never); }
  }
}
