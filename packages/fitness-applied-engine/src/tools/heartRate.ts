import type { HrMaxFormula } from '../ontology/vocabularies.js';

export const HR_TOOLS_VERSION = 'hr-2026.11.30';

const HR_MAX: Record<Exclude<HrMaxFormula, 'measured'>, { f: (age: number) => number; citation: string }> = {
  tanaka: { f: (a) => 208 - 0.7 * a, citation: 'Tanaka et al. (2001)' },
  fox: { f: (a) => 220 - a, citation: 'Fox et al. (1971)' },
  gellish: { f: (a) => 207 - 0.7 * a, citation: 'Gellish et al. (2007)' },
  nes: { f: (a) => 211 - 0.64 * a, citation: 'Nes et al. (2013)' },
};

export function hrMax(formula: HrMaxFormula, input: { ageYears?: number; measuredHrMax?: number }): { bpm: number; method: string } | null {
  if (formula === 'measured' || input.measuredHrMax) {
    return input.measuredHrMax ? { bpm: input.measuredHrMax, method: 'measured' } : null;
  }
  if (input.ageYears === undefined) return null;
  return { bpm: Math.round(HR_MAX[formula].f(input.ageYears)), method: `${formula} (${HR_MAX[formula].citation})` };
}

/** Five-zone model as fractions (of HRmax, or of heart-rate reserve when resting HR is known). */
export const HR_ZONES: Record<1 | 2 | 3 | 4 | 5, [number, number]> = { 1: [0.5, 0.6], 2: [0.6, 0.7], 3: [0.7, 0.8], 4: [0.8, 0.9], 5: [0.9, 1.0] };

/** bpm range for a fraction range; Karvonen (heart-rate reserve) when resting HR is given. */
export function bpmRange(max: number, fractions: [number, number], restingHr?: number): { low: number; high: number; method: 'karvonen' | 'percent_hr_max' } {
  if (restingHr) {
    const reserve = max - restingHr;
    return { low: Math.round(restingHr + reserve * fractions[0]), high: Math.round(restingHr + reserve * fractions[1]), method: 'karvonen' };
  }
  return { low: Math.round(max * fractions[0]), high: Math.round(max * fractions[1]), method: 'percent_hr_max' };
}
