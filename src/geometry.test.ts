import { describe, expect, it } from 'vitest';
import { GestureState, pinchRatio, projectX, smooth } from './geometry';

describe('landmark geometry', () => {
  it('mirrors display coordinates involutively', () => {
    expect(projectX(projectX(.2, true), true)).toBeCloseTo(.2);
    expect(projectX(.2, false)).toBe(.2);
  });
  it('normalizes pinch by palm scale', () => {
    const points = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
    points[9].y = 1;
    points[17].x = .5;
    points[8].y = .25;
    expect(pinchRatio(points, 2)).toBe(.25);
    expect(pinchRatio(points.map(p => ({ ...p, x: p.x * .2, y: p.y * .2 })), 2)).toBe(.25);
  });
  it('uses elapsed time in smoothing', () => {
    expect(smooth([{ x: 0, y: 0, z: 0 }], [{ x: 1, y: 0, z: 0 }], 50, 50)[0].x).toBeCloseTo(1 - Math.exp(-1));
  });
});

it('confirms once, retains using hysteresis, and resets and cools down after tracking loss', () => {
  const state = new GestureState();
  const update = (t: number, score = .9) => state.update('Closed_Fist', score, t, .72, 170, 450);
  expect(update(0)).toBe(false);
  expect(update(169)).toBe(false);
  expect(update(170)).toBe(true);
  expect(update(250, .65)).toBe(false);
  expect(state.phase).toBe('Active');
  state.reset('Tracking lost', 260);
  expect(update(700)).toBe(false);
  expect(state.phase).toBe('Cooldown');
  expect(update(710)).toBe(false);
  expect(update(880)).toBe(true);
});
