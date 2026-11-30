/*
  Load rounding: turn a computed load into one the client can actually load,
  in their units, for the equipment the exercise uses.
*/
import type { Equipment, LoadUnit } from '../ontology/vocabularies.js';
import { fromKg, toKg } from './units.js';

export type RoundingMode = 'nearest' | 'down' | 'up';

export type RoundingRules = {
  /** Smallest total jump on a barbell (two of the smallest plates). */
  barbell: Record<LoadUnit, number>;
  dumbbell: Record<LoadUnit, number>;
  machine: Record<LoadUnit, number>;
  /** Available kettlebells, in each unit. */
  kettlebell: Record<LoadUnit, number[]>;
  other: Record<LoadUnit, number>;
};

export const DEFAULT_ROUNDING: RoundingRules = {
  barbell: { lb: 5, kg: 2.5 },
  dumbbell: { lb: 5, kg: 2 },
  machine: { lb: 5, kg: 2.5 },
  kettlebell: {
    kg: [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48],
    lb: [10, 15, 20, 25, 30, 35, 40, 45, 50, 53, 62, 70, 80, 88, 97, 106],
  },
  other: { lb: 2.5, kg: 1 },
};

type Family = 'barbell' | 'dumbbell' | 'machine' | 'kettlebell' | 'other';

export function equipmentFamily(equipment: readonly Equipment[]): Family {
  if (equipment.some((e) => e === 'barbell' || e === 'ez_bar' || e === 'trap_bar' || e === 'safety_bar' || e === 'smith_machine' || e === 'landmine')) return 'barbell';
  if (equipment.includes('kettlebell')) return 'kettlebell';
  if (equipment.includes('dumbbell')) return 'dumbbell';
  if (equipment.some((e) => e === 'machine' || e === 'cable')) return 'machine';
  return 'other';
}

const step = (v: number, inc: number, mode: RoundingMode) => (mode === 'down' ? Math.floor(v / inc) : mode === 'up' ? Math.ceil(v / inc) : Math.round(v / inc)) * inc;

/** Returns the rounded load in kilograms (canonical) and the step that was used. */
export function roundLoad(kg: number, unit: LoadUnit, equipment: readonly Equipment[], mode: RoundingMode = 'nearest', rules: RoundingRules = DEFAULT_ROUNDING): { kg: number; family: Family; increment: string } {
  const family = equipmentFamily(equipment);
  const v = fromKg(kg, unit);
  if (family === 'kettlebell') {
    const bells = [...rules.kettlebell[unit]].sort((a, b) => a - b);
    let pick = bells[0]!;
    for (const b of bells) {
      if (mode === 'down' ? b <= v : mode === 'up' ? b >= v && pick < v : Math.abs(b - v) < Math.abs(pick - v)) pick = b;
    }
    if (mode === 'up') pick = bells.find((b) => b >= v) ?? bells[bells.length - 1]!;
    if (mode === 'down') pick = [...bells].reverse().find((b) => b <= v) ?? bells[0]!;
    return { kg: toKg(pick, unit), family, increment: 'kettlebell sizes' };
  }
  const inc = rules[family][unit];
  return { kg: toKg(Math.max(inc, step(v, inc, mode)), unit), family, increment: `${inc} ${unit}` };
}
