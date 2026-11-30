/*
  Controlled vocabularies for the Fitness Applied programming engine.

  Every categorical column in the exercise ontology and the program file draws
  its values from one of these lists, and nowhere else. The vector manifest is
  generated from them, so adding a value here adds a slot to every vector and
  bumps the manifest hash; removing one is a breaking change.

  Order matters: it is the slot order in the encoded vectors.
*/

function vocab<const T extends readonly string[]>(values: T) {
  return values;
}
export type ValueOf<T extends readonly string[]> = T[number];

/* ---------- movement ---------- */

/** The seven functional movement patterns (owner decision 2026-11-30). */
export const MOVEMENT_PATTERNS = vocab(['squat', 'hinge', 'lunge', 'push', 'pull', 'rotate', 'carry_gait'] as const);
export type MovementPattern = ValueOf<typeof MOVEMENT_PATTERNS>;

/** Direction of push/pull work; `none` for patterns where it doesn't apply. */
export const MOVEMENT_VECTORS = vocab(['horizontal', 'vertical', 'angled', 'none'] as const);
export type MovementVector = ValueOf<typeof MOVEMENT_VECTORS>;

/** Secondary pattern tags beyond the seven: what the movement also trains. */
export const MOVEMENT_QUALITIES = vocab([
  'anti_extension', 'anti_flexion', 'anti_rotation', 'anti_lateral_flexion',
  'trunk_flexion', 'trunk_extension', 'lateral_flexion',
  'jump', 'land', 'throw', 'climb', 'crawl', 'invert', 'swing', 'olympic_lift',
  'locomotion', 'isolation', 'mobility', 'stability', 'balance', 'grip',
] as const);
export type MovementQuality = ValueOf<typeof MOVEMENT_QUALITIES>;

export const PLANES = vocab(['sagittal', 'frontal', 'transverse'] as const);
export type Plane = ValueOf<typeof PLANES>;

export const LATERALITY = vocab(['bilateral', 'unilateral', 'alternating', 'contralateral', 'ipsilateral'] as const);
export type Laterality = ValueOf<typeof LATERALITY>;

export const MODALITIES = vocab([
  'weightlifting', 'powerlifting', 'strength_training', 'bodyweight', 'gymnastics',
  'monostructural', 'plyometric', 'strongman', 'kettlebell', 'mobility', 'stretching',
  'stability', 'skill',
] as const);
export type Modality = ValueOf<typeof MODALITIES>;

/* ---------- muscles ---------- */

/** Coarse groups — what coaches usually target ("program for chest"). */
export const MUSCLE_GROUPS = vocab([
  'chest', 'upper_back', 'lats', 'shoulders', 'biceps', 'triceps', 'forearms',
  'core', 'lower_back', 'glutes', 'quadriceps', 'hamstrings', 'adductors',
  'abductors', 'calves', 'neck', 'hip_flexors', 'shins',
] as const);
export type MuscleGroup = ValueOf<typeof MUSCLE_GROUPS>;

/** Fine muscles — each maps to exactly one group. */
export const MUSCLES = vocab([
  'pectoralis_major_clavicular', 'pectoralis_major_sternal', 'pectoralis_minor', 'serratus_anterior',
  'trapezius_upper', 'trapezius_middle', 'trapezius_lower', 'rhomboids', 'teres_major', 'latissimus_dorsi',
  'deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior', 'rotator_cuff',
  'biceps_brachii', 'brachialis', 'brachioradialis', 'triceps_brachii',
  'wrist_flexors', 'wrist_extensors', 'pronator_teres', 'supinator',
  'rectus_abdominis', 'obliques', 'transverse_abdominis', 'erector_spinae', 'quadratus_lumborum', 'multifidus',
  'gluteus_maximus', 'gluteus_medius', 'gluteus_minimus',
  'rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius',
  'biceps_femoris', 'semitendinosus', 'semimembranosus',
  'adductor_magnus', 'adductor_longus', 'tensor_fasciae_latae', 'hip_external_rotators',
  'gastrocnemius', 'soleus', 'tibialis_anterior', 'tibialis_posterior', 'peroneals',
  'sternocleidomastoid', 'neck_extensors',
  'iliopsoas',
] as const);
export type Muscle = ValueOf<typeof MUSCLES>;

export const MUSCLE_TO_GROUP: Record<Muscle, MuscleGroup> = {
  pectoralis_major_clavicular: 'chest', pectoralis_major_sternal: 'chest', pectoralis_minor: 'chest', serratus_anterior: 'chest',
  trapezius_upper: 'upper_back', trapezius_middle: 'upper_back', trapezius_lower: 'upper_back', rhomboids: 'upper_back',
  teres_major: 'lats', latissimus_dorsi: 'lats',
  deltoid_anterior: 'shoulders', deltoid_lateral: 'shoulders', deltoid_posterior: 'shoulders', rotator_cuff: 'shoulders',
  biceps_brachii: 'biceps', brachialis: 'biceps', brachioradialis: 'forearms', triceps_brachii: 'triceps',
  wrist_flexors: 'forearms', wrist_extensors: 'forearms', pronator_teres: 'forearms', supinator: 'forearms',
  rectus_abdominis: 'core', obliques: 'core', transverse_abdominis: 'core',
  erector_spinae: 'lower_back', quadratus_lumborum: 'lower_back', multifidus: 'lower_back',
  // Glute medius and minimus are the hip abductors; a coach targeting "abductors" means these plus the TFL.
  gluteus_maximus: 'glutes', gluteus_medius: 'abductors', gluteus_minimus: 'abductors', hip_external_rotators: 'glutes',
  rectus_femoris: 'quadriceps', vastus_lateralis: 'quadriceps', vastus_medialis: 'quadriceps', vastus_intermedius: 'quadriceps',
  biceps_femoris: 'hamstrings', semitendinosus: 'hamstrings', semimembranosus: 'hamstrings',
  adductor_magnus: 'adductors', adductor_longus: 'adductors', tensor_fasciae_latae: 'abductors',
  gastrocnemius: 'calves', soleus: 'calves', tibialis_posterior: 'calves', peroneals: 'calves', tibialis_anterior: 'shins',
  sternocleidomastoid: 'neck', neck_extensors: 'neck',
  iliopsoas: 'hip_flexors',
};

export const JOINT_ACTIONS = vocab([
  'hip_flexion', 'hip_extension', 'hip_abduction', 'hip_adduction', 'hip_internal_rotation', 'hip_external_rotation',
  'knee_flexion', 'knee_extension', 'ankle_plantarflexion', 'ankle_dorsiflexion', 'ankle_inversion', 'ankle_eversion',
  'spinal_flexion', 'spinal_extension', 'spinal_rotation', 'spinal_lateral_flexion', 'spinal_stabilization',
  'shoulder_flexion', 'shoulder_extension', 'shoulder_abduction', 'shoulder_adduction',
  'shoulder_horizontal_abduction', 'shoulder_horizontal_adduction', 'shoulder_internal_rotation', 'shoulder_external_rotation',
  'scapular_elevation', 'scapular_depression', 'scapular_retraction', 'scapular_protraction',
  'scapular_upward_rotation', 'scapular_downward_rotation',
  'elbow_flexion', 'elbow_extension', 'forearm_pronation', 'forearm_supination',
  'wrist_flexion', 'wrist_extension', 'wrist_radial_deviation', 'wrist_ulnar_deviation', 'grip',
  'neck_flexion', 'neck_extension', 'neck_lateral_flexion', 'neck_rotation',
] as const);
export type JointAction = ValueOf<typeof JOINT_ACTIONS>;

/* ---------- equipment and load ---------- */

export const EQUIPMENT = vocab([
  'none', 'barbell', 'dumbbell', 'kettlebell', 'ez_bar', 'trap_bar', 'safety_bar', 'cable', 'machine',
  'smith_machine', 'resistance_band', 'mini_band', 'medicine_ball', 'slam_ball', 'wall_ball', 'stability_ball',
  'foam_roller', 'pull_up_bar', 'dip_station', 'rings', 'bench', 'box', 'plyo_box', 'jump_rope', 'sled',
  'sandbag', 'yoke', 'atlas_stone', 'farmers_handles', 'log', 'tire', 'rower', 'bike', 'air_bike', 'ski_erg',
  'treadmill', 'track_or_road', 'pool', 'battle_rope', 'landmine', 'ghd', 'rope', 'trx', 'weight_plate',
  'parallettes', 'ab_wheel', 'mat', 'other',
] as const);
export type Equipment = ValueOf<typeof EQUIPMENT>;

/** What provides the resistance — drives how a load can be prescribed. */
export const LOAD_TYPES = vocab([
  'external_free_weight', 'external_machine', 'bodyweight', 'assisted_bodyweight', 'band', 'implement',
  'cardio_machine', 'none',
] as const);
export type LoadType = ValueOf<typeof LOAD_TYPES>;

export const SKILL_LEVELS = vocab(['beginner', 'intermediate', 'advanced', 'elite'] as const);
export type SkillLevel = ValueOf<typeof SKILL_LEVELS>;

export const IMPACT_LEVELS = vocab(['none', 'low', 'moderate', 'high'] as const);
export type ImpactLevel = ValueOf<typeof IMPACT_LEVELS>;

/** Systemic fatigue cost — used for session balancing and deload planning. */
export const FATIGUE_LEVELS = vocab(['very_low', 'low', 'moderate', 'high', 'very_high'] as const);
export type FatigueLevel = ValueOf<typeof FATIGUE_LEVELS>;

export const CONTRACTION_EMPHASES = vocab(['dynamic', 'eccentric', 'concentric', 'isometric', 'ballistic', 'plyometric'] as const);
export type ContractionEmphasis = ValueOf<typeof CONTRACTION_EMPHASES>;

/* ---------- intentions (what a block or program is for) ---------- */

export const INTENTIONS = vocab([
  'max_strength', 'hypertrophy', 'power', 'speed', 'muscular_endurance', 'aerobic_endurance',
  'anaerobic_capacity', 'conditioning', 'mobility', 'flexibility', 'stability', 'balance', 'skill',
  'body_composition', 'general_health', 'warm_up', 'cool_down', 'recovery', 'testing', 'sport_specific',
] as const);
export type Intention = ValueOf<typeof INTENTIONS>;

/* ---------- tracking ---------- */

export const TRACKING_INPUTS = vocab([
  'load', 'reps', 'duration', 'distance', 'calories', 'rounds', 'rpe', 'rir', 'heart_rate', 'pace',
  'power', 'height', 'tempo', 'side', 'completed',
] as const);
export type TrackingInput = ValueOf<typeof TRACKING_INPUTS>;

/* ---------- program file vocabularies ---------- */

/** How the items in a block are run. Covers traditional and WOD-style training. */
export const BLOCK_FORMATS = vocab([
  'straight_sets', 'superset', 'giant_set', 'circuit', 'complex', 'cluster', 'rest_pause', 'drop_set',
  'myo_reps', 'pyramid', 'reverse_pyramid', 'wave', 'contrast', 'emom', 'alternating_emom', 'every_x_minutes',
  'amrap', 'for_time', 'rounds_for_time', 'chipper', 'ladder', 'death_by', 'tabata', 'intervals', 'density',
  'max_effort_test', 'time_trial', 'steady_state', 'zone_cardio', 'flow', 'timed_holds', 'skill_practice',
  'partner', 'free_text',
] as const);
export type BlockFormat = ValueOf<typeof BLOCK_FORMATS>;

/** How the work of one set is counted. */
export const REP_TYPES = vocab([
  'fixed', 'range', 'amrap', 'amrap_with_minimum', 'to_failure', 'duration', 'distance', 'calories',
  'per_round_scheme', 'each_side', 'max_height', 'max_distance',
] as const);
export type RepType = ValueOf<typeof REP_TYPES>;

/** How the resistance of one set is prescribed. */
export const LOAD_PRESCRIPTIONS = vocab([
  'absolute', 'percent_1rm', 'percent_training_max', 'rpe', 'rir', 'percent_bodyweight', 'bodyweight',
  'assistance', 'band', 'as_heavy_as_possible', 'rx_by_sex', 'relative_to_previous', 'top_set_percent',
  'none',
] as const);
export type LoadPrescription = ValueOf<typeof LOAD_PRESCRIPTIONS>;

/** Cardiovascular / effort intensity targets (alongside or instead of load). */
export const INTENSITY_TARGETS = vocab([
  'none', 'hr_zone', 'percent_hr_max', 'percent_hr_reserve', 'pace', 'power', 'rpe_cr10', 'talk_test',
  'percent_max_effort',
] as const);
export type IntensityTarget = ValueOf<typeof INTENSITY_TARGETS>;

/** Coach-selected progression models (owner decision: the coach chooses; the engine applies). */
export const PROGRESSION_MODELS = vocab([
  'none', 'linear_load', 'linear_reps', 'double_progression', 'triple_progression', 'step_loading',
  'daily_undulating', 'weekly_undulating', 'wave_loading', 'block_periodization', 'percentage_table',
  'rpe_autoregulation', 'volume_ramp', 'density_progression', 'duration_progression', 'distance_progression',
  'pace_progression', 'custom_table',
] as const);
export type ProgressionModel = ValueOf<typeof PROGRESSION_MODELS>;

export const DELOAD_STRATEGIES = vocab(['none', 'reduce_volume', 'reduce_intensity', 'reduce_both', 'active_recovery', 'full_rest'] as const);
export type DeloadStrategy = ValueOf<typeof DELOAD_STRATEGIES>;

export const PHASE_TYPES = vocab([
  'general', 'accumulation', 'intensification', 'realization', 'hypertrophy', 'strength', 'power', 'peaking',
  'taper', 'deload', 'testing', 'transition', 'base', 'build', 'maintenance',
] as const);
export type PhaseType = ValueOf<typeof PHASE_TYPES>;

export const BLOCK_ROLES = vocab(['warm_up', 'activation', 'skill', 'primary', 'secondary', 'accessory', 'conditioning', 'finisher', 'core', 'mobility', 'cool_down', 'test'] as const);
export type BlockRole = ValueOf<typeof BLOCK_ROLES>;

/** How a program's sessions land on the calendar. */
export const SCHEDULING_MODES = vocab(['fixed_weekdays', 'rolling_sequence', 'flexible_per_week', 'single_session', 'repeating_cycle'] as const);
export type SchedulingMode = ValueOf<typeof SCHEDULING_MODES>;

/** What a program or block is aimed at — patterns, muscles or intentions (owner decision). */
export const TARGETING_MODES = vocab(['movement_pattern', 'muscle_group', 'muscle', 'intention', 'exercise', 'joint_action'] as const);
export type TargetingMode = ValueOf<typeof TARGETING_MODES>;

export const SCORE_TYPES = vocab(['none', 'time', 'rounds_reps', 'reps', 'load', 'distance', 'calories', 'points', 'completed'] as const);
export type ScoreType = ValueOf<typeof SCORE_TYPES>;

export const TIMER_MODES = vocab(['none', 'stopwatch', 'countdown', 'interval', 'emom', 'tabata'] as const);
export type TimerMode = ValueOf<typeof TIMER_MODES>;

export const ONE_RM_FORMULAS = vocab(['epley', 'brzycki', 'lander', 'lombardi', 'mayhew', 'oconner', 'wathan', 'blended'] as const);
export type OneRmFormula = ValueOf<typeof ONE_RM_FORMULAS>;

export const HR_MAX_FORMULAS = vocab(['tanaka', 'fox', 'gellish', 'nes', 'measured'] as const);
export type HrMaxFormula = ValueOf<typeof HR_MAX_FORMULAS>;

export const LOAD_UNITS = vocab(['kg', 'lb'] as const);
export type LoadUnit = ValueOf<typeof LOAD_UNITS>;
export const DISTANCE_UNITS = vocab(['m', 'km', 'mi', 'yd', 'ft'] as const);
export type DistanceUnit = ValueOf<typeof DISTANCE_UNITS>;

/** Every vocabulary by name — used by the manifest, the coverage test and docs. */
export const VOCABULARIES = {
  movementPattern: MOVEMENT_PATTERNS,
  movementVector: MOVEMENT_VECTORS,
  movementQuality: MOVEMENT_QUALITIES,
  plane: PLANES,
  laterality: LATERALITY,
  modality: MODALITIES,
  muscleGroup: MUSCLE_GROUPS,
  muscle: MUSCLES,
  jointAction: JOINT_ACTIONS,
  equipment: EQUIPMENT,
  loadType: LOAD_TYPES,
  skillLevel: SKILL_LEVELS,
  impact: IMPACT_LEVELS,
  fatigue: FATIGUE_LEVELS,
  contraction: CONTRACTION_EMPHASES,
  intention: INTENTIONS,
  trackingInput: TRACKING_INPUTS,
  blockFormat: BLOCK_FORMATS,
  repType: REP_TYPES,
  loadPrescription: LOAD_PRESCRIPTIONS,
  intensityTarget: INTENSITY_TARGETS,
  progressionModel: PROGRESSION_MODELS,
  deloadStrategy: DELOAD_STRATEGIES,
  phaseType: PHASE_TYPES,
  blockRole: BLOCK_ROLES,
  schedulingMode: SCHEDULING_MODES,
  targetingMode: TARGETING_MODES,
  scoreType: SCORE_TYPES,
  timerMode: TIMER_MODES,
  oneRmFormula: ONE_RM_FORMULAS,
  hrMaxFormula: HR_MAX_FORMULAS,
} as const;
export type VocabularyName = keyof typeof VOCABULARIES;
