import type { Point } from './geometry';
import { evaluate } from './evaluation';

export type Example = { id: string; session: string; label: string; feature: number[] };
export type Profile = { version: 1; examples: Example[]; method: 1 | 3; holdout: string };
export function features(points: readonly Point[], aspect: number, side: string) {
  if (points.length !== 21) return null;
  const wrist = points[0], palm = points[9];
  const dx = (palm.x - wrist.x) * aspect, dy = palm.y - wrist.y;
  const scale = Math.hypot(dx, dy);
  if (scale < .015 || !Number.isFinite(scale)) return null;
  return points.flatMap(p => {
    const x = (p.x - wrist.x) * aspect, y = p.y - wrist.y;
    return [(x * dy - y * dx) / scale ** 2 * (side === 'Left' ? -1 : 1), (x * dx + y * dy) / scale ** 2, (p.z - wrist.z) * aspect / scale];
  });
}
export function predict(examples: readonly Example[], feature: readonly number[], k: 1 | 3) {
  const nearest = examples.map(example => ({
    label: example.label,
    distance: Math.sqrt(example.feature.reduce((sum, value, i) => sum + (value - feature[i]) ** 2, 0) / feature.length),
  })).sort((a, b) => a.distance - b.distance);
  if (nearest.length < k || nearest[0].distance > .3) return 'None';
  const first = nearest[0];
  if (nearest.slice(0, k).filter(n => n.label === first.label).length <= k / 2) return 'None';
  const other = nearest.find(n => n.label !== first.label);
  return other && first.distance > other.distance * .82 ? 'None' : first.label;
}
export function profileReport(profile: Profile) {
  const train = profile.examples.filter(sample => sample.session !== profile.holdout);
  const test = profile.examples.filter(sample => sample.session === profile.holdout);
  const vocabulary = [...new Set(profile.examples.map(example => example.label))].filter(label => label !== 'None');
  return evaluate(test.map(sample => ({ expected: sample.label, predicted: predict(train, sample.feature, profile.method), expectedHands: 1, detectedHands: 1 })), vocabulary);
}
export function validProfile(input: unknown): input is Profile {
  if (!input || typeof input !== 'object') return false;
  const p = input as Profile;
  if (p.version !== 1 || p.method !== 1 && p.method !== 3 || typeof p.holdout !== 'string' || !Array.isArray(p.examples) || p.examples.length > 2000) return false;
  if (!p.examples.every(e => e && typeof e.id === 'string' && typeof e.session === 'string' &&
    typeof e.label === 'string' && e.label.length > 0 && e.label.length <= 32 && Array.isArray(e.feature) &&
    e.feature.length === 63 && e.feature.every(n => Number.isFinite(n)))) return false;
  if (new Set(p.examples.map(e => e.id)).size !== p.examples.length) return false;
  return p.examples.some(e => e.session === p.holdout) && p.examples.some(e => e.session !== p.holdout);
}
