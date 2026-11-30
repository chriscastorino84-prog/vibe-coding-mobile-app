/*
  Builds the engine's exercise catalog, vectors and review report.

    npx tsx scripts/build-catalog.ts \
      --exercises ../../../data/yuhonas-exercises.json \
      --out ../../content/engine \
      [--embeddings local|http]

  Inputs not committed: free-exercise-db's exercises.json (public domain):
    curl -L -o yuhonas-exercises.json https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json
  The WOD lexicon and muscle table are read from scripts/wod-compiler/.
*/
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalog } from '../src/ontology/catalog.js';
import { AUTHORED_EXERCISES } from '../src/ontology/authored.js';
import { difficulty, MANUAL_LINKS, STANDALONE } from '../src/ontology/progressions.js';
import { buildExerciseVectors } from '../src/vectors/store.js';
import { createEmbeddingProvider } from '../src/vectors/embeddings.js';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const arg = (name: string, fallback?: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};

const exercisesPath = arg('exercises');
if (!exercisesPath) throw new Error('--exercises <free-exercise-db exercises.json> is required');
const outDir = resolve(arg('out', join(repo, 'content/engine'))!);
const embeddingKind = (arg('embeddings', 'local') as 'local' | 'http');

const catalogRecords = JSON.parse(readFileSync(resolve(exercisesPath), 'utf8'));
const lexicon = JSON.parse(readFileSync(join(repo, 'scripts/wod-compiler/movements.json'), 'utf8')).movements;
const muscleTable = JSON.parse(readFileSync(join(repo, 'scripts/wod-compiler/muscles.json'), 'utf8'));

const { catalog, report } = buildCatalog({ catalog: catalogRecords, lexicon, lexiconMuscles: muscleTable.movements, authored: AUTHORED_EXERCISES, generatedAt: new Date().toISOString() });
const provider = createEmbeddingProvider(embeddingKind);
const store = await buildExerciseVectors(catalog, provider);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'exercises.json'), `${JSON.stringify(catalog, null, 1)}\n`);
writeFileSync(join(outDir, 'exercise-vectors.json'), `${JSON.stringify(store)}\n`);
writeFileSync(join(outDir, 'catalog-report.json'), `${JSON.stringify(report, null, 1)}\n`);

const lines = [
  '# Exercise catalog review',
  '',
  `Generated ${catalog.generatedAt} · vocabulary ${catalog.vocabularyHash} · vector manifest ${store.manifest.hash} · embeddings ${store.embedding.provider}/${store.embedding.model} (${store.embedding.dimensions}d)`,
  '',
  `- Exercises: ${report.counts.exercises} (${report.counts.catalog} catalog + ${report.counts.lexiconStandalone} WOD-only movements + ${report.counts.authored} Fitness Applied authored; ${report.counts.lexiconMerged} WOD movements merged into catalog records)`,
  `- Easier/harder links: ${report.progressions.linked} of ${report.progressions.eligible} strength and conditioning exercises linked (derived, see progression-review.md); ${report.progressions.unlinked.length} unlinked`,
  `- Not exercises (handled as block structure): ${report.nonExercises.map((x) => x.id).join(', ')}`,
  `- Confidence: ${report.confidenceBuckets.high} high · ${report.confidenceBuckets.medium} medium · ${report.confidenceBuckets.low} low`,
  `- Records with review flags: ${report.needsReview.length}`,
  `- No movement pattern (isolation/trunk/stretch only): ${report.unpatterned.length}`,
  '',
  `## WOD movements linked to an exercise with different equipment (${report.lexiconEquipmentMismatch.length})`,
  '',
  '`split`: the equipment conflicts (e.g. barbell vs kettlebell), so the WOD movement became its own exercise. `merged`: a minor difference; the movement\'s aliases were added to the catalog exercise. Either way the link in `scripts/wod-compiler/movements.json` should be checked.',
  '',
  '| Movement | Linked exercise | Movement equipment | Exercise equipment | Action |',
  '|---|---|---|---|---|',
  ...report.lexiconEquipmentMismatch.map((m) => `| ${m.movement} | ${m.exercise} | ${m.movementEquipment.join(', ') || 'none'} | ${m.exerciseEquipment.join(', ') || 'none'} | ${m.action} |`),
  '',
  '## Lowest-confidence records (check these first)',
  '',
  '| Exercise | Confidence | Flags |',
  '|---|---|---|',
  ...report.needsReview.slice(0, 80).map((r) => `| ${r.name} (\`${r.id}\`) | ${r.confidence} | ${r.review.map((x) => `${x.column}: ${x.reason}`).join('; ')} |`),
  '',
];
writeFileSync(join(outDir, 'catalog-review.md'), lines.join('\n'));

// Easier/harder links for the owner to review.
const byId = new Map(catalog.exercises.map((x) => [x.id, x]));
const nm = (ids: string[]) => ids.map((i) => byId.get(i)?.name ?? i).join('; ') || '—';
const families = new Map<string, typeof catalog.exercises>();
for (const x of catalog.exercises) {
  if (x.progressionSource === 'none') continue;
  const key = x.patterns.length ? `${[...x.patterns].sort().join(' + ')}${x.vector !== 'none' ? ` (${x.vector})` : ''}` : `${(x.muscleGroups.primary[0] ?? 'other').replace(/_/g, ' ')} — single-joint and trunk work`;
  (families.get(key) ?? families.set(key, []).get(key)!).push(x);
}
const prog = [
  '# Easier and harder versions — for review',
  '',
  `Derived from the exercise vectors on ${catalog.generatedAt.slice(0, 10)}; nothing here has been confirmed by a person yet.`,
  'Within each family, exercises are listed from easiest to hardest by the engine\'s ranking (skill level, how stable the resistance is, one-sided work, fatigue, impact).',
  'To correct a link, edit `regressions` / `progressions` for that exercise and set `progressionSource` to `reviewed`.',
  '',
  `Linked: ${report.progressions.linked} of ${report.progressions.eligible}. Unlinked: ${report.progressions.unlinked.join(', ') || 'none'}.`,
  '',
  `Standalone (no easier or harder version in the catalog): ${Object.entries(STANDALONE).map(([id, why]) => `${byId.get(id)?.name ?? id} — ${why}`).join(' ')}`,
  `Hand-written links (${Object.keys(MANUAL_LINKS).length}): ${Object.keys(MANUAL_LINKS).map((id) => byId.get(id)?.name ?? id).join('; ')}.`,
  '',
];
for (const key of [...families.keys()].sort()) {
  const xs = families.get(key)!.sort((a, b) => difficulty(a) - difficulty(b) || a.name.localeCompare(b.name));
  prog.push(`## ${key} (${xs.length})`, '', '| Exercise | Level | Easier | Harder |', '|---|---|---|---|');
  for (const x of xs) prog.push(`| ${x.name} | ${x.skill} | ${nm(x.regressions)} | ${nm(x.progressions)} |`);
  prog.push('');
}
writeFileSync(join(outDir, 'progression-review.md'), prog.join('\n'));
console.log(JSON.stringify({ out: outDir, ...report.counts, buckets: report.confidenceBuckets, review: report.needsReview.length, progressions: { linked: report.progressions.linked, eligible: report.progressions.eligible, standalone: report.progressions.standalone, unlinked: report.progressions.unlinked.length, widened: report.progressions.widened }, manifest: store.manifest.hash, dims: store.manifest.width }, null, 2));
