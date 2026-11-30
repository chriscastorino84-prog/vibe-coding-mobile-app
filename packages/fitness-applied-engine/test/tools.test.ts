import { describe, expect, it } from 'vitest';
import { bpmRange, HR_ZONES, hrMax } from '../src/tools/heartRate.js';
import { DEFAULT_ROUNDING, roundLoad } from '../src/tools/rounding.js';
import { estimateOneRm, percentForReps, percentForRpe, rpeForPercent } from '../src/tools/strength.js';
import { formatDistance, formatLoad, formatPace, fromKg, paceToUnit, toKg, toMetres } from '../src/tools/units.js';

describe('units', () => {
  it('converts load both ways', () => {
    expect(toKg(225, 'lb')).toBeCloseTo(102.06, 2);
    expect(fromKg(100, 'lb')).toBeCloseTo(220.46, 2);
    expect(formatLoad(toKg(225, 'lb'), 'lb')).toBe('225 lb');
  });
  it('formats distances in the reader\'s units', () => {
    expect(formatDistance(toMetres(0.25, 'mi'), 'mi')).toBe('0.25 mi');
    expect(formatDistance(400, 'km')).toBe('400 m');
    expect(formatDistance(5000, 'km')).toBe('5 km');
  });
  it('converts pace between units', () => {
    expect(formatPace(paceToUnit(300, 'km', 'mi'), 'mi')).toBe('8:03 /mi');
  });
});

describe('strength', () => {
  it('Epley, Brzycki and Lander match their equations', () => {
    expect(estimateOneRm(100, 5, 'epley').oneRm).toBeCloseTo(116.67, 2);
    expect(estimateOneRm(100, 5, 'brzycki').oneRm).toBeCloseTo(112.5, 2);
    expect(estimateOneRm(100, 5, 'lander').oneRm).toBeCloseTo(113.71, 1);
  });
  it('a single is the 1RM for every formula', () => {
    for (const f of ['epley', 'brzycki', 'lander', 'lombardi', 'oconner'] as const) expect(estimateOneRm(150, 1, f).oneRm).toBeCloseTo(150, 0);
  });
  it('reps in reserve raise the reps-to-failure used', () => {
    const e = estimateOneRm(100, 5, 'epley', { rpe: 8 });
    expect(e.repsToFailure).toBe(7);
    expect(e.oneRm).toBeCloseTo(123.33, 2);
  });
  it('blended averages the formulas valid for the rep count and flags high reps as less reliable', () => {
    expect(estimateOneRm(100, 5).note).toMatch(/^Mean of/);
    expect(estimateOneRm(60, 14).reliable).toBe(false);
  });
  it('RTS RPE chart values', () => {
    expect(percentForRpe(1, 10).percent).toBeCloseTo(1, 3);
    expect(percentForRpe(5, 8).percent).toBeCloseTo(0.811, 3);
    expect(percentForRpe(3, 9.5).percent).toBeCloseTo(0.907, 3);
    expect(percentForRpe(12, 6).percent).toBeCloseTo(0.574, 3);
  });
  it('off-chart RPE falls back to the equation with reps in reserve', () => {
    expect(percentForRpe(15, 7).method).toBe('blended-equation-with-rir');
  });
  it('rpeForPercent inverts the chart', () => {
    expect(rpeForPercent(5, 0.811)).toBe(8);
    expect(rpeForPercent(3, 0.92)).toBe(10);
  });
  it('percentForReps decreases with reps', () => {
    expect(percentForReps(1)).toBeGreaterThan(percentForReps(5));
    expect(percentForReps(5)).toBeGreaterThan(percentForReps(10));
  });
});

describe('heart rate', () => {
  it('max heart rate formulas', () => {
    expect(hrMax('tanaka', { ageYears: 40 })!.bpm).toBe(180);
    expect(hrMax('fox', { ageYears: 40 })!.bpm).toBe(180);
    expect(hrMax('tanaka', {})).toBeNull();
    expect(hrMax('tanaka', { ageYears: 40, measuredHrMax: 191 })!.bpm).toBe(191);
  });
  it('Karvonen uses heart-rate reserve when resting HR is known', () => {
    expect(bpmRange(180, HR_ZONES[2], 60)).toEqual({ low: 132, high: 144, method: 'karvonen' });
    expect(bpmRange(180, HR_ZONES[2])).toEqual({ low: 108, high: 126, method: 'percent_hr_max' });
  });
});

describe('rounding', () => {
  it('rounds barbell loads to plate jumps in the client\'s unit', () => {
    expect(fromKg(roundLoad(toKg(227, 'lb'), 'lb', ['barbell']).kg, 'lb')).toBeCloseTo(225, 5);
    expect(roundLoad(101.2, 'kg', ['barbell']).kg).toBeCloseTo(100, 5);
    expect(fromKg(roundLoad(toKg(227, 'lb'), 'lb', ['barbell'], 'up').kg, 'lb')).toBeCloseTo(230, 5);
  });
  it('snaps kettlebells to real bell sizes', () => {
    expect(roundLoad(21, 'kg', ['kettlebell']).kg).toBe(20);
    expect(roundLoad(21, 'kg', ['kettlebell'], 'up').kg).toBe(22);
    expect(roundLoad(21, 'kg', ['kettlebell'], 'down').kg).toBe(20);
    expect(DEFAULT_ROUNDING.kettlebell.lb).toContain(53);
  });
});
