import { createRoot } from 'react-dom/client';
import type { Exercise } from '../../../packages/fitness-applied-engine/src/ontology/exercise.ts';
import { App } from './App.tsx';

const root = createRoot(document.getElementById('root')!);
root.render(<div className="wrap">Loading the exercise list…</div>);
fetch('./exercises.json')
  .then((r) => { if (!r.ok) throw new Error(`The exercise list did not load (${r.status}).`); return r.json() as Promise<Exercise[]>; })
  .then((exercises) => root.render(<App catalog={exercises} />))
  .catch((e: unknown) => root.render(<div className="wrap"><h1 className="d">The app could not start</h1><p>{e instanceof Error ? e.message : String(e)} Reload the page to try again.</p></div>));
