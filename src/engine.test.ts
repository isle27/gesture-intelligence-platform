import { expect, it } from 'vitest';
import type { GestureRecognizerResult } from '@mediapipe/tasks-vision';
import { HandEngine } from './engine';
import { defaults } from './protocol';

function frame(time: number, sizes: { x: number; side: string }[]) {
  const handedness = sizes.map(({ side }) => [{ categoryName: side, displayName: '', score: .9, index: 0 }]);
  const result: GestureRecognizerResult = {
    landmarks: sizes.map(({ x }) => Array.from({ length: 21 }, (_, i) => ({
      x: x + i * .002, y: .5 + i * .004, z: 0, visibility: 0,
    }))),
    worldLandmarks: [], gestures: sizes.map(() => []), handedness, handednesses: handedness,
  };
  return { result, time, latency: 0 };
}

it('retains association after output reordering and resets a temporarily absent track', () => {
  const engine = new HandEngine();
  const left = { x: .2, side: 'Left' }, right = { x: .7, side: 'Right' };
  const [a, b] = engine.update(frame(0, [left, right]), 1, defaults);
  expect(engine.update(frame(30, [right, left]), 1, defaults).map(h => h.id)).toEqual([b.id, a.id]);
  expect(engine.update(frame(60, []), 1, defaults)).toHaveLength(0);
  expect(a.state.phase).toBe('Tracking lost');
  expect(engine.update(frame(100, [left]), 1, defaults)[0].id).toBe(a.id);
  expect(engine.update(frame(500, [left]), 1, defaults)[0].id).not.toBe(a.id);
});
