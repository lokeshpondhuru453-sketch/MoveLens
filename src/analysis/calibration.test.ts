import { describe, expect, it } from 'vitest';
import { calibrateRating, type CalibrationSample } from './calibration';
const samples: CalibrationSample[] = [
  [70, 1200], [75, 1300], [80, 1400], [85, 1500], [90, 1600],
].map(([accuracy, referenceRating], i) => ({ id: String(i), accuracy, referenceRating, timeControl: 'Rapid', recordedAt: i }));
describe('personal rating calibration', () => {
  it('does not estimate from fewer than five reference games', () => {
    expect(calibrateRating(82, samples.slice(0, 4)).estimate).toBeNull();
  });
  it('fits a personal estimate and keeps it within observed rating range', () => {
    const result = calibrateRating(82, samples);
    expect(result.ready).toBe(true);
    expect(result.estimate).toBe(1440);
    expect(calibrateRating(99, samples).estimate).toBe(1600);
  });
  it('keeps time controls separate', () => {
    expect(calibrateRating(82, samples, 'Blitz').estimate).toBeNull();
  });
});
