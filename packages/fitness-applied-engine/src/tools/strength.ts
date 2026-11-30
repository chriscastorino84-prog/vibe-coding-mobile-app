/*
  Strength tools: 1RM estimation, load ↔ reps ↔ effort.

  Every result carries its method and version. Estimates are approximate;
  equations are most reliable at low reps (≤10) and close to failure.
*/
import type { OneRmFormula } from '../ontology/vocabularies.js';

export const STRENGTH_TOOLS_VERSION = 'strength-2026.11.30';

type Formula = { oneRm: (load: number, reps: number) => number; percentAt: (reps: number) => number; maxReps: number; citation: string };

/** Percent of 1RM a formula predicts for `reps` to failure (the inverse used to prescribe loads). */
const FORMULAS: Record<Exclude<OneRmFormula, 'blended'>, Formula> = {
  epley: { oneRm: (w, r) => (r === 1 ? w : w * (1 + r / 30)), percentAt: (r) => (r === 1 ? 1 : 1 / (1 + r / 30)), maxReps: 12, citation: 'Epley (1985)' },
  brzycki: { oneRm: (w, r) => w * (36 / (37 - r)), percentAt: (r) => (37 - r) / 36, maxReps: 10, citation: 'Brzycki (1993)' },
  lander: { oneRm: (w, r) => (100 * w) / (101.3 - 2.67123 * r), percentAt: (r) => (101.3 - 2.67123 * r) / 100, maxReps: 10, citation: 'Lander (1985)' },
  lombardi: { oneRm: (w, r) => w * r ** 0.1, percentAt: (r) => 1 / r ** 0.1, maxReps: 10, citation: 'Lombardi (1989)' },
  mayhew: { oneRm: (w, r) => (100 * w) / (52.2 + 41.9 * Math.exp(-0.055 * r)), percentAt: (r) => (52.2 + 41.9 * Math.exp(-0.055 * r)) / 100, maxReps: 15, citation: 'Mayhew et al. (1992)' },
  oconner: { oneRm: (w, r) => w * (1 + 0.025 * r), percentAt: (r) => 1 / (1 + 0.025 * r), maxReps: 10, citation: "O'Conner et al. (1989)" },
  wathan: { oneRm: (w, r) => (100 * w) / (48.8 + 53.8 * Math.exp(-0.075 * r)), percentAt: (r) => (48.8 + 53.8 * Math.exp(-0.075 * r)) / 100, maxReps: 15, citation: 'Wathan (1994)' },
};

export type OneRmEstimate = { oneRm: number; method: OneRmFormula; methodVersion: string; repsToFailure: number; reliable: boolean; note: string };

/** Estimate 1RM from a set. RIR (or RPE) raises the reps-to-failure used in the equation. */
export function estimateOneRm(load: number, reps: number, formula: OneRmFormula = 'blended', effort?: { rpe?: number; rir?: number }): OneRmEstimate {
  if (!(load > 0)) throw new RangeError('load must be positive');
  if (!(Number.isInteger(reps) && reps >= 1)) throw new RangeError('reps must be a positive integer');
  const rir = effort?.rir ?? (effort?.rpe !== undefined ? 10 - effort.rpe : 0);
  const r = Math.round(reps + Math.max(0, rir));
  const names = formula === 'blended'
    ? (Object.keys(FORMULAS) as Array<keyof typeof FORMULAS>).filter((k) => r <= FORMULAS[k].maxReps)
    : [formula];
  const usable = names.length ? names : (['mayhew', 'wathan'] as const);
  // A true single (one rep, nothing left) is the 1RM by definition, whatever the formula.
  const value = r === 1 ? load : usable.reduce((s, k) => s + FORMULAS[k].oneRm(load, r), 0) / usable.length;
  const reliable = r <= 10;
  return {
    oneRm: value,
    method: formula,
    methodVersion: STRENGTH_TOOLS_VERSION,
    repsToFailure: r,
    reliable,
    note: formula === 'blended' ? `Mean of ${usable.join(', ')}` : FORMULAS[formula as keyof typeof FORMULAS].citation,
  };
}

/** Fraction of 1RM that can be lifted for `reps` to failure, by formula. */
export function percentForReps(reps: number, formula: OneRmFormula = 'blended'): number {
  if (reps <= 1) return 1;
  if (formula !== 'blended') return FORMULAS[formula].percentAt(reps);
  const names = (Object.keys(FORMULAS) as Array<keyof typeof FORMULAS>).filter((k) => reps <= FORMULAS[k].maxReps);
  const usable = names.length ? names : (['mayhew', 'wathan'] as const);
  return usable.reduce((s, k) => s + FORMULAS[k].percentAt(reps), 0) / usable.length;
}

/*
  RPE chart (Tuchscherer / Reactive Training Systems). The whole chart is one
  sequence: each half point of RPE and each extra rep moves one step along it.
  Index = 2 × (reps − 1) + 2 × (10 − RPE).
*/
const RTS_SEQUENCE = [100, 97.8, 95.5, 93.9, 92.2, 90.7, 89.2, 87.8, 86.3, 85.0, 83.7, 82.4, 81.1, 79.9, 78.6, 77.4, 76.2, 75.1, 73.9, 72.3, 70.7, 69.4, 68.0, 66.7, 65.3, 64.0, 62.6, 61.3, 59.9, 58.6, 57.4];
export const RPE_CHART = { name: 'RTS RPE chart (Tuchscherer)', version: 'rts-v1', minRpe: 6, maxRpe: 10, maxReps: 12 } as const;

/** Fraction of 1RM for a set of `reps` at `rpe`. Outside the chart, falls back to the blended equation with RIR. */
export function percentForRpe(reps: number, rpe: number): { percent: number; method: string } {
  const halfSteps = Math.round(rpe * 2) / 2;
  const index = 2 * (reps - 1) + 2 * (10 - halfSteps);
  if (Number.isInteger(index) && index >= 0 && index < RTS_SEQUENCE.length && halfSteps >= RPE_CHART.minRpe && reps <= RPE_CHART.maxReps) {
    return { percent: RTS_SEQUENCE[index]! / 100, method: RPE_CHART.version };
  }
  return { percent: percentForReps(Math.round(reps + (10 - rpe))), method: 'blended-equation-with-rir' };
}

export const percentForRir = (reps: number, rir: number) => percentForRpe(reps, 10 - rir);

/** The RPE a set of `reps` at `percent` of 1RM most likely is (nearest half point, clamped 6–10). */
export function rpeForPercent(reps: number, percent: number): number {
  let best = 10; let gap = Infinity;
  for (let rpe = 10; rpe >= 6; rpe -= 0.5) {
    const d = Math.abs(percentForRpe(reps, rpe).percent - percent);
    if (d < gap) { gap = d; best = rpe; }
  }
  return best;
}
