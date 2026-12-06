import { expect, it } from 'vitest';
import { evaluate } from './evaluation';
it('counts misses and avoids reporting macro F1 when a label is untested', () => {
  const result = evaluate([
    { expected: 'Fist', predicted: 'None', expectedHands: 1, detectedHands: 0 },
    { expected: 'Fist', predicted: 'Fist', expectedHands: 1, detectedHands: 1 },
    { expected: 'None', predicted: 'Fist', expectedHands: 1, detectedHands: 1 },
  ], ['Fist', 'Palm']);
  expect(result.perGesture[0]).toMatchObject({ support: 2, tp: 1, f1: .5 });
  expect(result.detection).toEqual({ successes: 2, trials: 3 });
  expect(result.unknownRejection).toEqual({ successes: 0, trials: 1 });
  expect(result.macroF1).toBeNull();
});
