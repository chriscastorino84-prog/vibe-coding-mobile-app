/*
  Movement coverage gate (research.md R2): the build fails if any movement the
  reference list requires can't be programmed from the committed catalog —
  a joint action, pattern, quality or muscle with too few exercises at the
  required equipment tiers, or an exercise with no easier/harder version that
  isn't on the explicit standalone list.
*/
import { describe, expect, it } from 'vitest';
import { AUTHORED_EXERCISES } from '../src/ontology/authored.js';
import { auditCoverage, coverageSummary, JOINT_ACTION_REFERENCE, NOT_APPLICABLE } from '../src/ontology/coverage.js';
import { ExerciseSchema } from '../src/ontology/exercise.js';
import { MANUAL_LINKS, STANDALONE } from '../src/ontology/progressions.js';
import { JOINT_ACTIONS, MUSCLES } from '../src/ontology/vocabularies.js';
import { loadCatalog } from './helpers.js';

const catalog = loadCatalog();
const byId = new Map(catalog.exercises.map((x) => [x.id, x]));
const rows = auditCoverage(catalog.exercises);

describe('movement coverage gate', () => {
  it('has no open gaps', () => {
    const open = rows.filter((r) => r.state === 'gap' || r.state === 'not_representable').map((r) => `${r.section} | ${r.requirement} (${r.state}: ${r.count}/${r.min})`);
    expect(open).toEqual([]);
  });

  it('every reference joint action maps to a vocabulary value, and every vocabulary value is in the reference', () => {
    const mapped = new Set(JOINT_ACTION_REFERENCE.map((r) => r.vocab));
    expect(JOINT_ACTION_REFERENCE.filter((r) => r.vocab === null).map((r) => `${r.joint} ${r.action}`)).toEqual([]);
    expect(JOINT_ACTIONS.filter((a) => !mapped.has(a))).toEqual([]);
  });

  it('every muscle in the vocabulary is trained by at least three exercises', () => {
    const thin = MUSCLES.filter((m) => catalog.exercises.filter((x) => x.primaryMuscles.includes(m) || x.secondaryMuscles.includes(m)).length < 3);
    expect(thin).toEqual([]);
  });

  it('exemptions are few and each one is written down', () => {
    const exempt = rows.filter((r) => r.state === 'not_applicable');
    expect(exempt.length).toBe(Object.keys(NOT_APPLICABLE).length);
    expect(exempt.length).toBeLessThanOrEqual(1);
    for (const r of exempt) expect(r.note?.length ?? 0).toBeGreaterThan(10);
  });

  it('the summary adds up', () => {
    const s = coverageSummary(rows);
    expect(s.covered + s.not_applicable).toBe(s.total);
    expect(s.gap + s.not_representable).toBe(0);
  });
});

describe('authored exercises', () => {
  it('validate, are marked as owned, and are all in the catalog awaiting review', () => {
    expect(AUTHORED_EXERCISES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(AUTHORED_EXERCISES.map((x) => x.id)).size).toBe(AUTHORED_EXERCISES.length);
    for (const x of AUTHORED_EXERCISES) {
      expect(() => ExerciseSchema.parse(x), x.id).not.toThrow();
      expect(x.provenance.license).toMatch(/Fitness Applied/);
      expect(x.instructions.length, x.id).toBeGreaterThan(0);
      const built = byId.get(x.id);
      expect(built, x.id).toBeDefined();
      expect(built!.classification.method).toBe('authored');
      expect(built!.classification.review.length, x.id).toBeGreaterThan(0);
    }
  });
});

describe('easier and harder versions', () => {
  const linkable = catalog.exercises.filter((x) => x.modality !== 'stretching' && x.modality !== 'mobility');

  it('every exercise has one, or is on the standalone list with a reason', () => {
    const missing = linkable.filter((x) => x.regressions.length + x.progressions.length === 0 && !STANDALONE[x.id]).map((x) => x.id);
    expect(missing).toEqual([]);
    for (const [id, why] of Object.entries(STANDALONE)) { expect(byId.has(id), id).toBe(true); expect(why.length).toBeGreaterThan(10); }
  });

  it('links point at real exercises, never at themselves, and go both ways', () => {
    for (const x of catalog.exercises) {
      for (const id of x.progressions) { expect(id).not.toBe(x.id); expect(byId.get(id)?.regressions, `${x.id} → ${id}`).toContain(x.id); }
      for (const id of x.regressions) { expect(id).not.toBe(x.id); expect(byId.get(id)?.progressions, `${x.id} ← ${id}`).toContain(x.id); }
      expect(x.progressions.filter((id) => x.regressions.includes(id)), x.id).toEqual([]);
    }
  });

  it('hand-written links name real exercises', () => {
    for (const [id, m] of Object.entries(MANUAL_LINKS)) for (const t of [id, ...(m.easier ?? []), ...(m.harder ?? [])]) expect(byId.has(t), t).toBe(true);
  });

  it('linked exercises are marked as a first pass, not as reviewed', () => {
    const linked = linkable.filter((x) => x.regressions.length + x.progressions.length > 0);
    expect(linked.every((x) => x.progressionSource === 'derived')).toBe(true);
  });

  it('keeps the links sensible for the reference lifts', () => {
    const names = (ids: string[]) => ids.map((i) => byId.get(i)!.name);
    expect(names(byId.get('side-bridge')!.progressions)).toContain('Copenhagen Plank');
    expect(names(byId.get('handstand-hold')!.regressions)).toContain('Wall walk');
    expect(byId.get('pushups')!.regressions.length + byId.get('pushups')!.progressions.length).toBeGreaterThan(0);
  });
});
