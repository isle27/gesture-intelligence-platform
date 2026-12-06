import type { Frame, Reply, Request, Settings } from './protocol';

const frameDeadline = 1800;
const modelDeadline = 18000;
const inferenceWidth = 512;

export class CameraSession {
  private worker?: Worker;
  private stream?: MediaStream;
  private callback?: number;
  private stopped = false;
  private busy = false;
  private watchdog?: number;
  private ready = false;
  private recovered = false;
  frames = 0;
  skipped = 0;

  constructor(private video: HTMLVideoElement, private onFrame: (frame: Frame) => void,
    private onError: (error: string) => void, private onInterrupted: () => void = () => {}) {}

  async start(device: string, settings: Settings) {
    try {
      if (!navigator.mediaDevices) throw Error('Camera access requires localhost or HTTPS.');
      if (!this.video.requestVideoFrameCallback || !globalThis.createImageBitmap) throw Error('This browser lacks video frame transfer support.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
        deviceId: device ? { exact: device } : undefined,
        width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 },
      } });
      if (this.stopped) { stream.getTracks().forEach(track => track.stop()); return; }
      this.stream = stream;
      this.video.srcObject = stream;
      stream.getVideoTracks().forEach(track => track.onended = () => this.fail('Camera disconnected.'));
      await this.video.play();
      if (this.stopped) return;
      this.openWorker(settings);
      this.schedule(settings);
    } catch (error) {
      this.fail(String(error));
    }
  }

  private openWorker(settings: Settings) {
    const worker = new Worker(new URL('./inference.worker.ts', import.meta.url), { type: 'module' });
    this.worker = worker;
    this.ready = false;
    this.busy = false;
    this.watchdog = window.setTimeout(() => this.fail('The hand model did not initialize.'), modelDeadline);
    worker.onerror = event => { if (this.worker === worker) this.fail(event.message || 'Inference worker failed.'); };
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (this.worker !== worker || this.stopped) return;
      window.clearTimeout(this.watchdog);
      if (data.type === 'error') this.fail(data.message);
      if (data.type === 'ready') this.ready = true;
      if (data.type === 'result') {
        this.busy = false;
        this.onFrame(data.frame);
      }
    };
    const init: Request = { type: 'init', settings, base: new URL(import.meta.env.BASE_URL, location.href).href };
    worker.postMessage(init);
  }

  private schedule(settings: Settings) {
    this.callback = this.video.requestVideoFrameCallback(time => {
      if (this.stopped) return;
      this.schedule(settings);
      this.frames++;
      const worker = this.worker;
      if (!worker || !this.ready || this.busy) { this.skipped++; return; }
      this.busy = true;
      this.watchdog = window.setTimeout(() => {
        if (this.stopped || this.worker !== worker) return;
        if (this.recovered) { this.fail('Hand tracking stopped. Start the camera to retry.'); return; }
        this.recovered = true;
        this.onInterrupted();
        worker.terminate();
        try { this.openWorker(settings); }
        catch (error) { this.fail(String(error)); }
      }, frameDeadline);
      const width = this.video.videoWidth;
      void createImageBitmap(this.video, width > inferenceWidth ? {
        resizeWidth: inferenceWidth, resizeHeight: Math.round(inferenceWidth*this.video.videoHeight/width),
        resizeQuality: 'medium',
      } : undefined).then(image => {
        if (this.stopped || this.worker !== worker) { image.close(); return; }
        const frame: Request = { type: 'frame', image, time };
        try { worker.postMessage(frame, [image]); }
        catch (error) { image.close(); this.fail(String(error)); }
      }).catch(error => { if (this.worker === worker) this.fail(String(error)); });
    });
  }

  private fail(message: string) {
    if (this.stopped) return;
    this.stop();
    this.onError(message);
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    window.clearTimeout(this.watchdog);
    if (this.callback !== undefined) this.video.cancelVideoFrameCallback(this.callback);
    this.worker?.terminate();
    this.worker = undefined;
    this.stream?.getTracks().forEach(track => { track.onended = null; track.stop(); });
    if (this.video.srcObject === this.stream) this.video.srcObject = null;
  }
}
