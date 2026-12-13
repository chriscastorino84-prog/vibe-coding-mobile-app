/* Renders every main screen on the server with real engine data, and builds the blank and finished workbooks, to catch crashes before a person tests. */
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { buildProgramWorkbook } from '../../packages/fitness-applied-engine/src/export/excel.ts';
import { OPEN_CELL, programRows } from '../../packages/fitness-applied-engine/src/export/rows.ts';
import { compileProgram } from '../../packages/fitness-applied-engine/src/program/compile.ts';
import type { Exercise, ExerciseCatalog } from '../../packages/fitness-applied-engine/src/ontology/exercise.ts';
import { App, Builder, Built, Confirm, Runner, emptyStore, flatten, stepsFor } from './src/App.tsx';
import * as L from './src/logic.ts';

const exercises = JSON.parse(readFileSync('dist/exercises.json', 'utf8')) as Exercise[];
const catalog = { exercises } as ExerciseCatalog;
const compile = (p: L.Plan) => compileProgram(L.toDraft(p), L.toProfile(L.defaultClient(), L.nextMonday()), { catalog });
const noop = () => undefined;
let n = 0;
const show = (name: string, el: React.ReactElement, ...must: string[]) => { const html = renderToString(el).replace(/<!-- -->/g, ''); for (const m of must) if (!html.includes(m)) throw new Error(`${name}: expected "${m}"`); n += 1; };
const same = (a: unknown, b: unknown, what: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };

/* the example, finished */
const plan = L.sync(L.examplePlan());
same(L.problems(plan, 2), [], 'example plan problems');
same(L.totals(plan).open, 0, 'example plan open lines');
const program = compile(plan);
if (program.warnings.some((w) => w.code === 'open_slot')) throw new Error('finished example has open slots');
const flat = flatten(program);

/* a blank program: one cycle, one day of every style, nothing chosen */
const styles = L.DAY_TYPES.map((t) => t.id);
const blankPlan = L.sync({ ...L.newPlan(), name: 'Blank test', weeks: 4, cycles: [{ id: 'c1', name: 'Cycle 1', type: 'general', weeks: 4, lighter: true, days: styles.map((t, i) => L.newDay(L.WEEKDAYS[i]!, t)) }] });
same(L.problems(blankPlan, 1), [], 'blank plan cut-sheet problems');
const t = L.totals(blankPlan);
same([t.lines, t.open, t.chosen, t.workouts], [4 + 5 + 4 + 3 + 5, 21, 0, 24], 'blank plan totals');
same(L.problems(blankPlan, 2).length, 5, 'blank plan: workouts with exercises still to choose');
const blank = compile(blankPlan);
const blankRows = programRows(blank);
same(blankRows.filter((r) => r.week === 1 && r.exercise === OPEN_CELL).length, 21, 'blank lines in week 1');
same(blankRows.filter((r) => r.week === 1 && r.exercise !== OPEN_CELL).map((r) => r.exercise), ['Run'], 'chosen lines in week 1');
const blankBook = buildProgramWorkbook(blank, { catalog });
same(blankBook.worksheets.map((w) => w.name), ['Read me', 'Overview', 'All weeks', 'Week 1', 'Week 2', 'Week 3', 'Week 4', 'Exercises', 'Still to choose'], 'blank workbook sheets');
same(buildProgramWorkbook(program, { catalog }).worksheets.some((w) => w.name === 'Still to choose'), false, 'finished workbook has no "Still to choose"');
await blankBook.xlsx.writeFile('dist/blank-test.xlsx'); // opened by hand or by a spreadsheet check; never published

/* the cut sheet drives the lines: fewer exercises drops empty lines first, and its numbers reach every line the coach has not changed */
const day = blankPlan.cycles[0]!.days[0]!;
const picked = L.sync({ ...blankPlan, cycles: [{ ...blankPlan.cycles[0]!, days: [{ ...day, lines: day.lines.map((l, i) => (i === 2 ? { ...l, exerciseId: 'barbell-deadlift', reps: 3, own: true } : l)) }] }] });
const fewer = L.sync({ ...picked, cycles: [{ ...picked.cycles[0]!, days: [{ ...picked.cycles[0]!.days[0]!, slots: 2, base: { ...day.base, sets: 4 } }] }] });
same(fewer.cycles[0]!.days[0]!.lines.map((l) => [l.exerciseId, l.sets, l.reps]), [['', 4, 5], ['barbell-deadlift', 5, 3]], 'lines after the cut sheet changes');

/* a plan saved by the older five-step build still opens */
const old = JSON.parse(JSON.stringify(L.examplePlan())) as { part?: number; cycles: Array<{ days: Array<Record<string, unknown>> }> };
delete old.part; for (const c of old.cycles) for (const d of c.days) { delete d.slots; delete d.base; delete d.hold; }
const upgraded = L.upgrade(old);
same([upgraded.part, L.totals(upgraded).open, L.problems(upgraded, 2).length], [2, 0, 0], 'upgraded old plan');
same(programRows(compile(upgraded)), programRows(program), 'upgraded old plan compiles to the same program');

show('empty app', <App catalog={exercises} initial={emptyStore()} />, 'No programs yet');
show('cut sheet, new plan', <Builder plan={L.newPlan()} setPlan={noop} catalog={exercises} onReview={noop} onExit={noop} onExcel={noop} />, 'Program cut sheet', 'Give the program a name.', 'Pick the training days in section 2', 'Build the blank program');
show('cut sheet, example', <Builder plan={plan} setPlan={noop} catalog={exercises} onReview={noop} onExit={noop} onExcel={noop} startPart={1} />, 'Program cut sheet', '9 of 9 weeks used', 'Squat + bench', 'Reps each round', 'Heart-rate zone, 1 to 5', 'exercises to choose');
show('cut sheet, every style', <Builder plan={blankPlan} setPlan={noop} catalog={exercises} onReview={noop} onExit={noop} onExcel={noop} startPart={1} />, 'Hold, seconds', 'Movements', 'Intensity is');
show('exercises, blank', <Builder plan={blankPlan} setPlan={noop} catalog={exercises} onReview={noop} onExit={noop} onExcel={noop} startPart={2} />, 'Choose the exercises', 'The blank program is built.', '0 of 21 exercises chosen', 'Download blank Excel file', 'Exercise · not chosen yet', 'Before you can review the program');
show('exercises, example', <Builder plan={plan} setPlan={noop} catalog={exercises} onReview={noop} onExit={noop} onExcel={noop} startPart={2} />, 'Choose the exercises', '12 of 12 exercises chosen', 'Barbell Full Squat', 'Review the program');
show('exercises, no days', <Builder plan={{ ...L.newPlan(), part: 2 }} setPlan={noop} catalog={exercises} onReview={noop} onExit={noop} onExcel={noop} />, 'No training days yet');
show('confirm', <Confirm plan={plan} program={program} onConfirm={noop} onBack={noop} onCutSheet={noop} />, 'Confirm the program', 'from the cut sheet', 'Barbell Full Squat', 'Thruster', 'Confirm the program', 'Back to the exercises');
show('built', <Built program={program} note="" onExcel={noop} onSend={noop} onEdit={noop} />, 'is ready', 'Send to the client app', 'Download Excel file to print');
show('app with a program list', <App catalog={exercises} initial={{ ...emptyStore(), plans: [{ ...plan, built: true }, blankPlan, { ...blankPlan, id: 'b2', part: 2 }] }} />, 'Linear Strength', 'Confirmed', 'Draft · cut sheet', 'Draft · 0 of 21 exercises');
const kinds = new Set<string>();
for (const f of flat) { for (const s of stepsFor(f.session)) kinds.add(s.kind); show(`runner ${f.key}`, <Runner session={f.session} onFinish={noop} onQuit={noop} />, 'Leave workout'); }
if (!kinds.has('set') || !kinds.has('clock')) throw new Error(`runner kinds: ${[...kinds].join(',')}`);
console.log(`${n} screens rendered · ${flat.length} workouts · step kinds: ${[...kinds].join(', ')} · blank program: ${t.lines} lines, ${blankRows.length} rows, workbook written to dist/blank-test.xlsx`);
