export type Point = { x: number; y: number; z: number };
export const projectX = (x: number, mirror: boolean) => mirror ? 1 - x : x;
export const planar = (a: Point, b: Point, aspect: number) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
export function pinchRatio(points: Point[], aspect: number) {
  const scale = (planar(points[0], points[9], aspect) + planar(points[5], points[17], aspect)) / 2;
  return scale > 1e-6 ? planar(points[4], points[8], aspect) / scale : Infinity;
}
export function smooth(old: Point[], next: Point[], elapsed: number, tau: number) {
  const alpha = tau > 0 ? 1 - Math.exp(-elapsed / tau) : 1;
  return next.map((point, i) => ({
    x: old[i].x + alpha * (point.x - old[i].x),
    y: old[i].y + alpha * (point.y - old[i].y),
    z: old[i].z + alpha * (point.z - old[i].z),
  }));
}

export class GestureState {
  phase = 'Idle';
  label = 'None';
  since = 0;
  released = -Infinity;
  update(label: string, score: number, time: number, threshold: number, hold: number, cooldown: number) {
    const retained = label === this.label && (this.phase === 'Confirmed' || this.phase === 'Active');
    const neutral = label === 'None' || score < threshold - (retained ? .12 : 0);
    if (retained && !neutral) {
      this.phase = 'Active';
    } else if (this.phase === 'Active' || this.phase === 'Confirmed') {
      this.reset('Released', time);
    } else if (time - this.released < cooldown) {
      this.phase = 'Cooldown';
    } else if (neutral) {
      this.phase = 'Idle';
      this.label = 'None';
    } else if (this.phase !== 'Candidate' || this.label !== label) {
      this.phase = 'Candidate';
      this.label = label;
      this.since = time;
    } else if (time - this.since >= hold) {
      this.phase = 'Confirmed';
      return true;
    }
    return false;
  }
  reset(phase: string, time: number) {
    this.phase = phase;
    this.label = 'None';
    this.released = time;
  }
}


export class PinchState {
  closed = false;
  private transition?: number;
  update(ratio: number, time: number, threshold: number) {
    const change = this.closed ? ratio > threshold * 1.35 : ratio < threshold;
    if (!change) { this.transition = undefined; return this.closed; }
    this.transition ??= time;
    if (time - this.transition >= (this.closed ? 38 : 45)) {
      this.closed = !this.closed;
      this.transition = undefined;
    }
    return this.closed;
  }
  reset() {
    this.closed = false;
    this.transition = undefined;
  }
}

export function smoothPointer(previous: Point, sample: Point, elapsed: number): Point {
  const travel = planar(previous, sample, 1);
  const tau = 15 + 55 * Math.exp(-travel * 35);
  const mix = 1 - Math.exp(-Math.max(1, elapsed) / tau);
  return { x: previous.x + mix * (sample.x - previous.x), y: previous.y + mix * (sample.y - previous.y), z: 0 };
}
