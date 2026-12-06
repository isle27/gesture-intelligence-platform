import type { GestureRecognizerResult } from '@mediapipe/tasks-vision';

export const defaults = { hands: 1, detection: .6, tracking: .6, confidence: .72, hold: 170, smoothing: 45, pinch: .28, cooldown: 450 };
export type Settings = typeof defaults;
export type Frame = { result: Pick<GestureRecognizerResult, 'landmarks' | 'handedness' | 'gestures'>; time: number; latency: number };
export type Request = { type: 'init'; base: string; settings: Settings } | { type: 'frame'; image: ImageBitmap; time: number };
export type Reply = { type: 'ready' } | { type: 'result'; frame: Frame } | { type: 'error'; message: string };
