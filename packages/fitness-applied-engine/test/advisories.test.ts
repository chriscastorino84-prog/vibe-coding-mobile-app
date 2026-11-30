/*
  Advisories and frequency analytics (research.md R1, R3): evidence notes for
  the coach that never block a program, each naming its source and version.
*/
import { describe, expect, it } from 'vitest';
import { ADVISORY_VERSION, GUIDELINES, VOLUME_METHOD } from '../src/program/advisories.js';
import { compileProgram, hasErrors } from '../src/program/compile.js';
import { block, draft, fixed, fullClient, item, loadCatalog, pct, session, sets } from './helpers.js';
import { SCENARIOS } from './scenarios/programs.js';

const catalog = loadCatalog();
const at = '2026-11-30T00:00:00.000Z';
const compile = (d: Parameters<typeof compileProgram>[0]) => compileProgram(d, fullClient, { catalog, compiledAt: at });
const squat = (n: number, percent: number, extra: Record<string, unknown> = {}) => block('sq', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', sets(n, fixed(5), pct(percent)))], extra);
const bench = (n: number, percent: number) => block('bp', 'primary', 'straight_sets', [item('bp', 'barbell-bench-press-medium-grip', sets(n, fixed(5), pct(percent)))]);
const week = (sessions: unknown[], rest: Record<string, unknown> = {}) => draft('adv', { intentions: ['max_strength'], schedule: { mode: 'fixed_weekdays', daysPerWeek: sessions.length }, phases: [{ id: 'p', name: 'P', type: 'strength', weeks: 2, sessions }], ...rest });

describe('frequency analytics', () => {
  it('counts the days each muscle group is trained, and its biggest day', () => {
    const r = compile(week([session('mon', 'A', [squat(4, 80)], { day: 'mon' }), session('thu', 'B', [squat(6, 80), bench(3, 80)], { day: 'thu' })]));
    const a = r.analytics.weeks[0]!;
    expect(a.trainingDays).toBe(2);
    expect(a.muscleGroupDays.quadriceps).toBe(2);
    expect(a.muscleGroupDays.chest).toBe(1);
    expect(a.muscleGroupDirectSets.quadriceps).toBe(10);
    expect(a.muscleGroupPeakSessionSets.quadriceps).toBe(6);
    // Indirect work counts half, so the fractional total is never below the direct one.
    for (const [g, n] of Object.entries(a.muscleGroupDirectSets)) expect(a.muscleGroupSets[g as keyof typeof a.muscleGroupSets]).toBeGreaterThanOrEqual(n!);
  });

  it('two sessions on the same day count as one day', () => {
    const r = compile(week([session('am', 'AM', [squat(3, 80)], { day: 'mon' }), session('pm', 'PM', [squat(3, 80)], { day: 'mon' })]));
    expect(r.analytics.weeks[0]!.trainingDays).toBe(1);
    expect(r.analytics.weeks[0]!.muscleGroupDays.quadriceps).toBe(1);
  });

  it('records which counting method and guideline version produced the numbers', () => {
    const r = compile(SCENARIOS.hypertrophy);
    expect(r.analytics.methods).toEqual({ volume: VOLUME_METHOD, advisories: ADVISORY_VERSION });
  });
});

describe('advisories', () => {
  const codes = (r: ReturnType<typeof compile>) => r.advisories.map((a) => `${a.code}|${a.subject}`);

  it('notes strength work that is light, and exercises with a single set', () => {
    const r = compile(week([session('mon', 'A', [squat(1, 60)], { day: 'mon' }), session('thu', 'B', [squat(1, 60)], { day: 'thu' })]));
    expect(codes(r)).toContain('strength_load_light|program');
    expect(codes(r)).toContain('strength_sets_low|Barbell Full Squat');
    const light = r.advisories.find((a) => a.code === 'strength_load_light')!;
    expect(light.observed).toEqual({ min: 0.6, max: 0.6, unit: 'percent_1rm' });
    expect(light.message).toBe('Strength work averages 60% of 1RM in every training week.');
    expect(light.source.id).toBe('acsm-2026');
  });

  it('stays quiet when strength work is heavy enough', () => {
    const r = compile(week([session('mon', 'A', [squat(3, 80)], { day: 'mon' }), session('thu', 'B', [squat(3, 82.5)], { day: 'thu' })]));
    expect(r.advisories.filter((a) => a.code.startsWith('strength'))).toEqual([]);
  });

  it('notes power work outside 30–70% of 1RM, and not inside it', () => {
    const power = (percent: number) => week([session('mon', 'A', [block('pc', 'primary', 'straight_sets', [item('pc', 'power-clean', sets(5, fixed(3), pct(percent)))])], { day: 'mon' })], { intentions: ['power'] });
    expect(codes(compile(power(90)))).toContain('power_load_outside_range|program');
    expect(codes(compile(power(60)))).not.toContain('power_load_outside_range|program');
    expect(GUIDELINES.powerPercent).toEqual({ min: 0.3, max: 0.7 });
  });

  it('notes muscle groups under about 10 weekly sets when the goal is muscle growth', () => {
    const low = compile(week([session('mon', 'A', [bench(3, 70)], { day: 'mon' }), session('thu', 'B', [bench(3, 70)], { day: 'thu' })], { intentions: ['hypertrophy'] }));
    expect(codes(low)).toContain('hypertrophy_volume_low|chest');
    const enough = compile(week([session('mon', 'A', [bench(5, 70)], { day: 'mon' }), session('thu', 'B', [bench(5, 70)], { day: 'thu' })], { intentions: ['hypertrophy'] }));
    expect(codes(enough)).not.toContain('hypertrophy_volume_low|chest');
    // Not a growth program: no volume note.
    expect(codes(compile(week([session('mon', 'A', [bench(3, 80)], { day: 'mon' }), session('thu', 'B', [bench(3, 80)], { day: 'thu' })]))).some((c) => c.startsWith('hypertrophy'))).toBe(false);
  });

  it('notes major muscle groups trained fewer than two days a week', () => {
    const r = compile(week([session('mon', 'A', [squat(3, 80)], { day: 'mon' }), session('thu', 'B', [bench(3, 80)], { day: 'thu' })]));
    expect(codes(r)).toContain('frequency_low|quadriceps');
    expect(codes(r)).toContain('frequency_low|lats');
    expect(r.advisories.find((a) => a.subject === 'lats')!.message).toBe('Lats: not trained in every training week.');
    const twice = compile(week([session('mon', 'A', [squat(3, 80)], { day: 'mon' }), session('thu', 'B', [squat(3, 80)], { day: 'thu' })]));
    expect(codes(twice)).not.toContain('frequency_low|quadriceps');
  });

  it('the per-day ceiling is the coach\'s: silent until set', () => {
    const sessions = [session('mon', 'A', [squat(8, 80)], { day: 'mon' }), session('thu', 'B', [squat(3, 80)], { day: 'thu' })];
    expect(codes(compile(week(sessions))).some((c) => c.startsWith('session_volume'))).toBe(false);
    const r = compile(week(sessions, { settings: { advisories: { sessionSetsPerGroup: 6 } } }));
    const note = r.advisories.find((a) => a.code === 'session_volume_high' && a.subject === 'quadriceps')!;
    expect(note.observed.max).toBe(8);
    expect(note.source.id).toBe('coach-setting');
  });

  it('skips deload, taper and test weeks, and folds repeats into one note', () => {
    const d = draft('fold', {
      intentions: ['max_strength'], schedule: { mode: 'fixed_weekdays', daysPerWeek: 2 },
      phases: [
        { id: 'a', name: 'A', type: 'strength', weeks: 3, deload: { strategy: 'reduce_volume', volumePercent: 50 }, sessions: [session('mon', 'A', [squat(1, 60)], { day: 'mon' }), session('thu', 'B', [squat(1, 60)], { day: 'thu' })] },
        { id: 't', name: 'Test', type: 'testing', weeks: 1, sessions: [session('mon', 'T', [squat(1, 60)], { day: 'mon' }), session('thu', 'T2', [squat(1, 60)], { day: 'thu' })] },
      ],
    });
    const light = compile(d).advisories.filter((a) => a.code === 'strength_load_light');
    expect(light).toHaveLength(1);
    expect(light[0]!.weeks).toEqual([1, 2]);
  });

  it('never blocks a program, can be switched off, and is part of the content hash', () => {
    const on = compile(SCENARIOS.strengthLinear);
    expect(on.advisories.length).toBeGreaterThan(0);
    expect(hasErrors(on)).toBe(false);
    expect(on.warnings.some((w) => on.advisories.some((a) => a.code === w.code))).toBe(false);
    const off = compile({ ...SCENARIOS.strengthLinear, settings: { ...SCENARIOS.strengthLinear.settings, advisories: { enabled: false } } });
    expect(off.advisories).toEqual([]);
    expect(off.contentHash).not.toBe(on.contentHash);
  });

  it('leaves endurance-only and one-off programs alone', () => {
    expect(compile(SCENARIOS.endurance).advisories).toEqual([]);
    expect(compile(SCENARIOS.singleSession).advisories).toEqual([]);
  });

  it('the power and muscular-endurance programs sit inside the guidelines they target', () => {
    expect(compile(SCENARIOS.power).advisories.filter((a) => a.code === 'power_load_outside_range')).toEqual([]);
    const me = compile(SCENARIOS.muscularEndurance);
    expect(me.advisories).toEqual([]);
    expect(Math.min(...['quadriceps', 'chest', 'upper_back', 'core'].map((g) => me.analytics.weeks[0]!.muscleGroupDays[g as 'core'] ?? 0))).toBeGreaterThanOrEqual(2);
  });
});
