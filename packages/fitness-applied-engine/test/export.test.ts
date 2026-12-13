/*
  Excel export. The file is an export of the program file (never read back),
  and the bar is that a coach can open it cold and know what every row,
  column and cell is. These tests hold that bar for every scenario program,
  which between them use every block format, rep type and load type.
*/
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { buildProgramWorkbook } from '../src/export/excel.js';
import { BLOCK_FORMAT_LABELS, NA } from '../src/export/labels.js';
import { PROGRAM_COLUMNS, programRows } from '../src/export/rows.js';
import { BLOCK_FORMATS } from '../src/ontology/vocabularies.js';
import { compileProgram } from '../src/program/compile.js';
import { fullClient, loadCatalog, minimalClient } from './helpers.js';
import { SCENARIOS } from './scenarios/programs.js';

const catalog = loadCatalog();
const at = '2026-11-30T00:00:00.000Z';
const compiled = Object.entries(SCENARIOS).flatMap(([name, d]) => [
  { name: `${name} (full client)`, program: compileProgram(d, fullClient, { catalog, compiledAt: at }) },
  { name: `${name} (minimal client)`, program: compileProgram(d, minimalClient, { catalog, compiledAt: at }) },
]);
const strength = compiled.find((c) => c.name === 'strengthLinear (full client)')!.program;
const text = (c: ExcelJS.Cell) => String(c.value ?? '');

describe('program rows', () => {
  it('every column explains itself', () => {
    expect(new Set(PROGRAM_COLUMNS.map((c) => c.header)).size).toBe(PROGRAM_COLUMNS.length);
    for (const c of PROGRAM_COLUMNS) {
      expect(c.meaning.length, c.header).toBeGreaterThan(20);
      expect(c.example.length, c.header).toBeGreaterThan(0);
    }
    expect(PROGRAM_COLUMNS.map((c) => c.key).sort()).toEqual(Object.keys(programRows(strength)[0]!).sort());
  });

  for (const { name, program } of compiled) {
    it(`${name}: no empty cells, no codes, no jargon`, () => {
      const rows = programRows(program);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) for (const c of PROGRAM_COLUMNS) {
        const v = row[c.key];
        const where = `week ${row.week}, ${row.workout}, ${row.exercise}, ${c.header}`;
        expect(v === '' || v === undefined || v === null, `empty: ${where}`).toBe(false);
        if (typeof v === 'string') {
          expect(v, where).not.toMatch(/undefined|NaN|\[object/);
          expect(v, where).not.toMatch(/[a-z]_[a-z]/); // a raw vocabulary code
          expect(v, where).not.toMatch(/\b(RPE|RIR|1RM|bpm)\b/);
        } else expect(Number.isFinite(v), where).toBe(true);
      }
    });
  }

  it('folds identical sets into one line and keeps different sets apart', () => {
    const rows = programRows(strength);
    const squat = rows.find((r) => r.week === 1 && r.day === 'Mon' && r.exercise === 'Barbell Full Squat')!;
    expect(squat).toMatchObject({ sets: '5', reps: '5', weight: '265 lb', weightBasis: '75% of max 352.7 lb', percentOfMax: 0.75, rest: '2:30', weekly: 'Add 2.5% every week', blockPurpose: 'Main lift', blockStyle: 'Sets with rest', cycle: '1. Accumulation', cycleType: 'Build up (more work)' });
    const singles = rows.filter((r) => r.week === 8 && r.exercise === 'Barbell Full Squat');
    expect(singles.map((r) => [r.sets, r.reps, r.percentOfMax])).toEqual([['1', '1', 0.925], ['1', '1', 0.95]]);
  });

  it('marks lighter weeks and says what a timed block needs', () => {
    const rows = programRows(strength);
    expect(new Set(rows.filter((r) => r.week === 4).map((r) => r.weekType))).toEqual(new Set(['Lighter week']));
    const clean = rows.find((r) => r.week === 1 && r.exercise === 'Power Clean')!;
    expect(clean).toMatchObject({ blockStyle: 'Every minute (EMOM)', sets: '10 rounds', clock: 'Every 1 min, 10 times', rest: NA });
  });

  it('uses effort words when there is no max, and says why', () => {
    const noMax = programRows(compiled.find((c) => c.name === 'strengthLinear (minimal client)')!.program);
    const row = noMax.find((r) => r.week === 1 && r.weight === 'Client picks the weight')!;
    expect(row.howHard).toMatch(/^Effort [\d.]+ of 10$/);
    expect(row.weightBasis).toMatch(/No max on file/);
  });

  it('has a plain name and meaning for every way a block can run', () => {
    for (const f of BLOCK_FORMATS) { expect(BLOCK_FORMAT_LABELS[f].name.length, f).toBeGreaterThan(2); expect(BLOCK_FORMAT_LABELS[f].meaning.length, f).toBeGreaterThan(20); }
  });

  it('is the same every time', () => {
    expect(programRows(strength)).toEqual(programRows(compileProgram(SCENARIOS.strengthLinear, fullClient, { catalog, compiledAt: at })));
  });
});

describe('Excel workbook', () => {
  const wb = buildProgramWorkbook(strength, { catalog, clientName: 'Sample client' });
  const names = wb.worksheets.map((w) => w.name);

  it('has the guide first, then overview, the full table, one sheet per week, and the reference sheets', () => {
    expect(names).toEqual(['Read me', 'Overview', 'All weeks', ...strength.weeks.map((w) => `Week ${w.index}`), 'Muscles by week', 'Exercises', 'Coach notes']);
  });

  it('every sheet opens with a title and a line saying what it shows', () => {
    for (const ws of wb.worksheets) { expect(text(ws.getCell(1, 1)).length, ws.name).toBeGreaterThan(5); expect(text(ws.getCell(2, 1)).length, ws.name).toBeGreaterThan(30); }
  });

  it('the guide explains every sheet and every column', () => {
    const guide = wb.getWorksheet('Read me')!;
    const colA = new Set<string>(); const colB: string[] = [];
    guide.eachRow((row) => { colA.add(text(row.getCell(1))); colB.push(text(row.getCell(2))); });
    for (const c of PROGRAM_COLUMNS) expect(colA.has(c.header), c.header).toBe(true);
    for (const n of ['Read me', 'Overview', 'All weeks', 'Muscles by week', 'Exercises', 'Coach notes']) expect(colA.has(n), n).toBe(true);
    expect(colA.has(NA)).toBe(true);
    expect(colB.some((v) => v.includes(strength.contentHash.slice(0, 12)))).toBe(true);
  });

  it('"All weeks" has a note on every header, a filter, a frozen header and one row per line', () => {
    const ws = wb.getWorksheet('All weeks')!;
    PROGRAM_COLUMNS.forEach((c, i) => { const cell = ws.getCell(4, i + 1); expect(text(cell)).toBe(c.header); expect(cell.note, c.header).toBe(c.meaning); });
    const rows = programRows(strength);
    expect(ws.rowCount).toBe(4 + rows.length);
    expect(ws.autoFilter).toBeTruthy();
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 4 });
    for (let r = 5; r <= ws.rowCount; r += 1) for (let c = 1; c <= PROGRAM_COLUMNS.length; c += 1) expect(text(ws.getCell(r, c)).length, `row ${r}, column ${c}`).toBeGreaterThan(0);
  });

  it('week sheets say which week, which cycle and what kind of week', () => {
    expect(text(wb.getWorksheet('Week 4')!.getCell(2, 1))).toMatch(/Cycle 1, Accumulation .*Lighter week/);
    expect(text(wb.getWorksheet('Week 1')!.getCell(1, 1))).toBe('Linear strength 9-week: week 1 of 9');
    expect(text(wb.getWorksheet('Week 1')!.getCell(4, 1))).toMatch(/^MON {2}· {2}2026-12-07 {2}· {2}Squat \+ bench/);
  });

  it('overview totals are formulas that match the weeks above them', () => {
    const ws = wb.getWorksheet('Overview')!;
    let totalRow = 0;
    ws.eachRow((row, n) => { if (text(row.getCell(1)) === 'Whole program') totalRow = n; });
    expect(totalRow).toBeGreaterThan(0);
    const workouts = ws.getCell(totalRow, 6).value as { formula: string; result: number };
    const sets = ws.getCell(totalRow, 7).value as { formula: string; result: number };
    expect(workouts.formula).toMatch(/^SUM\(F\d+:F\d+\)$/);
    expect(workouts.result).toBe(20);
    expect(sets.result).toBe(168);
  });

  it('survives being written and read back as a real .xlsx file', async () => {
    const buffer = await wb.xlsx.writeBuffer();
    const back = new ExcelJS.Workbook();
    await back.xlsx.load(buffer as ArrayBuffer);
    expect(back.worksheets.map((w) => w.name)).toEqual(names);
    expect(text(back.getWorksheet('All weeks')!.getCell(5, 13))).toBe('Barbell Full Squat');
  });

  it('builds for every scenario, with or without the catalog', () => {
    for (const { name, program } of compiled) {
      const book = buildProgramWorkbook(program);
      expect(book.worksheets.length, name).toBe(6 + program.weeks.length);
      for (const ws of book.worksheets) expect(ws.name.length, name).toBeLessThanOrEqual(31);
    }
  });
});
