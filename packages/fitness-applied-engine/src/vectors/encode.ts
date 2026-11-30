/*
  Column encoding: every column of a record becomes a fixed slice of one
  numeric vector, in an order and width recorded by a manifest.

    onehot        one slot per vocabulary value, exactly one is 1
    multihot      one slot per vocabulary value, any number are 1
    distribution  one slot per vocabulary value, shares that sum to 1
    ordinal       one slot, value index / (n − 1)
    numeric       one slot, scaled into 0–1 (linear or log), clipped
    boolean       one slot, 0 or 1
    embedding     not in the structured vector — a separate text vector
    excluded      identity/provenance columns, listed so every column is accounted for

  The manifest hash changes whenever any column, vocabulary, order, width or
  weight changes, so stored vectors can be checked against the code reading them.
*/
import { createHash } from 'node:crypto';

export type ColumnSpec =
  | { name: string; kind: 'onehot' | 'multihot' | 'distribution'; vocab: readonly string[]; weight: number; get: (r: any) => unknown }
  | { name: string; kind: 'ordinal'; vocab: readonly string[]; weight: number; get: (r: any) => unknown }
  | { name: string; kind: 'numeric'; min: number; max: number; scale: 'linear' | 'log'; weight: number; get: (r: any) => unknown }
  | { name: string; kind: 'boolean'; weight: number; get: (r: any) => unknown }
  | { name: string; kind: 'embedding'; fields: string[]; get: (r: any) => unknown }
  | { name: string; kind: 'excluded'; reason: string };

export type ManifestColumn = {
  name: string;
  kind: ColumnSpec['kind'];
  offset: number;
  width: number;
  weight: number;
  labels?: string[];
  range?: { min: number; max: number; scale: 'linear' | 'log' };
  fields?: string[];
  reason?: string;
};

export type VectorManifest = {
  schema: 'fitness-applied-vector-manifest-v1';
  entity: string;
  width: number;
  hash: string;
  columns: ManifestColumn[];
};

export type ColumnSet = { entity: string; columns: ColumnSpec[] };

export function buildManifest(set: ColumnSet): VectorManifest {
  let offset = 0;
  const columns: ManifestColumn[] = set.columns.map((c) => {
    switch (c.kind) {
      case 'onehot': case 'multihot': case 'distribution': {
        const m: ManifestColumn = { name: c.name, kind: c.kind, offset, width: c.vocab.length, weight: c.weight, labels: [...c.vocab] };
        offset += c.vocab.length;
        return m;
      }
      case 'ordinal': { const m: ManifestColumn = { name: c.name, kind: c.kind, offset, width: 1, weight: c.weight, labels: [...c.vocab] }; offset += 1; return m; }
      case 'numeric': { const m: ManifestColumn = { name: c.name, kind: c.kind, offset, width: 1, weight: c.weight, range: { min: c.min, max: c.max, scale: c.scale } }; offset += 1; return m; }
      case 'boolean': { const m: ManifestColumn = { name: c.name, kind: c.kind, offset, width: 1, weight: c.weight }; offset += 1; return m; }
      case 'embedding': return { name: c.name, kind: c.kind, offset: -1, width: 0, weight: 0, fields: c.fields };
      case 'excluded': return { name: c.name, kind: c.kind, offset: -1, width: 0, weight: 0, reason: c.reason };
    }
  });
  const body = { schema: 'fitness-applied-vector-manifest-v1' as const, entity: set.entity, width: offset, columns };
  const hash = createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 16);
  return { ...body, hash };
}

const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

function scaleNumeric(value: number, min: number, max: number, scale: 'linear' | 'log'): number {
  if (!Number.isFinite(value)) return 0;
  const v = Math.min(max, Math.max(min, value));
  if (scale === 'log') return Math.log1p(v - min) / Math.log1p(max - min);
  return max === min ? 0 : (v - min) / (max - min);
}

function unscaleNumeric(x: number, min: number, max: number, scale: 'linear' | 'log'): number {
  if (scale === 'log') return Math.expm1(x * Math.log1p(max - min)) + min;
  return min + x * (max - min);
}

export class EncodingError extends Error {}

/** Record → structured vector. Unknown vocabulary values throw: they mean the record or the vocabulary is wrong. */
export function encode(set: ColumnSet, manifest: VectorManifest, record: unknown): number[] {
  const out = new Array<number>(manifest.width).fill(0);
  set.columns.forEach((c, i) => {
    const m = manifest.columns[i]!;
    if (c.kind === 'embedding' || c.kind === 'excluded') return;
    const raw = c.get(record);
    switch (c.kind) {
      case 'onehot': case 'multihot': {
        const values = asArray(raw);
        if (c.kind === 'onehot' && values.length > 1) throw new EncodingError(`${c.name}: one-hot column got ${values.length} values`);
        for (const v of values) {
          const at = c.vocab.indexOf(String(v));
          if (at < 0) throw new EncodingError(`${c.name}: "${String(v)}" is not in the vocabulary`);
          out[m.offset + at] = 1;
        }
        return;
      }
      case 'distribution': {
        const counts = (raw ?? {}) as Record<string, number>;
        const total = Object.values(counts).reduce((s, x) => s + (Number.isFinite(x) ? x : 0), 0);
        for (const [k, x] of Object.entries(counts)) {
          const at = c.vocab.indexOf(k);
          if (at < 0) throw new EncodingError(`${c.name}: "${k}" is not in the vocabulary`);
          out[m.offset + at] = total > 0 ? x / total : 0;
        }
        return;
      }
      case 'ordinal': {
        if (raw === undefined || raw === null) return;
        const at = c.vocab.indexOf(String(raw));
        if (at < 0) throw new EncodingError(`${c.name}: "${String(raw)}" is not in the vocabulary`);
        out[m.offset] = c.vocab.length > 1 ? at / (c.vocab.length - 1) : 0;
        return;
      }
      case 'numeric': out[m.offset] = typeof raw === 'number' ? scaleNumeric(raw, c.min, c.max, c.scale) : 0; return;
      case 'boolean': out[m.offset] = raw ? 1 : 0; return;
    }
  });
  return out;
}

/** Structured vector → readable columns (the inverse of encode, within rounding). */
export function decode(manifest: VectorManifest, vector: readonly number[]): Record<string, unknown> {
  if (vector.length !== manifest.width) throw new EncodingError(`vector width ${vector.length} ≠ manifest width ${manifest.width}`);
  const out: Record<string, unknown> = {};
  for (const m of manifest.columns) {
    const slice = vector.slice(m.offset, m.offset + m.width);
    switch (m.kind) {
      case 'onehot': { const i = slice.findIndex((x) => x > 0.5); out[m.name] = i >= 0 ? m.labels![i] : null; break; }
      case 'multihot': out[m.name] = m.labels!.filter((_, i) => slice[i]! > 0.5); break;
      case 'distribution': out[m.name] = Object.fromEntries(m.labels!.map((l, i) => [l, slice[i]!]).filter(([, x]) => (x as number) > 0)); break;
      case 'ordinal': out[m.name] = m.labels![Math.round(slice[0]! * (m.labels!.length - 1))]; break;
      case 'numeric': out[m.name] = unscaleNumeric(slice[0]!, m.range!.min, m.range!.max, m.range!.scale); break;
      case 'boolean': out[m.name] = slice[0]! > 0.5; break;
      default: break;
    }
  }
  return out;
}

function cosine(a: readonly number[], b: readonly number[], from = 0, to = a.length): number {
  let dot = 0; let na = 0; let nb = 0;
  for (let i = from; i < to; i += 1) { dot += a[i]! * b[i]!; na += a[i]! * a[i]!; nb += b[i]! * b[i]!; }
  if (na === 0 && nb === 0) return 1;
  if (na === 0 || nb === 0) return 0;
  return dot / Math.sqrt(na * nb);
}

export type ColumnSimilarity = { score: number; byColumn: Record<string, number> };

/**
 * Weighted per-column similarity: each column compared on its own (cosine for
 * vocabulary columns, 1 − |difference| for single slots), then averaged by
 * weight. Explainable: `byColumn` says which columns made two records alike.
 */
export function structuredSimilarity(manifest: VectorManifest, a: readonly number[], b: readonly number[], weights?: Partial<Record<string, number>>): ColumnSimilarity {
  let sum = 0; let wsum = 0;
  const byColumn: Record<string, number> = {};
  for (const m of manifest.columns) {
    if (m.width === 0) continue;
    const w = weights?.[m.name] ?? m.weight;
    if (w <= 0) continue;
    const s = m.width === 1 ? 1 - Math.abs(a[m.offset]! - b[m.offset]!) : cosine(a, b, m.offset, m.offset + m.width);
    byColumn[m.name] = s;
    sum += w * s; wsum += w;
  }
  return { score: wsum > 0 ? sum / wsum : 0, byColumn };
}

export function textSimilarity(a: readonly number[], b: readonly number[]): number {
  return cosine(a, b);
}

export const round = (x: number, dp = 4): number => Math.round(x * 10 ** dp) / 10 ** dp;
