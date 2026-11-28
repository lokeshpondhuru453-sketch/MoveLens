import { describe, expect, it } from 'vitest';
import { calculateMoveAccuracy, calculateWinPercent, classifyMove } from './engine';

describe('win percentage conversion', () => {
  it('is 50% at an equal evaluation and symmetric around zero', () => {
    expect(calculateWinPercent(0)).toBe(50);
    expect(calculateWinPercent(200)).toBeCloseTo(100 - calculateWinPercent(-200), 8);
  });
  it('increases for a positive White evaluation', () => {
    expect(calculateWinPercent(100)).toBeGreaterThan(50);
  });
});

describe('move accuracy', () => {
  it('returns 100 for zero win-percentage loss (clamped)', () => expect(calculateMoveAccuracy(0)).toBe(100));
  it('decreases as win-percentage loss grows and never goes below zero', () => {
    expect(calculateMoveAccuracy(5)).toBeLessThan(calculateMoveAccuracy(1));
    expect(calculateMoveAccuracy(100)).toBe(0);
  });
});

describe('move classification priority', () => {
  const base = { loss: 0, isBest: false, great: false, book: false, brilliant: false, missedPunish: false };
  it('uses the requested priority order', () => {
    expect(classifyMove({ ...base, book: true, brilliant: true, great: true })).toBe('Book');
    expect(classifyMove({ ...base, brilliant: true, great: true })).toBe('Brilliant');
    expect(classifyMove({ ...base, great: true })).toBe('Great');
    expect(classifyMove({ ...base, isBest: true })).toBe('Best');
    expect(classifyMove({ ...base, missedPunish: true, loss: 7 })).toBe('Miss');
  });
  it('classifies by win percentage loss thresholds', () => {
    expect(classifyMove({ ...base, loss: 0 })).toBe('Excellent');
    expect(classifyMove({ ...base, loss: 3 })).toBe('Good');
    expect(classifyMove({ ...base, loss: 7 })).toBe('Inaccuracy');
    expect(classifyMove({ ...base, loss: 15 })).toBe('Mistake');
    expect(classifyMove({ ...base, loss: 25 })).toBe('Blunder');
  });
});

