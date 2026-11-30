/*
  Whiteboard text → program block.

  A coach can paste a WOD written the usual way ("21-15-9 thrusters 95/65 lb,
  pull-ups", "AMRAP 12: …", "EMOM 10: …") and get a structured block that
  compiles like anything else. Uses the shared WOD parser from
  @fitness-applied/tools; the parsed movement ids are mapped to ontology
  exercises through the catalog build's lexicon map.
*/
import { parseWodDetailed, type WodGlossary, type WodLexicon, type WodLine, type WodParsed } from '../../../fitness-applied-tools/src/wodConversionEngine.js';
import type { DistanceUnit, LoadUnit } from '../ontology/vocabularies.js';
import { fromKg, fromMetres, toKg, toMetres } from '../tools/units.js';
import { BlockSchema, type Block, type Item, type SetPrescription } from './schema.js';

export type WodImportOptions = {
  id: string;
  lexicon: WodLexicon;
  glossary?: WodGlossary;
  /** Lexicon movement id → exercise id (from buildCatalog's report). */
  lexiconMap: Record<string, string>;
  units: { load: LoadUnit; distance: DistanceUnit };
};

export type WodImportResult = { block: Block; parsed: WodParsed; unrecognised: string[]; notes: string[] };

const DIST_UNITS: Record<string, DistanceUnit> = { m: 'm', km: 'km', mile: 'mi', ft: 'ft', yd: 'yd' };

function parseLoad(text: string | undefined, unit: LoadUnit): number | undefined {
  if (!text) return undefined;
  const m = text.match(/([\d.]+)\s*(kg|lb|lbs|#)?/i);
  if (!m) return undefined;
  const v = Number(m[1]);
  const u = (m[2] ?? '').toLowerCase().startsWith('kg') ? 'kg' : 'lb';
  return Math.round(fromKg(toKg(v, u), unit) * 10) / 10;
}

function lineSets(line: WodLine, parsed: WodParsed, units: WodImportOptions['units'], strength: boolean): SetPrescription[] {
  const men = parseLoad(line.load?.men ?? parsed.loads.men, units.load);
  const women = parseLoad(line.load?.women ?? parsed.loads.women, units.load);
  const load: SetPrescription['load'] = men !== undefined || women !== undefined
    ? { type: 'rx_by_sex', ...(men !== undefined ? { men } : {}), ...(women !== undefined ? { women } : {}) }
    : strength ? { type: 'as_heavy_as_possible' } : { type: 'none' };
  if (line.repScheme?.length) return line.repScheme.map((r) => ({ kind: 'working', reps: { type: 'fixed', value: r }, load }));
  const q = line.quantity;
  if (!q) return [{ kind: 'working', reps: parsed.repScheme ? { type: 'per_round_scheme', scheme: parsed.repScheme } : { type: 'amrap' }, load }];
  switch (q.measure) {
    case 'distance': {
      const metres = toMetres(q.value, DIST_UNITS[q.unit ?? 'm'] ?? 'm');
      return [{ kind: 'working', reps: { type: 'distance', distance: Math.round(fromMetres(metres, units.distance) * 1000) / 1000 }, load }];
    }
    case 'calories': return [{ kind: 'working', reps: { type: 'calories', calories: q.value }, load }];
    case 'seconds': return [{ kind: 'working', reps: { type: 'duration', seconds: q.unit === 'min' ? q.value * 60 : q.value }, load }];
    default: return [{ kind: 'working', reps: { type: 'fixed', value: Math.max(1, Math.round(q.value)) }, load }];
  }
}

export function blockFromWodText(text: string, options: WodImportOptions): WodImportResult {
  const parsed = parseWodDetailed(text, { lexicon: options.lexicon, ...(options.glossary ? { glossary: options.glossary } : {}) });
  const unrecognised: string[] = [];
  const notes: string[] = [];
  const strength = parsed.format === 'strength' || parsed.format === 'max_load';
  const items: Item[] = [];
  for (const line of parsed.lines) {
    if (line.kind === 'note') { notes.push(line.raw); continue; }
    if (line.kind === 'rest') { notes.push(line.raw); continue; }
    const exerciseId = line.movementId ? options.lexiconMap[line.movementId] : undefined;
    if (!exerciseId) { unrecognised.push(line.raw); continue; }
    items.push({
      id: `i${items.length + 1}`,
      exerciseId,
      sets: lineSets(line, parsed, options.units, strength),
      side: line.modifiers.includes('alternating') ? 'alternating' : 'both',
      substitutes: [],
      ...(line.modifiers.length ? { notes: line.modifiers.join(', ') } : {}),
    });
  }

  const rounds = parsed.rounds ?? parsed.timer.rounds;
  const base = { id: options.id, role: 'conditioning' as const, intentions: [], items, sourceText: text, ...(parsed.name ? { name: parsed.name } : {}), ...(notes.length ? { notes: notes.join(' · ') } : {}), ...(parsed.timeCapSeconds ? { timeCapSeconds: parsed.timeCapSeconds } : {}) };
  let draft: Record<string, unknown>;
  switch (parsed.format) {
    case 'for_time':
      draft = parsed.repScheme ? { ...base, format: 'for_time', roundScheme: parsed.repScheme } : rounds && rounds > 1 ? { ...base, format: 'rounds_for_time', rounds } : { ...base, format: items.length >= 5 ? 'chipper' : 'for_time' };
      break;
    case 'amrap': draft = { ...base, format: 'amrap', durationSeconds: parsed.timer.durationSeconds ?? parsed.timeCapSeconds ?? 600 }; break;
    case 'emom': draft = { ...base, format: items.length > 1 ? 'alternating_emom' : 'emom', everySeconds: parsed.intervalSeconds ?? parsed.timer.intervalSeconds ?? 60, rounds: parsed.intervalCount ?? rounds ?? 10 }; break;
    case 'death_by': draft = { ...base, format: 'death_by', everySeconds: 60, ladder: { start: 1, step: 1 } }; break;
    case 'tabata': draft = { ...base, format: 'tabata', workSeconds: 20, restSeconds: 10, rounds: 8 * Math.max(1, items.length) }; break;
    case 'interval': draft = { ...base, format: 'intervals', workSeconds: parsed.workSeconds ?? parsed.timer.workSeconds ?? 60, restSeconds: parsed.restSeconds ?? parsed.timer.restSeconds ?? 0, rounds: rounds ?? parsed.intervalCount ?? 1 }; break;
    case 'strength': draft = { ...base, role: 'primary', format: 'straight_sets', intentions: ['max_strength'] }; break;
    case 'max_load': draft = { ...base, role: 'test', format: 'max_effort_test', intentions: ['testing'] }; break;
    case 'skill': draft = { ...base, role: 'skill', format: 'skill_practice', intentions: ['skill'] }; break;
    default: draft = { ...base, format: 'free_text' }; break;
  }
  if (parsed.tags.includes('partner')) notes.push('partner workout');
  return { block: BlockSchema.parse(draft), parsed, unrecognised, notes };
}
