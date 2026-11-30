/*
  Scenario programs. Each is a realistic program a coach would write; together
  they exercise every value of every programming vocabulary (the coverage test
  fails if one is missed). Add a scenario here whenever a new kind of
  programming is supported.
*/
import { block, draft, fixed, item, lb, pct, range, rpe, session, set, sets } from '../helpers.js';

/* A — classic linear strength, fixed weekdays, three-phase, deload at end of accumulation. */
export const strengthLinear = draft('scenario-strength-linear', {
  name: 'Linear strength 9-week',
  intentions: ['max_strength', 'hypertrophy'],
  targets: [
    { mode: 'movement_pattern', value: 'squat', weeklySets: { min: 6 } },
    { mode: 'muscle_group', value: 'chest', weeklySets: { min: 3, max: 30 } },
  ],
  settings: { oneRmFormula: 'epley' },
  schedule: { mode: 'fixed_weekdays', daysPerWeek: 3 },
  phases: [
    {
      id: 'acc', name: 'Accumulation', type: 'accumulation', weeks: 4, deload: { strategy: 'reduce_volume', volumePercent: 60 },
      sessions: [
        session('mon', 'Squat + bench', [
          block('b1', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', sets(5, fixed(5), pct(75)), { progression: { model: 'linear_load', incrementPercent: 2.5 } })]),
          block('b2', 'primary', 'straight_sets', [item('bp', 'barbell-bench-press-medium-grip', sets(5, fixed(5), pct(75)), { progression: { model: 'linear_load', incrementPercent: 2.5 } })]),
          block('b3', 'accessory', 'straight_sets', [item('row', 'bent-over-barbell-row', sets(3, fixed(10), lb(95)), { progression: { model: 'linear_load', increment: 5 } })]),
        ], { day: 'mon' }),
        session('wed', 'Deadlift + press', [
          block('b1', 'primary', 'straight_sets', [item('dl', 'barbell-deadlift', sets(1, fixed(5), pct(80)), { progression: { model: 'linear_load', incrementPercent: 2.5, everyWeeks: 1 } })]),
          block('b2', 'primary', 'straight_sets', [item('ohp', 'standing-military-press', sets(5, fixed(5), pct(70)), { progression: { model: 'none' } })]),
          block('b3', 'secondary', 'emom', [item('pc', 'power-clean', [set(fixed(3), pct(70))])], { everySeconds: 60, rounds: 10, intentions: ['power'] }),
        ], { day: 'wed' }),
        session('fri', 'Squat + bench (volume)', [
          block('b1', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', sets(3, fixed(8), pct(67.5)))]),
          block('b2', 'primary', 'straight_sets', [item('bp', 'barbell-bench-press-medium-grip', sets(3, fixed(8), pct(67.5)))]),
        ], { day: 'fri' }),
      ],
    },
    {
      id: 'int', name: 'Intensification', type: 'intensification', weeks: 3,
      sessions: [
        session('mon', 'Heavy', [
          block('b1', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', sets(4, fixed(3), pct(85)), { progression: { model: 'linear_load', incrementPercent: 2.5 } })]),
          block('b2', 'primary', 'straight_sets', [item('bp', 'barbell-bench-press-medium-grip', sets(4, fixed(3), pct(85)))]),
        ], { day: 'mon' }),
        session('thu', 'Pull', [block('b1', 'primary', 'straight_sets', [item('dl', 'barbell-deadlift', sets(3, fixed(3), pct(85)))])], { day: 'thu' }),
      ],
    },
    {
      id: 'real', name: 'Realization', type: 'realization', weeks: 2,
      sessions: [session('mon', 'Peak', [block('b1', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', [set(fixed(1), pct(92.5)), set(fixed(1), pct(95))])])], { day: 'mon' })],
    },
  ],
});

/* B — hypertrophy on a rolling sequence: supersets, giant sets, drop sets, myo-reps, rest-pause, clusters. */
export const hypertrophy = draft('scenario-hypertrophy', {
  name: 'Hypertrophy 4-day rolling',
  intentions: ['hypertrophy', 'muscular_endurance'],
  targets: [
    { mode: 'muscle', value: 'latissimus_dorsi', weeklySets: { min: 4 } },
    { mode: 'muscle_group', value: 'shoulders', weeklySets: { min: 4 }, priority: 'secondary' },
  ],
  schedule: { mode: 'rolling_sequence', daysPerWeek: 4 },
  phases: [
    {
      id: 'hyp', name: 'Hypertrophy', type: 'hypertrophy', weeks: 6,
      sessions: [
        session('d1', 'Upper', [
          block('ss', 'primary', 'superset', [
            item('a1', 'incline-dumbbell-press', sets(3, range(8, 12), rpe(8)), { label: 'A1', progression: { model: 'double_progression', repRange: [8, 12], loadIncrement: 5 } }),
            item('a2', 'seated-cable-rows', sets(3, range(8, 12), rpe(8)), { label: 'A2' }),
          ], { restBetweenRoundsSeconds: 90 }),
          block('gs', 'accessory', 'giant_set', [
            item('b1', 'side-lateral-raise', sets(3, range(12, 15), { type: 'rir', value: 2 })),
            item('b2', 'dumbbell-bicep-curl', sets(3, range(12, 15), { type: 'rir', value: 2 })),
            item('b3', 'triceps-pushdown', sets(3, range(12, 15), { type: 'rir', value: 2 })),
          ]),
          block('ds', 'accessory', 'drop_set', [item('lp', 'leg-press', [
            set(fixed(10), lb(270)),
            set({ type: 'to_failure' }, { type: 'none' }, { kind: 'drop', dropPercent: 20 }),
            set({ type: 'to_failure' }, { type: 'none' }, { kind: 'drop', dropPercent: 20 }),
          ])]),
        ], { day: 1 }),
        session('d2', 'Lower', [
          block('myo', 'accessory', 'myo_reps', [item('lc', 'lying-leg-curls', [
            set(fixed(15), { type: 'rir', value: 1 }),
            ...sets(4, fixed(5), { type: 'relative_to_previous', deltaPercent: 0 }, { restSeconds: 15 }),
          ])]),
          block('rp', 'secondary', 'rest_pause', [item('pu', 'pullups', [set({ type: 'amrap' }, { type: 'bodyweight' }), ...sets(2, { type: 'amrap' }, { type: 'bodyweight' }, { restSeconds: 15 })])]),
          block('cl', 'primary', 'cluster', [item('fs', 'front-barbell-squat', sets(4, fixed(6), pct(80), { cluster: { repsPerCluster: 2, restSeconds: 15 } }), {
            progression: { model: 'triple_progression', repRange: [6, 8], setRange: [4, 5], loadIncrement: 5 },
          })]),
        ], { day: 2 }),
        session('d3', 'Posterior', [
          block('rdl', 'primary', 'straight_sets', [item('rdl', 'romanian-deadlift', [...sets(3, range(8, 10), rpe(7)), set({ type: 'to_failure' }, rpe(10))], {
            progression: { model: 'volume_ramp', setIncrement: 1, everyWeeks: 2, maxSets: 5 },
          })]),
        ], { day: 3 }),
        session('d4', 'Circuit', [
          block('c', 'conditioning', 'circuit', [
            item('pushup', 'pushups', [set({ type: 'amrap' }, { type: 'bodyweight' })]),
            item('sq', 'bodyweight-squat', [set(fixed(20), { type: 'bodyweight' })]),
            item('pl', 'plank', [set({ type: 'duration', seconds: 45 })]),
          ], { rounds: 3, restBetweenRoundsSeconds: 60 }),
        ], { day: 4 }),
      ],
    },
    {
      id: 'dl', name: 'Deload', type: 'deload', weeks: 1, deload: { strategy: 'reduce_intensity', intensityPercent: 85 },
      sessions: [session('d1', 'Easy upper', [block('b', 'primary', 'straight_sets', [item('ip', 'incline-dumbbell-press', sets(3, fixed(10), lb(50)))])], { day: 1 })],
    },
  ],
});

/* C — powerlifting: block periodization, percentage tables, RPE top sets, waves, pyramids, step loading, undulation, contrast, testing, full-rest week. */
export const powerlifting = draft('scenario-powerlifting', {
  name: 'Powerlifting meet prep',
  intentions: ['max_strength', 'power'],
  settings: { oneRmFormula: 'blended', trainingMaxPercent: 90 },
  schedule: { mode: 'fixed_weekdays', daysPerWeek: 3 },
  deload: { everyWeeks: 5, strategy: 'reduce_both', volumePercent: 50, intensityPercent: 90 },
  phases: (() => {
    const squatBlock = { model: 'block_periodization', byPhase: { acc: { reps: 8, percent: 70, sets: 4 }, int: { reps: 5, percent: 80, sets: 4 }, real: { reps: 3, percent: 87.5, sets: 3 }, peak: { reps: 1, percent: 92.5, sets: 2 } } };
    const week = (phase: string) => [
      session('mon', 'Squat day', [
        block('sq', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', sets(4, fixed(5), pct(75)), { progression: squatBlock })]),
        block('bp', 'secondary', 'straight_sets', [item('bp', 'barbell-bench-press-medium-grip', sets(3, fixed(5), pct(70)), { progression: { model: 'daily_undulating', days: [{ reps: 8, percent: 70 }, { reps: 3, percent: 85 }] } })]),
        block('ct', 'primary', 'contrast', [
          item('csq', 'barbell-full-squat', sets(3, fixed(3), pct(80))),
          item('bj', 'box-jump-multiple-response', sets(3, fixed(5), { type: 'bodyweight' })),
        ], { intentions: ['power', 'speed'] }),
      ], { day: 'mon' }),
      session('thu', 'Bench day', [
        block('bp', 'primary', 'straight_sets', [item('bp', 'barbell-bench-press-medium-grip', sets(3, fixed(5), { type: 'percent_training_max', value: 75 }), {
          progression: { model: 'percentage_table', basis: 'percent_training_max', weeks: [
            { sets: [{ reps: 5, percent: 65 }, { reps: 5, percent: 75 }, { reps: 5, percent: 85, amrap: true }] },
            { sets: [{ reps: 3, percent: 70 }, { reps: 3, percent: 80 }, { reps: 3, percent: 90, amrap: true }] },
            { sets: [{ reps: 5, percent: 75 }, { reps: 3, percent: 85 }, { reps: 1, percent: 95, amrap: true }] },
          ] },
        })]),
        block('bp2', 'secondary', 'straight_sets', [item('bp2', 'barbell-bench-press-medium-grip', sets(3, fixed(8), pct(70)), { progression: { model: 'daily_undulating', days: [{ reps: 8, percent: 70 }, { reps: 3, percent: 85 }] } })]),
        block('pyr', 'accessory', 'pyramid', [item('ip', 'incline-dumbbell-press', [set(fixed(12), lb(40)), set(fixed(10), lb(45)), set(fixed(8), lb(50)), set(fixed(6), lb(55))])]),
        block('ohp', 'secondary', 'wave', [item('ohp', 'standing-military-press', [set(fixed(3), pct(75))], { progression: { model: 'wave_loading', wave: [{ reps: 3, percentDelta: 0 }, { reps: 2, percentDelta: 5 }, { reps: 1, percentDelta: 10 }], waves: 2 } })]),
        block('pu', 'accessory', 'straight_sets', [item('pu', 'pullups', sets(3, fixed(5), rpe(8)), { progression: { model: 'weekly_undulating', weeks: [{ reps: 5, rpe: 8 }, { reps: 8, rpe: 8 }, { reps: 3, rpe: 9 }] } })]),
      ], { day: 'thu' }),
      session('sat', 'Deadlift day', [
        block('dl', 'primary', 'straight_sets', [item('dl', 'barbell-deadlift', sets(1, fixed(3), rpe(8)), { progression: { model: 'rpe_autoregulation', top: { reps: 3, rpe: 8 }, backoff: { sets: 3, percentOfTop: 90 }, weeklyRpe: 0.5 } })]),
        block('rp', 'accessory', 'reverse_pyramid', [item('rdl', 'romanian-deadlift', [set(fixed(6), pct(80)), set(fixed(8), { type: 'relative_to_previous', deltaPercent: -10 }), set(fixed(10), { type: 'relative_to_previous', deltaPercent: -10 })])]),
        block('fs', 'accessory', 'straight_sets', [item('fs', 'front-barbell-squat', sets(3, fixed(5), pct(70)), { progression: { model: 'step_loading', stepPercent: 2.5, steps: 3, resetPercent: 0 } })]),
      ], { day: 'sat' }),
    ].map((s) => ({ ...s, id: `${s.id}`, notes: phase }));
    return [
      { id: 'acc', name: 'Accumulation', type: 'accumulation', weeks: 3, sessions: week('acc') },
      { id: 'int', name: 'Intensification', type: 'intensification', weeks: 3, sessions: week('int') },
      { id: 'real', name: 'Realization', type: 'realization', weeks: 2, sessions: week('real') },
      { id: 'peak', name: 'Peak', type: 'peaking', weeks: 1, sessions: week('peak') },
      { id: 'taper', name: 'Taper', type: 'taper', weeks: 1, deload: { strategy: 'none' }, sessions: [session('mon', 'Openers', [block('sq', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', [set(fixed(1), pct(90))])])], { day: 'mon' })] },
      { id: 'meet', name: 'Test', type: 'testing', weeks: 1, sessions: [session('sat', 'Max day', [block('t', 'test', 'max_effort_test', [
        item('sq', 'barbell-full-squat', [set(fixed(1), { type: 'as_heavy_as_possible' }, { kind: 'test' })]),
        item('bp', 'barbell-bench-press-medium-grip', [set(fixed(1), { type: 'as_heavy_as_possible' }, { kind: 'test' })]),
        item('dl', 'barbell-deadlift', [set(fixed(1), { type: 'as_heavy_as_possible' }, { kind: 'test' })]),
      ], { intentions: ['testing'] })], { day: 'sat' })] },
      { id: 'rest', name: 'Rest week', type: 'deload', weeks: 1, deload: { strategy: 'full_rest' }, sessions: [session('mon', 'Rest', [block('w', 'mobility', 'free_text', [])], { day: 'mon' })] },
    ];
  })(),
});

/* D — WOD-style conditioning: every timed format, Rx loads, calories, distances, partner work. */
export const conditioning = draft('scenario-conditioning', {
  name: 'Conditioning 5x per week',
  intentions: ['conditioning', 'anaerobic_capacity', 'muscular_endurance'],
  schedule: { mode: 'flexible_per_week', daysPerWeek: 5 },
  phases: [{
    id: 'build', name: 'Build', type: 'build', weeks: 4,
    sessions: [
      session('s1', 'EMOM + AMRAP', [
        block('emom', 'conditioning', 'alternating_emom', [
          item('pc', 'power-clean', [set(fixed(3), { type: 'rx_by_sex', men: 135, women: 95 })]),
          item('bu', 'burpee', [set(fixed(10), { type: 'bodyweight' })]),
        ], { everySeconds: 60, rounds: 12 }),
        block('amrap', 'conditioning', 'amrap', [
          item('wb', 'wall-ball', [set(fixed(20), { type: 'rx_by_sex', men: 20, women: 14 })]),
          item('t2b', 'toes-to-bar', [set(fixed(10))]),
          item('row', 'rowing-stationary', [set({ type: 'calories', calories: 15 })]),
        ], { durationSeconds: 720 }),
      ]),
      session('s2', 'For time', [
        block('fran', 'conditioning', 'for_time', [
          item('th', 'thruster', [set({ type: 'per_round_scheme', scheme: [21, 15, 9] }, { type: 'rx_by_sex', men: 95, women: 65 })]),
          item('pu', 'pullups', [set({ type: 'per_round_scheme', scheme: [21, 15, 9] }, { type: 'bodyweight' })]),
        ], { roundScheme: [21, 15, 9], timeCapSeconds: 600 }),
        block('rft', 'conditioning', 'rounds_for_time', [
          item('run', 'run', [set({ type: 'distance', distance: 0.25 })]),
          item('kbs', 'one-arm-kettlebell-swings', [set(fixed(15), lb(53))]),
        ], { rounds: 5, progression: { model: 'density_progression', extraRounds: 0.5 } }),
      ]),
      session('s3', 'Chipper and ladders', [
        block('chip', 'conditioning', 'chipper', [
          item('bj', 'box-jump-multiple-response', [set(fixed(50))]),
          item('kbs', 'one-arm-kettlebell-swings', [set(fixed(40), lb(53))]),
          item('pu', 'pullups', [set(fixed(30), { type: 'band', band: 'green' })]),
          item('wb', 'wall-ball', [set(fixed(20), { type: 'rx_by_sex', men: 20, women: 14 })]),
          item('sn', 'power-snatch', [set(fixed(10), { type: 'as_heavy_as_possible' })]),
        ], { timeCapSeconds: 1500, progression: { model: 'linear_reps', repIncrement: 2, everyWeeks: 2 } }),
        block('lad', 'conditioning', 'ladder', [item('pushup', 'pushups', [set({ type: 'amrap' })]), item('sq', 'bodyweight-squat', [set({ type: 'amrap' })])], { ladder: { start: 2, step: 2, end: 20 } }),
        block('db', 'finisher', 'death_by', [item('bu', 'burpee', [set({ type: 'amrap' })])], { ladder: { start: 1, step: 1 } }),
      ]),
      session('s4', 'Intervals', [
        block('tab', 'conditioning', 'tabata', [item('sq', 'bodyweight-squat', [set({ type: 'amrap' })]), item('hh', 'hollow-hold', [set({ type: 'duration', seconds: 20 })])]),
        block('int', 'conditioning', 'intervals', [item('bike', 'bike', [set({ type: 'calories', calories: 12 }, { type: 'none' }, { intensity: { type: 'percent_max_effort', min: 90 } })])], { workSeconds: 30, restSeconds: 90, rounds: 6, intentions: ['anaerobic_capacity', 'speed'] }),
        block('exm', 'conditioning', 'every_x_minutes', [item('run', 'run', [set({ type: 'distance', distance: 0.25 })]), item('bu', 'burpee', [set(fixed(10))])], { everySeconds: 180, rounds: 5 }),
      ]),
      session('s5', 'Density, partner, complex', [
        block('cx', 'primary', 'complex', [
          item('pc', 'power-clean', sets(5, fixed(1), { type: 'as_heavy_as_possible' })),
          item('fs', 'front-barbell-squat', sets(5, fixed(1), { type: 'as_heavy_as_possible' })),
          item('pp', 'push-press', sets(5, fixed(1), { type: 'as_heavy_as_possible' })),
        ], { intentions: ['power', 'skill'] }),
        block('den', 'conditioning', 'density', [
          item('su', 'dumbbell-step-ups', [set({ type: 'each_side', value: 10 }, { type: 'percent_bodyweight', value: 20 })], { side: 'each' }),
          item('pushup', 'pushups', [set(fixed(10))]),
        ], { durationSeconds: 900, score: 'points', progression: { model: 'density_progression', capReductionSeconds: 30 } }),
        block('par', 'conditioning', 'partner', [
          item('row', 'rowing-stationary', [set({ type: 'calories', calories: 20 })]),
          item('bu', 'burpee', [set(fixed(10))]),
        ], { partner: { mode: 'you_go_i_go' }, durationSeconds: 1200, score: 'calories', intentions: ['sport_specific', 'conditioning'] }),
        block('ap', 'accessory', 'straight_sets', [item('apu', 'pullups', sets(3, fixed(8), { type: 'assistance', value: 40 }), { progression: { model: 'linear_load', increment: 5 } })]),
      ]),
    ],
  }],
});

/* E — endurance: zones, pace, power, heart-rate reserve, time trials, distance/duration/pace progression. */
export const endurance = draft('scenario-endurance', {
  name: 'Endurance base to build',
  intentions: ['aerobic_endurance', 'body_composition'],
  schedule: { mode: 'fixed_weekdays', daysPerWeek: 4 },
  deload: { everyWeeks: 4, strategy: 'active_recovery', volumePercent: 70, intensityPercent: 85 },
  phases: [
    {
      id: 'base', name: 'Base', type: 'base', weeks: 4,
      sessions: [
        session('tue', 'Zone 2 run', [block('z2', 'conditioning', 'zone_cardio', [item('run', 'run', [set({ type: 'duration', seconds: 2700 }, { type: 'none' }, { intensity: { type: 'hr_zone', zone: 2 } })], {
          progression: { model: 'duration_progression', secondsIncrement: 300, maxSeconds: 4500 },
        })])], { day: 'tue' }),
        session('thu', 'Pace intervals', [block('pi', 'conditioning', 'intervals', [item('run', 'run', [set({ type: 'distance', distance: 0.5 }, { type: 'none' }, { intensity: { type: 'pace', paceSeconds: 450 } })], {
          progression: { model: 'pace_progression', secondsFasterPerWeek: 3, floorSeconds: 400 },
        })], { workSeconds: 225, restSeconds: 90, rounds: 6 })], { day: 'thu' }),
        session('sat', 'Long row', [block('lr', 'conditioning', 'steady_state', [item('row', 'rowing-stationary', [set({ type: 'distance', distance: 3.1 }, { type: 'none' }, { intensity: { type: 'percent_hr_max', min: 70, max: 80 } })], {
          progression: { model: 'distance_progression', percentIncrement: 10 },
        })])], { day: 'sat' }),
        session('sun', 'Bike + ski', [
          block('tt', 'test', 'time_trial', [item('bike', 'bicycling-stationary', [set({ type: 'distance', distance: 10 }, { type: 'none' }, { intensity: { type: 'power', watts: 200 } })])], { intentions: ['testing', 'aerobic_endurance'] }),
          block('ski', 'conditioning', 'steady_state', [item('ski', 'ski', [set({ type: 'duration', seconds: 900 }, { type: 'none' }, { intensity: { type: 'rpe_cr10', min: 4, max: 5 } })])]),
          block('ab', 'cool_down', 'steady_state', [item('ab', 'bike', [set({ type: 'duration', seconds: 600 }, { type: 'none' }, { intensity: { type: 'percent_hr_reserve', min: 50, max: 60 } })])], { intentions: ['recovery', 'cool_down'] }),
        ], { day: 'sun' }),
      ],
    },
    {
      id: 'main', name: 'Maintenance', type: 'maintenance', weeks: 2,
      sessions: [
        session('tue', 'Easy run', [block('e', 'conditioning', 'steady_state', [item('run', 'run', [set({ type: 'duration', seconds: 1800 }, { type: 'none' }, { intensity: { type: 'talk_test' } })])])], { day: 'tue' }),
        session('sat', 'Cooper test', [block('c', 'test', 'time_trial', [item('run', 'run', [set({ type: 'max_distance' }, { type: 'none' }, { intensity: { type: 'none' } })])], { durationSeconds: 720 })], { day: 'sat' }),
      ],
    },
  ],
});

/* F — general health, Seven-Movements style: every block role, mobility flows, holds, skill practice, custom tables, sub-workouts. */
export const generalHealth = draft('scenario-general-health', {
  name: 'General health — year-one style',
  intentions: ['general_health', 'mobility', 'flexibility', 'stability', 'balance'],
  audience: { level: 'beginner' },
  targets: [
    { mode: 'intention', value: 'general_health', weeklySets: { min: 10 } },
    { mode: 'exercise', value: 'pushups', weeklySets: { min: 2 } },
    { mode: 'joint_action', value: 'hip_extension', weeklySets: { min: 4 } },
  ],
  schedule: { mode: 'repeating_cycle', daysPerWeek: 3 },
  subWorkouts: [
    { relationshipType: 'warmup', programId: 'fa-warmup', version: '1.0.0', launchPosition: 'before_workout', required: true, returnBehavior: 'return_to_parent_workout', displayLabel: 'Warm-up' },
    { relationshipType: 'cooldown', programId: 'fa-cooldown', version: '1.0.0', launchPosition: 'after_workout', required: false, returnBehavior: 'return_to_parent_completion', displayLabel: 'Cool-down' },
  ],
  phases: [
    {
      id: 'gen', name: 'Foundation', type: 'general', weeks: 6, deload: { strategy: 'reduce_volume', volumePercent: 50 },
      sessions: [
        session('d1', 'Full body A', [
          block('wu', 'warm_up', 'flow', [item('cat', 'cat-stretch', [set({ type: 'duration', seconds: 30 })])], { intentions: ['warm_up', 'mobility'] }),
          block('act', 'activation', 'straight_sets', [item('bpa', 'band-pull-apart', sets(2, fixed(15), { type: 'band', band: 'light' }))]),
          block('sk', 'skill', 'skill_practice', [item('hs', 'handstand-hold', sets(5, { type: 'duration', seconds: 20 }))], { intentions: ['skill', 'balance'] }),
          block('pr', 'primary', 'straight_sets', [item('gs', 'goblet-squat', sets(3, range(8, 12), lb(35)), { progression: { model: 'linear_reps', repIncrement: 1, maxReps: 12 } })]),
          block('se', 'secondary', 'straight_sets', [item('pushup', 'pushups', sets(3, { type: 'amrap_with_minimum', min: 5 }, { type: 'bodyweight' }), {
            progression: { model: 'custom_table', weeks: [
              { week: 1, sets: [{ reps: { type: 'amrap_with_minimum', min: 5 }, load: { type: 'bodyweight' } }, { reps: { type: 'amrap_with_minimum', min: 5 }, load: { type: 'bodyweight' } }] },
              { week: 3, sets: [{ reps: { type: 'amrap_with_minimum', min: 8 }, load: { type: 'bodyweight' } }, { reps: { type: 'amrap_with_minimum', min: 8 }, load: { type: 'bodyweight' } }, { reps: { type: 'amrap_with_minimum', min: 8 }, load: { type: 'bodyweight' } }] },
            ] },
          })]),
          block('co', 'core', 'timed_holds', [item('pl', 'plank', sets(3, { type: 'duration', seconds: 30 }), { progression: { model: 'duration_progression', secondsIncrement: 5, everyWeeks: 1, maxSeconds: 60 } })], { intentions: ['stability'] }),
          block('cd', 'cool_down', 'timed_holds', [item('cat', 'cat-stretch', [set({ type: 'duration', seconds: 60 })])], { intentions: ['cool_down', 'flexibility', 'recovery'] }),
        ], { day: 1 }),
        session('d2', 'Full body B', [
          block('pr', 'primary', 'straight_sets', [
            item('lun', 'dumbbell-lunges', sets(3, { type: 'each_side', value: 8 }, lb(20)), { side: 'each' }),
          ]),
          block('hip', 'primary', 'straight_sets', [item('gb', 'barbell-glute-bridge', sets(3, fixed(12), lb(95)))]),
          block('cond', 'conditioning', 'circuit', [
            item('sq', 'bodyweight-squat', [set(fixed(15))]),
            item('dh', 'dead-hang', [set({ type: 'duration', seconds: 20 })]),
          ], { rounds: 3, intentions: ['conditioning', 'body_composition'] }),
          block('fin', 'finisher', 'straight_sets', [
            item('bj', 'broad-jump', sets(3, { type: 'max_distance' })),
            item('boxj', 'box-jump-multiple-response', sets(3, { type: 'max_height' })),
          ], { intentions: ['power'] }),
          block('mob', 'mobility', 'flow', [], { notes: 'Five minutes of easy movement through the hips and shoulders.' }),
        ], { day: 2 }),
        session('d3', 'Walk + test', [
          block('walk', 'conditioning', 'free_text', [], { notes: 'Walk 20 minutes outside.' }),
          block('t', 'test', 'straight_sets', [item('pushup', 'pushups', [set({ type: 'amrap' }, { type: 'bodyweight' }, { kind: 'test' })])], { intentions: ['testing'] }),
        ], { day: 3 }),
      ],
    },
    {
      id: 'str', name: 'Strength', type: 'strength', weeks: 2,
      sessions: [session('d1', 'Strength', [block('pr', 'primary', 'straight_sets', [item('gs', 'goblet-squat', sets(3, fixed(8), lb(45)))])], { day: 1 })],
    },
    {
      id: 'tr', name: 'Transition', type: 'transition', weeks: 1,
      sessions: [session('d1', 'Easy', [block('m', 'mobility', 'flow', [item('cat', 'cat-stretch', [set({ type: 'duration', seconds: 60 })])])], { day: 1 })],
    },
  ],
});

/* G — a single standalone session (a one-off test day). */
export const singleSession = draft('scenario-single-session', {
  name: 'Power test day',
  intentions: ['power', 'testing', 'speed'],
  schedule: { mode: 'single_session' },
  phases: [{
    id: 'p', name: 'Test', type: 'power', weeks: 1,
    sessions: [session('s', 'Test day', [
      block('t', 'test', 'max_effort_test', [item('pc', 'power-clean', [set(fixed(1), { type: 'as_heavy_as_possible' }, { kind: 'test' })])]),
      block('tt', 'test', 'time_trial', [item('row', 'rowing-stationary', [set({ type: 'distance', distance: 0.31 })])]),
    ])],
  }],
});

/* H — power: light-to-moderate loads moved fast, jumps and throws, contrast pairs, sprints, then a test week. */
export const power = draft('scenario-power', {
  name: 'Athletic power 6-week',
  intentions: ['power', 'speed', 'sport_specific'],
  targets: [{ mode: 'intention', value: 'power', weeklySets: { min: 12 } }],
  schedule: { mode: 'fixed_weekdays', daysPerWeek: 3 },
  phases: [
    {
      id: 'pow', name: 'Power', type: 'power', weeks: 4, deload: { strategy: 'reduce_volume', volumePercent: 60 },
      sessions: [
        session('mon', 'Lower power', [
          block('jump', 'activation', 'straight_sets', [item('bx', 'box-jump-multiple-response', sets(4, fixed(3), { type: 'bodyweight' }))]),
          block('oly', 'primary', 'cluster', [item('pc', 'power-clean', sets(5, fixed(3), pct(65), { cluster: { repsPerCluster: 1, restSeconds: 20 } }), { progression: { model: 'linear_load', incrementPercent: 2.5 } })]),
          block('con', 'primary', 'contrast', [
            item('sq', 'barbell-full-squat', sets(3, fixed(3), pct(85))),
            item('js', 'freehand-jump-squat', sets(3, fixed(5), { type: 'bodyweight' })),
          ], { intentions: ['power', 'max_strength'], restBetweenRoundsSeconds: 180 }),
          block('acc', 'accessory', 'straight_sets', [item('rdl', 'romanian-deadlift', sets(3, fixed(6), pct(70)))], { intentions: ['max_strength'] }),
        ], { day: 'mon' }),
        session('wed', 'Upper power', [
          block('throw', 'primary', 'straight_sets', [
            item('cp', 'medicine-ball-chest-pass', sets(4, fixed(5), lb(10))),
            item('slam', 'overhead-slam', sets(4, fixed(5), lb(15))),
          ]),
          block('pp', 'primary', 'straight_sets', [item('pp', 'push-press', sets(5, fixed(3), pct(60)), { progression: { model: 'linear_load', incrementPercent: 2.5 } })]),
          block('sb', 'secondary', 'straight_sets', [item('bp', 'barbell-bench-press-medium-grip', sets(6, fixed(3), pct(50)), { notes: 'Move the bar as fast as you can on the way up.' })]),
          block('pull', 'accessory', 'straight_sets', [item('pu', 'pullups', sets(3, range(5, 8), { type: 'bodyweight' }))], { intentions: ['max_strength'] }),
        ], { day: 'wed' }),
        session('fri', 'Speed + total body', [
          block('spr', 'primary', 'intervals', [item('run', 'run', [set({ type: 'distance', distance: 0.025 }, { type: 'none' }, { intensity: { type: 'percent_max_effort', min: 95, max: 100 } })])], { workSeconds: 6, restSeconds: 90, rounds: 6, intentions: ['speed'] }),
          block('sn', 'primary', 'every_x_minutes', [item('hs', 'hang-snatch', [set(fixed(2), rpe(6))])], { everySeconds: 90, rounds: 8 }),
          block('sw', 'secondary', 'straight_sets', [item('sw', 'one-arm-kettlebell-swings', sets(4, { type: 'each_side', value: 6 }, lb(35)), { side: 'each' })]),
          block('bj', 'finisher', 'straight_sets', [item('bj', 'broad-jump', sets(4, { type: 'max_distance' }))]),
        ], { day: 'fri' }),
      ],
    },
    {
      id: 'peak', name: 'Peaking', type: 'peaking', weeks: 1,
      sessions: [
        session('mon', 'Sharpen', [
          block('oly', 'primary', 'straight_sets', [item('pc', 'power-clean', sets(4, fixed(2), pct(70)))]),
          block('jump', 'secondary', 'straight_sets', [item('bx', 'box-jump-multiple-response', sets(3, fixed(3), { type: 'bodyweight' }))]),
        ], { day: 'mon' }),
        session('thu', 'Prime', [block('pp', 'primary', 'straight_sets', [item('pp', 'push-press', sets(3, fixed(2), pct(65)))])], { day: 'thu' }),
      ],
    },
    {
      id: 'test', name: 'Testing', type: 'testing', weeks: 1,
      sessions: [session('mon', 'Power tests', [
        block('t', 'test', 'max_effort_test', [item('pc', 'power-clean', [set(fixed(1), { type: 'as_heavy_as_possible' }, { kind: 'test' })])], { intentions: ['testing', 'power'] }),
        block('bj', 'test', 'straight_sets', [item('bj', 'broad-jump', sets(3, { type: 'max_distance' }, { type: 'none' }, { kind: 'test' }))], { intentions: ['testing', 'power'] }),
      ], { day: 'mon' })],
    },
  ],
});

/* I — muscular endurance: high reps, short rests, circuits that get denser, timed holds, a rep-out test. */
export const muscularEndurance = draft('scenario-muscular-endurance', {
  name: 'Muscular endurance 6-week',
  intentions: ['muscular_endurance', 'general_health'],
  targets: [{ mode: 'intention', value: 'muscular_endurance', weeklySets: { min: 20 } }],
  schedule: { mode: 'flexible_per_week', daysPerWeek: 3 },
  phases: [
    {
      id: 'end', name: 'Endurance build', type: 'build', weeks: 5,
      sessions: [
        session('a', 'Full-body circuit', [
          block('circ', 'primary', 'circuit', [
            item('sq', 'goblet-squat', [set(range(15, 20), lb(35))]),
            item('pu', 'pushups', [set(range(15, 25), { type: 'bodyweight' })]),
            item('row', 'seated-cable-rows', [set(range(15, 20), { type: 'rir', value: 3 })]),
            item('lun', 'bodyweight-walking-lunge', [set({ type: 'each_side', value: 12 })], { side: 'each' }),
            item('pl', 'plank', [set({ type: 'duration', seconds: 45 })]),
          ], { rounds: 3, restBetweenRoundsSeconds: 60, progression: { model: 'density_progression', restReductionSeconds: 10, minRestSeconds: 20 } }),
          block('fin', 'finisher', 'timed_holds', [item('ws', 'wall-sit', [set({ type: 'duration', seconds: 60 })], { progression: { model: 'duration_progression', secondsIncrement: 10, maxSeconds: 120 } })]),
        ]),
        session('b', 'High-rep strength', [
          block('lp', 'primary', 'straight_sets', [item('lp', 'leg-press', sets(3, range(15, 20), { type: 'rir', value: 2 }), { restSeconds: 45, progression: { model: 'double_progression', repRange: [15, 20], loadIncrement: 10 } })]),
          block('ss', 'secondary', 'superset', [
            item('db', 'dumbbell-bench-press', sets(3, range(15, 20), lb(30))),
            item('pd', 'wide-grip-lat-pulldown', sets(3, range(15, 20), rpe(7))),
          ], { restBetweenRoundsSeconds: 45 }),
          block('acc', 'accessory', 'giant_set', [
            item('sp', 'dumbbell-shoulder-press', sets(2, fixed(15), lb(20))),
            item('cr', 'standing-calf-raises', sets(2, fixed(20), { type: 'rir', value: 2 })),
            item('su', 'sit-up', sets(2, { type: 'to_failure' })),
          ]),
        ]),
        session('c', 'Bodyweight endurance', [
          block('amrap', 'primary', 'amrap', [
            item('sq', 'bodyweight-squat', [set(fixed(20))]),
            item('ir', 'inverted-row', [set(fixed(10))]),
            item('pu', 'pushups', [set(fixed(10))]),
          ], { durationSeconds: 900 }),
          block('carry', 'secondary', 'straight_sets', [item('fw', 'farmers-walk', sets(3, { type: 'distance', distance: 0.03 }, { type: 'percent_bodyweight', value: 50 }))]),
        ]),
      ],
    },
    {
      id: 'test', name: 'Testing', type: 'testing', weeks: 1,
      sessions: [session('t', 'Rep-out tests', [
        block('pu', 'test', 'straight_sets', [item('pu', 'pushups', [set({ type: 'amrap' }, { type: 'bodyweight' }, { kind: 'test' })])], { intentions: ['testing', 'muscular_endurance'] }),
        block('sq', 'test', 'straight_sets', [item('sq', 'bodyweight-squat', [set({ type: 'amrap' }, { type: 'bodyweight' }, { kind: 'test' })])], { intentions: ['testing', 'muscular_endurance'] }),
        block('pl', 'test', 'timed_holds', [item('pl', 'plank', [set({ type: 'duration', seconds: 120 }, { type: 'none' }, { kind: 'test' })])], { intentions: ['testing', 'muscular_endurance'] }),
      ])],
    },
  ],
});

export const SCENARIOS = { strengthLinear, hypertrophy, powerlifting, conditioning, endurance, generalHealth, singleSession, power, muscularEndurance };
