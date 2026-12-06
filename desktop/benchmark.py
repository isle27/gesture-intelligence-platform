"""Measure native inference without triggering Windows actions."""
import argparse
from pathlib import Path
from statistics import median
from time import perf_counter, sleep
import json

import cv2
from inference import Camera, Recognizer, ROOT


def summarize(values):
    ordered = sorted(values)
    return {"median": round(median(ordered), 2), "p95": round(ordered[int(.95 * (len(ordered) - 1))], 2)} if ordered else None


def fixture(path, hands, width, height, frames):
    image = cv2.imread(str(path))
    if image is None:
        raise RuntimeError(f"Could not read {path}")
    image = cv2.resize(image, (width, height), interpolation=cv2.INTER_AREA)
    if hands == 2:
        left = cv2.resize(image, (width // 2, height))
        image = cv2.hconcat([left, cv2.flip(left, 1)])
    model = Recognizer(hands)
    try:
        model.recognize(image, perf_counter())
        start = perf_counter()
        pre, durations, counts, labels = [], [], [], {}
        for _ in range(frames):
            frame = model.recognize(image, perf_counter())
            pre.append(frame.preprocess_ms)
            durations.append(frame.inference_ms)
            counts.append(len(frame.result.hand_landmarks))
            key = "|".join(row[0].category_name for row in frame.result.gestures if row)
            labels[key] = labels.get(key, 0) + 1
        elapsed = perf_counter() - start
        return {"scenario": "static JPEG fixture", "size": [image.shape[1], height], "num_hands": hands,
                "frames": frames, "processing_fps": round(frames / elapsed, 2), "inference_ms": summarize(durations),
                "preprocessing_ms": summarize(pre), "exact_hand_count_frames": counts.count(hands), "raw_label_counts": labels}
    finally:
        model.close()


def camera(device, hands, width, height, seconds, backend="Media Foundation", codec="Auto"):
    pipeline = Camera(device, width, height, hands, backend, codec)
    start = perf_counter()
    try:
        while perf_counter() - start < seconds and not pipeline.closed.is_set():
            sleep(.05)
        image, captured, processed, skipped, latency = pipeline.snapshot()
        elapsed = perf_counter() - start
        return {"scenario": "camera", "device": device, "backend": backend, "codec_request": codec, "num_hands": hands, "seconds": round(elapsed, 2),
                "captured": captured, "processed": processed, "skipped": skipped,
                "camera_fps": round(captured / elapsed, 2), "inference_fps": round(processed / elapsed, 2),
                "inference_ms": summarize(latency), "actual_size": list(image.image.shape[1::-1]) if image else None,
                "error": pipeline.error}
    finally:
        pipeline.stop()
        pipeline.capture_thread.join(5)
        pipeline.inference_thread.join(5)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--fixture", type=Path, default=ROOT / "tests/fixtures/thumb.jpg")
    parser.add_argument("--camera", type=int)
    parser.add_argument("--backend", choices=("Media Foundation", "DirectShow"), default="Media Foundation")
    parser.add_argument("--codec", choices=("Auto", "MJPG", "YUY2"), default="Auto")
    parser.add_argument("--frames", type=int, default=40)
    parser.add_argument("--seconds", type=int, default=8)
    parser.add_argument("--hands", type=int, choices=(1, 2), default=1)
    parser.add_argument("--width", type=int, default=640)
    parser.add_argument("--height", type=int, default=480)
    args = parser.parse_args()
    if min(args.width, args.height, args.frames, args.seconds) < 1:
        parser.error("Dimensions, frames and seconds must be positive.")
    if args.camera is None:
        result = fixture(args.fixture, args.hands, args.width, args.height, args.frames)
    else:
        result = camera(args.camera, args.hands, args.width, args.height, args.seconds, args.backend, args.codec)
    print(json.dumps(result))
