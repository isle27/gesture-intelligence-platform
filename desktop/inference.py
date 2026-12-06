"""Local native CPU inference and a single-slot capture pipeline."""
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from threading import Condition, Event, Thread
import sys
from time import perf_counter
from typing import Any

ROOT = Path(sys._MEIPASS) if getattr(sys, "frozen", False) else Path(__file__).resolve().parent.parent
MODEL = ROOT / "public" / "models" / "gesture_recognizer.task"


@dataclass(frozen=True)
class Frame:
    time: float
    aspect: float
    image: Any
    result: Any
    preprocess_ms: float
    inference_ms: float


class Recognizer:
    def __init__(self, hands: int):
        import cv2
        import mediapipe as mp
        self.cv2, self.mp = cv2, mp
        vision = mp.tasks.vision
        self.model = vision.GestureRecognizer.create_from_options(
            vision.GestureRecognizerOptions(
                base_options=mp.tasks.BaseOptions(model_asset_buffer=MODEL.read_bytes()),
                running_mode=vision.RunningMode.VIDEO,
                num_hands=hands,
                min_hand_detection_confidence=.6,
                min_hand_presence_confidence=.6,
                min_tracking_confidence=.6,
            )
        )
        self.last_timestamp = -1

    def recognize(self, image, timestamp: float):
        height, width = image.shape[:2]
        start = perf_counter()
        rgb = self.cv2.cvtColor(image, self.cv2.COLOR_BGR2RGB)
        input_image = self.mp.Image(image_format=self.mp.ImageFormat.SRGB, data=rgb)
        prepared = perf_counter()
        self.last_timestamp = max(self.last_timestamp + 1, int(timestamp * 1000))
        result = self.model.recognize_for_video(input_image, self.last_timestamp)
        return Frame(timestamp, width / height, image, result,
                     (prepared - start) * 1000, (perf_counter() - prepared) * 1000)

    def close(self):
        self.model.close()


class Camera:
    def __init__(self, device: int, width: int, height: int, hands: int, backend="DirectShow", codec="Auto"):
        self.device, self.width, self.height, self.hands = device, width, height, hands
        self.backend, self.codec = backend, codec
        self.closed = Event()
        self.changed = Condition()
        self.pending = None
        self.output = None
        self.error = None
        self.captured = self.processed = self.skipped = 0
        self.performance = deque(maxlen=240)
        self.capture_thread = Thread(target=self.capture, daemon=True)
        self.inference_thread = Thread(target=self.infer, daemon=True)
        self.capture_thread.start()
        self.inference_thread.start()

    def fail(self, message: str):
        if not self.closed.is_set():
            self.error = message
            self.stop()

    def capture(self):
        source = None
        try:
            import cv2
            source = cv2.VideoCapture(self.device, cv2.CAP_MSMF if self.backend == "Media Foundation" else cv2.CAP_DSHOW)
            if not source.isOpened():
                raise RuntimeError(f"Cannot open camera {self.device}. Check Windows camera permissions and device availability.")
            if self.codec in ("MJPG", "YUY2"):
                source.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*self.codec))
            source.set(cv2.CAP_PROP_FRAME_WIDTH, self.width)
            source.set(cv2.CAP_PROP_FRAME_HEIGHT, self.height)
            source.set(cv2.CAP_PROP_FPS, 30)
            while not self.closed.is_set():
                ok, image = source.read()
                if not ok:
                    raise RuntimeError("Camera stopped providing frames.")
                with self.changed:
                    self.captured += 1
                    self.skipped += self.pending is not None
                    self.pending = (image, perf_counter())
                    self.changed.notify()
        except Exception as error:
            self.fail(str(error))
        finally:
            if source is not None:
                source.release()

    def infer(self):
        model = None
        try:
            model = Recognizer(self.hands)
            while not self.closed.is_set():
                with self.changed:
                    self.changed.wait_for(lambda: self.pending is not None or self.closed.is_set())
                    if self.closed.is_set():
                        break
                    image, timestamp = self.pending
                    self.pending = None
                frame = model.recognize(image, timestamp)
                with self.changed:
                    self.output = frame
                    self.processed += 1
                    self.performance.append(frame.inference_ms)
        except Exception as error:
            self.fail(str(error))
        finally:
            if model:
                model.close()

    def snapshot(self):
        with self.changed:
            return self.output, self.captured, self.processed, self.skipped, tuple(self.performance)

    def stop(self):
        self.closed.set()
        with self.changed:
            self.pending = None
            self.changed.notify_all()

    def active(self):
        return self.capture_thread.is_alive() or self.inference_thread.is_alive()

