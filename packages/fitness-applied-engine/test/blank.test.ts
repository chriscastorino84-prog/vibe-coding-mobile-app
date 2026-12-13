/*
  Blank programs. A coach fixes the settings first (length, cycles, days, and
  each workout's style and structure) and picks the exercises second. Between
  the two, the program is blank: everything is known except the exercise on
  each line. These tests hold that a blank program compiles, is flagged as
  unfinished, and exports to a workbook that says plainly what is blank.
*/
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { buildProgramWorkbook } from '../src/export/excel.js';
import { NA } from '../src/export/labels.js';
import { OPEN_CELL, PROGRAM_COLUMNS, programRows } from '../src/export/rows.js';
import { ExerciseSchema } from '../src/ontology/exercise.js';
import { compileProgram } from '../src/program/compile.js';
import { OPEN_SLOT_EXERCISE, OPEN_SLOT_ID } from '../src/program/openSlot.js';
import type { ProgramDraftInput } from '../src/program/schema.js';
import { fullClient, loadCatalog } from './helpers.js';
import { SCENARIOS } from './scenarios/programs.js';

const catalog = loadCatalog();
const at = '2026-11-30T00:00:00.000Z';
const text = (c: ExcelJS.Cell) => String(c.value ?? '');

/** The same program with the exercise taken off every line (or every line `keep` says no to). */
function blanked(d: ProgramDraftInput, keep: (n: number) => boolean = () => false): ProgramDraftInput {
  let n = 0;
  const copy = JSON.parse(JSON.stringify(d)) as ProgramDraftInput;
  for (const p of copy.phases) for (const s of p.sessions) for (const b of s.blocks) for (const it of b.items ?? []) { if (!keep(n)) it.exerciseId = OPEN_SLOT_ID; n += 1; }
  return copy;
}
const compile = (d: ProgramDraftInput) => compileProgram(d, fullClient, { catalog, compiledAt: at });
const full = compile(SCENARIOS.strengthLinear);
const blank = compile(blanked(SCENARIOS.strengthLinear));
const partly = compile(blanked(SCENARIOS.strengthLinear, (n) => n % 2 === 0));

describe('open slots', () => {
  it('the stand-in exercise is a valid record that trains nothing and is not in the exercise list', () => {
    expect(() => ExerciseSchema.parse(OPEN_SLOT_EXERCISE)).not.toThrow();
    expect(OPEN_SLOT_EXERCISE.muscleGroups).toEqual({ primary: [], secondary: [] });
    expect(catalog.exercises.some((x) => x.id === OPEN_SLOT_ID)).toBe(false);
  });

  it('a blank program keeps every week, workout, set and rest of the finished one', () => {
    expect(blank.weeks.length).toBe(full.weeks.length);
    const shape = (p: typeof full) => p.weeks.map((w) => w.sessions.map((s) => s.blocks.map((b) => b.items.map((i) => i.sets.map((x) => [x.reps.display, x.restSeconds])))));
    expect(shape(blank)).toEqual(shape(full));
    expect(blank.analytics.weeks.map((w) => w.totalSets)).toEqual(full.analytics.weeks.map((w) => w.totalSets));
  });

  it('is flagged as unfinished, and nothing else is said about lines with no exercise', () => {
    const open = blank.warnings.filter((w) => w.code === 'open_slot');
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((w) => w.severity === 'error')).toBe(true);
    expect(blank.warnings.some((w) => w.code === 'missing_max' || w.code === 'unknown_exercise')).toBe(false);
    expect(full.warnings.some((w) => w.code === 'open_slot')).toBe(false);
    expect(blank.substitutions).toEqual([]);
    for (const w of blank.analytics.weeks) expect(Object.values(w.muscleGroupSets).every((v) => v === 0)).toBe(true);
  });

  for (const [name, d] of Object.entries(SCENARIOS)) {
    it(`${name}: blank rows leave only the Exercise cell empty`, () => {
      const rows = programRows(compile(blanked(d)));
      const open = rows.filter((r) => r.exercise === OPEN_CELL);
      expect(open.length).toBeGreaterThan(0);
      for (const row of rows) for (const c of PROGRAM_COLUMNS) {
        const v = row[c.key];
        const where = `week ${row.week}, ${row.workout}, ${c.header}`;
        if (c.key === 'exercise') continue;
        expect(v === '' || v === undefined || v === null, `empty: ${where}`).toBe(false);
        if (typeof v === 'string') { expect(v, where).not.toMatch(/undefined|NaN|\[object/); expect(v, where).not.toMatch(/[a-z]_[a-z]/); expect(v, where).not.toMatch(/\b(RPE|RIR|1RM|bpm)\b/); expect(v, where).not.toMatch(/not chosen yet/i); }
      }
    });
  }

  it('shows what the coach wrote for the weight, not a fallback', () => {
    const rows = programRows(blank);
    const first = rows.find((r) => r.week === 1 && r.day === 'Mon')!;
    expect(first).toMatchObject({ exercise: OPEN_CELL, sets: '5', reps: '5', weight: '75% of max', percentOfMax: 0.75, howHard: NA, rest: '2:30', weekly: 'Add 2.5% every week' });
    expect(first.weightBasis).toMatch(/once the exercise is chosen/);
    expect(rows.find((r) => r.week === 2 && r.day === 'Mon')!.weight).toBe('77.5% of max');
    expect(rows.find((r) => r.week === 1 && r.day === 'Mon' && r.block === 3)!.weight).toBe('95 lb');
  });
});

describe('blank workbook', () => {
  const wb = buildProgramWorkbook(blank, { catalog });
  const names = wb.worksheets.map((w) => w.name);

  it('swaps the sheets that need exercises for a "Still to choose" list', () => {
    expect(names).toEqual(['Read me', 'Overview', 'All weeks', ...blank.weeks.map((w) => `Week ${w.index}`), 'Still to choose']);
    expect(buildProgramWorkbook(partly, { catalog }).worksheets.map((w) => w.name)).toEqual(['Read me', 'Overview', 'All weeks', ...partly.weeks.map((w) => `Week ${w.index}`), 'Exercises', 'Still to choose']);
    expect(buildProgramWorkbook(full, { catalog }).worksheets.map((w) => w.name)).not.toContain('Still to choose');
  });

  it('says on the first sheet that it is blank, what is blank and how to finish it', () => {
    const guide = wb.getWorksheet('Read me')!;
    const colA = new Set<string>(); const all: string[] = [];
    guide.eachRow((row) => { colA.add(text(row.getCell(1))); all.push(text(row.getCell(1)), text(row.getCell(2))); });
    expect(text(guide.getCell(1, 1))).toBe('Linear strength 9-week: blank program');
    for (const k of ['This is a blank program', 'What is filled in', 'What is still blank', 'How to finish it', 'Blue cells', 'Still to choose']) expect(colA.has(k), k).toBe(true);
    expect(colA.has('Coach notes') || colA.has('Muscles by week') || colA.has('Exercises')).toBe(false);
    const rows = programRows(blank);
    expect(all.some((v) => v.includes(`The exercise on ${rows.length} lines.`))).toBe(true);
  });

  it('every blank Exercise cell is empty, blue and carries a note; nothing else is empty', () => {
    const ws = wb.getWorksheet('All weeks')!;
    const exerciseCol = PROGRAM_COLUMNS.findIndex((c) => c.key === 'exercise') + 1;
    let blue = 0;
    for (let r = 5; r <= 4 + programRows(blank).length; r += 1) for (let c = 1; c <= PROGRAM_COLUMNS.length; c += 1) {
      const cell = ws.getCell(r, c);
      if (c === exerciseCol) { expect(text(cell)).toBe(''); expect((cell.fill as ExcelJS.FillPattern).fgColor?.argb).toBe('FFBFDBFE'); expect(String(cell.note)).toMatch(/not been chosen yet/); blue += 1; }
      else expect(text(cell).length, `row ${r}, column ${c}`).toBeGreaterThan(0);
    }
    expect(blue).toBe(programRows(blank).length);
  });

  it('"Still to choose" lists each workout once, with totals that are formulas', () => {
    const ws = wb.getWorksheet('Still to choose')!;
    const list: Array<[string, string, number, number, string]> = [];
    let total = 0;
    ws.eachRow((row, n) => { if (n < 5) return; if (text(row.getCell(1)) === 'All workouts') total = n; else list.push([text(row.getCell(2)), text(row.getCell(3)), Number(row.getCell(5).value), Number(row.getCell(6).value), text(row.getCell(7))]); });
    expect(list[0]).toEqual(['Mon', 'Squat + bench', 3, 3, 'Weeks 1–4']);
    expect(new Set(list.map((x) => `${x[1]}|${x[4]}`)).size).toBe(list.length);
    const open = ws.getCell(total, 6).value as { formula: string; result: number };
    expect(open.formula).toBe(`SUM(F5:F${total - 1})`);
    expect(open.result).toBe(list.reduce((s, x) => s + x[3], 0));
    const half = buildProgramWorkbook(partly, { catalog }).getWorksheet('Still to choose')!;
    expect(Number(half.getCell(5, 6).value)).toBeLessThan(Number(half.getCell(5, 5).value));
  });

  it('survives being written and read back as a real .xlsx file', async () => {
    const back = new ExcelJS.Workbook();
    await back.xlsx.load((await wb.xlsx.writeBuffer()) as ArrayBuffer);
    expect(back.worksheets.map((w) => w.name)).toEqual(names);
  });
});
