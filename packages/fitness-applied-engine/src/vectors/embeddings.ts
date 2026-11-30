/*
  Text embeddings (the meaning-based layer).

  Computed at build time for catalog text; a server endpoint embeds free-text
  searches at run time with the same provider and model. Two providers:

    local  deterministic feature hashing of words and word pairs. No network,
           no cost, stable across runs — used for tests and offline builds.
           It matches shared vocabulary, not meaning; use `http` for real search.
    http   any OpenAI-compatible /embeddings endpoint, configured by
           EMBEDDINGS_URL, EMBEDDINGS_API_KEY and EMBEDDINGS_MODEL. The key is
           read from the environment at build time and never shipped.
*/
import { createHash } from 'node:crypto';

export type EmbeddingProvider = {
  provider: string;
  model: string;
  dimensions: number;
  embed(texts: string[]): Promise<number[][]>;
};

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'your', 'you', 'with', 'on', 'in', 'at', 'for', 'is', 'it', 'as', 'this', 'that', 'be', 'up', 'by', 'from', 'into']);

function tokens(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length > 1 && !STOP.has(t))
    .map((t) => (t.length > 4 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t));
}

function l2(v: number[]): number[] {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return n === 0 ? v : v.map((x) => x / n);
}

export function localHashingProvider(dimensions = 256): EmbeddingProvider {
  return {
    provider: 'local-hashing',
    model: `fh-uni-bi-v1-${dimensions}`,
    dimensions,
    async embed(texts) {
      return texts.map((text) => {
        const v = new Array<number>(dimensions).fill(0);
        const t = tokens(text);
        const features = [...t, ...t.slice(1).map((x, i) => `${t[i]}_${x}`)];
        for (const f of features) {
          const h = createHash('md5').update(f).digest();
          const slot = h.readUInt32LE(0) % dimensions;
          const sign = (h[4]! & 1) === 0 ? 1 : -1;
          v[slot]! += sign * (f.includes('_') ? 0.5 : 1);
        }
        return l2(v);
      });
    },
  };
}

export function httpProvider(env: Record<string, string | undefined> = process.env): EmbeddingProvider {
  const url = env.EMBEDDINGS_URL;
  const key = env.EMBEDDINGS_API_KEY;
  const model = env.EMBEDDINGS_MODEL;
  const dimensions = Number(env.EMBEDDINGS_DIMENSIONS ?? 0);
  if (!url || !key || !model || !dimensions) throw new Error('http embeddings need EMBEDDINGS_URL, EMBEDDINGS_API_KEY, EMBEDDINGS_MODEL and EMBEDDINGS_DIMENSIONS');
  return {
    provider: new URL(url).host,
    model,
    dimensions,
    async embed(texts) {
      const out: number[][] = [];
      for (let i = 0; i < texts.length; i += 96) {
        const batch = texts.slice(i, i + 96);
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, input: batch, dimensions }),
        });
        if (!res.ok) throw new Error(`embeddings request failed: ${res.status} ${await res.text()}`);
        const body = (await res.json()) as { data: Array<{ index: number; embedding: number[] }> };
        for (const d of body.data.sort((a, b) => a.index - b.index)) out.push(l2(d.embedding));
      }
      return out;
    },
  };
}

export function createEmbeddingProvider(kind: 'local' | 'http'): EmbeddingProvider {
  return kind === 'http' ? httpProvider() : localHashingProvider();
}
