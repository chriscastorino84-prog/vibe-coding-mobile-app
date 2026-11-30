/*
  Advisories: evidence notes for the coach.

  A warning means something in the program is wrong or can't be followed.
  An advisory means the program is fine to run, and here is how it compares
  with a published guideline. Advisories never block anything, the coach can
  switch them off per program, and every one names its source and version so
  the numbers can be updated when the guidance changes.

  Guideline numbers come from the American College of Sports Medicine's 2026
  resistance-training position stand (see specs/003-coaching-engine-v2/research.md, R1).
  The tolerances around them and the list of "major" muscle groups are
  Fitness Applied defaults, labelled as such. The per-session ceiling has no
  default: research shows returns diminish within a session but gives no
  agreed number, so that note appears only when the coach sets a ceiling.
*/
import type { MuscleGroup } from '../ontology/vocabularies.js';

/** Bump when a guideline number, tolerance or rule changes. */
export const ADVISORY_VERSION = 'acsm-2026.1';
/** How sets are counted per muscle group: 1 for a muscle trained directly, 0.5 for one trained indirectly. */
export const VOLUME_METHOD = 'fractional-sets-v1';

export const GUIDELINES = {
  /** Strength: heavy loads, about 80% of 1RM. */
  strengthPercent: 0.8,
  /** Fitness Applied tolerance: only note strength work that averages below this. */
  strengthPercentFloor: 0.7,
  /** Strength: 2–3 sets per exercise. */
  strengthSetsPerExercise: 2,
  /** Hypertrophy: about 10 weekly sets per muscle group. */
  hypertrophyWeeklySets: 10,
  /** Power: 30–70% of 1RM, moved as fast as possible on the way up. */
  powerPercent: { min: 0.3, max: 0.7 },
  /** Every major muscle group at least twice a week. */
  daysPerWeek: 2,
} as const;

/** Fitness Applied's reading of "major muscle groups". */
export const MAJOR_GROUPS: MuscleGroup[] = ['chest', 'upper_back', 'lats', 'shoulders', 'biceps', 'triceps', 'core', 'glutes', 'quadriceps', 'hamstrings'];

/** Weeks whose purpose is reduced work are not compared with the guidelines. */
export const REDUCED_PHASES = new Set(['deload', 'testing', 'taper', 'transition', 'peaking', 'realization']);

const ACSM = { id: 'acsm-2026', label: 'ACSM 2026 position stand on resistance training', url: 'https://acsm.org/resistance-training-guidelines-update-2026/' } as const;
const COACH = { id: 'coach-setting', label: 'Ceiling set by the coach for this program. Returns diminish as sets in one session rise (Pelland et al.; Remmert et al., preprints); no published threshold.' } as const;

export type AdvisoryCode = 'strength_load_light' | 'strength_sets_low' | 'hypertrophy_volume_low' | 'power_load_outside_range' | 'frequency_low' | 'session_volume_high';
export type AdvisoryUnit = 'percent_1rm' | 'sets_per_exercise' | 'weekly_sets' | 'days_per_week' | 'session_sets';

export type Advisory = {
  code: AdvisoryCode;
  /** A muscle group, an exercise name, or "program". */
  subject: string;
  /** Program weeks the note applies to. */
  weeks: number[];
  observed: { min: number; max: number; unit: AdvisoryUnit };
  guideline: string;
  message: string;
  source: { id: string; label: string; url?: string };
};

export type WeekEvidence = {
  week: number;
  phaseType: string;
  deload: boolean;
  /** Distinct training days in the week. */
  days: number;
  /** Working sets of resistance exercise (anything that isn't cardio, mobility or stretching). */
  resistanceSets: number;
  groupSets: Partial<Record<MuscleGroup, number>>;
  groupDirectSets: Partial<Record<MuscleGroup, number>>;
  groupDays: Partial<Record<MuscleGroup, number>>;
  groupPeakSessionSets: Partial<Record<MuscleGroup, number>>;
  strength: { percentSum: number; percentSets: number; setsByExercise: Array<{ name: string; sets: number }> };
  power: { percentSum: number; percentSets: number };
};

export type AdvisoryOptions = { enabled: boolean; sessionSetsPerGroup?: number; programIntentions: string[]; singleSession: boolean };

const RESISTANCE_GOALS = ['max_strength', 'hypertrophy', 'power', 'muscular_endurance', 'general_health', 'body_composition'];
const label = (s: string) => s.replace(/_/g, ' ');
const pct = (n: number) => `${Math.round(n * 100)}%`;
const num = (n: number) => String(Math.round(n * 10) / 10);
const span = (o: Advisory['observed'], f: (n: number) => string) => (o.min === o.max ? f(o.min) : `${f(o.min)}–${f(o.max)}`);

function weeksText(weeks: number[], total: number): string {
  if (weeks.length === total) return 'every training week';
  if (weeks.length === 1) return `week ${weeks[0]}`;
  const runs: string[] = [];
  let start = weeks[0]!; let prev = start;
  for (const w of [...weeks.slice(1), Number.NaN]) {
    if (w === prev + 1) { prev = w; continue; }
    runs.push(start === prev ? `${start}` : `${start}–${prev}`);
    start = w; prev = w;
  }
  return `weeks ${runs.join(', ')}`;
}

export function buildAdvisories(evidence: WeekEvidence[], options: AdvisoryOptions): Advisory[] {
  if (!options.enabled) return [];
  const weeks = evidence.filter((e) => !e.deload && !REDUCED_PHASES.has(e.phaseType));
  type Draft = Omit<Advisory, 'message' | 'weeks' | 'observed'> & { weeks: number[]; values: number[]; unit: AdvisoryUnit };
  const found = new Map<string, Draft>();
  const note = (week: number, code: AdvisoryCode, subject: string, value: number, unit: AdvisoryUnit, guideline: string, source: Advisory['source']) => {
    const key = `${code}|${subject}`;
    const d = found.get(key) ?? { code, subject, weeks: [], values: [], unit, guideline, source };
    if (!d.weeks.includes(week)) d.weeks.push(week);
    d.values.push(value);
    found.set(key, d);
  };
  const wantsHypertrophy = options.programIntentions.includes('hypertrophy');
  const wantsResistance = options.programIntentions.some((i) => RESISTANCE_GOALS.includes(i));

  for (const e of weeks) {
    if (e.strength.percentSets > 0) {
      const mean = e.strength.percentSum / e.strength.percentSets;
      if (mean < GUIDELINES.strengthPercentFloor) note(e.week, 'strength_load_light', 'program', mean, 'percent_1rm', 'For strength: heavy loads, about 80% of 1RM.', ACSM);
    }
    for (const x of e.strength.setsByExercise) {
      if (x.sets < GUIDELINES.strengthSetsPerExercise) note(e.week, 'strength_sets_low', x.name, x.sets, 'sets_per_exercise', 'For strength: 2–3 sets per exercise.', ACSM);
    }
    if (e.power.percentSets > 0) {
      const mean = e.power.percentSum / e.power.percentSets;
      if (mean < GUIDELINES.powerPercent.min || mean > GUIDELINES.powerPercent.max) note(e.week, 'power_load_outside_range', 'program', mean, 'percent_1rm', 'For power: 30–70% of 1RM, moved as fast as possible on the way up.', ACSM);
    }
    if (e.resistanceSets === 0) continue;
    for (const g of MAJOR_GROUPS) {
      const direct = e.groupDirectSets[g] ?? 0;
      const sets = e.groupSets[g] ?? 0;
      if (wantsHypertrophy && direct > 0 && sets < GUIDELINES.hypertrophyWeeklySets) note(e.week, 'hypertrophy_volume_low', g, sets, 'weekly_sets', 'For muscle growth: about 10 weekly sets per muscle group.', ACSM);
      const days = e.groupDays[g] ?? 0;
      if (wantsResistance && !options.singleSession && e.days >= 2 && days < GUIDELINES.daysPerWeek) note(e.week, 'frequency_low', g, days, 'days_per_week', 'Train every major muscle group at least twice a week.', ACSM);
    }
    const ceiling = options.sessionSetsPerGroup;
    if (ceiling !== undefined) {
      for (const [g, peak] of Object.entries(e.groupPeakSessionSets) as Array<[MuscleGroup, number]>) {
        if (peak > ceiling) note(e.week, 'session_volume_high', g, peak, 'session_sets', `Your ceiling: ${ceiling} sets for one muscle group in one day.`, COACH);
      }
    }
  }

  const order: AdvisoryCode[] = ['strength_load_light', 'strength_sets_low', 'power_load_outside_range', 'hypertrophy_volume_low', 'frequency_low', 'session_volume_high'];
  return [...found.values()]
    .map((d): Advisory => {
      const observed = { min: Math.round(Math.min(...d.values) * 100) / 100, max: Math.round(Math.max(...d.values) * 100) / 100, unit: d.unit };
      const when = weeksText(d.weeks.sort((a, b) => a - b), weeks.length);
      const who = `${label(d.subject)[0]!.toUpperCase()}${label(d.subject).slice(1)}`;
      let message: string;
      switch (d.code) {
        case 'strength_load_light': message = `Strength work averages ${span(observed, pct)} of 1RM in ${when}.`; break;
        case 'strength_sets_low': message = `${d.subject}: ${span(observed, num)} working set${observed.max === 1 ? '' : 's'} per session in ${when}.`; break;
        case 'power_load_outside_range': message = `Power work averages ${span(observed, pct)} of 1RM in ${when}.`; break;
        case 'hypertrophy_volume_low': message = `${who}: ${span(observed, num)} weekly sets in ${when}.`; break;
        case 'frequency_low': message = observed.max === 0 ? `${who}: not trained in ${when}.` : `${who}: trained ${span(observed, num)} day${observed.max === 1 && observed.min === 1 ? '' : 's'} a week in ${when}.`; break;
        default: message = `${who}: ${span(observed, num)} sets in one day in ${when}.`;
      }
      return { code: d.code, subject: d.subject, weeks: d.weeks, observed, guideline: d.guideline, message, source: d.source };
    })
    .sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code) || a.subject.localeCompare(b.subject));
}
