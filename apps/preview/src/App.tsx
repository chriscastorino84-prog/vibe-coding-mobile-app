/*
  Test build. Coach side: programs list, then the builder in three parts:
  1. the cut sheet (every program setting on one form), which builds the blank
     program and its blank Excel file,
  2. the exercises for each workout,
  3. the confirmation, which makes the final program for print (Excel) or for
     the client app.
  Client side: today, the workout runner (set logger, rest timer, clocks),
  progress and settings.

  Everything runs in the browser on the real engine. There are no accounts and
  no server: one browser plays both the coach and the client, and data stays
  in that browser.
*/
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import themes from '../../../packages/design-tokens/themes.json';
import { buildProgramWorkbook } from '../../../packages/fitness-applied-engine/src/export/excel.ts';
import { BLOCK_FORMAT_LABELS, BLOCK_ROLE_LABELS, NA } from '../../../packages/fitness-applied-engine/src/export/labels.ts';
import { programRows, timerText } from '../../../packages/fitness-applied-engine/src/export/rows.ts';
import type { Exercise, ExerciseCatalog } from '../../../packages/fitness-applied-engine/src/ontology/exercise.ts';
import { compileProgram, type ResolvedBlock, type ResolvedItem, type ResolvedProgram, type ResolvedSession } from '../../../packages/fitness-applied-engine/src/program/compile.ts';
import type { ResolvedSet } from '../../../packages/fitness-applied-engine/src/program/resolve.ts';
import * as L from './logic.ts';

/* ---------- storage: one browser, may be missing ---------- */
export type SetLog = { name: string; reps: number; lb: number; effort: number };
export type SessionLog = { key: string; week: number; name: string; sets: SetLog[]; results: string[]; tonnage: number; effort: number; note: string; at: string };
/** `sent` is the confirmed program the client app is running: a copy, so later edits by the coach do not reach the client until it is sent again. */
export type Store = { plans: L.Plan[]; sent?: L.Plan; startDate?: string; logs: SessionLog[]; client: L.TestClient };
const KEY = 'fa-test-build-v1';
export const emptyStore = (): Store => ({ plans: [], logs: [], client: L.defaultClient() });
function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const old = JSON.parse(raw) as Store & { activeId?: string };
      const plans = (old.plans ?? []).map(L.upgrade);
      const sent = old.sent ? L.upgrade(old.sent) : plans.find((p) => p.id === old.activeId && p.built);
      const { activeId: _, ...rest } = old;
      return { ...emptyStore(), ...rest, plans, ...(sent ? { sent } : {}) };
    }
  } catch { /* storage unavailable or unreadable */ }
  return emptyStore();
}
function save(s: Store) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } }

/* ---------- small pieces ---------- */
const lb = (kg: number | undefined) => (kg === undefined ? 0 : Math.round(kg * 2.2046226218));
const clock = (sec: number) => { const s = Math.max(0, Math.round(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const Tile = ({ n, l }: { n: ReactNode; l: string }) => <div className="tile"><b>{n}</b><span className="mut">{l}</span></div>;
const Seg = <T extends string | number>({ options, value, onPick, label }: { options: readonly T[]; value: T; onPick: (v: T) => void; label: string }) => (
  <div role="group" aria-label={label} className="row" style={{ gap: 4 }}>{options.map((o) => <button key={String(o)} aria-pressed={o === value} className={`btn q ${o === value ? 'on' : ''}`} style={{ flex: '1 1 0', padding: '0 8px' }} onClick={() => onPick(o)}>{o}</button>)}</div>
);
const Field = ({ label, children }: { label: string; children: ReactNode }) => <label>{label}{children}</label>;
function Num({ value, onChange, label, step = 1, min = 0 }: { value: number; onChange: (n: number) => void; label: string; step?: number; min?: number }) {
  return <input aria-label={label} inputMode="decimal" value={String(value)} onChange={(e) => onChange(Math.max(min, num(e.target.value)))} step={step} style={{ textAlign: 'center' }} />;
}
function useTick(on: boolean) { const [, set] = useState(0); useEffect(() => { if (!on) return undefined; const t = setInterval(() => set((x) => x + 1), 250); return () => clearInterval(t); }, [on]); }

function ExercisePick({ value, onPick, catalog, label = 'Exercise' }: { value: string; onPick: (id: string) => void; catalog: Exercise[]; label?: string }) {
  const current = catalog.find((x) => x.id === value);
  const [q, setQ] = useState<string | null>(null);
  const hits = useMemo(() => {
    const words = (q ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.join('').length < 2) return [];
    return catalog.filter((x) => { const hay = `${x.name} ${x.aliases.join(' ')}`.toLowerCase(); return words.every((w) => hay.includes(w)); }).sort((a, b) => a.name.length - b.name.length).slice(0, 8);
  }, [q, catalog]);
  return (
    <div className="pick">
      <input aria-label={label} placeholder="Type to search, for example squat" value={q ?? current?.name ?? ''} onChange={(e) => setQ(e.target.value)} onFocus={(e) => e.target.select()} />
      {hits.length > 0 && <div className="col" style={{ gap: 2, padding: '2px 0 6px' }}>{hits.map((x) => <button key={x.id} className="btn q" style={{ textAlign: 'left', minHeight: 44 }} onClick={() => { onPick(x.id); setQ(null); }}>{x.name}</button>)}</div>}
      {hits.length === 0 && (q ?? '').trim().length >= 2 && <div className="mut" style={{ padding: '2px 0 6px' }}>No exercise with that name. Try another word.</div>}
    </div>
  );
}

/* ---------- coach: the program builder ---------- */
const PARTS = ['Cut sheet', 'Exercises', 'Confirm'] as const;
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** One labelled box of the form. A label wraps a single control; a group holds several buttons. */
function Box({ label, w = 120, grow = 1, group = false, name, children }: { label: string; w?: number; grow?: number; group?: boolean; name?: string; children: ReactNode }) {
  const style = { flex: `${grow} 1 ${w}px` };
  return group ? <div className="box" role="group" aria-label={name ?? label} style={style}><span>{label}</span>{children}</div> : <label className="box" style={style}><span>{label}</span>{children}</label>;
}
/** A number field that can be cleared while typing. */
function N({ value, onChange, min = 0, max = 9999 }: { value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const [text, setText] = useState<string | null>(null);
  return <input inputMode="decimal" value={text ?? String(value)} onFocus={(e) => e.target.select()} onBlur={() => setText(null)}
    onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() !== '' && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n))); }} />;
}
const UNIT_OPTIONS = <><option value="pct">% of max</option><option value="lb">lb</option><option value="effort">Effort 1–10</option><option value="bw">Bodyweight</option></>;
const WEEKLY_OPTIONS = <><option value="none">No change</option><option value="pct">Add 2.5%</option><option value="lb">Add 5 lb</option><option value="rep">Add a rep</option></>;

function PartNav({ part, can, onGo }: { part: 1 | 2 | 3; can: [boolean, boolean, boolean]; onGo: (p: 1 | 2 | 3) => void }) {
  return <nav aria-label="Parts of the builder" className="row" style={{ gap: 6 }}>{PARTS.map((s, i) => <button key={s} aria-current={part === i + 1 ? 'step' : undefined} disabled={!can[i]} className={`btn ${part === i + 1 ? 'on' : i + 1 < part ? '' : 'q'}`} style={{ flex: '1 1 160px', textAlign: 'left' }} onClick={() => onGo((i + 1) as 1 | 2 | 3)}><span className="d" style={{ fontSize: 28 }}>{i + 1}</span> {s}</button>)}</nav>;
}

export function Builder({ plan, setPlan, catalog, onReview, onExit, onExcel, note = '', startPart }: { plan: L.Plan; setPlan: (p: L.Plan) => void; catalog: Exercise[]; onReview: () => void; onExit: () => void; onExcel: () => void; note?: string; startPart?: 1 | 2 }) {
  const [part, setPartRaw] = useState<1 | 2>(startPart ?? (plan.part === 1 ? 1 : 2));
  const [sel, setSel] = useState<[number, number]>([0, 0]);
  const edit = (p: L.Plan) => setPlan(L.sync({ ...p, built: false, part }));
  const setPart = (p: 1 | 2) => { setPartRaw(p); setPlan(L.sync({ ...plan, part: p })); window.scrollTo?.(0, 0); };
  const sheetTodo = L.problems(plan, 1);
  const allTodo = L.problems(plan, 2);
  const pickTodo = allTodo.slice(sheetTodo.length);
  const t = L.totals(plan);
  const used = plan.cycles.reduce((s, c) => s + c.weeks, 0);
  const upCycle = (i: number, patch: Partial<L.Cycle>) => edit({ ...plan, cycles: plan.cycles.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
  const upDay = (ci: number, di: number, patch: Partial<L.Day>) => upCycle(ci, { days: plan.cycles[ci]!.days.map((d, k) => (k === di ? { ...d, ...patch } : d)) });
  const setWeeks = (n: number) => { const weeks = Math.min(104, Math.max(1, Math.round(n))); edit({ ...plan, weeks, cycles: plan.cycles.length === 1 ? [{ ...plan.cycles[0]!, weeks }] : plan.cycles }); };
  const flat = plan.cycles.flatMap((c, ci) => c.days.map((d, di) => ({ c, d, ci, di })));
  const at = Math.max(0, flat.findIndex((f) => f.ci === sel[0] && f.di === sel[1]));
  const cur = flat[at];
  let start = 1;
  const ranges = plan.cycles.map((c) => { const from = start; start += c.weeks; return c.weeks === 1 ? `week ${from}` : `weeks ${from}–${from + c.weeks - 1}`; });

  return (
    <div className="wrap col">
      <div className="row" style={{ justifyContent: 'space-between' }}><span className="mut">Programs / {plan.name || 'New program'}</span><button className="btn q" onClick={onExit}>Save and close</button></div>
      <PartNav part={part} can={[true, sheetTodo.length === 0, allTodo.length === 0]} onGo={(p) => (p === 3 ? onReview() : setPart(p))} />

      {part === 1 && <>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div><div className="eye">Part 1 of 3</div><h1 className="d">Program cut sheet</h1></div>
          <button className="btn q" onClick={() => setPlan(L.sync({ ...L.examplePlan(), id: plan.id }))}>Fill in an example, to test faster</button>
        </div>
        <p className="mut" style={{ margin: 0, maxWidth: 760 }}>Every setting of the program on one sheet. When it is filled in, the blank program is built from it: every week and every workout laid out, with the exercises left for you to choose in part 2.</p>
        <div className="sheet">
          <section>
            <h2><b>1</b>Program</h2>
            <div className="boxes">
              <Box label="Program name" w={300} grow={4}><input value={plan.name} onChange={(e) => edit({ ...plan, name: e.target.value })} /></Box>
              <Box label="Length, weeks" w={130}><N value={plan.weeks} min={1} max={104} onChange={setWeeks} /></Box>
              <Box label="Common lengths, weeks" w={300} grow={2} group><div className="days">{[4, 6, 8, 12, 16, 24].map((n) => <button key={n} aria-pressed={plan.weeks === n} className={plan.weeks === n ? 'on' : ''} onClick={() => setWeeks(n)}>{n}</button>)}</div></Box>
            </div>
          </section>
          <section>
            <h2><b>2</b>Cycles<em className={used === plan.weeks ? '' : 'bad'}>{used} of {plan.weeks} weeks used</em></h2>
            {plan.cycles.map((c, i) => (
              <div key={c.id} className="boxes">
                <div className="box tab">{i + 1}</div>
                <Box label="Cycle name" w={150} grow={2}><input value={c.name} onChange={(e) => upCycle(i, { name: e.target.value })} /></Box>
                <Box label="Cycle type" w={210} grow={2}><select value={c.type} onChange={(e) => upCycle(i, { type: e.target.value as L.Cycle['type'] })}>{L.CYCLE_TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></Box>
                <Box label={c.weeks === 1 ? `Weeks · wk ${ranges[i]!.slice(5)}` : `Weeks · ${ranges[i]!.slice(6)}`} w={120}><N value={c.weeks} min={1} max={104} onChange={(n) => upCycle(i, { weeks: Math.round(n) })} /></Box>
                <Box label="Lighter last week" w={150}><select value={c.lighter ? 'yes' : 'no'} onChange={(e) => upCycle(i, { lighter: e.target.value === 'yes' })}><option value="no">No</option><option value="yes">Yes</option></select></Box>
                <Box label={`Training days · ${c.days.length} a week`} name={`Training days in ${c.name || `cycle ${i + 1}`}`} w={300} grow={3} group><div className="days">{L.WEEKDAYS.map((d) => { const on = c.days.some((x) => x.day === d); return <button key={d} aria-pressed={on} className={on ? 'on' : ''} onClick={() => upCycle(i, { days: on ? c.days.filter((x) => x.day !== d) : [...c.days, L.newDay(d)].sort((a, b) => L.WEEKDAYS.indexOf(a.day) - L.WEEKDAYS.indexOf(b.day)) })}>{L.DAY_LABEL[d]}</button>; })}</div></Box>
                {plan.cycles.length > 1 && <button className="box x" aria-label={`Remove ${c.name || `cycle ${i + 1}`}`} onClick={() => edit({ ...plan, cycles: plan.cycles.filter((_, k) => k !== i) })}>Remove</button>}
              </div>))}
            <div className="pad"><button className="btn q" onClick={() => edit({ ...plan, cycles: [...plan.cycles, { id: `c${Date.now().toString(36)}`, name: `Cycle ${plan.cycles.length + 1}`, type: 'accumulation', weeks: Math.max(1, plan.weeks - used), lighter: false, days: [] }] })}>+ Add a cycle</button></div>
          </section>
          <section>
            <h2><b>3</b>Workouts<em>the style and structure of each training day</em></h2>
            {flat.length === 0 && <div className="pad mut">Pick the training days in section 2. Each day gets a row here.</div>}
            {plan.cycles.map((c, ci) => c.days.length > 0 && (
              <div key={c.id}>
                <h3>{ci + 1} · {c.name}<span>{ranges[ci]} · {many(c.days.length, 'workout')} a week</span></h3>
                {c.days.map((d, di) => { const k = L.kindOf(d.type); const base = (p: Partial<L.Base>) => upDay(ci, di, { base: { ...d.base, ...p } }); const wod = (p: Partial<L.Wod>) => upDay(ci, di, { wod: { ...d.wod, ...p } }); const run = (p: Partial<L.Endurance>) => upDay(ci, di, { endurance: { ...d.endurance, ...p } }); return (
                  <div key={d.day} className="boxes">
                    <div className="box tab">{L.DAY_LABEL[d.day]}</div>
                    <Box label="Workout name" w={170} grow={3}><input value={d.name} placeholder={`${L.DAY_LABEL[d.day]} workout`} onChange={(e) => upDay(ci, di, { name: e.target.value })} /></Box>
                    <Box label="Style" w={164} grow={2}><select value={d.type} onChange={(e) => upDay(ci, di, L.setStyle(d, e.target.value as L.DayType))}>{L.DAY_TYPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Box>
                    {k === 'lift' && <>
                      <Box label="Exercises" w={92}><N value={d.slots} min={1} max={12} onChange={(n) => upDay(ci, di, { slots: Math.round(n) })} /></Box>
                      <Box label="Sets" w={58}><N value={d.base.sets} min={1} max={20} onChange={(n) => base({ sets: Math.round(n) })} /></Box>
                      <Box label="Reps" w={58}><N value={d.base.reps} min={1} max={100} onChange={(n) => base({ reps: Math.round(n) })} /></Box>
                      <Box label="Intensity" w={90}><N value={d.base.value} onChange={(n) => base({ value: n })} /></Box>
                      <Box label="Intensity is" w={132}><select value={d.base.unit} onChange={(e) => base({ unit: e.target.value as L.Base['unit'] })}>{UNIT_OPTIONS}</select></Box>
                      <Box label="Rest, seconds" w={124}><N value={d.base.rest} max={900} onChange={(n) => base({ rest: Math.round(n) })} /></Box>
                      <Box label="Each week" w={148}><select value={d.base.weekly} onChange={(e) => base({ weekly: e.target.value as L.Base['weekly'] })}>{WEEKLY_OPTIONS}</select></Box>
                    </>}
                    {k === 'wod' && <>
                      <Box label="Format" w={250} grow={2}><select value={d.wod.format} onChange={(e) => wod({ format: e.target.value as L.Wod['format'] })}><option value="for_time">For time</option><option value="amrap">AMRAP (as many rounds as possible)</option><option value="emom">EMOM (every minute)</option></select></Box>
                      <Box label="Movements" w={110}><N value={d.slots} min={1} max={12} onChange={(n) => upDay(ci, di, { slots: Math.round(n) })} /></Box>
                      {d.wod.format === 'for_time' ? <Box label="Reps each round" w={160}><input value={d.wod.scheme} onChange={(e) => wod({ scheme: e.target.value })} /></Box> : <Box label="Reps of each movement" w={190}><N value={d.wod.reps} min={1} max={500} onChange={(n) => upDay(ci, di, { wod: { ...d.wod, reps: Math.round(n), moves: d.wod.moves.map((m) => ({ ...m, reps: Math.round(n) })) } })} /></Box>}
                      <Box label={d.wod.format === 'for_time' ? 'Time cap, minutes' : 'Minutes'} w={150}><N value={d.wod.minutes} min={1} max={120} onChange={(n) => wod({ minutes: Math.round(n) })} /></Box>
                    </>}
                    {k === 'endurance' && <>
                      <Box label="Activity" w={140}><select value={d.endurance.exerciseId} onChange={(e) => run({ exerciseId: e.target.value })}><option value="run">Run</option><option value="rowing-stationary">Row</option><option value="bicycling-stationary">Bike</option></select></Box>
                      <Box label="Minutes" w={100}><N value={d.endurance.minutes} min={1} max={600} onChange={(n) => run({ minutes: Math.round(n) })} /></Box>
                      <Box label="Heart-rate zone, 1 to 5" w={190}><N value={d.endurance.zone} min={1} max={5} onChange={(n) => run({ zone: Math.round(n) })} /></Box>
                      <Box label="Minutes added each week" w={200}><N value={d.endurance.addMinutes} max={60} onChange={(n) => run({ addMinutes: Math.round(n) })} /></Box>
                    </>}
                    {k === 'mobility' && <>
                      <Box label="Holds" w={90}><N value={d.slots} min={1} max={12} onChange={(n) => upDay(ci, di, { slots: Math.round(n) })} /></Box>
                      <Box label="Sets of each" w={110}><N value={d.hold.sets} min={1} max={10} onChange={(n) => upDay(ci, di, { hold: { ...d.hold, sets: Math.round(n) } })} /></Box>
                      <Box label="Hold, seconds" w={130}><N value={d.hold.seconds} min={5} max={600} onChange={(n) => upDay(ci, di, { hold: { ...d.hold, seconds: Math.round(n) } })} /></Box>
                    </>}
                  </div>); })}
              </div>))}
          </section>
          <section>
            <h2><b>4</b>Totals<em>what the blank program will hold</em></h2>
            <div className="tiles" style={{ border: 0 }}><Tile n={t.weeks} l="weeks" /><Tile n={t.cycles} l={t.cycles === 1 ? 'cycle' : 'cycles'} /><Tile n={t.workouts} l="workouts in all" /><Tile n={t.layouts} l="different workouts" /><Tile n={t.lines} l="exercises to choose" /></div>
          </section>
        </div>
      </>}

      {part === 2 && <>
        <div><div className="eye">Part 2 of 3</div><h1 className="d">Choose the exercises</h1></div>
        <div className="card col" role="status" style={{ gap: 10 }}>
          <div><b>The blank program is built.</b> {many(t.weeks, 'week')}, {many(t.workouts, 'workout')}. The settings came from the cut sheet; each line below needs an exercise.</div>
          <div className="bar" role="progressbar" aria-label="Exercises chosen" aria-valuemin={0} aria-valuemax={t.lines} aria-valuenow={t.chosen}><i style={{ width: `${t.lines ? (100 * t.chosen) / t.lines : 100}%` }} /></div>
          <div className="row" style={{ justifyContent: 'space-between' }}><b className="d" style={{ fontSize: 24 }}>{t.chosen} of {t.lines} exercises chosen</b><button className="btn" onClick={onExcel}>{t.open === 0 ? 'Download Excel file' : t.chosen === 0 ? 'Download blank Excel file' : 'Download Excel file so far'}</button></div>
          {note && <div>{note}</div>}
        </div>
        {!cur && <div className="card">No training days yet. Go back to the cut sheet and pick the days.</div>}
        {cur && (() => { const { c, d, ci, di } = cur; const k = L.kindOf(d.type); const sources = flat.filter((f) => f !== cur && L.kindOf(f.d.type) === k && L.picks(f.d).some(Boolean)); return (
          <div className="row" style={{ alignItems: 'flex-start', gap: 20 }}>
            <aside className="col" style={{ flex: '1 1 240px', gap: 4 }}>{plan.cycles.map((cc, a) => cc.days.length > 0 && <div key={cc.id} className="col" style={{ gap: 4 }}><b className="d" style={{ fontSize: 20, borderBottom: '4px solid var(--accent)' }}>{a + 1} · {cc.name}</b>{cc.days.map((dd, b) => { const open = L.openCount(dd); const n = L.picks(dd).length; const on = a === ci && b === di; return <button key={dd.day} aria-pressed={on} className={`btn q ${on ? 'on' : ''}`} style={{ textAlign: 'left', display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }} onClick={() => setSel([a, b])}><span>{L.DAY_LABEL[dd.day]} · {dd.name || `${L.styleLabel(dd.type)} workout`}</span><span style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>{n === 0 ? 'Nothing to choose' : open === 0 ? 'Done' : `${n - open} of ${n}`}</span></button>; })}</div>)}</aside>
            <main className="col" style={{ flex: '4 1 560px', minWidth: 0 }}>
              <div><div className="eye">{c.name} · {ranges[ci]} · {L.DAY_LABEL[d.day]}</div><h2 className="d" style={{ fontSize: 40 }}>{d.name || `${L.styleLabel(d.type)} workout`}</h2></div>
              <div className="card row" style={{ justifyContent: 'space-between' }}><div><b>{L.styleLabel(d.type)}.</b> {L.structureText(d)}</div><button className="btn q" onClick={() => setPart(1)}>Change on the cut sheet</button></div>
              <div className="sheet">
                {k === 'lift' && d.lines.map((l, i) => { const up = (p: Partial<L.Line>) => upDay(ci, di, { lines: d.lines.map((x, j) => (j === i ? { ...x, ...p, ...('exerciseId' in p ? {} : { own: true }) } : x)) }); return (
                  <div key={i} className={`line ${l.exerciseId ? '' : 'open'}`}>
                    <div className="box tab">{i + 1}</div>
                    <div>
                      <div className="boxes">
                        <Box label={l.exerciseId ? 'Exercise' : 'Exercise · not chosen yet'} w={260} grow={1} group><ExercisePick value={l.exerciseId} catalog={catalog} label={`Exercise ${i + 1}`} onPick={(id) => up({ exerciseId: id })} /></Box>
                        {d.lines.length > 1 && <button className="box x" aria-label={`Remove exercise ${i + 1}`} onClick={() => upDay(ci, di, { slots: d.slots - 1, lines: d.lines.filter((_, j) => j !== i) })}>Remove</button>}
                      </div>
                      <div className="boxes">
                        <Box label="Sets" w={70}><N value={l.sets} min={1} max={20} onChange={(n) => up({ sets: Math.round(n) })} /></Box>
                        <Box label="Reps" w={70}><N value={l.reps} min={1} max={100} onChange={(n) => up({ reps: Math.round(n) })} /></Box>
                        <Box label="Intensity" w={96}><N value={l.value} onChange={(n) => up({ value: n })} /></Box>
                        <Box label="Intensity is" w={140}><select value={l.unit} onChange={(e) => up({ unit: e.target.value as L.Line['unit'] })}>{UNIT_OPTIONS}</select></Box>
                        <Box label="Rest, seconds" w={130}><N value={l.rest} max={900} onChange={(n) => up({ rest: Math.round(n) })} /></Box>
                        <Box label="Each week" w={160}><select value={l.weekly} onChange={(e) => up({ weekly: e.target.value as L.Line['weekly'] })}>{WEEKLY_OPTIONS}</select></Box>
                      </div>
                    </div>
                  </div>); })}
                {k === 'wod' && d.wod.moves.map((m, i) => { const up = (p: Partial<L.Wod['moves'][number]>) => upDay(ci, di, { wod: { ...d.wod, moves: d.wod.moves.map((x, j) => (j === i ? { ...x, ...p } : x)) } }); return (
                  <div key={i} className={`boxes ${m.exerciseId ? '' : 'open'}`}>
                    <div className="box tab">{i + 1}</div>
                    <Box label={m.exerciseId ? 'Movement' : 'Movement · not chosen yet'} w={260} grow={4} group><ExercisePick value={m.exerciseId} catalog={catalog} label={`Movement ${i + 1}`} onPick={(id) => up({ exerciseId: id })} /></Box>
                    {d.wod.format === 'for_time' ? <div className="box" style={{ flex: '1 1 150px' }}><span>Reps</span><div className="val">{d.wod.scheme}</div></div> : <Box label="Reps" w={90}><N value={m.reps} min={1} max={500} onChange={(n) => up({ reps: Math.round(n) })} /></Box>}
                    <Box label="Weight, lb · 0 is bodyweight" w={210}><N value={m.lb} max={1000} onChange={(n) => up({ lb: n })} /></Box>
                    {d.wod.moves.length > 1 && <button className="box x" aria-label={`Remove movement ${i + 1}`} onClick={() => upDay(ci, di, { slots: d.slots - 1, wod: { ...d.wod, moves: d.wod.moves.filter((_, j) => j !== i) } })}>Remove</button>}
                  </div>); })}
                {k === 'mobility' && d.holds.map((hd, i) => { const up = (p: Partial<L.Hold>) => upDay(ci, di, { holds: d.holds.map((x, j) => (j === i ? { ...x, ...p, ...('exerciseId' in p ? {} : { own: true }) } : x)) }); return (
                  <div key={i} className={`boxes ${hd.exerciseId ? '' : 'open'}`}>
                    <div className="box tab">{i + 1}</div>
                    <Box label={hd.exerciseId ? 'Hold' : 'Hold · not chosen yet'} w={260} grow={4} group><ExercisePick value={hd.exerciseId} catalog={catalog} label={`Hold ${i + 1}`} onPick={(id) => up({ exerciseId: id })} /></Box>
                    <Box label="Sets" w={80}><N value={hd.sets} min={1} max={10} onChange={(n) => up({ sets: Math.round(n) })} /></Box>
                    <Box label="Hold, seconds" w={130}><N value={hd.seconds} min={5} max={600} onChange={(n) => up({ seconds: Math.round(n) })} /></Box>
                    {d.holds.length > 1 && <button className="box x" aria-label={`Remove hold ${i + 1}`} onClick={() => upDay(ci, di, { slots: d.slots - 1, holds: d.holds.filter((_, j) => j !== i) })}>Remove</button>}
                  </div>); })}
                {k === 'endurance' && <div className="pad">Nothing to choose for this workout. The activity, time and heart-rate zone are set on the cut sheet.</div>}
              </div>
              {k !== 'endurance' && <div className="row">
                <button className="btn q" onClick={() => upDay(ci, di, { slots: d.slots + 1 })}>+ Add {k === 'wod' ? 'a movement' : k === 'mobility' ? 'a hold' : 'an exercise'}</button>
                {sources.length > 0 && <label style={{ flex: '1 1 260px' }}>Copy the exercises from another workout<select value="" onChange={(e) => { const src = flat[Number(e.target.value)]?.d; if (!src) return; const ids = L.picks(src); upDay(ci, di, k === 'lift' ? { lines: d.lines.map((x, j) => ({ ...x, exerciseId: ids[j] || x.exerciseId })) } : k === 'wod' ? { wod: { ...d.wod, moves: d.wod.moves.map((x, j) => ({ ...x, exerciseId: ids[j] || x.exerciseId })) } } : { holds: d.holds.map((x, j) => ({ ...x, exerciseId: ids[j] || x.exerciseId })) }); }}><option value="">Pick a workout to copy from</option>{sources.map((f) => <option key={flat.indexOf(f)} value={flat.indexOf(f)}>{f.c.name} · {L.DAY_LABEL[f.d.day]} · {f.d.name || `${L.styleLabel(f.d.type)} workout`}</option>)}</select></label>}
              </div>}
              <div className="row" style={{ justifyContent: 'space-between' }}>
                {at > 0 ? <button className="btn" onClick={() => setSel([flat[at - 1]!.ci, flat[at - 1]!.di])}>‹ Previous workout</button> : <span />}
                {at < flat.length - 1 && <button className="btn" onClick={() => setSel([flat[at + 1]!.ci, flat[at + 1]!.di])}>Next workout ›</button>}
              </div>
            </main>
          </div>); })()}
      </>}

      {part === 1 && sheetTodo.length > 0 && <div className="card col" role="status" style={{ border: '2px solid var(--accent)', gap: 4 }}><b>Before the blank program can be built</b>{sheetTodo.map((x) => <div key={x}>{x}</div>)}</div>}
      {part === 2 && allTodo.length > 0 && <div className="card col" role="status" style={{ border: '2px solid var(--accent)', gap: 4 }}><b>Before you can review the program</b>{[...sheetTodo, ...pickTodo].slice(0, 6).map((x) => <div key={x}>{x}</div>)}{allTodo.length > 6 && <div className="mut">And {allTodo.length - 6} more.</div>}</div>}
      <div className="row" style={{ justifyContent: 'space-between', borderTop: '2px solid var(--line)', paddingTop: 16 }}>
        {part === 2 ? <button className="btn" onClick={() => setPart(1)}>Back to the cut sheet</button> : <span />}
        <div className="row"><span className="mut">Saved as a draft.</span>
          {part === 1 ? <button className="btn p" disabled={sheetTodo.length > 0} onClick={() => setPart(2)}>Build the blank program</button> : <button className="btn p" disabled={allTodo.length > 0} onClick={onReview}>Review the program</button>}</div>
      </div>
    </div>
  );
}

/* ---------- coach: the confirmation ---------- */
export function Confirm({ plan, program, onConfirm, onBack, onCutSheet }: { plan: L.Plan; program: ResolvedProgram; onConfirm: () => void; onBack: () => void; onCutSheet: () => void }) {
  const rows = useMemo(() => programRows(program), [program]);
  const sets = Math.round(program.analytics.weeks.reduce((s, w) => s + w.totalSets, 0));
  const checks = program.warnings.filter((w) => w.severity !== 'info');
  let start = 1;
  const firstWeek = plan.cycles.map((c) => { const from = start; start += c.weeks; return from; });
  const span = (i: number) => (plan.cycles[i]!.weeks === 1 ? `Week ${firstWeek[i]}` : `Weeks ${firstWeek[i]}–${firstWeek[i]! + plan.cycles[i]!.weeks - 1}`);
  return (
    <div className="wrap col">
      <div className="row" style={{ justifyContent: 'space-between' }}><span className="mut">Programs / {plan.name}</span><button className="btn q" onClick={onBack}>Back to the exercises</button></div>
      <PartNav part={3} can={[true, true, true]} onGo={(p) => (p === 1 ? onCutSheet() : p === 2 ? onBack() : undefined)} />
      <div><div className="eye">Part 3 of 3</div><h1 className="d">Confirm the program</h1></div>
      <p className="mut" style={{ margin: 0, maxWidth: 760 }}>Read the whole program back: the settings from the cut sheet and the exercises you chose. Nothing is final, and nothing reaches a client, until you confirm.</p>
      <div className="tiles"><Tile n={program.weeks.length} l="weeks" /><Tile n={plan.cycles.length} l={plan.cycles.length === 1 ? 'cycle' : 'cycles'} /><Tile n={program.weeks.reduce((s, w) => s + w.sessions.length, 0)} l="workouts" /><Tile n={sets} l="working sets" /></div>
      <div className="sheet">
        <section>
          <h2><b>1</b>Settings<em>from the cut sheet</em></h2>
          <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Cycle</th><th>Cycle type</th><th>Weeks</th><th>Last week lighter</th><th>Training days</th></tr></thead>
            <tbody>{plan.cycles.map((c, i) => <tr key={c.id}><td><b>{i + 1} · {c.name}</b></td><td>{L.CYCLE_TYPES.find(([v]) => v === c.type)?.[1] ?? c.type}</td><td>{span(i)}</td><td>{c.lighter && c.weeks > 1 ? 'Yes' : 'No'}</td><td>{c.days.map((d) => L.DAY_LABEL[d.day]).join(', ')}</td></tr>)}</tbody></table></div>
        </section>
        <section>
          <h2><b>2</b>Workouts<em>the first week of each cycle</em></h2>
          {plan.cycles.map((c, i) => (
            <div key={c.id}>
              <h3>{i + 1} · {c.name}<span>{span(i).toLowerCase()}</span></h3>
              {c.days.map((d) => { const name = d.name.trim() || `${L.DAY_LABEL[d.day]} workout`; const lines = rows.filter((r) => r.week === firstWeek[i] && r.day === L.DAY_LABEL[d.day] && r.workout === name); return (
                <div key={d.day} className="pad col" style={{ gap: 6, borderTop: '1px solid var(--line3)' }}>
                  <div><b className="d" style={{ fontSize: 26, marginRight: 8 }}>{L.DAY_LABEL[d.day]} · {name}</b><span className="tag">{L.styleLabel(d.type)}</span><div className="mut">{L.structureText(d)}</div></div>
                  <div style={{ overflowX: 'auto' }}><table className="fixed"><colgroup><col style={{ width: '30%' }} /><col style={{ width: '10%' }} /><col style={{ width: '16%' }} /><col style={{ width: '16%' }} /><col style={{ width: '12%' }} /><col style={{ width: '16%' }} /></colgroup><thead><tr><th>Exercise</th><th>Sets</th><th>Reps</th><th>Weight or effort</th><th>Rest or clock</th><th>Each week</th></tr></thead>
                    <tbody>{lines.map((r, n) => <tr key={n}><td><b>{r.exercise}</b></td><td>{r.sets}</td><td>{r.reps}</td><td>{r.weight !== NA ? r.weight : r.howHard}</td><td>{r.rest !== NA ? r.rest : r.clock}</td><td>{r.weekly}</td></tr>)}</tbody></table></div>
                </div>); })}
            </div>))}
        </section>
        <section>
          <h2><b>3</b>Checks<em>what the program found when it read itself</em></h2>
          <div className="pad col" style={{ gap: 6 }}>
            {checks.length === 0 && program.advisories.length === 0 && <div>Nothing to check. The program can be followed as written.</div>}
            {checks.length > 0 && <><b>Things to check</b>{checks.map((w) => <div key={w.code + w.message}>{w.message}{w.count > 1 ? ` (${w.count} places)` : ''}</div>)}</>}
            {program.advisories.length > 0 && <><b>Good to know</b>{program.advisories.map((a) => <div key={a.code + a.subject}>{a.message} <span className="mut">{a.guideline}</span></div>)}</>}
          </div>
        </section>
      </div>
      <p className="mut" style={{ margin: 0 }}>Weights are worked out for the test client's best lifts. Change them on the client side, under You.</p>
      <div className="row" style={{ justifyContent: 'space-between', borderTop: '2px solid var(--line)', paddingTop: 16 }}>
        <div className="row"><button className="btn" onClick={onBack}>Back to the exercises</button><button className="btn q" onClick={onCutSheet}>Back to the cut sheet</button></div>
        <button className="btn p" onClick={onConfirm}>Confirm the program</button>
      </div>
    </div>
  );
}

/* ---------- coach: the built program ---------- */
export function Built({ program, onExcel, onSend, onEdit, note, sent = false }: { program: ResolvedProgram; onExcel: () => void; onSend: () => void; onEdit: () => void; note: string; sent?: boolean }) {
  const rows = useMemo(() => programRows(program).filter((r) => r.week === 1), [program]);
  const sets = Math.round(program.analytics.weeks.reduce((s, w) => s + w.totalSets, 0));
  const errors = program.warnings.filter((w) => w.severity !== 'info');
  return (
    <div className="wrap col">
      <span className="mut">Programs / {program.program.name}</span>
      <div><div className="eye">Confirmed · the final program</div><h1 className="d">{program.program.name} is ready</h1></div>
      <p className="mut" style={{ margin: 0 }}>The program file is made, with every setting and every exercise. File ID {program.contentHash.slice(0, 12)}. Print it from the Excel file, or send it to the client app.{sent ? ' This program is in the client app now.' : ''}</p>
      <div className="tiles"><Tile n={program.weeks.length} l="weeks" /><Tile n={new Set(program.weeks.map((w) => w.phaseId)).size} l="cycles" /><Tile n={program.weeks.reduce((s, w) => s + w.sessions.length, 0)} l="workouts" /><Tile n={sets} l="working sets" /></div>
      <div className="row"><button className="btn p" onClick={onSend}>Send to the client app</button><button className="btn" onClick={onExcel}>Download Excel file to print</button><button className="btn q" onClick={onEdit}>Edit the program</button></div>
      {note && <div role="status" className="card">{note}</div>}
      {errors.length > 0 && <div className="card col" style={{ border: '2px solid var(--accent)', gap: 4 }}><b>Things to check</b>{errors.map((w) => <div key={w.code + w.message}>{w.message}{w.count > 1 ? ` (${w.count} places)` : ''}</div>)}</div>}
      {program.advisories.length > 0 && <div className="card col" style={{ gap: 4 }}><b>Good to know</b>{program.advisories.map((a) => <div key={a.code + a.subject}>{a.message} <span className="mut">{a.guideline}</span></div>)}</div>}
      <h2 className="d">Week 1</h2>
      <div style={{ overflowX: 'auto' }} className="card"><table><thead><tr><th>Day</th><th>Exercise</th><th>Sets</th><th>Reps</th><th>Weight</th><th>Rest</th><th>Each week</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}><td>{r.day}</td><td>{r.exercise}</td><td>{r.sets}</td><td>{r.reps}</td><td>{r.weight}</td><td>{r.rest}</td><td>{r.weekly}</td></tr>)}</tbody></table></div>
      <p className="mut" style={{ margin: 0 }}>Weights are worked out for the test client's best lifts. Change them on the client side, under You.</p>
    </div>
  );
}

/* ---------- client: the workout runner ---------- */
const GROUPED = new Set(['superset', 'giant_set', 'circuit', 'complex', 'contrast']);
type Step = { kind: 'set'; bi: number; block: ResolvedBlock; item: ResolvedItem; set: ResolvedSet; n: number; of: number; rest: number } | { kind: 'clock'; bi: number; block: ResolvedBlock } | { kind: 'text'; bi: number; block: ResolvedBlock };
export function stepsFor(session: ResolvedSession): Step[] {
  const out: Step[] = [];
  session.blocks.forEach((block, bi) => {
    if (block.items.length === 0) { out.push({ kind: 'text', bi, block }); return; }
    if (block.timer.mode !== 'none') { out.push({ kind: 'clock', bi, block }); return; }
    if (GROUPED.has(block.format)) {
      const rounds = block.rounds ?? Math.max(...block.items.map((i) => i.sets.length));
      for (let r = 0; r < rounds; r += 1) block.items.forEach((item, ii) => { const set = item.sets[Math.min(r, item.sets.length - 1)]; if (set) out.push({ kind: 'set', bi, block, item, set, n: r + 1, of: rounds, rest: ii === block.items.length - 1 ? (block.restBetweenRoundsSeconds ?? set.restSeconds ?? 0) : 0 }); });
    } else for (const item of block.items) item.sets.forEach((set, si) => out.push({ kind: 'set', bi, block, item, set, n: si + 1, of: item.sets.length, rest: set.restSeconds ?? 0 }));
  });
  return out;
}

function Clock({ block, onDone }: { block: ResolvedBlock; onDone: (result: string) => void }) {
  const t = block.timer;
  const [startAt, setStartAt] = useState<number | null>(null);
  const [held, setHeld] = useState(0);
  const [result, setResult] = useState('');
  const running = startAt !== null;
  useTick(running);
  const elapsed = held + (running ? (Date.now() - startAt) / 1000 : 0);
  const windowLen = t.mode === 'emom' ? (t.everySeconds ?? 60) : (t.workSeconds ?? 0) + (t.restSeconds ?? 0);
  const total = t.mode === 'countdown' ? (t.durationSeconds ?? 0) : t.mode === 'stopwatch' ? (t.capSeconds ?? 0) : windowLen * (t.rounds ?? 1);
  const over = total > 0 && elapsed >= total;
  const rounds = t.rounds ?? 1;
  const round = Math.min(rounds, Math.floor(elapsed / Math.max(1, windowLen)) + 1);
  const inWindow = windowLen ? elapsed % windowLen : 0;
  const working = t.mode === 'emom' || inWindow < (t.workSeconds ?? 0);
  const face = t.mode === 'stopwatch' ? clock(elapsed) : t.mode === 'countdown' ? clock(total - elapsed) : clock((t.mode === 'emom' || working ? (t.mode === 'emom' ? windowLen : (t.workSeconds ?? 0)) : windowLen) - inWindow);
  const caption = t.mode === 'stopwatch' ? (t.capSeconds ? `Stop at ${clock(t.capSeconds)}` : 'Time so far') : t.mode === 'countdown' ? 'left' : t.mode === 'emom' ? `Round ${round} of ${rounds} · left in this window` : `Round ${round} of ${rounds} · ${working ? 'work' : 'rest'}`;
  const stop = () => { setHeld(elapsed); setStartAt(null); };
  return (
    <div className="col">
      <div className="eye">{BLOCK_FORMAT_LABELS[block.format].name} · {timerText(t)}</div>
      <div className="big" aria-live="off">{over ? '0:00' : face}</div>
      <div className="d" style={{ fontSize: 22, textAlign: 'center' }}>{over ? 'Time' : caption}</div>
      <div className="card col" style={{ gap: 6 }}>{block.roundScheme && <b>Reps each round: {block.roundScheme.join('-')}</b>}{block.items.map((i) => <div key={i.id} className="row" style={{ justifyContent: 'space-between' }}><b>{i.name}</b><span>{block.roundScheme ? '' : `${i.sets[0]?.reps.display ?? ''} · `}{i.sets[0]?.load.display || i.sets[0]?.intensity?.display || 'No weight'}</span></div>)}</div>
      <div className="row">{!running ? <button className="btn p" style={{ flex: 1 }} onClick={() => setStartAt(Date.now())}>{elapsed > 0 ? 'Go on' : 'Start the clock'}</button> : <button className="btn" style={{ flex: 1 }} onClick={stop}>Pause</button>}</div>
      <Field label={t.mode === 'stopwatch' ? 'Your result (the time is filled in when you finish)' : 'Your result: rounds, reps or distance'}><input value={result} onChange={(e) => setResult(e.target.value)} placeholder="Optional" /></Field>
      <button className="btn" onClick={() => { stop(); onDone(result || (t.mode === 'stopwatch' ? clock(elapsed) : 'Done')); }}>Finish this block</button>
    </div>
  );
}

export function Runner({ session, onFinish, onQuit }: { session: ResolvedSession; onFinish: (sets: SetLog[], results: string[]) => void; onQuit: () => void }) {
  const steps = useMemo(() => stepsFor(session), [session]);
  const [at, setAt] = useState(0);
  const [logs, setLogs] = useState<SetLog[]>([]);
  const [results, setResults] = useState<string[]>([]);
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const step = steps[at];
  const def = step?.kind === 'set' ? { reps: step.set.reps.value ?? step.set.reps.min ?? 0, lb: lb(step.set.load.kg) } : { reps: 0, lb: 0 };
  const [reps, setReps] = useState(def.reps); const [wt, setWt] = useState(def.lb); const [effort, setEffort] = useState(8);
  useEffect(() => { setReps(def.reps); setWt(def.lb); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  useTick(restEnd !== null);
  const go = (nextLogs = logs, nextResults = results) => { setRestEnd(null); if (at + 1 >= steps.length) onFinish(nextLogs, nextResults); else setAt(at + 1); };
  if (!step) return <div className="phone col"><div className="card">This workout has nothing to do.</div><button className="btn" onClick={onQuit}>Back</button></div>;
  const head = <div className="row" style={{ justifyContent: 'space-between' }}><button className="btn q" onClick={onQuit}>‹ Leave workout</button><span className="mut">Step {at + 1} of {steps.length}</span></div>;
  if (restEnd !== null) {
    const left = (restEnd - Date.now()) / 1000; const next = steps[at + 1];
    return (
      <div className="phone col">{head}<div className="eye">Rest</div><div className="big">{clock(left)}</div>
        <div className="card"><span className="mut">Up next</span><div><b>{next ? (next.kind === 'set' ? `${next.item.name} · set ${next.n} of ${next.of}` : BLOCK_FORMAT_LABELS[next.block.format].name) : 'Workout done'}</b></div></div>
        <div className="row"><button className="btn" style={{ flex: 1 }} onClick={() => setRestEnd(restEnd + 30000)}>Add 30 seconds</button><button className="btn" style={{ flex: 1 }} onClick={() => setRestEnd(restEnd - 30000)}>Take 30 off</button></div>
        <button className="btn p" onClick={() => go()}>{left <= 0 ? 'Rest is over. Go on' : 'Skip rest'}</button>
      </div>);
  }
  if (step.kind === 'text') return <div className="phone col">{head}<div className="eye">Block {step.bi + 1} of {session.blocks.length}</div><h1 className="d">{BLOCK_ROLE_LABELS[step.block.role]}</h1><div className="card">{step.block.notes ?? 'Follow your coach\'s instructions.'}</div><button className="btn p" onClick={() => go()}>Done</button></div>;
  if (step.kind === 'clock') return <div className="phone col">{head}<div className="eye">Block {step.bi + 1} of {session.blocks.length} · {BLOCK_ROLE_LABELS[step.block.role]}</div><Clock key={at} block={step.block} onDone={(r) => { const rs = [...results, `${BLOCK_FORMAT_LABELS[step.block.format].name}: ${r}`]; setResults(rs); go(logs, rs); }} /></div>;
  const timed = step.set.reps.seconds !== undefined;
  const done = () => { const nl = [...logs, { name: step.item.name, reps: timed ? 0 : reps, lb: wt, effort }]; setLogs(nl); if (step.rest > 0 && at + 1 < steps.length) { setRestEnd(Date.now() + step.rest * 1000); } else go(nl); };
  return (
    <div className="phone col">{head}
      <div className="eye">Block {step.bi + 1} of {session.blocks.length} · {BLOCK_ROLE_LABELS[step.block.role]}</div>
      <h1 className="d" style={{ fontSize: 44 }}>{step.item.name}</h1>
      <div style={{ border: '2px solid var(--accent)', padding: '12px 14px' }}><div className="eye">Set {step.n} of {step.of} · your target</div><div className="d" style={{ fontSize: 48 }}>{step.set.reps.display}{step.set.load.type !== 'none' ? ` · ${step.set.load.display}` : ''}</div>{step.set.load.basis && <div className="mut">{step.set.load.basis.replace(/\b1RM\b/g, 'max')}</div>}</div>
      <div className="row">{!timed && <div style={{ flex: 1 }}><Field label="Reps done"><Num label="Reps done" value={reps} onChange={setReps} /></Field></div>}<div style={{ flex: 1 }}><Field label="Weight used, lb"><Num label="Weight used in pounds" value={wt} onChange={setWt} /></Field></div></div>
      <Field label="How hard was it? 10 is all you had."><Seg label="Effort" options={[6, 7, 8, 9, 10] as const} value={effort} onPick={setEffort} /></Field>
      <button className="btn p" onClick={done}>{step.rest > 0 && at + 1 < steps.length ? 'Set done. Start rest' : 'Set done'}</button>
      {step.item.instructions.length > 0 && <details className="card"><summary>How to do it</summary><ol>{step.item.instructions.map((t, i) => <li key={i}>{t}</li>)}</ol></details>}
    </div>
  );
}

/* ---------- the app ---------- */
type Flat = { key: string; week: number; session: ResolvedSession; phase: string; deload: boolean };
export const flatten = (p: ResolvedProgram): Flat[] => p.weeks.flatMap((w) => w.sessions.map((s) => ({ key: `w${w.index}:${s.id}`, week: w.index, session: s, phase: w.phaseName, deload: w.deload })));

export function App({ catalog, initial }: { catalog: Exercise[]; initial?: Store }) {
  const [store, setStoreRaw] = useState<Store>(() => initial ?? load());
  const setStore = (s: Store) => { setStoreRaw(s); save(s); };
  const [mode, setMode] = useState<'coach' | 'client'>('coach');
  const [editing, setEditing] = useState<string | null>(null);
  const [builtId, setBuiltId] = useState<string | null>(null);
  const [tab, setTab] = useState<'today' | 'program' | 'progress' | 'you'>('today');
  const [running, setRunning] = useState<Flat | null>(null);
  const [pending, setPending] = useState<{ flat: Flat; sets: SetLog[]; results: string[] } | null>(null);
  const [note, setNote] = useState('');
  const [finish, setFinish] = useState({ effort: 7, note: '' });
  const cat = useMemo(() => ({ exercises: catalog }) as ExerciseCatalog, [catalog]);
  const compile = (plan: L.Plan, start: string) => compileProgram(L.toDraft(plan), L.toProfile(store.client, start), { catalog: cat });

  useEffect(() => { const t = (themes.themes as Record<string, Record<string, string | number>>)[store.client.theme] ?? themes.themes.gameday; const r = document.documentElement.style;
    for (const [k, v] of Object.entries(t)) r.setProperty(`--${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`, k === 'radius' ? `${v}px` : String(v)); }, [store.client.theme]);

  const upPlan = (p: L.Plan) => setStore({ ...store, plans: store.plans.some((x) => x.id === p.id) ? store.plans.map((x) => (x.id === p.id ? p : x)) : [...store.plans, p] });
  const plan = store.plans.find((p) => p.id === editing);
  const review = useMemo(() => { try { return plan && plan.part === 3 ? compile(plan, store.startDate ?? L.nextMonday()) : null; } catch (e) { return e instanceof Error ? e : new Error(String(e)); } }, [plan, store.client, store.startDate]); // eslint-disable-line react-hooks/exhaustive-deps
  const builtPlan = store.plans.find((p) => p.id === builtId);
  const built = useMemo(() => { try { return builtPlan ? compile(builtPlan, store.startDate ?? L.nextMonday()) : null; } catch (e) { return e instanceof Error ? e : new Error(String(e)); } }, [builtPlan, store.client, store.startDate]); // eslint-disable-line react-hooks/exhaustive-deps
  const activePlan = store.sent;
  const active = useMemo(() => { try { return activePlan ? compile(activePlan, store.startDate ?? L.nextMonday()) : null; } catch { return null; } }, [activePlan, store.client, store.startDate]); // eslint-disable-line react-hooks/exhaustive-deps
  const flat = useMemo(() => (active ? flatten(active) : []), [active]);
  const done = new Set(store.logs.map((l) => l.key));
  const next = flat.find((f) => !done.has(f.key));
  const lifted = store.logs.reduce((s, l) => s + l.tonnage, 0);

  async function excel(program: ResolvedProgram, blank = false) {
    setNote('Making the Excel file…');
    try {
      const data = new Blob([await buildProgramWorkbook(program, { catalog: cat, clientName: store.client.name }).xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const filename = `${program.program.name.replace(/[^\w -]+/g, '').trim() || 'program'}${blank ? ' (blank)' : ''}.xlsx`;
      const host = (window as unknown as { claude?: { use: (n: string) => Promise<{ save: (a: { filename: string; data: Blob }) => Promise<unknown> } | null> } }).claude;
      const downloads = host ? await host.use('downloads').catch(() => null) : null;
      if (downloads) { await downloads.save({ filename, data }); setNote(`Saved ${filename}.`); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setNote(`${filename} is ready. If nothing was saved, this page is not allowed to save files here.`);
    } catch (e) { setNote(`The Excel file could not be saved: ${e instanceof Error ? e.message : String(e)}`); }
  }

  const top = (
    <header className="row" style={{ justifyContent: 'space-between', padding: '10px 20px', borderBottom: '2px solid var(--line)' }}>
      <b className="d" style={{ color: 'var(--accent)', fontSize: 20 }}>{String((themes.themes as Record<string, { brandName: string }>)[store.client.theme]?.brandName ?? 'Fitness Applied')} · test build</b>
      <Seg label="Who you are testing as" options={['Coach', 'Client'] as const} value={mode === 'coach' ? 'Coach' : 'Client'} onPick={(v) => { setMode(v === 'Coach' ? 'coach' : 'client'); setRunning(null); setPending(null); }} />
    </header>);

  /* coach */
  if (mode === 'coach') {
    if (plan && plan.part === 3 && review) return <>{top}{review instanceof Error ? <div className="wrap col"><h1 className="d">This program could not be read back</h1><div className="card">{review.message}</div><button className="btn" onClick={() => upPlan({ ...plan, part: 2 })}>Back to the exercises</button></div>
      : <Confirm plan={plan} program={review} onBack={() => upPlan({ ...plan, part: 2 })} onCutSheet={() => upPlan({ ...plan, part: 1 })} onConfirm={() => { upPlan({ ...plan, built: true }); setEditing(null); setBuiltId(plan.id); setNote(''); window.scrollTo?.(0, 0); }} />}</>;
    if (plan) return <>{top}<Builder key={plan.id} plan={plan} setPlan={upPlan} catalog={catalog} note={note} onExit={() => { setEditing(null); setNote(''); }}
      onReview={() => { if (L.problems(plan, 2).length === 0) { upPlan({ ...plan, part: 3 }); setNote(''); window.scrollTo?.(0, 0); } }}
      onExcel={() => { try { void excel(compile(plan, store.startDate ?? L.nextMonday()), L.totals(plan).open > 0); } catch (e) { setNote(`The Excel file could not be made: ${e instanceof Error ? e.message : String(e)}`); } }} /></>;
    if (builtPlan && built) return <>{top}{built instanceof Error ? <div className="wrap col"><h1 className="d">This program could not be built</h1><div className="card">{built.message}</div><button className="btn" onClick={() => { upPlan({ ...builtPlan, part: 1 }); setEditing(builtPlan.id); setBuiltId(null); }}>Go back and fix it</button></div>
      : <Built program={built} note={note} sent={store.sent?.id === builtPlan.id} onExcel={() => excel(built)} onEdit={() => { upPlan({ ...builtPlan, part: 1 }); setEditing(builtPlan.id); setBuiltId(null); setNote(''); }} onSend={() => { setStore({ ...store, sent: JSON.parse(JSON.stringify(builtPlan)) as L.Plan, startDate: L.nextMonday(), logs: [] }); setMode('client'); setTab('today'); }} />}
      <div className="wrap"><button className="btn q" onClick={() => setBuiltId(null)}>‹ All programs</button></div></>;
    return <>{top}<div className="wrap col">
      <div className="row" style={{ justifyContent: 'space-between' }}><h1 className="d">Programs</h1><button className="btn p" onClick={() => { const p = L.newPlan(); upPlan(p); setEditing(p.id); }}>New program</button></div>
      {store.plans.length === 0 && <div className="card">No programs yet. Start one with New program. On the cut sheet you can fill in an example to test faster.</div>}
      {store.plans.map((p) => { const t = L.totals(p); return <div key={p.id} className="card row" style={{ justifyContent: 'space-between' }}>
        <div><b className="d" style={{ fontSize: 30 }}>{p.name || 'Not named yet'}</b><div className="mut">{p.weeks} weeks · {p.cycles.length} cycles · {t.workouts} workouts {store.sent?.id === p.id ? '· in the client app now' : ''}</div></div>
        <div className="row"><span className={`tag ${p.built ? 'done' : 'now'}`}>{p.built ? 'Confirmed' : p.part === 1 ? 'Draft · cut sheet' : p.part === 2 ? `Draft · ${t.chosen} of ${t.lines} exercises` : 'Draft · to confirm'}</span>{p.built && <button className="btn" onClick={() => { setBuiltId(p.id); setNote(''); }}>Open</button>}<button className="btn q" onClick={() => { setEditing(p.id); setNote(''); }}>Edit</button><button className="btn q" onClick={() => setStore({ ...store, plans: store.plans.filter((x) => x.id !== p.id) })}>Delete</button></div>
      </div>; })}
      <p className="mut">This is a test build. It has no accounts, so this browser plays both the coach and one test client. Everything you make stays in this browser.</p>
    </div></>;
  }

  /* client */
  if (running) return <>{top}<Runner key={running.key} session={running.session} onQuit={() => setRunning(null)} onFinish={(sets, results) => { setPending({ flat: running, sets, results }); setRunning(null); setFinish({ effort: 7, note: '' }); }} /></>;
  if (pending) { const tonnage = pending.sets.reduce((s, x) => s + x.reps * x.lb, 0); return <>{top}<div className="phone col">
    <div className="eye">Week {pending.flat.week}</div><h1 className="d">Workout done</h1>
    <div><div className="big" style={{ textAlign: 'left' }}>{tonnage.toLocaleString('en-US')}</div><b className="d" style={{ fontSize: 22 }}>lb lifted today</b></div>
    <div className="tiles"><Tile n={pending.sets.length} l="sets logged" /><Tile n={done.size + 1} l={`of ${flat.length} workouts`} /></div>
    {pending.results.length > 0 && <div className="card col" style={{ gap: 4 }}>{pending.results.map((r) => <div key={r}>{r}</div>)}</div>}
    <Field label="How hard was the whole workout? 10 is all you had."><Seg label="Workout effort" options={[6, 7, 8, 9, 10] as const} value={finish.effort} onPick={(v) => setFinish({ ...finish, effort: v })} /></Field>
    <Field label="Notes for you and your coach"><textarea rows={2} style={{ padding: 12 }} value={finish.note} onChange={(e) => setFinish({ ...finish, note: e.target.value })} /></Field>
    <button className="btn p" onClick={() => { setStore({ ...store, logs: [...store.logs, { key: pending.flat.key, week: pending.flat.week, name: pending.flat.session.name, sets: pending.sets, results: pending.results, tonnage, effort: finish.effort, note: finish.note, at: new Date().toISOString() }] }); setPending(null); setTab('today'); }}>Save workout</button>
  </div></>; }

  const tabs = <nav aria-label="Main" className="tabs">{(['today', 'program', 'progress', 'you'] as const).map((t) => <button key={t} aria-current={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'you' ? 'You' : t[0]!.toUpperCase() + t.slice(1)}</button>)}</nav>;
  if (!active && tab !== 'you') return <>{top}<div className="phone col"><h1 className="d">No program yet</h1><div className="card">Switch to Coach, build and confirm a program, and press “Send to the client app”. It will show up here.</div></div>{tabs}</>;
  return <>{top}<div className="phone col">
    {tab === 'today' && active && (next ? <>
      <div className="eye">{next.session.dayLabel} · Week {next.week} of {active.weeks.length}{next.deload ? ' · lighter week' : ''}</div>
      <h1 className="d">{next.session.name}</h1><div className="mut">{next.phase} · about {next.session.estimatedMinutes} minutes · {next.session.blocks.length} blocks</div>
      <button className="btn p" onClick={() => setRunning(next)}>Start workout</button>
      {next.session.blocks.map((b, i) => <div key={b.id} className="card row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}><span className="d" style={{ fontSize: 40, color: 'var(--accent)' }}>{i + 1}</span><div><div className="mut">{BLOCK_ROLE_LABELS[b.role]} · {BLOCK_FORMAT_LABELS[b.format].name}</div>{b.items.map((it) => <div key={it.id}><b>{it.name}</b> · {b.roundScheme ? b.roundScheme.join('-') : `${it.sets.length} × ${it.sets[0]?.reps.display ?? NA}`}{it.sets[0] && it.sets[0].load.type !== 'none' ? ` at ${it.sets[0].load.display}` : ''}</div>)}{b.timer.mode !== 'none' && <div className="mut">{timerText(b.timer)}</div>}</div></div>)}
      <p className="mut">In this test build the next workout is always ready, whatever the date.</p>
    </> : <><h1 className="d">Program finished</h1><div className="card">Every workout is logged. {lifted.toLocaleString('en-US')} lb lifted in all.</div></>)}
    {tab === 'program' && active && <>
      <div className="eye">Your program</div><h1 className="d">{active.program.name}</h1>
      <div><div className="big" style={{ textAlign: 'left' }}>{lifted.toLocaleString('en-US')}</div><b className="d" style={{ fontSize: 22 }}>lb lifted so far</b></div>
      <div className="tiles"><Tile n={`${done.size} / ${flat.length}`} l="workouts done" /><Tile n={active.weeks.length} l="weeks" /></div>
      {active.weeks.map((w) => { const d = w.sessions.filter((s) => done.has(`w${w.index}:${s.id}`)).length; return <div key={w.index} className="card row" style={{ justifyContent: 'space-between' }}><div><b className="d" style={{ fontSize: 26 }}>Week {w.index}</b> <span className="mut">{w.phaseName}{w.deload ? ' · lighter week' : ''}</span><div className="mut">{w.sessions.map((s) => s.dayLabel).join(' · ') || 'Rest week'}</div></div><span className={`tag ${d === w.sessions.length && d > 0 ? 'done' : next?.week === w.index ? 'now' : ''}`}>{d} of {w.sessions.length} done</span></div>; })}
    </>}
    {tab === 'progress' && active && <>
      <h1 className="d">Progress</h1>
      <div><div className="big" style={{ textAlign: 'left' }}>{lifted.toLocaleString('en-US')}</div><b className="d" style={{ fontSize: 22 }}>lb lifted so far</b></div>
      {store.logs.length === 0 && <div className="card">Finish a workout and it shows up here.</div>}
      {[...store.logs].reverse().map((l) => <div key={l.key} className="card col" style={{ gap: 4 }}><div className="row" style={{ justifyContent: 'space-between' }}><b>Week {l.week} · {l.name}</b><span className="mut">effort {l.effort} of 10</span></div><div>{l.tonnage.toLocaleString('en-US')} lb · {l.sets.length} sets</div>{l.results.map((r) => <div key={r} className="mut">{r}</div>)}{l.note && <div className="mut">“{l.note}”</div>}</div>)}
    </>}
    {tab === 'you' && <>
      <h1 className="d">You</h1>
      <Field label="Name"><input value={store.client.name} onChange={(e) => setStore({ ...store, client: { ...store.client, name: e.target.value } })} /></Field>
      <Field label="Age, for heart-rate zones"><Num label="Age" value={store.client.ageYears} min={13} onChange={(n) => setStore({ ...store, client: { ...store.client, ageYears: Math.round(n) } })} /></Field>
      <h2 className="d">Best lifts, lb</h2><p className="mut" style={{ margin: 0 }}>The most you can lift once. Set one to 0 and the program goes by effort for that lift.</p>
      {Object.entries(store.client.maxesLb).map(([id, v]) => <Field key={id} label={catalog.find((x) => x.id === id)?.name ?? id}><Num label={id} value={v} onChange={(n) => setStore({ ...store, client: { ...store.client, maxesLb: { ...store.client.maxesLb, [id]: n } } })} /></Field>)}
      <Field label="Look"><Seg label="Look" options={['gameday', 'fitness-applied', 'light'] as const} value={store.client.theme} onPick={(v) => setStore({ ...store, client: { ...store.client, theme: v } })} /></Field>
      <button className="btn q" onClick={() => setStore({ ...store, logs: [] })}>Clear my logged workouts</button>
      <button className="btn q" onClick={() => setStore(emptyStore())}>Erase everything in this test build</button>
    </>}
  </div>{tabs}</>;
}
