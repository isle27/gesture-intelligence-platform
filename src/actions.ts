import type { Hand } from './engine';

export class FistCounterGate {
  private neutralSince: number | undefined;
  private ready = false;
  private lastAction = -Infinity;

  update(hands: readonly Hand[], armed: boolean, time: number, cooldown: number) {
    if (!armed || !hands.length) {
      this.reset();
      return false;
    }
    if (hands.every(hand => hand.raw !== 'Closed_Fist')) {
      this.neutralSince ??= time;
      if (time - this.neutralSince >= 120) this.ready = true;
      return false;
    }
    this.neutralSince = undefined;
    if (!this.ready || time - this.lastAction < cooldown ||
        !hands.some(hand => hand.state.label === 'Closed_Fist' && hand.state.phase === 'Confirmed')) return false;
    this.ready = false;
    this.lastAction = time;
    return true;
  }

  reset() {
    this.neutralSince = undefined;
    this.ready = false;
  }
}
