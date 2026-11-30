import type { Exercise, ExerciseCatalog } from '../ontology/exercise.js';
import { EXERCISE_COLUMNS } from './columns.js';
import { buildManifest, encode, round, structuredSimilarity, textSimilarity, type ColumnSimilarity, type VectorManifest } from './encode.js';
import type { EmbeddingProvider } from './embeddings.js';

export type ExerciseVectorStore = {
  schema: 'fitness-applied-exercise-vectors-v1';
  manifest: VectorManifest;
  embedding: { provider: string; model: string; dimensions: number; fields: string[] };
  ids: string[];
  structured: number[][];
  text: number[][];
};

export const exerciseManifest = (): VectorManifest => buildManifest(EXERCISE_COLUMNS);

export function encodeExercise(x: Exercise, manifest = exerciseManifest()): number[] {
  return encode(EXERCISE_COLUMNS, manifest, x);
}

export function exerciseText(x: Exercise): string {
  const cols = EXERCISE_COLUMNS.columns.filter((c) => c.kind === 'embedding');
  return cols.map((c) => String((c as { get: (r: Exercise) => unknown }).get(x))).join('. ');
}

export async function buildExerciseVectors(catalog: ExerciseCatalog, provider: EmbeddingProvider): Promise<ExerciseVectorStore> {
  const manifest = exerciseManifest();
  const structured = catalog.exercises.map((x) => encodeExercise(x, manifest).map((v) => round(v, 3)));
  const text = (await provider.embed(catalog.exercises.map(exerciseText))).map((v) => v.map((x) => round(x, 4)));
  return {
    schema: 'fitness-applied-exercise-vectors-v1',
    manifest,
    embedding: { provider: provider.provider, model: provider.model, dimensions: provider.dimensions, fields: ['name', 'aliases', 'cue', 'instructions'] },
    ids: catalog.exercises.map((x) => x.id),
    structured,
    text,
  };
}

export type SimilarExercise = { id: string; score: number; structured: ColumnSimilarity; text: number };

/** Hybrid similarity: structured columns (explainable) blended with text meaning. */
export function similarExercises(
  store: ExerciseVectorStore,
  id: string,
  options: { limit?: number; textWeight?: number; columnWeights?: Partial<Record<string, number>>; filter?: (id: string) => boolean } = {},
): SimilarExercise[] {
  const i = store.ids.indexOf(id);
  if (i < 0) throw new Error(`unknown exercise ${id}`);
  const alpha = options.textWeight ?? 0.2;
  const out: SimilarExercise[] = [];
  store.ids.forEach((other, j) => {
    if (j === i || (options.filter && !options.filter(other))) return;
    const s = structuredSimilarity(store.manifest, store.structured[i]!, store.structured[j]!, options.columnWeights);
    const t = textSimilarity(store.text[i]!, store.text[j]!);
    out.push({ id: other, score: (1 - alpha) * s.score + alpha * t, structured: s, text: t });
  });
  return out.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, options.limit ?? 10);
}

/** Free-text search against the text vectors (the server endpoint embeds the query with the same provider). */
export function searchByText(store: ExerciseVectorStore, queryVector: number[], limit = 10): Array<{ id: string; score: number }> {
  return store.ids.map((id, j) => ({ id, score: textSimilarity(queryVector, store.text[j]!) }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
}
