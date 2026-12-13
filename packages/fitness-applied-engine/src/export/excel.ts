/*
  Excel export of a compiled program.

  The file is an export: the program file stays the master copy and nothing
  reads this workbook back. It is built so a coach can open it cold and know
  what every sheet, row, column and cell is:

  - "Read me" explains the file, every sheet, every column and every term.
  - Every sheet starts with a title and one line saying what it shows.
  - Every column header carries a note with its meaning.
  - No cell is left empty inside a table. "—" means "does not apply".
  - A blank program (exercises not chosen yet) is the one exception: those
    Exercise cells are empty and blue, the guide says so, and the sheets that
    need exercises to mean anything are replaced by a "Still to choose" list.
  - No codes or abbreviations: everything goes through export/labels.ts.

  Kept out of src/index.ts on purpose, so apps that never export do not load
  the spreadsheet library. Import it from this file.
*/
import ExcelJS from 'exceljs';
import type { ExerciseCatalog } from '../ontology/exercise.js';
import type { MuscleGroup, PhaseType } from '../ontology/vocabularies.js';
import type { ResolvedProgram } from '../program/compile.js';
import { fromKg } from '../tools/units.js';
import { BLOCK_FORMAT_LABELS, BLOCK_ROLE_LABELS, INTENTION_LABELS, MUSCLE_GROUP_LABELS, NA, PHASE_TYPE_LABELS, tidy } from './labels.js';
import { OPEN_CELL, PROGRAM_COLUMNS, programRows, type ColumnDef, type ProgramRow } from './rows.js';

export type ExcelOptions = {
  /** Adds equipment, helper muscles and easier/harder versions to the Exercises sheet. */
  catalog?: ExerciseCatalog;
  /** Shown on the Read me sheet as who the weights were worked out for. */
  clientName?: string;
};

const FONT = 'Arial';
const INK = 'FF111827';
const MUTED = 'FF4B5563';
const HEAD_FILL = 'FF1F2937';
const BAND_FILL = 'FFE5E7EB';
const SOFT_FILL = 'FFF3F4F6';
const LIGHT_WEEK_FILL = 'FFFFF4CC';
const OPEN_FILL = 'FFBFDBFE';
const LINE = 'FFD1D5DB';

type Value = string | number | { formula: string; result: number };
type Style = { bold?: boolean; size?: number; color?: string; fill?: string; align?: 'left' | 'center' | 'right'; wrap?: boolean; italic?: boolean; numFmt?: string; border?: boolean; note?: string };

function put(ws: ExcelJS.Worksheet, row: number, col: number, value: Value, s: Style = {}): ExcelJS.Cell {
  const cell = ws.getCell(row, col);
  cell.value = value;
  cell.font = { name: FONT, size: s.size ?? 10, bold: s.bold ?? false, italic: s.italic ?? false, color: { argb: s.color ?? INK } };
  cell.alignment = { vertical: 'top', horizontal: s.align ?? 'left', wrapText: s.wrap ?? false };
  if (s.fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: s.fill } };
  if (s.numFmt) cell.numFmt = s.numFmt;
  if (s.border) cell.border = { top: { style: 'thin', color: { argb: LINE } }, bottom: { style: 'thin', color: { argb: LINE } }, left: { style: 'thin', color: { argb: LINE } }, right: { style: 'thin', color: { argb: LINE } } };
  if (s.note) cell.note = s.note;
  return cell;
}

/** A full-width line of text: merged across the sheet, with a height that fits the wrapped text. */
function band(ws: ExcelJS.Worksheet, row: number, text: string, cols: number, s: Style = {}, widthChars = 120): void {
  put(ws, row, 1, text, { wrap: true, ...s });
  if (cols > 1) ws.mergeCells(row, 1, row, cols);
  const size = s.size ?? 10;
  const lines = Math.max(1, Math.ceil(text.length / (widthChars * (10 / size))));
  ws.getRow(row).height = Math.max(15, lines * size * 1.45 + 4);
}

function header(ws: ExcelJS.Worksheet, row: number, headers: Array<{ text: string; note?: string; align?: Style['align'] }>): void {
  headers.forEach((h, i) => put(ws, row, i + 1, h.text, { bold: true, color: 'FFFFFFFF', fill: HEAD_FILL, wrap: true, border: true, align: h.align ?? 'left', ...(h.note ? { note: h.note } : {}) }));
  ws.getRow(row).height = 30;
}

function sheet(wb: ExcelJS.Workbook, name: string, widths: number[], title: string, about: string, landscape = true): { ws: ExcelJS.Worksheet; next: number } {
  const ws = wb.addWorksheet(name, { views: [{ showGridLines: false }], pageSetup: { orientation: landscape ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } } });
  ws.columns = widths.map((width) => ({ width }));
  const total = widths.reduce((a, b) => a + b, 0);
  band(ws, 1, title, widths.length, { bold: true, size: 16 }, total);
  band(ws, 2, about, widths.length, { color: MUTED }, total);
  return { ws, next: 4 };
}

/** Whole numbers written as text ("5") go in as numbers, so Excel does not flag them as "number stored as text". */
const cellValue = (row: ProgramRow, col: ColumnDef): Value => { const v = row[col.key]; return typeof v === 'string' && /^\d+$/.test(v) && col.key !== 'order' ? Number(v) : v; };
const cellStyle = (row: ProgramRow, col: ColumnDef, fill?: string): Style => ({
  border: true, wrap: col.wrap ?? false, align: col.align ?? 'left', ...(fill ? { fill } : {}),
  ...(col.key === 'exercise' && row.exercise === OPEN_CELL ? { fill: OPEN_FILL, note: 'Empty on purpose: the exercise for this line has not been chosen yet.' } : {}),
  ...(col.key === 'percentOfMax' && typeof row.percentOfMax === 'number' ? { numFmt: '0.0%' } : {}),
});
const round1 = (n: number) => Math.round(n * 10) / 10;

export function buildProgramWorkbook(program: ResolvedProgram, options: ExcelOptions = {}): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = program.program.author.name;
  wb.title = program.program.name;
  wb.created = new Date(program.compiledAt);
  wb.modified = new Date(program.compiledAt);

  const rows = programRows(program);
  /** A blank program: at least one line has no exercise yet. */
  const openCells = rows.filter((x) => x.exercise === OPEN_CELL).length;
  const blank = openCells > 0;
  const unit = program.client.units.load;
  const weeks = program.weeks;
  const analytics = program.analytics.weeks;
  const byId = new Map((options.catalog?.exercises ?? []).map((x) => [x.id, x]));
  const cycles: Array<{ n: number; name: string; type: string; first: number; last: number; perWeek: number }> = [];
  for (const w of weeks) {
    const last = cycles[cycles.length - 1];
    if (last && last.name === w.phaseName && weeks[w.index - 2]?.phaseId === w.phaseId) { last.last = w.index; last.perWeek = Math.max(last.perWeek, w.sessions.length); }
    else cycles.push({ n: cycles.length + 1, name: w.phaseName, type: PHASE_TYPE_LABELS[w.phaseType as PhaseType] ?? w.phaseType, first: w.index, last: w.index, perWeek: w.sessions.length });
  }
  const totalWorkouts = weeks.reduce((s, w) => s + w.sessions.length, 0);
  const weekRange = (c: { first: number; last: number }) => (c.first === c.last ? `Week ${c.first}` : `Weeks ${c.first}–${c.last}`);
  const usedFormats = [...new Set(weeks.flatMap((w) => w.sessions.flatMap((s) => s.blocks.map((b) => b.format))))];
  const weekSheetName = (n: number) => `Week ${n}`;
  const hasChosen = weeks.some((w) => w.sessions.some((s) => s.blocks.some((b) => b.items.some((it) => !it.open))));

  /* ---------- Read me ---------- */
  {
    const { ws } = sheet(wb, 'Read me', [30, 70, 26], blank ? `${program.program.name}: blank program` : program.program.name, blank
      ? 'A blank training program: every week, workout, set and rest is laid out, and the exercises are still to be chosen. Start here: this sheet explains every other sheet, every column and every term.'
      : 'A training program, laid out so you can read it without the app. Start here: this sheet explains every other sheet, every column and every term.', false);
    let r = 4;
    const section = (title: string) => { band(ws, r, title, 3, { bold: true, size: 12, fill: BAND_FILL }, 126); r += 1; };
    const pair = (k: string, v: string) => { put(ws, r, 1, k, { bold: true, border: true }); put(ws, r, 2, v, { wrap: true, border: true }); ws.mergeCells(r, 2, r, 3); ws.getRow(r).height = Math.max(15, Math.ceil(v.length / 95) * 14.5 + 4); r += 1; };

    if (blank) {
      section('This is a blank program');
      pair('What is filled in', 'The length, the cycles, the training days, and for every workout the number of lines, the sets, the reps, the weight or effort, the rest and the change from week to week.');
      pair('What is still blank', `The exercise on ${openCells} line${openCells === 1 ? '' : 's'}. Those cells in the Exercise column are blue and empty. The "Still to choose" sheet lists them by workout.`);
      pair('How to finish it', 'Choose the exercises in the app, then download the file again. Typing into this file does not change the program in the app.');
      r += 1;
    }
    section('About this program');
    pair('Program', program.program.name);
    pair('Version', program.program.version);
    pair('Written by', program.program.author.name);
    pair('Goal', program.program.intentions.map((i) => INTENTION_LABELS[i]).join(', '));
    pair('Length', `${weeks.length} week${weeks.length === 1 ? '' : 's'}, ${totalWorkouts} workout${totalWorkouts === 1 ? '' : 's'}`);
    pair('Cycles', cycles.map((c) => `${c.n}. ${c.name} (${weekRange(c).toLowerCase()}): ${c.type}`).join('\n'));
    ws.getRow(r - 1).height = Math.max(15, cycles.length * 14.5 + 4);
    pair('Units', `Weight in ${unit}. Distance in ${program.client.units.distance}.`);
    pair('Weights are worked out for', options.clientName ?? program.client.id ?? 'No client. Weights show as written by the coach, as a share of a max, or as an effort.');
    pair('Made on', program.compiledAt.slice(0, 10));
    pair('File ID', `${program.contentHash.slice(0, 12)}. Two files with the same ID hold exactly the same program.`);
    r += 1;

    section('Sheets in this file');
    header(ws, r, [{ text: 'Sheet' }, { text: 'What it shows' }, { text: 'Use it to' }]); r += 1;
    const sheets: Array<[string, string, string]> = [
      ['Read me', 'This guide.', 'Look up what something means.'],
      ['Overview', 'One row per cycle, then one row per week, with the size of each week.', 'See the shape of the whole program.'],
      ['All weeks', 'Every line of every workout in one table. One row is one exercise with one set of numbers.', 'Filter, sort or search the whole program.'],
      [`${weekSheetName(1)}${weeks.length > 1 ? ` to ${weekSheetName(weeks.length)}` : ''}`, 'One sheet per week, grouped by workout and block.', 'Read or print a week.'],
      ...(blank ? [] : [['Muscles by week', 'Sets and training days for each muscle group, week by week.', 'Check the balance of the program.'] as [string, string, string]]),
      ...(blank && !hasChosen ? [] : [['Exercises', blank ? 'Every exercise chosen so far, what it trains and how to do it.' : 'Every exercise in the program, what it trains and how to do it.', 'Look up an exercise.'] as [string, string, string]]),
      blank ? ['Still to choose', 'Every workout that has lines with no exercise yet, and how many.', 'See what is left to do.'] : ['Coach notes', 'Things to check before using the program, and how it compares with published guidelines.', 'Review the program.'],
    ];
    for (const [a, b, c] of sheets) { put(ws, r, 1, a, { bold: true, border: true }); put(ws, r, 2, b, { wrap: true, border: true }); put(ws, r, 3, c, { wrap: true, border: true }); r += 1; }
    r += 1;

    section('What each column means');
    header(ws, r, [{ text: 'Column' }, { text: 'Meaning' }, { text: 'Example' }]); r += 1;
    for (const c of PROGRAM_COLUMNS) { put(ws, r, 1, c.header, { bold: true, border: true }); put(ws, r, 2, c.meaning, { wrap: true, border: true }); put(ws, r, 3, c.example, { border: true, wrap: true }); r += 1; }
    r += 1;

    section('How the blocks in this program run');
    header(ws, r, [{ text: 'Style' }, { text: 'What it means' }, { text: '' }]); r += 1;
    for (const f of usedFormats) { put(ws, r, 1, BLOCK_FORMAT_LABELS[f].name, { bold: true, border: true }); put(ws, r, 2, BLOCK_FORMAT_LABELS[f].meaning, { wrap: true, border: true }); ws.mergeCells(r, 2, r, 3); r += 1; }
    r += 1;

    section('Marks and words');
    const marks: Array<[string, string]> = [
      [NA, blank ? 'Does not apply to this line. Apart from the blue cells, no cell inside a table is left empty, so an empty cell is never a missing number.' : 'Does not apply to this line. No cell inside a table is left empty, so an empty cell is never a missing number.'],
      ...(blank ? [['Blue cells', 'Empty on purpose: the exercise for that line has not been chosen yet.'] as [string, string]] : []),
      ['Yellow rows', 'A lighter week: a planned easier week.'],
      ['Times', '"45 s" is 45 seconds. "2:30" is 2 minutes 30 seconds. "2 min" is 2 minutes.'],
      ['Max', 'The most weight the client can lift once on that exercise. Also called a one-rep max.'],
      ['Effort 1 to 10', '10 is the hardest set possible. 8 means two more reps could have been done.'],
      ['Reps left in the tank', 'How many more reps the client could have done at the end of the set.'],
      ['Working set', 'A set that counts as training. Warm-up sets are listed but not counted in totals.'],
      ['Set by set', 'When the sets of an exercise are not all the same, each different set gets its own row.'],
    ];
    for (const [a, b] of marks) { put(ws, r, 1, a, { bold: true, border: true }); put(ws, r, 2, b, { wrap: true, border: true }); ws.mergeCells(r, 2, r, 3); ws.getRow(r).height = Math.max(15, Math.ceil(b.length / 95) * 14.5 + 4); r += 1; }
  }

  /* ---------- Overview ---------- */
  {
    const weightHead = `Weight lifted (${unit})`;
    const { ws } = sheet(wb, 'Overview', [9, 26, 24, 14, 13, 11, 14, 16, 18], `${program.program.name}: overview`, 'The whole program at a glance. The first table has one row per cycle. The second has one row per week.');
    let r = 4;
    band(ws, r, 'Cycles', 9, { bold: true, size: 12, fill: BAND_FILL }); r += 1;
    header(ws, r, [
      { text: 'Cycle', note: 'The number of the cycle, in order.', align: 'center' }, { text: 'Name', note: 'The name the coach gave the cycle.' }, { text: 'Cycle type', note: 'What the cycle is for.' },
      { text: 'Weeks', note: 'Which weeks of the program the cycle covers.' }, { text: 'Number of weeks', note: 'How long the cycle lasts.', align: 'center' }, { text: 'Workouts a week', note: 'Training days in each week of the cycle.', align: 'center' },
    ]); r += 1;
    for (const c of cycles) {
      put(ws, r, 1, c.n, { border: true, align: 'center' }); put(ws, r, 2, c.name, { border: true }); put(ws, r, 3, c.type, { border: true }); put(ws, r, 4, weekRange(c), { border: true });
      put(ws, r, 5, c.last - c.first + 1, { border: true, align: 'center' }); put(ws, r, 6, c.perWeek, { border: true, align: 'center' }); r += 1;
    }
    r += 1;
    band(ws, r, 'Weeks', 9, { bold: true, size: 12, fill: BAND_FILL }); r += 1;
    header(ws, r, [
      { text: 'Week', note: 'The week of the program, counting from 1.', align: 'center' }, { text: 'Cycle', note: 'The cycle this week belongs to.' }, { text: 'Cycle type', note: 'What the cycle is for.' },
      { text: 'Week type', note: 'Normal week, lighter week (a planned easier week), or rest week (no workouts).' }, { text: 'First workout', note: `The date of the first workout of the week, when the program has a start date. ${NA} when it does not.`, align: 'center' },
      { text: 'Workouts', note: 'How many workouts are in the week.', align: 'center' }, { text: 'Working sets', note: 'Sets that count as training. Warm-up sets are left out. In a timed block, each round counts as one set of each exercise.', align: 'center' },
      { text: 'Minutes (estimate)', note: 'A rough time for the whole week, from the work and the rest written in the program.', align: 'center' },
      { text: weightHead, note: `Weight times reps, added up for the week. Only sets with a known weight are counted, so bodyweight and effort-based sets add nothing.${blank ? ' Lines with no exercise yet add nothing either.' : ''}`, align: 'center' },
    ]); r += 1;
    const first = r;
    for (const w of weeks) {
      const a = analytics[w.index - 1]!;
      const fill = w.deload ? LIGHT_WEEK_FILL : undefined;
      const st = (extra: Style = {}): Style => ({ border: true, ...(fill ? { fill } : {}), ...extra });
      put(ws, r, 1, w.index, st({ align: 'center' })); put(ws, r, 2, `${cycles.find((c) => w.index >= c.first && w.index <= c.last)!.n}. ${w.phaseName}`, st()); put(ws, r, 3, PHASE_TYPE_LABELS[w.phaseType as PhaseType] ?? w.phaseType, st());
      put(ws, r, 4, w.sessions.length === 0 ? 'Rest week' : w.deload ? 'Lighter week' : 'Normal week', st()); put(ws, r, 5, w.sessions.find((s) => s.date)?.date ?? NA, st({ align: 'center' }));
      put(ws, r, 6, w.sessions.length, st({ align: 'center' })); put(ws, r, 7, round1(a.totalSets), st({ align: 'center', numFmt: '0.#' })); put(ws, r, 8, a.estimatedMinutes, st({ align: 'center' }));
      put(ws, r, 9, Math.round(fromKg(a.tonnageKg, unit)), st({ align: 'center', numFmt: '#,##0' })); r += 1;
    }
    const last = r - 1;
    const sum = (col: string, values: number[]) => ({ formula: `SUM(${col}${first}:${col}${last})`, result: values.reduce((a, b) => a + b, 0) });
    put(ws, r, 1, 'Whole program', { bold: true, border: true, fill: SOFT_FILL }); ws.mergeCells(r, 1, r, 5);
    put(ws, r, 6, sum('F', weeks.map((w) => w.sessions.length)), { bold: true, border: true, fill: SOFT_FILL, align: 'center' });
    put(ws, r, 7, sum('G', analytics.map((a) => round1(a.totalSets))), { bold: true, border: true, fill: SOFT_FILL, align: 'center', numFmt: '0.#' });
    put(ws, r, 8, sum('H', analytics.map((a) => a.estimatedMinutes)), { bold: true, border: true, fill: SOFT_FILL, align: 'center' });
    put(ws, r, 9, sum('I', analytics.map((a) => Math.round(fromKg(a.tonnageKg, unit)))), { bold: true, border: true, fill: SOFT_FILL, align: 'center', numFmt: '#,##0' });
  }

  /* ---------- All weeks ---------- */
  {
    const cols = PROGRAM_COLUMNS;
    const { ws } = sheet(wb, 'All weeks', cols.map((c) => c.width), `${program.program.name}: every line of every workout`, `One row is one exercise with one set of numbers. Use the arrows in the header row to filter or sort. Hover over a header to see what the column means. Yellow rows are lighter weeks.${blank ? ' Blue cells are exercises still to choose.' : ''}`);
    header(ws, 4, cols.map((c) => ({ text: c.header, note: c.meaning, align: c.align ?? 'left' })));
    rows.forEach((row, i) => cols.forEach((c, ci) => put(ws, 5 + i, ci + 1, cellValue(row, c), cellStyle(row, c, row.weekType === 'Lighter week' ? LIGHT_WEEK_FILL : undefined))));
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + Math.max(rows.length, 1), column: cols.length } };
    ws.views = [{ state: 'frozen', xSplit: 0, ySplit: 4, showGridLines: false }];
    ws.pageSetup.printTitlesRow = '4:4';
  }

  /* ---------- One sheet per week ---------- */
  {
    const cols = PROGRAM_COLUMNS.filter((c) => c.weekSheet);
    for (const w of weeks) {
      const a = analytics[w.index - 1]!;
      const cycle = cycles.find((c) => w.index >= c.first && w.index <= c.last)!;
      const kind = w.sessions.length === 0 ? 'Rest week' : w.deload ? 'Lighter week (a planned easier week)' : 'Normal week';
      const { ws } = sheet(wb, weekSheetName(w.index), cols.map((c) => c.width), `${program.program.name}: week ${w.index} of ${weeks.length}`,
        `Cycle ${cycle.n}, ${w.phaseName} (${PHASE_TYPE_LABELS[w.phaseType as PhaseType] ?? w.phaseType}). ${kind}. ${w.sessions.length} workout${w.sessions.length === 1 ? '' : 's'}, ${round1(a.totalSets)} working sets, about ${a.estimatedMinutes} minutes, ${Math.round(fromKg(a.tonnageKg, unit)).toLocaleString('en-US')} ${unit} lifted${blank ? ' so far. Blue cells are exercises still to choose' : ''}.`);
      let r = 4;
      if (w.sessions.length === 0) { band(ws, r, 'Rest week. There are no workouts this week.', cols.length, { bold: true, fill: LIGHT_WEEK_FILL }); continue; }
      const weekRows = rows.filter((x) => x.week === w.index);
      for (const s of w.sessions) {
        const sessionRows = weekRows.filter((x) => x.day === s.dayLabel && x.workout === s.name);
        const first = sessionRows[0];
        band(ws, r, [s.dayLabel.toUpperCase(), s.date, s.name, first?.workoutGoal, `about ${s.estimatedMinutes} minutes`].filter(Boolean).join('  ·  '), cols.length, { bold: true, size: 12, color: 'FFFFFFFF', fill: HEAD_FILL }); r += 1;
        if (s.notes) { band(ws, r, `Coach's note: ${s.notes}`, cols.length, { italic: true, color: MUTED }); r += 1; }
        header(ws, r, cols.map((c) => ({ text: c.header, note: c.meaning, align: c.align ?? 'left' }))); r += 1;
        s.blocks.forEach((b, bi) => {
          const fmt = BLOCK_FORMAT_LABELS[b.format];
          band(ws, r, `Block ${bi + 1}  ·  ${BLOCK_ROLE_LABELS[b.role]}  ·  ${fmt.name}. ${fmt.meaning}`, cols.length, { bold: true, fill: w.deload ? LIGHT_WEEK_FILL : BAND_FILL }); r += 1;
          for (const row of sessionRows.filter((x) => x.block === bi + 1)) { cols.forEach((c, ci) => put(ws, r, ci + 1, cellValue(row, c), cellStyle(row, c))); r += 1; }
        });
        r += 1;
      }
    }
  }

  /* ---------- Muscles by week ---------- */
  if (!blank) {
    const groups = (Object.keys(MUSCLE_GROUP_LABELS) as MuscleGroup[]).filter((g) => analytics.some((a) => (a.muscleGroupSets[g] ?? 0) > 0));
    const { ws } = sheet(wb, 'Muscles by week', [18, ...weeks.map(() => 9)], `${program.program.name}: muscles by week`, 'How much each muscle group is trained each week. A set counts 1 for the main muscle of the exercise and 0.5 for a muscle that helps. Yellow columns are lighter weeks.');
    let r = 4;
    const table = (title: string, about: string, pick: (a: (typeof analytics)[number], g: MuscleGroup) => number) => {
      band(ws, r, title, weeks.length + 1, { bold: true, size: 12, fill: BAND_FILL }); r += 1;
      band(ws, r, about, weeks.length + 1, { color: MUTED }, 18 + weeks.length * 9); r += 1;
      header(ws, r, [{ text: 'Muscle group', note: 'The muscle group. Only groups this program trains are listed.' }, ...weeks.map((w) => ({ text: `Week ${w.index}`, note: `${w.deload ? 'Lighter week. ' : ''}${w.phaseName}.`, align: 'center' as const }))]); r += 1;
      if (groups.length === 0) { band(ws, r, 'This program has no sets that train a muscle group directly (for example, a cardio-only program).', weeks.length + 1, { italic: true }); r += 1; }
      for (const g of groups) {
        put(ws, r, 1, MUSCLE_GROUP_LABELS[g], { bold: true, border: true });
        weeks.forEach((w, i) => put(ws, r, i + 2, round1(pick(analytics[w.index - 1]!, g)), { border: true, align: 'center', numFmt: '0.#', ...(w.deload ? { fill: LIGHT_WEEK_FILL } : {}) }));
        r += 1;
      }
      r += 1;
    };
    table('Sets each week', 'Working sets for the muscle group in that week. 0 means the group is not trained that week.', (a, g) => a.muscleGroupSets[g] ?? 0);
    table('Days trained each week', 'On how many days of the week the muscle group gets at least one full set. A common guideline is 2 or more.', (a, g) => a.muscleGroupDays[g] ?? 0);
  }

  /* ---------- Exercises ---------- */
  if (!blank || hasChosen) {
    const used = new Map<string, { name: string; patterns: string[]; primary: string[]; instructions: string[]; cue?: string }>();
    for (const w of weeks) for (const s of w.sessions) for (const b of s.blocks) for (const it of b.items) {
      if (!it.open && !used.has(it.exerciseId)) used.set(it.exerciseId, { name: it.name, patterns: it.patterns, primary: it.primaryGroups, instructions: it.instructions, ...(it.cue ? { cue: it.cue } : {}) });
    }
    const { ws } = sheet(wb, 'Exercises', [30, 22, 22, 20, 24, 70, 26, 26], `${program.program.name}: exercises`, `Every exercise ${blank ? 'chosen so far' : 'in the program'}, in A to Z order: what it trains, what it needs, how to do it, and an easier and a harder version.`);
    header(ws, 4, [
      { text: 'Exercise', note: 'The name of the exercise, as it appears in the workouts.' }, { text: 'Main muscles', note: 'The muscle groups the exercise trains directly.' },
      { text: 'Helper muscles', note: `Muscle groups that help. ${NA} when there are none or they are not listed.` }, { text: 'Movement', note: `The basic movement: squat, hinge, lunge, push, pull, rotate, or carry and gait. ${NA} for single-joint and other work.` },
      { text: 'Equipment', note: `What the exercise needs. ${NA} when not listed.` }, { text: 'How to do it', note: `Step-by-step instructions. ${NA} when none are on file.` },
      { text: 'Easier version', note: `An exercise to use when this one is too hard. ${NA} when none is linked.` }, { text: 'Harder version', note: `An exercise to move to when this one is too easy. ${NA} when none is linked.` },
    ]);
    const names = (ids: string[] | undefined) => (ids?.length ? ids.map((id) => byId.get(id)?.name ?? id).join('; ') : NA);
    [...used.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name)).forEach(([id, x], i) => {
      const full = byId.get(id);
      const r = 5 + i;
      put(ws, r, 1, x.name, { bold: true, border: true, wrap: true });
      put(ws, r, 2, x.primary.map((g) => MUSCLE_GROUP_LABELS[g as MuscleGroup] ?? tidy(g)).join(', ') || NA, { border: true, wrap: true });
      put(ws, r, 3, full?.muscleGroups.secondary.length ? full.muscleGroups.secondary.map((g) => MUSCLE_GROUP_LABELS[g]).join(', ') : NA, { border: true, wrap: true });
      put(ws, r, 4, x.patterns.map(tidy).join(', ').replace('Carry gait', 'Carry and gait') || NA, { border: true, wrap: true });
      put(ws, r, 5, full ? full.equipment.map((e) => (e === 'none' ? 'No equipment' : tidy(e))).join(', ') : NA, { border: true, wrap: true });
      put(ws, r, 6, [...(x.cue ? [`Key point: ${x.cue}`] : []), ...x.instructions.map((t, n) => `${n + 1}. ${t}`)].join('\n') || NA, { border: true, wrap: true });
      put(ws, r, 7, names(full?.regressions), { border: true, wrap: true });
      put(ws, r, 8, names(full?.progressions), { border: true, wrap: true });
    });
    ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false }];
  }

  /* ---------- Still to choose (blank programs) ---------- */
  if (blank) {
    const { ws } = sheet(wb, 'Still to choose', [26, 10, 28, 24, 16, 16, 22], `${program.program.name}: still to choose`, 'Every workout that has lines with no exercise yet. A workout is listed once, however many weeks it runs. Choose the exercises in the app, then download the file again.');
    header(ws, 4, [
      { text: 'Cycle', note: 'The cycle the workout belongs to.' }, { text: 'Day', note: 'The training day.' }, { text: 'Workout', note: 'The name of the workout.' }, { text: 'Workout type', note: 'What the workout trains.' },
      { text: 'Lines in the workout', note: 'How many lines the workout has. One line is one exercise with one set of numbers.', align: 'center' }, { text: 'Lines with no exercise', note: 'How many of those lines still need an exercise.', align: 'center' }, { text: 'Weeks it runs', note: 'The weeks of the program this workout is done in.' },
    ]);
    const seen = new Map<string, { row: ProgramRow; firstWeek: number; lines: number; open: number; weeks: number[] }>();
    for (const x of rows) {
      const key = `${x.cycle}|${x.day}|${x.workout}`;
      const e = seen.get(key) ?? { row: x, firstWeek: x.week, lines: 0, open: 0, weeks: [] };
      if (!e.weeks.includes(x.week)) e.weeks.push(x.week);
      if (x.week === e.firstWeek) { e.lines += 1; if (x.exercise === OPEN_CELL) e.open += 1; }
      seen.set(key, e);
    }
    const list = [...seen.values()].filter((e) => e.open > 0);
    let r = 5;
    for (const e of list) {
      const span = e.weeks.length === 1 ? `Week ${e.weeks[0]}` : `Weeks ${e.weeks[0]}–${e.weeks[e.weeks.length - 1]}`;
      put(ws, r, 1, e.row.cycle, { border: true }); put(ws, r, 2, e.row.day, { border: true }); put(ws, r, 3, e.row.workout, { border: true, bold: true, wrap: true }); put(ws, r, 4, e.row.workoutGoal, { border: true, wrap: true });
      put(ws, r, 5, e.lines, { border: true, align: 'center' }); put(ws, r, 6, e.open, { border: true, align: 'center', fill: OPEN_FILL }); put(ws, r, 7, span, { border: true }); r += 1;
    }
    put(ws, r, 1, 'All workouts', { bold: true, border: true, fill: SOFT_FILL }); ws.mergeCells(r, 1, r, 4);
    put(ws, r, 5, { formula: `SUM(E5:E${r - 1})`, result: list.reduce((a, e) => a + e.lines, 0) }, { bold: true, border: true, fill: SOFT_FILL, align: 'center' });
    put(ws, r, 6, { formula: `SUM(F5:F${r - 1})`, result: list.reduce((a, e) => a + e.open, 0) }, { bold: true, border: true, fill: SOFT_FILL, align: 'center' });
    put(ws, r, 7, NA, { border: true, fill: SOFT_FILL });
  }

  /* ---------- Coach notes ---------- */
  if (!blank) {
    const { ws } = sheet(wb, 'Coach notes', [22, 70, 44, 14], `${program.program.name}: coach notes`, 'Checks the program ran on itself. "Things to check" are possible problems. "Good to know" compares the program with published guidelines and never means something is wrong.');
    let r = 4;
    const level = { error: 'Must fix', warning: 'Check', info: 'For your information' } as const;
    band(ws, r, 'Things to check', 4, { bold: true, size: 12, fill: BAND_FILL }); r += 1;
    header(ws, r, [{ text: 'Level', note: 'Must fix: the program cannot be followed as written. Check: it can be followed, but look at this. For your information: nothing to do.' }, { text: 'What was found', note: 'The finding, in words.' }, { text: 'First place it shows up', note: 'Where in the program the finding first appears: week, workout, block and exercise.' }, { text: 'Times', note: 'How many places in the program have the same finding.', align: 'center' }]); r += 1;
    if (program.warnings.length === 0) { band(ws, r, 'Nothing to check. The program can be followed as written.', 4, { italic: true }); r += 1; }
    for (const w of program.warnings) {
      put(ws, r, 1, level[w.severity], { bold: true, border: true }); put(ws, r, 2, w.message, { border: true, wrap: true });
      put(ws, r, 3, w.path.replace(/^w(\d+)\./, 'Week $1, ').replace(/\./g, ', '), { border: true, wrap: true }); put(ws, r, 4, w.count, { border: true, align: 'center' }); r += 1;
    }
    r += 1;
    band(ws, r, 'Good to know', 4, { bold: true, size: 12, fill: BAND_FILL }); r += 1;
    header(ws, r, [{ text: 'About', note: 'The muscle group, exercise or part of the program the note is about.' }, { text: 'What the program does', note: 'What was measured in this program.' }, { text: 'Guideline and source', note: 'The published guideline it was compared with, and where the guideline comes from.' }, { text: 'Weeks', note: 'The weeks the note applies to.', align: 'center' }]); r += 1;
    if (program.advisories.length === 0) { band(ws, r, 'No notes. Where guidelines apply, the program sits inside them.', 4, { italic: true }); r += 1; }
    for (const a of program.advisories) {
      put(ws, r, 1, a.subject === 'program' ? 'Whole program' : (MUSCLE_GROUP_LABELS[a.subject as MuscleGroup] ?? a.subject), { bold: true, border: true, wrap: true }); put(ws, r, 2, a.message, { border: true, wrap: true });
      put(ws, r, 3, `${a.guideline} Source: ${a.source.label}.`, { border: true, wrap: true }); put(ws, r, 4, a.weeks.join(', '), { border: true, align: 'center', wrap: true }); r += 1;
    }
    r += 1;
    band(ws, r, 'Exercise swaps', 4, { bold: true, size: 12, fill: BAND_FILL }); r += 1;
    header(ws, r, [{ text: 'Exercise', note: 'The exercise the coach wrote.' }, { text: 'Why it does not fit this client', note: 'For example, the client does not have the equipment.' }, { text: 'Suggested swaps', note: 'Exercises that do the same job, best match first.' }, { text: 'Swapped?', note: 'Yes when the program made the swap. No when it only suggests one.', align: 'center' }]); r += 1;
    if (program.substitutions.length === 0) { band(ws, r, 'No swaps. Every exercise fits this client as written.', 4, { italic: true }); r += 1; }
    for (const s of program.substitutions) {
      put(ws, r, 1, byId.get(s.exerciseId)?.name ?? s.exerciseId, { bold: true, border: true, wrap: true }); put(ws, r, 2, s.issues.map((i) => i.replace(/^[a-z_]+: /, '')).join('; '), { border: true, wrap: true });
      put(ws, r, 3, s.options.map((o) => o.name).join('; ') || 'None found', { border: true, wrap: true }); put(ws, r, 4, s.applied ? 'Yes' : 'No', { border: true, align: 'center' }); r += 1;
    }
  }

  return wb;
}

/** Writes the workbook to disk (Node). In a browser, use `buildProgramWorkbook(...).xlsx.writeBuffer()`. */
export async function writeProgramXlsx(program: ResolvedProgram, path: string, options: ExcelOptions = {}): Promise<void> {
  await buildProgramWorkbook(program, options).xlsx.writeFile(path);
}
