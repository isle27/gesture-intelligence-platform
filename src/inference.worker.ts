import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';
import type { Reply, Request } from './protocol';

let model: GestureRecognizer | undefined;
function send(reply: Reply) { self.postMessage(reply); }
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    if (data.type === 'init') {
      const s = data.settings;
      const files = await FilesetResolver.forVisionTasks(new URL('wasm', data.base).href, true);
      model = await GestureRecognizer.createFromOptions(files, {
        baseOptions: { modelAssetPath: new URL('models/gesture_recognizer.task', data.base).href, delegate: 'CPU' },
        runningMode: 'VIDEO', numHands: s.hands, minHandDetectionConfidence: s.detection,
        minHandPresenceConfidence: s.detection, minTrackingConfidence: s.tracking,
      });
      send({ type: 'ready' });
      return;
    }
    try {
      if (!model) throw Error('Model is unavailable.');
      const start = performance.now();
      const result = model.recognizeForVideo(data.image, data.time);
      const { landmarks, handedness, gestures } = result;
      send({ type: 'result', frame: { result: { landmarks, handedness, gestures }, time: data.time, latency: performance.now() - start } });
    } finally {
      data.image.close();
    }
  } catch (error) {
    send({ type: 'error', message: String(error) });
  }
};
