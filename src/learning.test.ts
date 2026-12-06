import { expect, it } from 'vitest';
import { features, predict, profileReport, type Example } from './learning';
import { rotation, spread } from './motion';

const points = Array.from({ length: 21 }, (_, i) => ({ x: .3 + i / 100, y: .4 + i / 80, z: 0 }));
it('normalizes scale and translation independently of hand position', () => {
  const moved = points.map(p => ({ x: p.x * 2 - .4, y: p.y * 2 - .5, z: p.z * 2 }));
  const base = features(points, 1.5, 'Right')!;
  features(moved, 1.5, 'Right')!.forEach((value, i) => expect(value).toBeCloseTo(base[i]));
});
it('rejects distant features and computes held-out results without resubstitution', () => {
  const sample = (label: string, value: number, session: string): Example =>
    ({ id: label + session, label, session, feature: Array(63).fill(value) });
  const train = [sample('Fist', 0, 'train'), sample('Palm', 1, 'train')];
  expect(predict(train, Array(63).fill(.5), 1)).toBe('None');
  const examples = [...train, sample('Fist', .1, 'test'), sample('Palm', .9, 'test')];
  expect(profileReport({ version: 1, method: 1, examples, holdout: 'test' }).macroF1).toBe(1);
});
it('requires several stable samples for paired movement and rotation', () => {
  const pair = [0, 1, 2, 3].map(i => ({ time: i * 60, ids: [1, 2] as const, separation: .25 + i * .05, palms: .12, open: true }));
  expect(spread(pair)).toBe('Spread');
  expect(spread(pair.map((s, i) => ({ ...s, separation: .4 - i * .05 })))).toBe('Contraction');
  expect(spread(pair.map((s, i) => ({ ...s, palms: .12 + i * .1 })))).toBeNull();
  expect(rotation(pair.map((s, i) => ({ time: s.time, palmScale: .1, open: true, angle: 2.75 + .4 * i })))).toBe('Clockwise');
});

