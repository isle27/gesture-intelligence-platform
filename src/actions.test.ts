import { expect, it } from 'vitest';
import { FistCounterGate } from './actions';
import { GestureState } from './geometry';
import type { Hand } from './engine';

it('replays neutral, confirmation, hold, and absence without duplicate actions', () => {
  const gate = new FistCounterGate();
  const hand: Hand = {
    id: 1, side: 'Right', sideScore: .9, raw: 'None', points: [],
    state: new GestureState(), last: 0, pinched: false,
  };
  expect(gate.update([hand], true, 0, 450)).toBe(false);
  expect(gate.update([hand], true, 130, 450)).toBe(false);
  hand.raw = hand.state.label = 'Closed_Fist';
  hand.state.phase = 'Confirmed';
  expect(gate.update([hand], true, 300, 450)).toBe(true);
  expect(gate.update([hand], true, 900, 450)).toBe(false);
  gate.update([], true, 950, 450);
  expect(gate.update([hand], true, 1200, 450)).toBe(false);
});
