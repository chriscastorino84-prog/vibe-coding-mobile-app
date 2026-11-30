/*
  Easier and harder versions of each exercise.

  First pass derived from the data, for a person to review: within a family
  (same movement pattern and direction, or the same primary muscle group for
  single-joint work), the closest exercise that is clearly harder becomes a
  progression and the closest that is clearly easier becomes a regression.
  "Harder" is a ranking of skill level, how stable the resistance is,
  one-sided work, fatigue cost and impact — not load, which the coach sets.

  Links are reciprocal: if B is a progression of A, A is a regression of B.
  Every derived link is marked `progressionSource: 'derived'` until reviewed.
*/
import type { Exercise } from './exercise.js';
import { FATIGUE_LEVELS, IMPACT_LEVELS, SKILL_LEVELS, type LoadType } from './vocabularies.js';
import { encodeExercise, exerciseManifest } from '../vectors/store.js';
import { structuredSimilarity } from '../vectors/encode.js';

const LOAD_RANK: Record<LoadType, number> = {
  assisted_bodyweight: 0, external_machine: 1, band: 1.5, none: 1.5, cardio_machine: 2, bodyweight: 2, external_free_weight: 3, implement: 3.5,
};

export function difficulty(x: Exercise): number {
  return SKILL_LEVELS.indexOf(x.skill) * 3
    + LOAD_RANK[x.loadType]
    + (x.laterality === 'bilateral' || x.laterality === 'alternating' ? 0 : 0.5)
    + FATIGUE_LEVELS.indexOf(x.fatigue) * 0.4
    + IMPACT_LEVELS.indexOf(x.impact) * 0.3
    + (x.qualities.includes('olympic_lift') ? 1 : 0)
    + (x.contraction === 'eccentric' && x.loadType === 'bodyweight' ? -1 : 0);
}

const eligible = (x: Exercise) => x.modality !== 'stretching' && x.modality !== 'mobility';
const patternFamily = (x: Exercise) => (x.patterns.length ? `p:${[...x.patterns].sort().join('+')}|${x.vector}` : `g:${x.muscleGroups.primary[0] ?? 'none'}`);
const groupFamily = (x: Exercise) => `g:${x.muscleGroups.primary[0] ?? 'none'}`;

/** The kind of work. An easier or harder version is always the same kind. */
function kind(x: Exercise): 'cardio' | 'plyo' | 'hold' | 'carry' | 'dynamic' {
  if (x.modality === 'monostructural') return 'cardio';
  if (x.modality === 'plyometric' || x.qualities.includes('jump') || x.qualities.includes('throw')) return 'plyo';
  if (x.contraction === 'isometric') return 'hold';
  if (x.patterns.includes('carry_gait')) return 'carry';
  return 'dynamic';
}
const bodyweightish = (x: Exercise) => x.loadType === 'bodyweight' || x.loadType === 'assisted_bodyweight';

const NAME_NOISE = new Set(['the', 'a', 'with', 'and', 'to', 'on', 'of', 'in', 'from', 'barbell', 'dumbbell', 'dumbbells', 'kettlebell', 'kettlebells', 'cable', 'machine', 'band', 'bands', 'banded', 'smith', 'lever', 'leverage', 'weighted', 'standing', 'seated', 'lying', 'one', 'two', 'arm', 'single', 'alternating', 'alternate', 'version', 'grip', 'medium', 'wide', 'close', 'narrow']);
function nameTokens(x: Exercise): Set<string> {
  return new Set(x.name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((t) => t.length > 2 && !NAME_NOISE.has(t)).map((t) => (t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t)));
}
function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let both = 0;
  for (const t of a) if (b.has(t)) both += 1;
  return both / (a.size + b.size - both);
}

/** What should stay the same between an exercise and its easier/harder version; what changes is ignored. */
const WEIGHTS = { equipment: 0.2, equipmentAnyOf: 0, loadType: 0, skill: 0, fatigue: 0.25, impact: 0.25, modality: 0.3, laterality: 0.3, maxTestable: 0, tracking: 0.2, intentions: 0.3 };
const MAX_LINKS = 3;

/**
 * Links written by hand where the data alone finds no sensible neighbour. Each entry lists easier and/or harder
 * exercise ids; the reciprocal link is added automatically. Still marked 'derived' until the owner reviews them.
 */
export const MANUAL_LINKS: Record<string, { easier?: string[]; harder?: string[]; replace?: boolean }> = {
  // Staples every trainer will check first: written by hand, replacing whatever the data suggested.
  pushups: { replace: true, easier: ['incline-push-up', 'push-up-plus'], harder: ['push-ups-with-feet-elevated', 'plyo-push-up', 'ring-push-up'] },
  'single-arm-push-up': { easier: ['push-ups-close-triceps-position'] },
  pullups: { replace: true, easier: ['band-assisted-pull-up', 'eccentric-pull-up', 'inverted-row'], harder: ['weighted-pull-ups', 'legless-rope-climb'] },
  'scapular-pull-up': { harder: ['band-assisted-pull-up'] },
  'ring-row': { harder: ['inverted-row'] },
  'bodyweight-squat': { replace: true, easier: ['chair-squat', 'wall-sit'], harder: ['goblet-squat', 'split-squats', 'cossack-squat'] },
  'goblet-squat': { harder: ['front-barbell-squat'] },
  'kettlebell-pistol-squat': { replace: true, easier: ['single-leg-high-box-squat', 'split-squats'] },
  'handstand-push-ups': { replace: true, easier: ['handstand-hold', 'push-ups-with-feet-elevated'], harder: ['handstand-walk'] },
  'muscle-up': { replace: true, easier: ['pullups', 'ring-dips'] },
  'strict-muscle-up': { easier: ['pullups'] },
  'hanging-leg-raise': { easier: ['knee-hip-raise-on-parallel-bars'], harder: ['toes-to-bar'] },
  'box-jump-multiple-response': { replace: true, easier: ['freehand-jump-squat'], harder: ['depth-jump-leap'] },
  'dips-triceps-version': { replace: true, easier: ['bench-dips', 'dip-machine', 'scapular-dip'], harder: ['ring-dips'] },
  'barbell-glute-bridge': { harder: ['barbell-hip-thrust'] },
  plank: { replace: true, harder: ['side-bridge', 'hollow-hold', 'fingertip-plank'] },
  'side-bridge': { harder: ['copenhagen-plank'] },
  'handstand-hold': { easier: ['wall-walk'], harder: ['handstand-walk'] },
  'ring-support': { easier: ['scapular-dip'], harder: ['ring-dips'] },
  'heel-walk': { easier: ['wall-tibialis-raise'] },
  'isometric-ankle-eversion': { harder: ['banded-ankle-eversion'] },
  'isometric-ankle-inversion': { harder: ['banded-ankle-inversion'] },
  'monster-walk': { easier: ['side-lying-hip-abduction', 'clamshell'] },
  'step-up-with-knee-raise': { easier: ['standing-knee-drive'], harder: ['dumbbell-step-ups'] },
  'supine-chest-throw': { harder: ['medicine-ball-chest-pass'] },
  'return-push-from-stance': { easier: ['medicine-ball-chest-pass'] },
  'overhead-slam': { harder: ['catch-and-overhead-throw'] },
  'sledgehammer-swings': { easier: ['overhead-slam'] },
  'medicine-ball-full-twist': { easier: ['russian-twist'] },
  'clean-pull': { easier: ['clean-deadlift'], harder: ['power-clean'] },
  'bottoms-up-clean-from-the-hang-position': { easier: ['kettlebell-dead-clean'] },
  'sled-row': { easier: ['seated-cable-rows'] },
  'sled-overhead-triceps-extension': { easier: ['cable-rope-overhead-triceps-extension'] },
  'sled-reverse-flye': { easier: ['reverse-flyes'] },
  'power-stairs': { easier: ['step-mill'] },
  'gorilla-chin-crunch': { easier: ['chin-up'] },
  'prone-manual-hamstring': { harder: ['lying-leg-curls'] },
  'bent-press': { easier: ['one-arm-kettlebell-military-press-to-the-side'] },
};

/** Exercises with no easier or harder version in the catalog, and why. Listed so none is silently unlinked. */
export const STANDALONE: Record<string, string> = {
  'carioca-quick-step': 'An agility drill; it is scaled by speed, not by swapping the exercise.',
  crucifix: 'A strongman hold scaled by load and time.',
  'downward-facing-balance': 'A stability-ball balance drill with no close neighbour in the catalog.',
  'london-bridges': 'A rope-traverse drill with no close neighbour in the catalog.',
};

export type ProgressionReport = { linked: number; eligible: number; standalone: number; unlinked: string[]; widened: number };

export function linkProgressions(exercises: Exercise[]): ProgressionReport {
  const manifest = exerciseManifest();
  const pool = exercises.filter(eligible);
  const vec = new Map(pool.map((x) => [x.id, encodeExercise(x, manifest)]));
  const diff = new Map(pool.map((x) => [x.id, difficulty(x)]));
  const tokens = new Map(pool.map((x) => [x.id, nameTokens(x)]));
  const byFamily = new Map<string, Exercise[]>();
  const byGroup = new Map<string, Exercise[]>();
  for (const x of pool) {
    (byFamily.get(patternFamily(x)) ?? byFamily.set(patternFamily(x), []).get(patternFamily(x))!).push(x);
    (byGroup.get(groupFamily(x)) ?? byGroup.set(groupFamily(x), []).get(groupFamily(x))!).push(x);
  }
  for (const x of exercises) { x.regressions = []; x.progressions = []; x.progressionSource = 'none'; }

  const pick = (x: Exercise, candidates: Exercise[], margin: number, minScore: number) => {
    const d = diff.get(x.id)!;
    const k = kind(x);
    const scored = candidates
      .filter((c) => c.id !== x.id && kind(c) === k && c.muscleGroups.primary.some((g) => x.muscleGroups.primary.includes(g)))
      .map((c) => {
        const structured = structuredSimilarity(manifest, vec.get(x.id)!, vec.get(c.id)!, WEIGHTS).score;
        const score = 0.7 * structured + 0.3 * jaccard(tokens.get(x.id)!, tokens.get(c.id)!) + (bodyweightish(x) === bodyweightish(c) ? 0.05 : 0);
        return { c, score, d: diff.get(c.id)! };
      })
      .filter((r) => r.score >= minScore).sort((a, b) => b.score - a.score || a.c.id.localeCompare(b.c.id));
    return { harder: scored.filter((r) => r.d >= d + margin).slice(0, 2).map((r) => r.c.id), easier: scored.filter((r) => r.d <= d - margin).slice(0, 2).map((r) => r.c.id) };
  };

  let widened = 0;
  const proposals = new Map<string, { harder: string[]; easier: string[] }>();
  for (const x of pool) {
    let r = pick(x, byFamily.get(patternFamily(x))!, 0.5, 0.55);
    if (!r.harder.length && !r.easier.length) { r = pick(x, byGroup.get(groupFamily(x))!, 0.5, 0.5); widened += 1; }
    if (!r.harder.length && !r.easier.length) r = pick(x, byFamily.get(patternFamily(x))!, 0.2, 0.5);
    // Last tier: anything of the same kind that shares a primary muscle group and differs in difficulty at all.
    if (!r.harder.length && !r.easier.length) r = pick(x, pool, 0.1, 0.5);
    proposals.set(x.id, r);
  }
  const byId = new Map(exercises.map((x) => [x.id, x]));
  // Every link is stored on both ends (A lists B as harder ⇔ B lists A as easier), so the graph can be walked either way.
  const link = (easierId: string, harderId: string, force = false): boolean => {
    const e = byId.get(easierId); const h = byId.get(harderId);
    if (!e || !h || e === h) return false;
    if (e.progressions.includes(harderId)) return true;
    if (e.regressions.includes(harderId)) return false; // already linked the other way round
    if (!force && (e.progressions.length >= MAX_LINKS || h.regressions.length >= MAX_LINKS)) return false;
    e.progressions.push(harderId); h.regressions.push(easierId);
    return true;
  };
  for (const [id, r] of proposals) {
    for (const h of r.harder) link(id, h);
    for (const e of r.easier) link(e, id);
  }
  // Hand-written entries marked `replace` drop whatever the data suggested for that exercise.
  const replaced = new Set(Object.entries(MANUAL_LINKS).filter(([id, m]) => m.replace && byId.has(id)).map(([id]) => id));
  for (const id of replaced) {
    const x = byId.get(id)!;
    for (const h of x.progressions) { const t = byId.get(h)!; t.regressions = t.regressions.filter((r) => r !== id); }
    for (const e of x.regressions) { const t = byId.get(e)!; t.progressions = t.progressions.filter((r) => r !== id); }
    x.progressions = []; x.regressions = [];
  }
  for (const [id, m] of Object.entries(MANUAL_LINKS)) {
    if (!byId.has(id)) continue; // partial catalogs (tests) may not contain it
    for (const h of m.harder ?? []) link(id, h, true);
    for (const e of m.easier ?? []) link(e, id, true);
  }
  // An exercise whose every proposal hit a full neighbour (or a hand-written staple) still gets its best remaining one.
  for (const [id, r] of proposals) {
    const x = byId.get(id)!;
    if (x.regressions.length + x.progressions.length > 0) continue;
    const up = r.harder.find((h) => !replaced.has(h)); const down = r.easier.find((e) => !replaced.has(e));
    if (up) link(id, up, true); else if (down) link(down, id, true);
  }
  const unlinked: string[] = [];
  let standalone = 0;
  for (const x of pool) {
    if (x.regressions.length + x.progressions.length > 0) x.progressionSource = 'derived';
    else if (STANDALONE[x.id]) standalone += 1;
    else unlinked.push(x.id);
  }
  return { linked: pool.length - unlinked.length - standalone, eligible: pool.length, standalone, unlinked, widened };
}
