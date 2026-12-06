"""Read-only OpenCV capture matrix. No inference, GUI rendering or Windows actions."""
import argparse
import json
from time import perf_counter

import cv2


def trial(device, backend, codec, width, height, seconds):
    source = cv2.VideoCapture(device, getattr(cv2, "CAP_" + backend))
    try:
        result = {"backend": backend, "device": device, "format_requested": codec,
                  "resolution_requested": [width,height]}
        if not source.isOpened():
            return {**result, "error": "Camera unavailable"}
        if codec != "Auto":
            source.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*codec))
        source.set(cv2.CAP_PROP_FRAME_WIDTH, width)
        source.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
        source.set(cv2.CAP_PROP_FPS, 30)
        count = 0
        start = perf_counter()
        while perf_counter() - start < seconds:
            ok, image = source.read()
            if not ok:
                break
            count += 1
        fourcc = int(source.get(cv2.CAP_PROP_FOURCC))
        return {**result, "read_frames": count, "read_fps": round(count / (perf_counter()-start), 2),
                "nominal_fps": source.get(cv2.CAP_PROP_FPS),
                "resolution_delivered": list(image.shape[1::-1]) if count and ok else None,
                "driver_fourcc": "".join(chr((fourcc >> shift) & 255) for shift in (0,8,16,24)),
                "driver_exposure": source.get(cv2.CAP_PROP_EXPOSURE)}
    finally:
        source.release()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--camera", type=int, default=0)
    parser.add_argument("--seconds", type=float, default=3)
    options = parser.parse_args()
    if options.seconds < .25:
        parser.error("Use at least a quarter second per trial.")
    for backend in ("DSHOW","MSMF"):
        for codec in ("Auto","MJPG"):
            for width,height in ((640,480),(1280,720),(320,240)):
                print(json.dumps(trial(options.camera,backend,codec,width,height,options.seconds)),flush=True)


if __name__ == "__main__":
    main()
