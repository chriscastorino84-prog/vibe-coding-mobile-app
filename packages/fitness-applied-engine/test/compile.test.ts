import { describe, expect, it } from 'vitest';
import { compileProgram } from '../src/program/compile.js';
import { ProgramDraftSchema } from '../src/program/schema.js';
import { blockFromWodText } from '../src/program/wodImport.js';
import { fromKg } from '../src/tools/units.js';
import { block, draft, fixed, fullClient, item, loadCatalog, minimalClient, pct, readJson, rpe, session, set, sets } from './helpers.js';
import { SCENARIOS } from './scenarios/programs.js';

const catalog = loadCatalog();
const at = '2026-11-30T00:00:00.000Z';
const one = (blocks: unknown[], extra: Record<string, unknown> = {}) => draft('t', { phases: [{ id: 'p', name: 'P', type: 'general', weeks: 4, sessions: [session('s', 'S', blocks, { day: 1 })] }], ...extra });
const firstItem = (r: ReturnType<typeof compileProgram>, week = 1) => r.weeks[week - 1]!.sessions[0]!.blocks[0]!.items[0]!;

describe('compiler', () => {
  it('is deterministic: same input, same content hash', () => {
    const a = compileProgram(SCENARIOS.powerlifting, fullClient, { catalog, compiledAt: at });
    const b = compileProgram(SCENARIOS.powerlifting, fullClient, { catalog, compiledAt: at });
    expect(a.contentHash).toBe(b.contentHash);
    expect(a.contentHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('resolves %1RM into a rounded load in the client\'s units', () => {
    const r = compileProgram(one([block('b', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', sets(3, fixed(5), pct(75)))])]), fullClient, { catalog, compiledAt: at });
    const s = firstItem(r).sets[0]!;
    expect(s.load.display).toBe('265 lb'); // 75% of 160 kg = 120 kg = 264.6 lb → 265
    expect(fromKg(s.load.kg!, 'lb')).toBeCloseTo(265, 5);
    expect(s.load.basis).toMatch(/75% of 1RM/);
  });

  it('falls back to RPE (with a warning) when the client has no max', () => {
    const r = compileProgram(one([block('b', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', sets(3, fixed(5), pct(80)))])]), { ...minimalClient, equipment: [] }, { catalog, compiledAt: at });
    const s = firstItem(r).sets[0]!;
    expect(s.load.fallback).toBe(true);
    expect(s.load.display).toMatch(/^RPE \d/);
    expect(r.warnings.some((w) => w.code === 'missing_max')).toBe(true);
  });

  it('suggests ranked substitutes when equipment is missing, and swaps them in on auto', () => {
    const d = one([block('b', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', sets(3, fixed(8), rpe(7)))])]);
    const suggest = compileProgram(d, minimalClient, { catalog, compiledAt: at });
    expect(suggest.substitutions[0]!.options.length).toBeGreaterThan(0);
    expect(firstItem(suggest).exerciseId).toBe('barbell-full-squat');
    const auto = compileProgram({ ...d, settings: { substitution: 'auto' } } as never, minimalClient, { catalog, compiledAt: at });
    const it0 = firstItem(auto);
    expect(it0.substitutedFrom?.exerciseId).toBe('barbell-full-squat');
    expect(it0.patterns).toContain('squat');
    const swapped = catalog.exercises.find((x) => x.id === it0.exerciseId)!;
    expect(swapped.equipment.every((e) => [...minimalClient.equipment!, 'none'].includes(e))).toBe(true);
  });

  it('tries coach-approved substitutes first', () => {
    const d = one([block('b', 'primary', 'straight_sets', [item('sq', 'barbell-full-squat', sets(3, fixed(8)), { substitutes: ['goblet-squat'] })])], { settings: { substitution: 'auto' } });
    const r = compileProgram(d, minimalClient, { catalog, compiledAt: at });
    expect(firstItem(r).exerciseId).toBe('goblet-squat');
  });

  it('applies the deload: fewer sets, previous week\'s load', () => {
    const r = compileProgram(SCENARIOS.strengthLinear, fullClient, { catalog, compiledAt: at });
    const wk3 = r.weeks[2]!.sessions[0]!.blocks[0]!.items[0]!;
    const wk4 = r.weeks[3]!.sessions[0]!.blocks[0]!.items[0]!;
    expect(r.weeks[3]!.deload).toBe(true);
    expect(wk4.sets.length).toBe(3);
    expect(wk4.sets[0]!.load.kg).toBeCloseTo(wk3.sets[0]!.load.kg!, 5);
  });

  it('a full-rest deload week has no sessions', () => {
    const r = compileProgram(SCENARIOS.powerlifting, fullClient, { catalog, compiledAt: at });
    expect(r.weeks.at(-1)!.sessions).toEqual([]);
  });

  it('daily undulation rotates across the week\'s sessions', () => {
    const r = compileProgram(SCENARIOS.powerlifting, fullClient, { catalog, compiledAt: at });
    const mon = r.weeks[0]!.sessions[0]!.blocks[1]!.items[0]!;
    const thu = r.weeks[0]!.sessions[1]!.blocks[1]!.items[0]!;
    expect(mon.sets[0]!.reps.value).toBe(8);
    expect(thu.sets[0]!.reps.value).toBe(3);
  });

  it('double progression climbs reps then load, flagged adaptive', () => {
    const r = compileProgram(SCENARIOS.hypertrophy, fullClient, { catalog, compiledAt: at });
    const reps = r.weeks.slice(0, 6).map((w) => w.sessions[0]!.blocks[0]!.items[0]!.sets[0]!.reps.value);
    expect(reps).toEqual([8, 9, 10, 11, 12, 8]);
    expect(r.weeks[0]!.sessions[0]!.blocks[0]!.items[0]!.adaptive).toBe(true);
  });

  it('RPE top set + back-offs: back-offs follow the top set', () => {
    const r = compileProgram(SCENARIOS.powerlifting, fullClient, { catalog, compiledAt: at });
    const dl = r.weeks[0]!.sessions[2]!.blocks[0]!.items[0]!;
    expect(dl.sets[0]!.kind).toBe('top');
    expect(dl.sets[1]!.load.kg).toBeLessThan(dl.sets[0]!.load.kg!);
    const noMax = compileProgram(SCENARIOS.powerlifting, { ...fullClient, maxes: {} }, { catalog, compiledAt: at });
    expect(noMax.weeks[0]!.sessions[2]!.blocks[0]!.items[0]!.sets[1]!.load.dependsOnLog).toBe(true);
  });

  it('Rx loads pick the client\'s division, or show both', () => {
    const d = one([block('b', 'conditioning', 'for_time', [item('th', 'thruster', [set({ type: 'per_round_scheme', scheme: [21, 15, 9] }, { type: 'rx_by_sex', men: 95, women: 65 })])], { roundScheme: [21, 15, 9] })]);
    expect(firstItem(compileProgram(d, { ...fullClient, sex: 'female' }, { catalog, compiledAt: at })).sets[0]!.load.display).toBe('65 lb');
    expect(firstItem(compileProgram(d, { ...fullClient, sex: 'unspecified' }, { catalog, compiledAt: at })).sets[0]!.load.display).toBe('95/65 lb');
  });

  it('heart-rate zones use the client\'s profile (Karvonen with resting HR)', () => {
    const r = compileProgram(SCENARIOS.endurance, fullClient, { catalog, compiledAt: at });
    const run = firstItem(r);
    expect(run.sets[0]!.intensity!.bpm).toEqual({ low: 134, high: 146 }); // Tanaka 35y = 184; reserve 126
  });

  it('dates sessions on fixed weekdays from the start date', () => {
    const r = compileProgram(SCENARIOS.strengthLinear, fullClient, { catalog, compiledAt: at });
    expect(r.weeks[0]!.sessions.map((s) => s.date)).toEqual(['2026-12-07', '2026-12-09', '2026-12-11']);
    expect(r.weeks[1]!.sessions[0]!.date).toBe('2026-12-14');
  });

  it('checks weekly targets by pattern, muscle group and intention', () => {
    const r = compileProgram(SCENARIOS.strengthLinear, fullClient, { catalog, compiledAt: at });
    expect(r.warnings.some((w) => w.code === 'target_below_min' && w.message.startsWith('squat'))).toBe(true);
  });

  it('attaches a workload vector for "find programs like this"', () => {
    const a = compileProgram(SCENARIOS.strengthLinear, fullClient, { catalog, compiledAt: at }).analytics.workload;
    const b = compileProgram(SCENARIOS.endurance, fullClient, { catalog, compiledAt: at }).analytics.workload;
    expect(a.manifestHash).toBe(b.manifestHash);
    expect(a.vector.length).toBe(b.vector.length);
    expect(a.vector).not.toEqual(b.vector);
  });

  it('reports structural errors instead of guessing', () => {
    const bad = draft('bad', { schedule: { mode: 'fixed_weekdays' }, phases: [{ id: 'p', name: 'P', type: 'general', weeks: 1, sessions: [session('s', 'S', [block('b', 'primary', 'straight_sets', [item('x', 'not-an-exercise', [set(fixed(5))])])])] }] });
    const r = compileProgram(bad, fullClient, { catalog, compiledAt: at });
    expect(r.warnings.filter((w) => w.severity === 'error').map((w) => w.code).sort()).toEqual(['session_day_missing', 'unknown_exercise']);
  });

  it('rejects invalid drafts at the schema', () => {
    expect(() => ProgramDraftSchema.parse(one([block('b', 'conditioning', 'amrap', [item('a', 'burpee', [set(fixed(10))])])]))).toThrow(/amrap needs durationSeconds/);
    expect(() => ProgramDraftSchema.parse(one([block('b', 'primary', 'superset', [item('a', 'pushups', [set(fixed(10))])])]))).toThrow(/superset needs exactly two/);
    expect(() => ProgramDraftSchema.parse(one([block('b', 'primary', 'straight_sets', [item('a', 'pushups', [set(fixed(10), { type: 'rpe', value: 12 })])])]))).toThrow(/RPE must be 1–10/);
    expect(() => ProgramDraftSchema.parse(one([], { targets: [{ mode: 'muscle_group', value: 'wings' }] }))).toThrow();
  });
});

describe('whiteboard import', () => {
  const lexicon = readJson('scripts/wod-compiler/movements.json');
  const glossary = readJson('scripts/wod-compiler/glossary.json');
  const lexiconMap = readJson('content/engine/catalog-report.json').lexiconMap;
  const opts = (id: string) => ({ id, lexicon, glossary, lexiconMap, units: { load: 'lb' as const, distance: 'mi' as const } });

  it('turns a pasted couplet into a structured for-time block that compiles', () => {
    const { block: b, unrecognised } = blockFromWodText('21-15-9 reps for time of:\nThrusters (95/65 lb)\nPull-ups', opts('fran'));
    expect(unrecognised).toEqual([]);
    expect(b.format).toBe('for_time');
    expect(b.roundScheme).toEqual([21, 15, 9]);
    expect(b.items.map((i) => i.exerciseId)).toEqual(['thruster', 'pullups']);
    const r = compileProgram(draft('w', { phases: [{ id: 'p', name: 'P', type: 'general', weeks: 1, sessions: [session('s', 'S', [b])] }] }), { ...fullClient, sex: 'male' }, { catalog, compiledAt: at });
    expect(r.warnings.filter((w) => w.severity === 'error')).toEqual([]);
    expect(firstItem(r).sets[0]!.load.display).toBe('95 lb');
    expect(r.weeks[0]!.sessions[0]!.blocks[0]!.timer.mode).toBe('stopwatch');
  });

  it('reads AMRAP and EMOM whiteboard formats', () => {
    expect(blockFromWodText('AMRAP 20: 5 pull-ups, 10 push-ups, 15 air squats', opts('cindy')).block).toMatchObject({ format: 'amrap', durationSeconds: 1200 });
    const emom = blockFromWodText('EMOM 10: 3 power cleans 135/95 lb', opts('e')).block;
    expect(emom.format).toBe('emom');
    expect(emom.items[0]!.exerciseId).toBe('power-clean');
  });
});
