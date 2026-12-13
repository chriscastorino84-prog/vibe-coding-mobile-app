/*
  The program as a flat table: one row per line of work.

  This is the single source for every tabular view of a compiled program —
  the Excel export today, a CSV or a printed sheet later. A "line" is one
  exercise with one prescription. Sets that are identical are folded into one
  line ("5 sets of 5"); sets that differ get a line each.

  Rules that keep the table readable on its own:
  - Every cell has a value. Where a column does not apply, the cell holds
    the NA mark, never an empty string.
  - One exception, in a blank program only: the Exercise cell of a line whose
    exercise has not been chosen yet is empty (OPEN_CELL), because it is the
    blank the coach still has to fill in.
  - Codes never reach the table. Every vocabulary value goes through a
    plain-language label.
*/
import type { PhaseType } from '../ontology/vocabularies.js';
import type { ResolvedBlock, ResolvedItem, ResolvedProgram, ResolvedTimer } from '../program/compile.js';
import type { ResolvedSet } from '../program/resolve.js';
import { formatDuration, formatLoad } from '../tools/units.js';
import { BLOCK_FORMAT_LABELS, BLOCK_ROLE_LABELS, INTENTION_LABELS, NA, PHASE_TYPE_LABELS, SCORE_LABELS, SET_KIND_LABELS } from './labels.js';

export type ProgramRow = {
  week: number;
  cycle: string;
  cycleType: string;
  weekType: string;
  day: string;
  date: string;
  workout: string;
  workoutGoal: string;
  block: number;
  blockPurpose: string;
  blockStyle: string;
  order: string;
  exercise: string;
  sets: string;
  reps: string;
  weight: string;
  weightBasis: string;
  /** A fraction (0.75 = 75%) or the NA mark. */
  percentOfMax: number | string;
  howHard: string;
  rest: string;
  tempo: string;
  clock: string;
  score: string;
  setType: string;
  weekly: string;
  notes: string;
};

export type ColumnDef = {
  key: keyof ProgramRow;
  header: string;
  /** Shown as a note on the header cell and in the guide sheet. */
  meaning: string;
  example: string;
  width: number;
  /** Shown on the one-week sheets, where the week and day are already in the headings. */
  weekSheet: boolean;
  wrap?: boolean;
  align?: 'left' | 'center' | 'right';
};

export const PROGRAM_COLUMNS: ColumnDef[] = [
  { key: 'week', header: 'Week', meaning: 'The week of the program, counting from 1.', example: '3', width: 7, weekSheet: false, align: 'center' },
  { key: 'cycle', header: 'Cycle', meaning: 'The cycle this week belongs to: its number and the name the coach gave it. A cycle is a block of weeks with one job.', example: '1. Accumulation', width: 22, weekSheet: false },
  { key: 'cycleType', header: 'Cycle type', meaning: 'What the cycle is for.', example: 'Build up (more work)', width: 22, weekSheet: false },
  { key: 'weekType', header: 'Week type', meaning: 'Normal week, or a lighter week (a planned easier week, also called a deload).', example: 'Lighter week', width: 14, weekSheet: false },
  { key: 'day', header: 'Day', meaning: 'The training day. A weekday when the program runs on fixed days; otherwise "Day 1", "Day 2" in order.', example: 'Mon', width: 10, weekSheet: false },
  { key: 'date', header: 'Date', meaning: `The calendar date, when the program has a start date. ${NA} when it does not.`, example: '2026-12-07', width: 12, weekSheet: false },
  { key: 'workout', header: 'Workout', meaning: 'The name of the workout for that day.', example: 'Squat + bench', width: 24, weekSheet: false },
  { key: 'workoutGoal', header: 'Workout type', meaning: 'What the workout trains.', example: 'Strength', width: 22, weekSheet: false, wrap: true },
  { key: 'block', header: 'Block', meaning: 'Workouts are split into blocks, done in number order. Everything in one block is done together.', example: '1', width: 7, weekSheet: false, align: 'center' },
  { key: 'blockPurpose', header: 'Block job', meaning: 'The part the block plays in the workout.', example: 'Main lift', width: 14, weekSheet: false },
  { key: 'blockStyle', header: 'How the block runs', meaning: 'The way the block is done. Each style is explained on the "Read me" sheet.', example: 'Sets with rest', width: 22, weekSheet: false },
  { key: 'order', header: 'Order', meaning: 'The block number and a letter for the exercise inside it. 2A and 2B are done together in block 2.', example: '2A', width: 7, weekSheet: true, align: 'center' },
  { key: 'exercise', header: 'Exercise', meaning: 'The exercise to do. "See notes" means the coach wrote this part in words.', example: 'Barbell Full Squat', width: 32, weekSheet: true, wrap: true },
  { key: 'sets', header: 'Sets or rounds', meaning: 'How many sets of this line, or how many rounds of the block.', example: '5', width: 16, weekSheet: true, align: 'center', wrap: true },
  { key: 'reps', header: 'Reps, time or distance', meaning: 'What one set is: a number of reps, a time, a distance or calories.', example: '5', width: 18, weekSheet: true, align: 'center', wrap: true },
  { key: 'weight', header: 'Weight', meaning: `The weight to use. ${NA} when the exercise uses no added weight.`, example: '265 lb', width: 20, weekSheet: true, align: 'center', wrap: true },
  { key: 'weightBasis', header: 'Where the weight comes from', meaning: `How the weight was worked out, such as a share of the client's best lift. ${NA} when there is nothing to work out.`, example: '75% of max 352.7 lb', width: 28, weekSheet: true, wrap: true },
  { key: 'percentOfMax', header: '% of max', meaning: `The weight as a share of the most the client can lift once (their one-rep max). ${NA} when no max is used.`, example: '75%', width: 10, weekSheet: false, align: 'center' },
  { key: 'howHard', header: 'How hard', meaning: `The effort to aim for: an effort score out of 10, reps left in the tank, a heart-rate range, a pace or power. ${NA} when the weight alone sets the effort.`, example: 'Effort 8 of 10', width: 24, weekSheet: true, wrap: true },
  { key: 'rest', header: 'Rest', meaning: `Rest after each set, or after each round. Minutes:seconds. ${NA} when the clock sets the rest.`, example: '2:30', width: 16, weekSheet: true, align: 'center', wrap: true },
  { key: 'tempo', header: 'Tempo', meaning: `Seconds for each part of a rep, in order: lowering, pause at the bottom, lifting, pause at the top. X means as fast as possible. ${NA} when no tempo is set.`, example: '3-1-1-0', width: 9, weekSheet: true, align: 'center' },
  { key: 'clock', header: 'Clock', meaning: 'The timer the block uses, if any.', example: 'Every 1 min, 10 times', width: 26, weekSheet: true, wrap: true },
  { key: 'score', header: 'What to record', meaning: 'The result the client writes down for the block.', example: 'Weight lifted', width: 22, weekSheet: true, wrap: true },
  { key: 'setType', header: 'Set type', meaning: 'The kind of set: a working set, a warm-up, a test and so on.', example: 'Working set', width: 20, weekSheet: false, wrap: true },
  { key: 'weekly', header: 'Change from week to week', meaning: 'The rule the coach chose for how this line changes over the cycle.', example: 'Add 2.5% every week', width: 34, weekSheet: true, wrap: true },
  { key: 'notes', header: 'Notes', meaning: `Anything the coach added, and any swap the program made. ${NA} when there is nothing to add.`, example: 'Move the bar fast.', width: 40, weekSheet: true, wrap: true },
];

const GROUPED = new Set(['superset', 'giant_set', 'circuit', 'complex', 'contrast']);
const SET_FORMATS = new Set(['straight_sets', 'superset', 'giant_set', 'circuit', 'complex', 'cluster', 'rest_pause', 'drop_set', 'myo_reps', 'pyramid', 'reverse_pyramid', 'wave', 'contrast']);
const PARTNER_MODES = { you_go_i_go: 'take turns (you go, I go)', split_reps: 'split the reps any way you like', synchro: 'move at the same time', relay: 'relay, one after the other' } as const;
const times = (count: number) => (count === 1 ? 'once' : `${count} times`);

export function timerText(t: ResolvedTimer): string {
  switch (t.mode) {
    case 'none': return 'No clock';
    case 'stopwatch': return t.capSeconds ? `Stopwatch, stop at ${formatDuration(t.capSeconds)}` : 'Stopwatch';
    case 'countdown': return t.durationSeconds ? `Countdown from ${formatDuration(t.durationSeconds)}` : 'Countdown';
    case 'emom': return `Every ${formatDuration(t.everySeconds ?? 60)}${t.rounds ? `, ${times(t.rounds)}` : ', until the work no longer fits'}`;
    case 'interval': case 'tabata': return `${formatDuration(t.workSeconds ?? 0)} work, ${formatDuration(t.restSeconds ?? 0)} rest${t.rounds ? `, ${times(t.rounds)}` : ''}`;
    default: return 'No clock';
  }
}

function setsText(b: ResolvedBlock, count: number): string {
  const rounds = (r: number) => `${r} round${r === 1 ? '' : 's'}`;
  if (SET_FORMATS.has(b.format)) {
    if (b.rounds && GROUPED.has(b.format)) return count > 1 ? `${count} sets, ${rounds(b.rounds)}` : rounds(b.rounds);
    return String(count * (b.rounds ?? 1));
  }
  switch (b.format) {
    case 'amrap': case 'density': return 'As many as possible';
    case 'for_time': case 'chipper': return b.roundScheme ? rounds(b.roundScheme.length) : 'Once through';
    case 'rounds_for_time': return rounds(b.roundScheme?.length ?? b.rounds ?? 1);
    case 'emom': case 'alternating_emom': case 'every_x_minutes': case 'tabata': case 'intervals': return b.timer.rounds ? rounds(b.timer.rounds) : String(count);
    case 'ladder': case 'death_by': return b.timer.rounds ? rounds(b.timer.rounds) : 'Until the ladder ends';
    default: return b.rounds ? rounds(b.rounds) : String(count);
  }
}

function repsText(b: ResolvedBlock, s: ResolvedSet): string {
  if (b.ladder && (b.format === 'ladder' || b.format === 'death_by')) {
    const { start, step, end } = b.ladder;
    return `Start at ${start}, ${step >= 0 ? 'add' : 'take off'} ${Math.abs(step)} each round${end ? `, ${step >= 0 ? 'up' : 'down'} to ${end}` : ''}`;
  }
  if (b.roundScheme) return `${b.roundScheme.join('-')} (reps in each round)`;
  const d = s.reps.display;
  switch (s.reps.type) {
    case 'amrap': return d.replace('AMRAP', 'As many as possible');
    case 'amrap_with_minimum': return d.replace(/^(\d+)\+/, '$1 or more');
    case 'to_failure': return d.replace('to failure', 'Until no more reps');
    case 'max_height': return 'As high as possible';
    case 'max_distance': return 'As far as possible';
    default: return d || NA;
  }
}

function weightText(s: ResolvedSet, unit: 'lb' | 'kg'): string {
  const l = s.load;
  if (l.type === 'none') return NA;
  if (l.type === 'rpe' || l.type === 'rir') return l.kg !== undefined ? `About ${formatLoad(l.kg, unit)}` : 'Client picks the weight';
  if (l.fallback && l.rpe !== undefined) return 'Client picks the weight';
  const text = (l.display || NA)
    .replace(/^same load as the previous set$/, 'Same weight as the previous set')
    .replace(/^drop ([\d.]+)%$/, '$1% less than the previous set')
    .replace(/^([+−-][\d.]+ ?\S*) from the previous set$/, '$1 from the previous set')
    .replace(/ assistance$/, ' of help (band or machine)')
    .replace(/\bload\b/g, 'weight');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function basisText(s: ResolvedSet): string {
  const l = s.load;
  if (l.dependsOnLog) return l.basis ? `${l.basis} (worked out on the day)` : 'Worked out on the day from what the client lifts';
  if (l.fallback) return l.rpe !== undefined ? `No max on file, so set by effort (${l.display.replace(/^RPE [\d.]+ \((.*) target\)$/, '$1 of max was planned')})` : `${l.display}. No max on file`;
  if (l.basis && /^−[\d.]+% drop$/.test(l.basis)) return `${l.basis.replace(/^−([\d.]+)% drop$/, '$1')}% less than the set before`;
  if (l.basis) return l.basis.replace(/\bload\b/g, 'weight').replace(/^same weight as/, 'Same weight as').replace(/\b1RM\b/g, 'max').replace(/^Rx \(men\/women\)$/, 'Written weights, men / women').replace(/^Rx$/, "Written weight for the client's division").replace(/^suggested from/, 'Suggested from');
  if (l.type === 'absolute') return 'Set by the coach';
  return NA;
}

function howHardText(s: ResolvedSet): string {
  const parts: string[] = [];
  if (s.load.type === 'rir' && s.load.rir !== undefined) parts.push(`${s.load.rir} rep${s.load.rir === 1 ? '' : 's'} left in the tank`);
  else if (s.load.rpe !== undefined) parts.push(`Effort ${s.load.rpe} of 10`);
  if (s.intensity && s.intensity.type !== 'none' && s.intensity.display) {
    parts.push(s.intensity.display.replace(/\bbpm\b/g, 'beats per minute').replace(/ \/mi$/, ' per mile pace').replace(/ \/km$/, ' per km pace').replace(/ \/(m|yd|ft)$/, ' per $1 pace')
      .replace(/\/10$/, ' of 10').replace(/ W$/, ' watts').replace(/% effort$/, '% of top effort'));
  }
  return parts.join(' · ') || NA;
}

function restText(b: ResolvedBlock, s: ResolvedSet): string {
  if (s.restSeconds !== undefined) return s.restSeconds === 0 ? 'No rest' : formatDuration(s.restSeconds);
  if (b.restBetweenRoundsSeconds !== undefined) return `${formatDuration(b.restBetweenRoundsSeconds)} after each round`;
  return NA;
}

const setTypeText = (s: ResolvedSet) => `${SET_KIND_LABELS[s.kind]}${s.cluster ? `: ${s.cluster.repsPerCluster} rep${s.cluster.repsPerCluster === 1 ? '' : 's'} at a time, ${formatDuration(s.cluster.restSeconds)} between` : ''}`;
const signature = (s: ResolvedSet) => JSON.stringify([s.kind, s.reps.display, s.load.display, s.load.basis, s.intensity?.display, s.restSeconds, s.tempo, s.cluster, s.notes]);
const unique = <T,>(xs: T[]) => [...new Set(xs)];

/** Folds a run of identical sets into one line. */
function lines(item: ResolvedItem): Array<{ set: ResolvedSet; count: number }> {
  const out: Array<{ set: ResolvedSet; count: number; sig: string }> = [];
  for (const s of item.sets) {
    const sig = signature(s);
    const last = out[out.length - 1];
    if (last && last.sig === sig) last.count += 1; else out.push({ set: s, count: 1, sig });
  }
  return out;
}

/** The Exercise cell of a line whose exercise has not been chosen yet. */
export const OPEN_CELL = '';

/** A blank line has no exercise, so no max: show what the coach wrote, not the effort the engine would fall back to. */
function openLine(set: ResolvedSet, unit: 'lb' | 'kg'): Pick<ProgramRow, 'weight' | 'weightBasis' | 'percentOfMax' | 'howHard'> {
  const planned = set.load.planned;
  if (!planned) return { weight: weightText(set, unit), weightBasis: basisText(set), percentOfMax: NA, howHard: howHardText(set) };
  const percent = Math.round(planned.percent * 10) / 10;
  const effort = howHardText({ ...set, load: { type: set.load.type, display: '' } });
  return { weight: `${percent}% of ${planned.of === '1RM' ? 'max' : 'training max'}`, weightBasis: 'Worked out in pounds or kilos once the exercise is chosen', percentOfMax: planned.of === '1RM' ? Math.round(planned.percent * 10) / 1000 : NA, howHard: effort };
}

export function programRows(program: ResolvedProgram): ProgramRow[] {
  const unit = program.client.units.load;
  const cycleNumber = new Map<string, number>();
  for (const w of program.weeks) if (!cycleNumber.has(w.phaseId)) cycleNumber.set(w.phaseId, cycleNumber.size + 1);
  const rows: ProgramRow[] = [];
  for (const w of program.weeks) {
    const head = {
      week: w.index,
      cycle: `${cycleNumber.get(w.phaseId)}. ${w.phaseName}`,
      cycleType: PHASE_TYPE_LABELS[w.phaseType as PhaseType] ?? w.phaseType,
      weekType: w.deload ? 'Lighter week' : 'Normal week',
    };
    for (const s of w.sessions) {
      const day = { ...head, day: s.dayLabel, date: s.date ?? NA, workout: s.name, workoutGoal: unique(s.intentions.map((i) => INTENTION_LABELS[i])).join(', ') || NA };
      s.blocks.forEach((b, bi) => {
        const block = { ...day, block: bi + 1, blockPurpose: BLOCK_ROLE_LABELS[b.role], blockStyle: BLOCK_FORMAT_LABELS[b.format].name, clock: timerText(b.timer), score: SCORE_LABELS[b.score] };
        const blockNotes = [b.name, b.notes, b.sourceText ? `Written as: ${b.sourceText.replace(/\s+/g, ' ').trim()}` : '', b.partner ? `Partner work, ${b.partner.size} people: ${PARTNER_MODES[b.partner.mode]}` : ''].filter(Boolean) as string[];
        if (b.items.length === 0) {
          rows.push({ ...block, order: String(bi + 1), exercise: 'See notes', sets: NA, reps: NA, weight: NA, weightBasis: NA, percentOfMax: NA, howHard: NA, rest: NA, tempo: NA, setType: NA, weekly: NA, notes: blockNotes.join(' · ') || NA });
          return;
        }
        let firstLineOfBlock = true;
        b.items.forEach((item, ii) => {
          const order = `${bi + 1}${b.items.length > 1 ? String.fromCharCode(65 + (ii % 26)) : ''}`;
          const itemLines = lines(item);
          if (itemLines.length === 0) {
            rows.push({ ...block, order, exercise: item.name, sets: NA, reps: NA, weight: NA, weightBasis: NA, percentOfMax: NA, howHard: NA, rest: NA, tempo: NA, setType: NA, weekly: NA, notes: 'This exercise is not in the exercise list. Check the program.' });
            return;
          }
          itemLines.forEach(({ set, count }, li) => {
            const notes = [
              ...(firstLineOfBlock ? blockNotes : []),
              ...(li === 0 && item.substitutedFrom ? [`Swapped in for ${item.substitutedFrom.name}: ${item.substitutedFrom.reason}`] : []),
              ...(li === 0 && item.notes ? [item.notes] : []),
              ...(li === 0 && item.progressionNote && !item.progressionNote.startsWith('Planned path') ? [item.progressionNote.replace(/\bloads?\b/g, 'weights')] : []),
              ...(set.notes ? [set.notes] : []),
            ];
            firstLineOfBlock = false;
            rows.push({
              ...block,
              order,
              exercise: item.open ? OPEN_CELL : item.name,
              sets: setsText(b, count),
              reps: repsText(b, set),
              ...(item.open ? openLine(set, unit) : {
                weight: weightText(set, unit),
                weightBasis: basisText(set),
                percentOfMax: set.load.percentOf1Rm !== undefined ? Math.round(set.load.percentOf1Rm * 1000) / 1000 : NA,
                howHard: howHardText(set),
              }),
              rest: restText(b, set),
              tempo: set.tempo ?? NA,
              setType: setTypeText(set),
              weekly: `${item.progression}${item.adaptive ? ' (adjusts from what the client logs)' : ''}`,
              notes: notes.join(' · ') || NA,
            });
          });
        });
      });
    }
  }
  return rows;
}
