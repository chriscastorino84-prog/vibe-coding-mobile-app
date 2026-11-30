/*
  Scenario coverage (FR-E8): every value in every programming vocabulary must
  be exercised by at least one scenario program that compiles without errors,
  for both a fully profiled client and a minimal one. Adding a vocabulary
  value without a scenario that uses it fails this test — by design.
*/
import { describe, expect, it } from 'vitest';
import * as V from '../../src/ontology/vocabularies.js';
import { compileProgram, hasErrors, type ResolvedProgram } from '../../src/program/compile.js';
import { ProgramDraftSchema, type ProgramDraft } from '../../src/program/schema.js';
import { fullClient, loadCatalog, minimalClient } from '../helpers.js';
import { SCENARIOS } from './programs.js';

const catalog = loadCatalog();
const drafts: ProgramDraft[] = Object.values(SCENARIOS).map((d) => ProgramDraftSchema.parse(d));
const compiled: Record<string, { full: ResolvedProgram; minimal: ResolvedProgram }> = {};
for (const [name, d] of Object.entries(SCENARIOS)) {
  compiled[name] = {
    full: compileProgram(d, fullClient, { catalog, compiledAt: '2026-11-30T00:00:00.000Z' }),
    minimal: compileProgram(d, minimalClient, { catalog, compiledAt: '2026-11-30T00:00:00.000Z' }),
  };
}

type Seen = Record<string, Set<string>>;
const seen: Seen = {};
const see = (vocab: string, value: string | undefined) => { if (value !== undefined) (seen[vocab] ??= new Set()).add(value); };

for (const d of drafts) {
  see('schedulingMode', d.schedule.mode);
  d.intentions.forEach((i) => see('intention', i));
  d.targets.forEach((t) => see('targetingMode', t.mode));
  if (d.deload) see('deloadStrategy', d.deload.strategy);
  see('oneRmFormula', d.settings.oneRmFormula);
  for (const p of d.phases) {
    see('phaseType', p.type);
    if (p.deload) see('deloadStrategy', p.deload.strategy);
    for (const s of [...p.sessions, ...p.weekOverrides.flatMap((o) => o.sessions)]) {
      s.intentions.forEach((i) => see('intention', i));
      for (const b of s.blocks) {
        see('blockFormat', b.format);
        see('blockRole', b.role);
        b.intentions.forEach((i) => see('intention', i));
        if (b.score) see('scoreType', b.score);
        if (b.progression) see('progressionModel', b.progression.model);
        for (const it of b.items) {
          if (it.progression) see('progressionModel', it.progression.model);
          for (const st of it.sets) {
            see('repType', st.reps.type);
            see('loadPrescription', st.load.type);
            if (st.intensity) see('intensityTarget', st.intensity.type);
          }
        }
      }
    }
  }
}
for (const { full } of Object.values(compiled)) {
  for (const w of full.weeks) for (const s of w.sessions) for (const b of s.blocks) {
    see('scoreType', b.score);
    see('timerMode', b.timer.mode);
    for (const it of b.items) for (const st of it.sets) see('loadPrescription', st.load.type);
  }
}

const REQUIRED: Array<keyof typeof V.VOCABULARIES> = [
  'blockFormat', 'repType', 'loadPrescription', 'intensityTarget', 'progressionModel', 'deloadStrategy', 'phaseType',
  'blockRole', 'schedulingMode', 'targetingMode', 'scoreType', 'timerMode', 'intention',
];

describe('scenario coverage', () => {
  for (const vocab of REQUIRED) {
    it(`every ${vocab} value is used by a scenario`, () => {
      const missing = V.VOCABULARIES[vocab].filter((v) => !seen[vocab]?.has(v));
      expect(missing).toEqual([]);
    });
  }

  for (const [name, r] of Object.entries(compiled)) {
    it(`${name} compiles without errors for a fully profiled client`, () => {
      expect(r.full.warnings.filter((w) => w.severity === 'error')).toEqual([]);
      expect(hasErrors(r.full)).toBe(false);
      expect(r.full.weeks.length).toBeGreaterThan(0);
    });
    it(`${name} compiles without errors for a minimal client`, () => {
      expect(r.minimal.warnings.filter((w) => w.severity === 'error')).toEqual([]);
    });
  }

  it('every resolved set has something to show the client', () => {
    for (const { full } of Object.values(compiled)) {
      for (const w of full.weeks) for (const s of w.sessions) for (const b of s.blocks) for (const it of b.items) for (const st of it.sets) {
        expect(st.reps.display.length, `${b.id}/${it.id} reps`).toBeGreaterThan(0);
        if (st.load.type !== 'none') expect(st.load.display.length, `${b.id}/${it.id} load`).toBeGreaterThan(0);
      }
    }
  });
});
