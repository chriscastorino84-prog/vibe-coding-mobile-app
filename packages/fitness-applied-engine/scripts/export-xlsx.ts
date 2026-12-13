/*
  Writes a sample Excel export for one of the scenario programs.
    npx tsx scripts/export-xlsx.ts [scenario] [out.xlsx]
  Scenarios: strengthLinear (default), hypertrophy, powerlifting, conditioning,
  endurance, generalHealth, singleSession, power, muscularEndurance.
*/
import { writeProgramXlsx } from '../src/export/excel.js';
import { compileProgram } from '../src/program/compile.js';
import { fullClient, loadCatalog } from '../test/helpers.js';
import { SCENARIOS } from '../test/scenarios/programs.js';

const name = (process.argv[2] ?? 'strengthLinear') as keyof typeof SCENARIOS;
const out = process.argv[3] ?? `${name}.xlsx`;
const draft = SCENARIOS[name];
if (!draft) throw new Error(`Unknown scenario "${name}". Use one of: ${Object.keys(SCENARIOS).join(', ')}`);
const catalog = loadCatalog();
const program = compileProgram(draft, fullClient, { catalog, compiledAt: '2026-11-30T00:00:00.000Z' });
await writeProgramXlsx(program, out, { catalog, clientName: 'Sample client (tested maxes on file)' });
console.log(`Wrote ${out}: ${program.weeks.length} weeks`);
