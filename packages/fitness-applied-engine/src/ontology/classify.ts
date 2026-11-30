/*
  Classifier: source exercise records → the exercise ontology.

  Rule-based and deterministic. Each rule that fires on weak evidence lowers
  the record's confidence and adds a review flag naming the column and why,
  so a coach (or the owner) can confirm it in the review report. Nothing is
  dropped; records that are not exercises (e.g. "rest") are reported as such
  by the catalog builder.
*/
import type { Exercise } from './exercise.js';
import {
  MUSCLE_TO_GROUP,
  type ContractionEmphasis, type Equipment, type FatigueLevel, type ImpactLevel, type Intention, type JointAction,
  type Laterality, type LoadType, type Modality, type MovementPattern, type MovementQuality, type MovementVector,
  type Muscle, type MuscleGroup, type Plane, type SkillLevel, type TrackingInput,
} from './vocabularies.js';

export const CLASSIFIER_VERSION = 'rules-2026.11.30';

/** free-exercise-db (yuhonas) record, public domain (Unlicense). */
export type CatalogRecord = {
  id: string;
  name: string;
  force: string | null;
  level: string;
  mechanic: string | null;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  category: string;
  images: string[];
};

/** WOD lexicon movement (scripts/wod-compiler/movements.json). */
export type LexiconRecord = {
  id: string;
  name: string;
  pattern: string;
  equipment: string[];
  measure: string;
  aliases: string[];
  catalog: string | null;
  note: string;
};

type Review = { column: string; reason: string };

/* ---------- text helpers ---------- */

export function normaliseName(name: string): string {
  return ` ${name.toLowerCase().replace(/[_\-/(),.]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
}
const has = (n: string, ...words: string[]) => words.some((w) => n.includes(` ${w}`));
const hasExact = (n: string, ...words: string[]) => words.some((w) => n.includes(` ${w} `));

export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const uniq = <T>(xs: T[]): T[] => [...new Set(xs)];

/* ---------- muscles ---------- */

/** Catalog muscle name → fine muscles, refined by the exercise name. */
export function fineMuscles(catalogMuscle: string, n: string): Muscle[] {
  switch (catalogMuscle) {
    case 'abdominals':
      return has(n, 'twist', 'rotat', 'oblique', 'side', 'woodchop', 'wood chop', 'russian', 'windmill', 'bicycle', 'pallof', 'chop')
        ? ['obliques', 'rectus_abdominis', 'transverse_abdominis']
        : has(n, 'plank', 'vacuum', 'hollow', 'dead bug', 'bird dog', 'stir')
          ? ['transverse_abdominis', 'rectus_abdominis']
          : ['rectus_abdominis'];
    case 'abductors': return ['gluteus_medius', 'gluteus_minimus', 'tensor_fasciae_latae'];
    case 'adductors': return ['adductor_magnus', 'adductor_longus'];
    case 'biceps': return has(n, 'hammer', 'reverse', 'zottman', 'cross body') ? ['brachialis', 'brachioradialis', 'biceps_brachii'] : ['biceps_brachii', 'brachialis'];
    case 'calves': return has(n, 'seated') ? ['soleus', 'gastrocnemius'] : ['gastrocnemius', 'soleus'];
    case 'chest':
      return has(n, 'incline', 'low to high', 'reverse grip bench')
        ? ['pectoralis_major_clavicular', 'pectoralis_major_sternal']
        : has(n, 'pullover') ? ['pectoralis_major_sternal', 'serratus_anterior']
          : ['pectoralis_major_sternal', 'pectoralis_major_clavicular'];
    case 'forearms': return has(n, 'reverse', 'extension', 'extensor') ? ['wrist_extensors', 'brachioradialis'] : ['wrist_flexors', 'wrist_extensors'];
    // Glute medius is an abductor: only list it where the movement is abduction.
    case 'glutes': return has(n, 'abduct', 'clam', 'lateral band', 'monster', 'side lying', 'fire hydrant', 'band walk', 'hip circle') ? ['gluteus_medius', 'gluteus_maximus'] : ['gluteus_maximus'];
    case 'hamstrings': return ['biceps_femoris', 'semitendinosus', 'semimembranosus'];
    case 'lats': return ['latissimus_dorsi', 'teres_major'];
    case 'lower back': return ['erector_spinae', 'quadratus_lumborum', 'multifidus'];
    case 'middle back': return ['rhomboids', 'trapezius_middle', 'trapezius_lower'];
    case 'neck': return has(n, 'extension', 'back', 'rear', 'harness') ? ['neck_extensors'] : ['sternocleidomastoid', 'neck_extensors'];
    case 'quadriceps': return ['rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius'];
    case 'shoulders':
      if (has(n, 'external rotation', 'internal rotation', 'rotator', 'cuban', 'scaption', ' l fly')) return ['rotator_cuff', 'deltoid_posterior'];
      if (has(n, 'rear', 'reverse fly', 'reverse flye', 'face pull', 'bent over lateral', 'bent over raise', 'reverse pec deck', 'band pull apart')) return ['deltoid_posterior', 'rotator_cuff'];
      if (has(n, 'lateral raise', 'side raise', 'side lateral', 'upright row', 'lateral', 'y raise', 'iron cross')) return ['deltoid_lateral', 'deltoid_anterior'];
      return ['deltoid_anterior', 'deltoid_lateral'];
    case 'traps': return has(n, 'shrug', 'upright', 'carry', 'farmer') ? ['trapezius_upper', 'trapezius_middle'] : ['trapezius_upper', 'trapezius_middle', 'trapezius_lower'];
    case 'triceps': return ['triceps_brachii'];
    default: return [];
  }
}

/**
 * Muscles the source data has no label for (hip flexors, shin, forearm rotators, pec minor).
 * Added from the exercise name; returns muscles to add as primary and as secondary.
 */
export function extraMuscles(n: string): { primary: Muscle[]; secondary: Muscle[] } {
  const primary: Muscle[] = [];
  const secondary: Muscle[] = [];
  if (has(n, 'leg raise', 'knee raise', 'l sit', 'flutter kick', 'hanging pike', 'mountain climber', 'hip flexor', 'psoas') && !has(n, 'rear leg', 'side leg', 'calf')) primary.push('iliopsoas');
  else if (has(n, 'sit up', 'v up', 'jackknife', 'toes to bar', 'knees to elbow', 'knee tuck', 'high knee', 'sprint')) secondary.push('iliopsoas');
  if (has(n, 'posterior tibialis')) primary.push('tibialis_posterior');
  else if (has(n, 'tibialis')) primary.push('tibialis_anterior');
  if (has(n, 'pronation')) primary.push('pronator_teres');
  if (has(n, 'supination')) primary.push('supinator');
  if (has(n, 'zottman')) secondary.push('supinator', 'pronator_teres');
  if (has(n, 'dips chest', 'parallel bar dip', 'ring dip')) secondary.push('pectoralis_minor');
  return { primary, secondary };
}

export function groupsOf(muscles: Muscle[]): MuscleGroup[] {
  return uniq(muscles.map((m) => MUSCLE_TO_GROUP[m]));
}

/* ---------- equipment ---------- */

const CATALOG_EQUIPMENT: Record<string, Equipment> = {
  barbell: 'barbell', dumbbell: 'dumbbell', kettlebells: 'kettlebell', 'body only': 'none', cable: 'cable',
  machine: 'machine', bands: 'resistance_band', 'medicine ball': 'medicine_ball', 'exercise ball': 'stability_ball',
  'foam roll': 'foam_roller', 'e-z curl bar': 'ez_bar',
};

const LEXICON_EQUIPMENT: Record<string, Equipment> = {
  barbell: 'barbell', dumbbell: 'dumbbell', kettlebell: 'kettlebell', 'medicine-ball': 'wall_ball', 'medicine ball': 'wall_ball',
  'wall-ball': 'wall_ball', 'wall ball': 'wall_ball', 'pull-up-bar': 'pull_up_bar', 'pull-up bar': 'pull_up_bar', rings: 'rings', box: 'plyo_box',
  'jump-rope': 'jump_rope', 'jump rope': 'jump_rope', rope: 'rope', rower: 'rower', bike: 'air_bike', 'air-bike': 'air_bike', 'ski-erg': 'ski_erg',
  'ski erg': 'ski_erg', ghd: 'ghd', sled: 'sled', sandbag: 'sandbag', yoke: 'yoke', 'atlas-stone': 'atlas_stone', 'atlas stone': 'atlas_stone',
  plate: 'weight_plate', pegboard: 'other', parallettes: 'parallettes', 'ab-mat': 'mat', 'abmat': 'mat', wall: 'none', bench: 'bench',
  'dip-station': 'dip_station', 'farmers-handles': 'farmers_handles', tire: 'tire', log: 'log', 'trap-bar': 'trap_bar', treadmill: 'treadmill',
  pool: 'pool', track: 'track_or_road', road: 'track_or_road', landmine: 'landmine', 'battle-rope': 'battle_rope', trx: 'trx',
};

/** Equipment implied by the exercise name (added to the source's own). */
export function impliedEquipment(n: string, cardio = true): Equipment[] {
  const out: Equipment[] = [];
  const add = (cond: boolean, eq: Equipment) => { if (cond) out.push(eq); };
  add(has(n, 'bench press', 'bench dip', 'incline', 'decline', 'seated', 'on bench', 'flat bench', 'preacher', 'chest supported', 'hip thrust') && !has(n, 'machine', 'cable', 'leg press'), 'bench');
  add(has(n, 'pull up', 'pullup', 'pull-up', 'chin up', 'chinup', 'hanging', 'toes to bar', 'knees to elbow', 'muscle up') && !has(n, 'ring', 'band assisted pull'), 'pull_up_bar');
  add(has(n, 'dip') && !has(n, 'bench dip', 'dip belt'), 'dip_station');
  add(has(n, 'ring'), 'rings');
  add(has(n, 'box jump', 'box squat', 'step up', 'step-up', 'depth jump', 'box'), 'box');
  add(has(n, 'with bands', 'reverse band', 'with chains') && has(n, 'bench', 'deadlift', 'squat', 'good morning'), 'barbell');
  add(has(n, 'landmine'), 'landmine');
  add(has(n, 'trap bar', 'hex bar'), 'trap_bar');
  add(has(n, 'smith'), 'smith_machine');
  add(has(n, 'sled', 'prowler'), 'sled');
  add(has(n, 'rope climb', 'battling rope', 'battle rope'), has(n, 'battl') ? 'battle_rope' : 'rope');
  add(has(n, 'jump rope', 'rope jumping', 'double under', 'single under'), 'jump_rope');
  add(cardio && has(n, 'rowing', 'rower', 'erg'), 'rower');
  add(cardio && has(n, 'bicycling', 'bike', 'cycling', 'spinning'), 'bike');
  add(cardio && has(n, 'treadmill'), 'treadmill');
  add(cardio && has(n, 'running', 'jogging', 'sprint', 'run '), 'track_or_road');
  add(has(n, 'stair', 'stepmill'), 'machine');
  add(has(n, 'elliptical', 'trainer'), 'machine');
  add(has(n, 'sandbag'), 'sandbag');
  add(has(n, 'yoke'), 'yoke');
  add(has(n, 'atlas stone', 'stone'), 'atlas_stone');
  add(has(n, 'farmer'), 'farmers_handles');
  add(has(n, 'log lift', 'log press'), 'log');
  add(has(n, 'tire'), 'tire');
  add(has(n, 'plate'), 'weight_plate');
  add(has(n, 'ab roller', 'ab wheel', 'ab roll'), 'ab_wheel');
  add(has(n, 'glute ham', 'ghd'), 'ghd');
  add(has(n, 'suspension', 'suspended', 'trx'), 'trx');
  add(has(n, 'mini band', 'mini-band'), 'mini_band');
  add(has(n, 'slam'), 'slam_ball');
  add(has(n, 'swimming', 'swim'), 'pool');
  return out;
}

/** Equipment that substitutes for each other when listed together: alternatives, not a set. */
const ALTERNATIVE_GROUPS: ReadonlyArray<ReadonlySet<Equipment>> = [
  new Set<Equipment>(['barbell', 'dumbbell', 'kettlebell', 'weight_plate', 'farmers_handles', 'sandbag', 'medicine_ball', 'wall_ball', 'slam_ball']),
  new Set<Equipment>(['bike', 'air_bike']),
  new Set<Equipment>(['box', 'plyo_box']),
];

export function alternativeEquipment(equipment: Equipment[]): Equipment[] {
  for (const g of ALTERNATIVE_GROUPS) {
    const hit = equipment.filter((e) => g.has(e));
    if (hit.length >= 2) return hit;
  }
  return [];
}

/* ---------- patterns ---------- */

type PatternResult = { patterns: MovementPattern[]; vector: MovementVector; qualities: MovementQuality[]; fallback: boolean };

export function classifyPattern(n: string, force: string | null, mechanic: string | null, primaryGroups: MuscleGroup[], category: string): PatternResult {
  const patterns: MovementPattern[] = [];
  const qualities: MovementQuality[] = [];
  let vector: MovementVector = 'none';
  let fallback = false;
  const p = (x: MovementPattern) => patterns.push(x);
  const q = (x: MovementQuality) => qualities.push(x);

  const isStretch = category === 'stretching' || has(n, 'stretch', 'smr', 'foam roll', 'self myofascial');
  if (isStretch) {
    q('mobility');
    if (has(n, 'twist', 'rotation', 'spinal twist')) p('rotate');
    return { patterns: uniq(patterns), vector, qualities: uniq(qualities), fallback };
  }

  // Olympic lifts and their variants: hinge + pull (+ squat when received low; + push for jerks).
  if (has(n, 'snatch', 'clean', 'jerk', 'power clean', 'hang clean')) {
    q('olympic_lift');
    if (has(n, 'jerk', 'push press') && !has(n, 'clean and jerk')) { p('push'); vector = 'vertical'; p('squat'); }
    else {
      p('hinge'); p('pull'); vector = 'vertical';
      if (has(n, 'squat clean', 'squat snatch', 'full clean', 'full snatch', 'overhead squat') || hasExact(n, 'clean', 'snatch')) p('squat');
      if (has(n, 'clean and jerk', 'clean and press', 'clean & jerk')) p('push');
    }
  }

  if (has(n, 'thruster', 'wall ball', 'wall-ball')) { p('squat'); p('push'); vector = 'vertical'; }
  if (has(n, 'burpee')) { p('squat'); p('push'); vector = 'horizontal'; q('jump'); q('land'); }

  // Lower body
  if (has(n, 'lunge', 'split squat', 'step up', 'step-up', 'bulgarian', 'curtsy', 'split jump', 'scissor')) { p('lunge'); }
  else if (has(n, 'squat', 'leg press', 'hack', 'wall sit', 'sissy', 'pistol', 'goblet', 'belt squat') && !has(n, 'squat thrust')) { p('squat'); }
  if (!has(n, 'side bridge') && has(n, 'deadlift', 'romanian', 'rdl', 'good morning', 'hip thrust', 'glute bridge', 'bridge', 'pull through', 'rack pull', 'stiff leg', 'stiff-leg', 'hyperextension', 'back extension', 'kettlebell swing', 'swing', 'reverse hyper', 'glute ham', 'nordic', 'kb swing')) {
    p('hinge');
    if (has(n, 'swing')) q('swing');
  }
  if (has(n, 'leg extension')) { p('squat'); q('isolation'); }
  if (has(n, 'leg curl', 'hamstring curl')) { p('hinge'); q('isolation'); }

  // Upper body push
  const pushName = has(n, 'press', 'push up', 'pushup', 'push-up', 'dip', 'fly', 'flye', 'pec deck', 'crossover', 'handstand push', 'hspu', 'pike push', 'devil', 'jerk', 'floor press', 'svend');
  if (pushName && !has(n, 'leg press', 'calf press', 'hip press', 'press under', 'pallof') && !patterns.includes('push')) {
    p('push');
    if (has(n, 'overhead', 'military', 'shoulder press', 'arnold', 'push press', 'handstand', 'hspu', 'pike', 'z press', 'seated press', 'standing press', 'behind the neck', 'log press', 'bradford', 'devil')) vector = 'vertical';
    else if (has(n, 'incline', 'landmine press', 'decline')) vector = 'angled';
    else vector = 'horizontal';
    if (has(n, 'fly', 'flye', 'pec deck', 'crossover')) q('isolation');
  }
  // Upper body pull
  const pullName = has(n, 'row', 'pull up', 'pullup', 'pull-up', 'chin', 'pulldown', 'pull down', 'muscle up', 'rope climb', 'face pull', 'pullover', 'shrug', 'reverse fly', 'reverse flye', 'rear delt', 'pull apart', 'high pull', 'inverted row', 'pegboard');
  if (pullName && !has(n, 'rowing', 'rower', 'erg', 'leg pull', 'pull through', 'rack pull', 'sumo', 'deadlift high pull') && !patterns.includes('pull')) {
    p('pull');
    if (has(n, 'pull up', 'pullup', 'pull-up', 'chin', 'pulldown', 'pull down', 'muscle up', 'rope climb', 'pegboard', 'shrug', 'upright', 'high pull')) vector = 'vertical';
    else if (has(n, 'pullover')) vector = 'angled';
    else vector = 'horizontal';
    if (has(n, 'muscle up')) { p('push'); }
    if (has(n, 'rope climb', 'pegboard')) q('climb');
    if (has(n, 'shrug', 'reverse fly', 'reverse flye', 'rear delt', 'pull apart')) q('isolation');
  }
  if (has(n, 'deadlift high pull', 'sumo deadlift high pull', 'sdhp')) { p('pull'); vector = 'vertical'; }

  // Rotation and anti-rotation
  if (has(n, 'twist', 'rotation', 'rotational', 'woodchop', 'wood chop', 'chop', 'russian', 'windmill', 'landmine 180', 'oblique', 'windshield', 'pallof', 'bicycle')) {
    p('rotate');
    if (has(n, 'pallof')) q('anti_rotation');
  }

  // Carry and gait (locomotion)
  if (category === 'cardio' || hasExact(n, 'ski', 'run') || has(n, 'carry', 'farmer', 'suitcase', 'yoke', 'waiter walk', 'sled push', 'sled drag', 'sled pull', 'backward walk', 'prowler', 'run', 'jog', 'sprint', 'walk', 'crawl', 'rowing', 'rower', 'row erg', 'bicycl', 'bike', 'cycling', 'ski erg', 'skiing', 'swim', 'stair', 'elliptical', 'ruck', 'shuttle', 'skating', 'jump rope', 'rope jumping', 'double under', 'single under', 'treadmill', 'step mill', 'stepmill', 'trail')) {
    if (!has(n, 'walking lunge', 'handstand walk', 'wall walk', 'walkout', 'walk out', 'inchworm')) {
      p('carry_gait');
      if (has(n, 'carry', 'farmer', 'suitcase', 'yoke', 'waiter')) q('grip');
      if (has(n, 'crawl')) q('crawl');
      if (!has(n, 'carry', 'farmer', 'suitcase', 'yoke', 'waiter', 'sled', 'prowler', 'backward walk')) q('locomotion');
    }
  }
  if (has(n, 'handstand walk', 'wall walk')) { p('push'); vector = 'vertical'; q('invert'); q('locomotion'); }
  if (has(n, 'handstand', 'headstand', 'skin the cat')) q('invert');

  // Trunk
  if (has(n, 'deadlift', 'good morning', 'zercher', 'goblet carry', 'front rack', 'sandbag carry', 'bear hug') || (has(n, 'bent over') && has(n, 'row'))) q('anti_flexion');
  if (has(n, 'pallof', 'renegade', 'bird dog', 'shoulder tap', 'one arm plank', 'single arm plank')) q('anti_rotation');
  if (has(n, 'waiter', 'one arm farmer', 'single arm farmer', 'one arm overhead carry')) q('anti_lateral_flexion');
  if (has(n, 'stair', 'step mill', 'stepmill')) q('climb');
  if (has(n, 'superman', 'hyperextension', 'back extension')) q('isolation');
  if (has(n, 'plank', 'hollow', 'dead bug', 'ab roll', 'ab wheel', 'rollout', 'body saw', 'l sit', 'l-sit')) q('anti_extension');
  if (has(n, 'side plank', 'suitcase', 'side bridge')) q('anti_lateral_flexion');
  if (has(n, 'crunch', 'sit up', 'situp', 'sit-up', 'v up', 'v-up', 'toes to bar', 'knees to elbow', 'leg raise', 'knee raise', 'jackknife', 'tuck', 'ghd sit')) q('trunk_flexion');
  if (has(n, 'hyperextension', 'back extension', 'superman', 'reverse hyper')) q('trunk_extension');
  if (has(n, 'side bend', 'oblique crunch')) q('lateral_flexion');

  // Ballistic and plyometric qualities
  if (has(n, 'jump', 'hop', 'bound', 'skip', 'box jump', 'tuck jump', 'bar hop', 'jumping jack', 'broad jump', 'depth')) { q('jump'); q('land'); }
  if (has(n, 'throw', 'toss', 'slam', 'wall ball', 'chest pass', 'scoop')) q('throw');
  if (has(n, 'balance', 'single leg', 'single-leg', 'one leg', 'bosu', 'pistol')) q('balance');
  if (has(n, 'bird dog', 'stability', 'stabiliz', 'turkish get up', 'get up', 'getup')) q('stability');

  // Jumps: a lower-body pattern from the kind of jump, so they are not left to the muscle fallback.
  if (qualities.includes('jump') && !patterns.some((x) => x === 'squat' || x === 'hinge' || x === 'lunge' || x === 'carry_gait')) {
    p(has(n, 'broad', 'long jump', 'bound', 'hurdle') ? 'hinge' : 'squat');
  }

  // Isolation fallbacks by force + group when no pattern fired.
  if (patterns.length === 0) {
    const g = new Set(primaryGroups);
    if (g.has('biceps') || g.has('forearms')) { p('pull'); q('isolation'); }
    else if (g.has('triceps')) { p('push'); q('isolation'); }
    else if (g.has('calves') || g.has('shins') || g.has('neck') || g.has('abductors') || g.has('adductors')) { q('isolation'); }
    else if (g.has('core')) { /* trunk qualities already tagged */ if (qualities.length === 0) q('stability'); }
    else if (g.has('shoulders')) { if (force === 'push') { p('push'); vector = 'vertical'; } else if (force === 'pull') { p('pull'); vector = 'horizontal'; } q('isolation'); fallback = true; }
    else if (g.has('chest')) { p('push'); vector = 'horizontal'; fallback = true; }
    else if (g.has('lats') || g.has('upper_back')) { p('pull'); vector = force === 'pull' ? 'horizontal' : 'vertical'; fallback = true; }
    else if (g.has('quadriceps')) { p('squat'); fallback = true; }
    else if (g.has('hamstrings') || g.has('glutes') || g.has('lower_back')) { p('hinge'); fallback = true; }
    else fallback = true;
    if (mechanic === 'isolation') q('isolation');
  }
  if (!patterns.some((x) => x === 'push' || x === 'pull')) vector = 'none';

  return { patterns: uniq(patterns), vector, qualities: uniq(qualities), fallback };
}

/* ---------- other columns ---------- */

export function classifyPlanes(n: string, patterns: MovementPattern[], qualities: MovementQuality[]): Plane[] {
  const planes: Plane[] = [];
  if (patterns.includes('rotate') || qualities.includes('anti_rotation') || has(n, 'fly', 'flye', 'pec deck', 'crossover', 'reverse fly', 'rear delt', 'pull apart', 'face pull', 'horizontal', 'rotation')) planes.push('transverse');
  if (has(n, 'lateral', 'side', 'abduct', 'adduct', 'cossack', 'skater', 'curtsy', 'jumping jack', 'clam', 'windmill', 'shuffle', 'carioca')) planes.push('frontal');
  if (planes.length === 0 || patterns.some((p) => ['squat', 'hinge', 'lunge', 'carry_gait'].includes(p)) || qualities.includes('olympic_lift')) planes.unshift('sagittal');
  return uniq(planes);
}

export function classifyLaterality(n: string, patterns: MovementPattern[]): Laterality {
  if (has(n, 'alternating', 'alternate', 'alt ')) return 'alternating';
  if (has(n, 'suitcase', 'offset')) return 'ipsilateral';
  if (has(n, 'single', 'one arm', 'one-arm', 'one leg', 'one-leg', 'unilateral', 'pistol', 'side plank', 'side bridge', 'kneeling one')) return 'unilateral';
  if (patterns.includes('lunge')) return 'unilateral';
  if (has(n, 'bird dog', 'crawl')) return 'contralateral';
  return 'bilateral';
}

export function classifyModality(category: string, equipment: Equipment[], n: string): Modality {
  if (category === 'stretching') return has(n, 'foam', 'smr', 'roll') ? 'mobility' : 'stretching';
  if (category === 'plyometrics') return 'plyometric';
  if (category === 'powerlifting') return 'powerlifting';
  if (category === 'olympic weightlifting') return 'weightlifting';
  if (category === 'strongman') return 'strongman';
  if (category === 'cardio') return 'monostructural';
  if (equipment.includes('kettlebell')) return 'kettlebell';
  if (equipment.length === 1 && equipment[0] === 'none') return 'bodyweight';
  if (equipment.some((e) => e === 'rings' || e === 'pull_up_bar' || e === 'parallettes')) return 'gymnastics';
  return 'strength_training';
}

const FREE_WEIGHTS = new Set<Equipment>(['barbell', 'dumbbell', 'kettlebell', 'ez_bar', 'trap_bar', 'safety_bar', 'weight_plate', 'medicine_ball', 'slam_ball', 'wall_ball', 'sandbag', 'landmine']);
const MACHINES = new Set<Equipment>(['cable', 'machine', 'smith_machine']);
const CARDIO = new Set<Equipment>(['rower', 'bike', 'air_bike', 'ski_erg', 'treadmill']);
const IMPLEMENTS = new Set<Equipment>(['sled', 'yoke', 'atlas_stone', 'farmers_handles', 'log', 'tire', 'battle_rope']);

export function classifyLoadType(equipment: Equipment[], n: string, modality: Modality): LoadType {
  if (modality === 'stretching' || modality === 'mobility') return 'none';
  if (has(n, 'assisted', 'band assisted', 'machine assisted')) return 'assisted_bodyweight';
  if (equipment.some((e) => IMPLEMENTS.has(e))) return 'implement';
  if (equipment.some((e) => CARDIO.has(e))) return 'cardio_machine';
  if (equipment.some((e) => FREE_WEIGHTS.has(e))) return 'external_free_weight';
  if (equipment.some((e) => MACHINES.has(e))) return 'external_machine';
  if (equipment.some((e) => e === 'resistance_band' || e === 'mini_band')) return 'band';
  if (modality === 'monostructural') return 'none';
  return 'bodyweight';
}

export function classifySkill(level: string | undefined, n: string, qualities: MovementQuality[]): SkillLevel {
  if (has(n, 'ring muscle up', 'handstand walk', 'one arm pull', 'planche', 'front lever', 'back lever', 'human flag')) return 'elite';
  if (qualities.includes('olympic_lift') || has(n, 'muscle up', 'handstand push', 'hspu', 'pistol', 'pegboard', 'rope climb', 'snatch')) return 'advanced';
  if (has(n, 'handstand', 'ring support', 'skin the cat', 'l sit', 'toes to bar')) return level === 'expert' ? 'advanced' : 'intermediate';
  if (level === 'expert') return 'advanced';
  if (level === 'intermediate') return 'intermediate';
  return 'beginner';
}

export function classifyImpact(n: string, modality: Modality, qualities: MovementQuality[]): ImpactLevel {
  if (modality === 'stretching' || modality === 'mobility') return 'none';
  if (has(n, 'depth jump', 'drop jump', 'bound', 'sprint', 'box jump', 'tuck jump', 'broad jump', 'burpee', 'split jump', 'jump squat', 'plyo push')) return 'high';
  if (qualities.includes('jump') || has(n, 'run', 'jog', 'jump rope', 'double under', 'skip', 'hop', 'jumping jack', 'shuttle')) return 'moderate';
  if (has(n, 'seated', 'lying', 'supine', 'prone', 'machine', 'cable', 'bench', 'floor', 'kneeling', 'bike', 'row', 'swim', 'plank', 'crunch')) return 'none';
  return 'low';
}

export function classifyFatigue(n: string, mechanic: string | null, loadType: LoadType, patterns: MovementPattern[], modality: Modality, qualities: MovementQuality[]): FatigueLevel {
  if (modality === 'stretching' || modality === 'mobility') return 'very_low';
  if (qualities.includes('olympic_lift') || (loadType === 'external_free_weight' && has(n, 'deadlift', 'full squat', 'back squat', 'front squat', 'barbell squat', 'clean', 'snatch') && !has(n, 'romanian', 'single'))) return 'very_high';
  if (loadType === 'implement' || (mechanic === 'compound' && loadType === 'external_free_weight' && (patterns.some((p) => ['squat', 'hinge', 'lunge'].includes(p)) || has(n, 'barbell')))) return 'high';
  if (mechanic === 'isolation' || qualities.includes('isolation')) return 'low';
  if (mechanic === 'compound' || patterns.length > 0 || modality === 'monostructural' || modality === 'plyometric') return 'moderate';
  return 'low';
}

export function classifyContraction(n: string, force: string | null, modality: Modality, qualities: MovementQuality[]): ContractionEmphasis {
  if (has(n, 'negative', 'eccentric', 'nordic')) return 'eccentric';
  // Pushing or dragging a sled has no lowering phase.
  if (has(n, 'sled push', 'sled drag', 'prowler')) return 'concentric';
  if (has(n, 'isometric', 'static hold')) return 'isometric';
  if (modality === 'plyometric' || qualities.includes('jump')) return 'plyometric';
  if (qualities.includes('olympic_lift') || qualities.includes('throw') || qualities.includes('swing')) return 'ballistic';
  if (force === 'static' || modality === 'stretching' || has(n, 'hold', 'plank', 'wall sit', 'dead hang', 'isometric', 'l sit', 'hollow', 'ring support')) return 'isometric';
  return 'dynamic';
}

export function classifyJointActions(n: string, patterns: MovementPattern[], vector: MovementVector, qualities: MovementQuality[], groups: MuscleGroup[]): JointAction[] {
  const a: JointAction[] = [];
  const add = (...x: JointAction[]) => a.push(...x);
  for (const p of patterns) {
    if (p === 'squat') add('hip_extension', 'knee_extension', 'ankle_plantarflexion');
    if (p === 'lunge') add('hip_extension', 'knee_extension', 'hip_abduction');
    if (p === 'hinge') add('hip_extension', 'spinal_stabilization');
    if (p === 'push') add('elbow_extension', ...(vector === 'vertical' ? ['shoulder_flexion', 'scapular_upward_rotation'] as JointAction[] : ['shoulder_horizontal_adduction', 'scapular_protraction'] as JointAction[]));
    if (p === 'pull') add('elbow_flexion', ...(vector === 'vertical' ? ['shoulder_adduction', 'shoulder_extension', 'scapular_depression', 'scapular_downward_rotation'] as JointAction[] : ['shoulder_extension', 'scapular_retraction'] as JointAction[]));
    if (p === 'rotate') add('spinal_rotation');
    if (p === 'carry_gait') add('spinal_stabilization', 'hip_flexion', 'hip_extension');
  }
  if (has(n, 'leg extension')) a.splice(0, a.length, 'knee_extension');
  if (has(n, 'leg curl', 'hamstring curl', 'nordic')) a.splice(0, a.length, 'knee_flexion');
  if (has(n, 'curl') && groups.includes('biceps')) a.splice(0, a.length, 'elbow_flexion');
  if (has(n, 'wrist roller')) a.splice(0, a.length, 'wrist_flexion', 'wrist_extension', 'grip');
  else if (has(n, 'wrist curl')) a.splice(0, a.length, has(n, 'reverse', 'palms down', 'palm down') ? 'wrist_extension' : 'wrist_flexion');
  if (has(n, 'pronation')) a.splice(0, a.length, 'forearm_pronation');
  if (has(n, 'supination')) a.splice(0, a.length, 'forearm_supination');
  if (has(n, 'zottman')) add('forearm_supination', 'forearm_pronation');
  if (groups.includes('triceps') && has(n, 'extension', 'kickback', 'pushdown', 'push down', 'skull')) a.splice(0, a.length, 'elbow_extension');
  if (has(n, 'lateral raise', 'side raise', 'side lateral')) a.splice(0, a.length, 'shoulder_abduction', 'scapular_upward_rotation');
  if (has(n, 'upright row')) add('shoulder_abduction', 'scapular_elevation', 'scapular_upward_rotation');
  if (has(n, 'front raise')) a.splice(0, a.length, 'shoulder_flexion');
  if (has(n, 'fly', 'flye', 'pec deck', 'crossover') && !has(n, 'reverse')) a.splice(0, a.length, 'shoulder_horizontal_adduction');
  if (has(n, 'reverse fly', 'reverse flye', 'rear delt', 'pull apart', 'face pull')) a.splice(0, a.length, 'shoulder_horizontal_abduction', 'scapular_retraction', ...(has(n, 'face pull', 'external rotation') ? ['shoulder_external_rotation'] as JointAction[] : []));
  else if (groups.includes('shoulders') && has(n, 'external rotation')) a.splice(0, a.length, 'shoulder_external_rotation');
  else if (groups.includes('shoulders') && has(n, 'internal rotation')) a.splice(0, a.length, 'shoulder_internal_rotation');
  else if (groups.includes('shoulders') && has(n, 'rotator')) a.splice(0, a.length, 'shoulder_external_rotation', 'shoulder_internal_rotation');
  if (has(n, 'cuban')) add('shoulder_external_rotation');
  if (has(n, 'hip circle')) add('hip_external_rotation', 'hip_internal_rotation', 'hip_abduction');
  if (has(n, 'shrug')) a.splice(0, a.length, 'scapular_elevation');
  if (has(n, 'calf', 'heel raise')) a.splice(0, a.length, 'ankle_plantarflexion');
  if (has(n, 'toe raise')) a.splice(0, a.length, 'ankle_dorsiflexion');
  if (groups.includes('adductors') && has(n, 'adduct')) a.splice(0, a.length, 'hip_adduction');
  if (groups.includes('abductors') && has(n, 'abduct', 'clam', 'hydrant', 'band walk', 'monster')) a.splice(0, a.length, 'hip_abduction');
  if (groups.includes('neck')) {
    if (has(n, 'side')) a.splice(0, a.length, 'neck_lateral_flexion');
    else if (has(n, 'front and back')) a.splice(0, a.length, 'neck_flexion', 'neck_extension');
    else if (has(n, 'face down', 'harness', 'extension')) a.splice(0, a.length, 'neck_extension');
    else if (has(n, 'rotation')) a.splice(0, a.length, 'neck_rotation');
    else if (!has(n, 'smr')) a.splice(0, a.length, 'neck_flexion');
  }
  if (has(n, 'tibialis raise')) a.splice(0, a.length, 'ankle_dorsiflexion');
  if (qualities.includes('trunk_flexion')) add('spinal_flexion', ...(has(n, 'leg raise', 'knee raise', 'toes to bar', 'knees to elbow', 'v up') ? ['hip_flexion'] as JointAction[] : []));
  if (qualities.includes('trunk_extension')) add('spinal_extension', 'hip_extension');
  if (qualities.includes('lateral_flexion')) add('spinal_lateral_flexion');
  if (qualities.some((q) => q.startsWith('anti_'))) add('spinal_stabilization');
  if (qualities.includes('grip') || has(n, 'hang', 'farmer', 'pegboard', 'rope climb')) add('grip');
  if (qualities.includes('jump')) add('hip_extension', 'knee_extension', 'ankle_plantarflexion');
  return uniq(a);
}

export function classifyIntentions(modality: Modality, mechanic: string | null, qualities: MovementQuality[], patterns: MovementPattern[], n: string, loadType?: LoadType): Intention[] {
  const i: Intention[] = [];
  switch (modality) {
    case 'stretching': i.push('flexibility', 'mobility', 'cool_down', 'recovery'); break;
    case 'mobility': i.push('mobility', 'recovery', 'warm_up'); break;
    case 'plyometric': i.push('power', 'speed', 'conditioning'); break;
    case 'weightlifting': i.push('power', 'max_strength', 'skill'); break;
    case 'powerlifting': i.push('max_strength', 'hypertrophy'); break;
    case 'strongman': i.push('max_strength', 'conditioning', 'muscular_endurance'); break;
    case 'monostructural': i.push('aerobic_endurance', 'anaerobic_capacity', 'conditioning', 'body_composition'); break;
    case 'gymnastics': i.push('skill', 'max_strength', 'muscular_endurance'); break;
    case 'kettlebell': i.push('power', 'conditioning', 'muscular_endurance', 'hypertrophy'); break;
    case 'skill': i.push('skill'); break;
    default:
      if (mechanic === 'isolation' || qualities.includes('isolation')) {
        i.push('hypertrophy', 'muscular_endurance');
        // Single-joint work that can be loaded progressively is also strength work for that muscle.
        if (loadType === 'external_free_weight' || loadType === 'external_machine' || loadType === 'implement') i.push('max_strength');
      }
      else i.push('max_strength', 'hypertrophy', 'muscular_endurance');
  }
  if (qualities.some((q) => q.startsWith('anti_')) || qualities.includes('stability') || qualities.includes('balance')) i.push('stability');
  if (qualities.includes('balance')) i.push('balance');
  if (qualities.includes('olympic_lift') || qualities.includes('throw') || qualities.includes('swing')) i.push('power');
  if (patterns.length > 0 && modality !== 'stretching') i.push('general_health');
  if (has(n, 'warm', 'activation', 'band pull apart', 'jumping jack', 'arm circle')) i.push('warm_up');
  return uniq(i);
}

export function classifyTracking(loadType: LoadType, contraction: ContractionEmphasis, modality: Modality, laterality: Laterality, patterns: MovementPattern[], n: string): TrackingInput[] {
  const t: TrackingInput[] = [];
  if (modality === 'monostructural' || has(n, 'run', 'row', 'bike', 'ski', 'swim', 'jog', 'sprint') && patterns.includes('carry_gait') && loadType !== 'implement') {
    t.push('distance', 'duration', 'calories', 'pace', 'heart_rate');
  } else if (modality === 'stretching' || modality === 'mobility') {
    t.push('duration');
  } else if (contraction === 'isometric') {
    t.push('duration'); if (loadType !== 'bodyweight' && loadType !== 'none') t.push('load');
  } else if (patterns.includes('carry_gait')) {
    t.push('load', 'distance', 'duration');
  } else {
    if (loadType === 'external_free_weight' || loadType === 'external_machine' || loadType === 'implement' || loadType === 'assisted_bodyweight' || loadType === 'band') t.push('load');
    t.push('reps', 'rpe', 'rir');
    if (has(n, 'box jump', 'vertical jump')) t.push('height');
    if (has(n, 'broad jump', 'throw', 'toss')) t.push('distance');
  }
  if (laterality === 'unilateral' && !t.includes('side')) t.push('side');
  return uniq(t);
}

/* ---------- top level ---------- */

export type ClassifyInput = {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  force: string | null;
  level?: string;
  mechanic: string | null;
  equipment: Equipment[];
  primaryCatalogMuscles: string[];
  secondaryCatalogMuscles: string[];
  instructions: string[];
  cue?: string;
  images: string[];
  provenance: Exercise['provenance'];
  review: Review[];
};

export function classify(input: ClassifyInput): Exercise {
  const n = normaliseName(input.name);
  const review = [...input.review];
  let confidence = 0.92;

  const extra = extraMuscles(n);
  const primaryMuscles = uniq([...input.primaryCatalogMuscles.flatMap((m) => fineMuscles(m, n)), ...extra.primary]);
  const secondaryMuscles = uniq([...input.secondaryCatalogMuscles.flatMap((m) => fineMuscles(m, n)), ...extra.secondary]).filter((m) => !primaryMuscles.includes(m));
  if (primaryMuscles.length === 0 && input.category !== 'cardio') { review.push({ column: 'primaryMuscles', reason: 'source lists no primary muscle' }); confidence -= 0.15; }
  const primaryGroups = groupsOf(primaryMuscles);
  const secondaryGroups = groupsOf(secondaryMuscles).filter((g) => !primaryGroups.includes(g));

  const equipment = uniq([...input.equipment, ...impliedEquipment(n, input.category === 'cardio')]).filter((e, _, all) => !(e === 'none' && all.length > 1));
  if (equipment.length === 0) equipment.push('none');
  if (equipment.some((e) => CARDIO.has(e)) && equipment.includes('machine')) equipment.splice(equipment.indexOf('machine'), 1);
  if (equipment.includes('other')) { review.push({ column: 'equipment', reason: 'source equipment is "other"; name did not identify it' }); confidence -= 0.05; }

  const pr = classifyPattern(n, input.force, input.mechanic, primaryGroups, input.category);
  if (pr.fallback) { review.push({ column: 'patterns', reason: 'pattern inferred from muscles and force, not from the name' }); confidence -= 0.15; }
  if (pr.patterns.length === 0 && !pr.qualities.length) { review.push({ column: 'patterns', reason: 'no pattern or quality matched' }); confidence -= 0.1; }

  const modality = classifyModality(input.category, equipment, n);
  const loadType = classifyLoadType(equipment, n, modality);
  const laterality = classifyLaterality(n, pr.patterns);
  const contraction = classifyContraction(n, input.force, modality, pr.qualities);
  const planes = classifyPlanes(n, pr.patterns, pr.qualities);
  const jointActions = classifyJointActions(n, pr.patterns, pr.vector, pr.qualities, primaryGroups);
  if (jointActions.length === 0 && modality !== 'stretching' && modality !== 'mobility') { review.push({ column: 'jointActions', reason: 'no joint action derived' }); confidence -= 0.05; }
  if (input.mechanic === null && modality !== 'stretching') { review.push({ column: 'mechanic', reason: 'source has no compound/isolation flag' }); confidence -= 0.03; }

  return {
    id: input.id,
    name: input.name,
    aliases: uniq(input.aliases.map((a) => a.toLowerCase())).filter((a) => a !== input.name.toLowerCase()),
    patterns: pr.patterns,
    vector: pr.vector,
    qualities: pr.qualities,
    planes,
    laterality,
    modality,
    primaryMuscles,
    secondaryMuscles,
    muscleGroups: { primary: primaryGroups, secondary: secondaryGroups },
    jointActions,
    equipment,
    equipmentAnyOf: alternativeEquipment(equipment),
    loadType,
    skill: classifySkill(input.level, n, pr.qualities),
    impact: classifyImpact(n, modality, pr.qualities),
    fatigue: classifyFatigue(n, input.mechanic, loadType, pr.patterns, modality, pr.qualities),
    contraction,
    intentions: classifyIntentions(modality, input.mechanic, pr.qualities, pr.patterns, n, loadType),
    tracking: classifyTracking(loadType, contraction, modality, laterality, pr.patterns, n),
    regressions: [],
    progressions: [],
    progressionSource: 'none',
    maxTestable: (loadType === 'external_free_weight' || loadType === 'external_machine' || loadType === 'implement')
      && contraction !== 'isometric' && !pr.patterns.includes('carry_gait') && modality !== 'monostructural',
    instructions: input.instructions,
    ...(input.cue ? { cue: input.cue } : {}),
    media: { images: input.images, videos: [] },
    provenance: input.provenance,
    classification: { confidence: Math.max(0.3, Math.round(confidence * 100) / 100), method: 'rules', methodVersion: CLASSIFIER_VERSION, review },
  };
}

/* ---------- source adapters ---------- */

export const CATALOG_SOURCE = {
  source: 'free-exercise-db',
  revision: 'main',
  license: 'Unlicense (public domain)',
  attribution: 'yuhonas/free-exercise-db',
} as const;

export function fromCatalog(r: CatalogRecord, revision: string = CATALOG_SOURCE.revision): ClassifyInput {
  const review: Review[] = [];
  const eq = r.equipment === null ? [] : r.equipment === 'other' ? [] : [CATALOG_EQUIPMENT[r.equipment] ?? 'other'];
  if (r.equipment === 'other' && impliedEquipment(normaliseName(r.name), r.category === 'cardio').length === 0) eq.push('other');
  return {
    id: slugify(r.id),
    name: r.name,
    aliases: [],
    category: r.category,
    force: r.force,
    level: r.level,
    mechanic: r.mechanic,
    equipment: eq,
    primaryCatalogMuscles: r.primaryMuscles,
    secondaryCatalogMuscles: r.secondaryMuscles,
    instructions: r.instructions,
    images: r.images,
    provenance: { source: CATALOG_SOURCE.source, recordId: r.id, revision, license: CATALOG_SOURCE.license, attribution: CATALOG_SOURCE.attribution },
    review,
  };
}

const LEXICON_CATEGORY: Record<string, string> = {
  gymnastics: 'strength', weightlifting: 'olympic weightlifting', monostructural: 'cardio', strongman: 'strongman', skill: 'strength',
};

/** A lexicon movement with no catalog equivalent becomes its own exercise. */
export function fromLexicon(m: LexiconRecord, muscles: { target: string[]; secondary: string[] }): ClassifyInput {
  const n = normaliseName(m.name);
  const equipment = m.equipment.map((e) => LEXICON_EQUIPMENT[e.toLowerCase()] ?? 'other');
  let category = LEXICON_CATEGORY[m.pattern] ?? 'strength';
  if (m.pattern === 'weightlifting' && !has(n, 'clean', 'snatch', 'jerk')) category = 'strength';
  if (has(n, 'jump', 'burpee', 'hop', 'jack')) category = 'plyometrics';
  return {
    id: slugify(m.id),
    name: m.name,
    aliases: m.aliases,
    category,
    force: null,
    mechanic: 'compound',
    equipment,
    primaryCatalogMuscles: muscles.target,
    secondaryCatalogMuscles: muscles.secondary,
    instructions: [],
    cue: m.note,
    images: [],
    provenance: { source: 'fitness-applied-wod-lexicon', recordId: m.id, revision: 'v1', license: 'Fitness Applied (owned)' },
    review: [{ column: 'instructions', reason: 'lexicon movement: one-line cue only, needs full instructions' }],
  };
}
