export type TimeControl = 'Rapid' | 'Blitz' | 'Bullet';
export interface CalibrationSample {
  id: string;
  accuracy: number;
  referenceRating: number;
  timeControl: TimeControl;
  recordedAt: number;
}

const STORAGE_KEY = 'movelens-rating-calibration-v1';
const MIN_SAMPLES = 5;

export function loadCalibrationSamples(): CalibrationSample[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is CalibrationSample =>
      item && typeof item.id === 'string' && Number.isFinite(item.accuracy) &&
      item.accuracy >= 0 && item.accuracy <= 100 &&
      Number.isFinite(item.referenceRating) && item.referenceRating >= 100 && item.referenceRating <= 4000 &&
      ['Rapid', 'Blitz', 'Bullet'].includes(item.timeControl) && Number.isFinite(item.recordedAt)
    );
  } catch { return []; }
}

export function saveCalibrationSample(sample: Omit<CalibrationSample, 'id' | 'recordedAt'>): CalibrationSample[] {
  const samples = loadCalibrationSamples();
  const next = [...samples, { ...sample, id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, recordedAt: Date.now() }];
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { throw new Error('Could not save calibration data in this browser.'); }
  return next;
}

export interface CalibrationResult {
  estimate: number | null;
  sampleCount: number;
  ready: boolean;
  reason: string;
}

/** Fits a simple least-squares line to the user's own Chess.com reference games.
 * It is a personal comparison model, not Chess.com's formula or an official Elo estimator.
 */
export function calibrateRating(accuracy: number, samples: CalibrationSample[], timeControl: TimeControl = 'Rapid'): CalibrationResult {
  const relevant = samples.filter(s => s.timeControl === timeControl);
  if (relevant.length < MIN_SAMPLES) return { estimate: null, sampleCount: relevant.length, ready: false, reason: `Add ${MIN_SAMPLES - relevant.length} more ${timeControl} reference game${MIN_SAMPLES - relevant.length === 1 ? '' : 's'} to enable calibration.` };
  const meanX = relevant.reduce((sum, s) => sum + s.accuracy, 0) / relevant.length;
  const meanY = relevant.reduce((sum, s) => sum + s.referenceRating, 0) / relevant.length;
  const variance = relevant.reduce((sum, s) => sum + (s.accuracy - meanX) ** 2, 0);
  if (variance < 4) return { estimate: null, sampleCount: relevant.length, ready: false, reason: 'Your reference games have too little accuracy variation. Add games with different accuracy scores.' };
  const covariance = relevant.reduce((sum, s) => sum + (s.accuracy - meanX) * (s.referenceRating - meanY), 0);
  const slope = covariance / variance;
  const intercept = meanY - slope * meanX;
  const predicted = intercept + slope * Math.max(0, Math.min(100, accuracy));
  const minRating = Math.min(...relevant.map(s => s.referenceRating));
  const maxRating = Math.max(...relevant.map(s => s.referenceRating));
  return { estimate: Math.round(Math.max(minRating, Math.min(maxRating, predicted))), sampleCount: relevant.length, ready: true, reason: `Personal ${timeControl} calibration from ${relevant.length} reference games.` };
}

export function clearCalibrationSamples(): void { localStorage.removeItem(STORAGE_KEY); }
