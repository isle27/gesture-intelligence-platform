from importlib.metadata import distributions
from pathlib import Path
import sys

from PyInstaller.utils.hooks import collect_dynamic_libs

root = Path(SPECPATH).parent
datas = [
    (str(root / "public/models/gesture_recognizer.task"), "public/models"),
    (str(root / "public/kinetic.ico"), "public"),
    (str(root / "public/licenses/MediaPipe-LICENSE.txt"), "licenses"),
    (str(root / "public/licenses/MediaPipe-NOTICE.txt"), "licenses"),
]
python_license = Path(sys.base_prefix) / "LICENSE.txt"
if python_license.is_file():
    datas.append((str(python_license), "licenses/Python"))
for dist in distributions():
    name = dist.metadata.get("Name", "package")
    for item in dist.files or []:
        if any(part.lower().startswith(("license", "copying", "notice")) for part in item.parts):
            path = dist.locate_file(item)
            if path.is_file():
                datas.append((str(path), str(Path("licenses", name, *item.parts[:-1]))))

a = Analysis(
    [str(root / "desktop/app.py")],
    pathex=[str(root / "desktop")],
    binaries=collect_dynamic_libs("mediapipe"),
    datas=datas,
    hiddenimports=["pycaw.pycaw", "comtypes.client"],
)
# The application uses DirectShow camera capture and no FFmpeg video-file backend.
a.binaries = [entry for entry in a.binaries if not any(name in entry[0].lower() for name in ("opencv_videoio_ffmpeg", "portaudio64bit-asio"))]
a.datas = [entry for entry in a.datas if not any(name in entry[0].lower() for name in ("opencv_videoio_ffmpeg", "portaudio64bit-asio"))]
pyz = PYZ(a.pure)
exe = EXE(
    pyz, a.scripts, [], exclude_binaries=True, name="Kinetic Interface",
    console=False, upx=False, icon=str(root / "public/kinetic.ico"),
)
coll = COLLECT(exe, a.binaries, a.datas, upx=False, name="Kinetic Interface")

