import type { DistanceUnit, LoadUnit } from '../ontology/vocabularies.js';

export const LB_PER_KG = 2.2046226218;
const METRES: Record<DistanceUnit, number> = { m: 1, km: 1000, mi: 1609.344, yd: 0.9144, ft: 0.3048 };

export const toKg = (value: number, unit: LoadUnit): number => (unit === 'kg' ? value : value / LB_PER_KG);
export const fromKg = (kg: number, unit: LoadUnit): number => (unit === 'kg' ? kg : kg * LB_PER_KG);
export const toMetres = (value: number, unit: DistanceUnit): number => value * METRES[unit];
export const fromMetres = (m: number, unit: DistanceUnit): number => m / METRES[unit];

/** The everyday short-distance unit that goes with a long-distance preference. */
export const shortDistanceUnit = (unit: DistanceUnit): DistanceUnit => (unit === 'mi' || unit === 'yd' || unit === 'ft' ? 'yd' : 'm');

export function formatLoad(kg: number, unit: LoadUnit): string {
  const v = fromKg(kg, unit);
  const shown = Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1).replace(/\.0$/, '');
  return `${shown} ${unit}`;
}

export function formatDistance(m: number, unit: DistanceUnit): string {
  if (unit === 'km' || unit === 'mi') {
    const long = fromMetres(m, unit);
    // Miles read naturally down to a tenth ("0.25 mi"); kilometres switch to metres under 1 km.
    if (long >= 0.995 || (unit === 'mi' && long >= 0.1)) return `${Number(long.toFixed(2))} ${unit}`;
    const short = shortDistanceUnit(unit);
    return `${Math.round(fromMetres(m, short))} ${short}`;
  }
  return `${Math.round(fromMetres(m, unit))} ${unit}`;
}

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return r ? `${m}:${String(r).padStart(2, '0')}` : `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

/** Pace per unit of distance, e.g. 300 s per km → "5:00 /km". */
export function formatPace(secondsPerUnit: number, unit: DistanceUnit): string {
  const s = Math.round(secondsPerUnit);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} /${unit}`;
}

export function paceToUnit(secondsPerUnit: number, from: DistanceUnit, to: DistanceUnit): number {
  return (secondsPerUnit / toMetres(1, from)) * toMetres(1, to);
}
