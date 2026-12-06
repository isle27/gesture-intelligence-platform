import { GestureRecognizer } from '@mediapipe/tasks-vision';
import { GestureState, PinchState, pinchRatio, projectX, smooth, planar, type Point } from './geometry';
import { thumbEvidence } from './pose-evidence';
import type { Frame, Settings } from './protocol';

export type Hand = {
  id: number; side: string; sideScore: number; raw: string; score?: number; points: Point[];
  state: GestureState; last: number; pinched: boolean;
};

export class HandEngine {
  private tracks: Hand[] = [];
  private nextId = 1;
  private pinches = new WeakMap<Hand, PinchState>();
  events: { hand: number; label: string; latency: number; time: number }[] = [];

  update({ result, time }: Frame, aspect: number, s: Settings) {
    this.tracks = this.tracks.filter(track => time - track.last < 300);
    const used = new Set<Hand>();
    const detections = result.landmarks.map((points, index) => ({
      points, handedness: result.handedness[index]?.[0], raw: result.gestures[index]?.[0],
    }));
    const costs = detections.map(({ points, handedness }) => this.tracks.map(track =>
      planar(points[9], track.points[9], aspect) + (track.side === handedness?.categoryName ? 0 : .08)));
    const unmatched = .24;
    let assignment: number[] = [];
    let best = Number.POSITIVE_INFINITY;
    function match(index: number, chosen: number[], total: number) {
      if (index === detections.length) {
        if (total < best) { assignment = [...chosen]; best = total; }
        return;
      }
      match(index + 1, [...chosen, -1], total + unmatched);
      costs[index].forEach((cost, track) => {
        if (cost < unmatched && !chosen.includes(track)) match(index + 1, [...chosen, track], total + cost);
      });
    }
    match(0, [], 0);
    const visible = detections.map(({ points, handedness, raw }, index) => {
      const side = handedness?.categoryName ?? 'Unknown';
      let hand = this.tracks[assignment[index]];
      if (!hand) {
        hand = { id: this.nextId++, side, sideScore: 0, raw: 'None', points,
          state: new GestureState(), last: time, pinched: false };
        this.tracks.push(hand);
        this.pinches.set(hand,new PinchState());
      }
      used.add(hand);
      hand.points = time - hand.last > 275 ? points : smooth(hand.points, points, time - hand.last, s.smoothing);
      if (time - hand.last > 275) {
        hand.state.reset('Tracking lost', time);
        hand.pinched = false;
        this.pinches.get(hand)?.reset();
      }
      hand.last = time;
      hand.side = side;
      hand.sideScore = handedness?.score ?? 0;
      hand.raw = raw?.categoryName ?? 'None';
      hand.score = raw?.score;
      hand.pinched = this.pinches.get(hand)!.update(pinchRatio(points, aspect), time, s.pinch);
      const corroborated = (hand.score ?? 0) < s.confidence && thumbEvidence(points, aspect, hand.raw);
      const confirmed = hand.state.update(hand.raw, hand.score ?? 0, time, corroborated ? .5 : s.confidence,
        hand.raw === 'Thumb_Up' || hand.raw === 'Thumb_Down' ? Math.max(320,s.hold) : s.hold,s.cooldown);
      if (confirmed) {
        this.events.unshift({ hand: hand.id, label: hand.state.label, latency: performance.now() - hand.state.since, time });
        this.events.length = Math.min(this.events.length, 12);
      }
      return hand;
    });
    for (const track of this.tracks) {
      if (!used.has(track) && track.state.phase !== 'Tracking lost') {
        track.state.reset('Tracking lost', time);
        track.pinched = false;
        this.pinches.get(track)?.reset();
      }
    }
    return visible;
  }
}

export function overlay(canvas: HTMLCanvasElement, video: HTMLVideoElement, hands: Hand[], mirror: boolean) {
  if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
  if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#88ded0';
  ctx.fillStyle = '#c4fff2';
  ctx.lineWidth = 2;
  const x = (p: Point) => projectX(p.x, mirror) * canvas.width;
  const y = (p: Point) => p.y * canvas.height;
  for (const { points } of hands) {
    ctx.beginPath();
    for (const { start, end } of GestureRecognizer.HAND_CONNECTIONS) {
      ctx.moveTo(x(points[start]), y(points[start]));
      ctx.lineTo(x(points[end]), y(points[end]));
    }
    ctx.stroke();
    for (const p of points) {
      ctx.beginPath();
      ctx.arc(x(p), y(p), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
