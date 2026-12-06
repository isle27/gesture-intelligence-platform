# Kinetic Interface for Windows

**Archived and unsupported.** This directory preserves native Windows source and historical build instructions. The supported edition is the [browser workstation](../README.md).

The browser edition remains a separate static PWA. The Windows edition owns a native OpenCV DirectShow capture, runs MediaPipe Tasks in a Python process with native TFLite inference, and calls Windows APIs directly. It uses no localhost service, web view, browser bridge, account or telemetry. Camera frames remain in memory.

## Selection

| Architecture | Tradeoff |
| --- | --- |
| Python + Tk + native MediaPipe Tasks | Direct use of the same FP16 Gesture Recognizer bundle. Tk is bundled with Python, and a small Win32 layer gives access to input, tray and Windows audio/display controls. The binary dependency set is larger than the shell. |
| Python + PySide6 | Also viable for native inference, with mature desktop widgets. Qt redistribution and packaging add a dependency layer that the initial native UI does not need. |
| Tauri + Rust | A small shell and direct system integration. A native MediaPipe C++ binding, sidecar, or validated replacement would be required for inference parity. A webview-only wrapper would reuse the browser inference path. |
| Web plus native companion | Can retain the richest existing web UI. Authentication, origin handling, and lifecycle become additional responsibilities when exposing local OS access. |
| ONNX Runtime | Useful as a candidate for a separately licensed hand model or validated conversion. The current bundle is a MediaPipe graph with TFLite assets and is not directly loadable as an ONNX model. |

CPU is used first. There is no measured GPU comparison. Camera capture and inference use distinct threads with a single transferable slot. When inference is busy, the newer frame replaces the pending one. The GUI reads the latest completed result without queuing image callbacks. Fixture speed, capture rate, actual inference throughput and model-call percentiles measure different things.

- [MediaPipe Python setup and packaging](https://developers.google.com/edge/mediapipe/solutions/setup_python)
- [OpenCV license](https://opencv.org/license/)
- [Microsoft SendInput and UIPI](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput)
- [Windows Core Audio endpoint volume](https://learn.microsoft.com/en-us/windows/win32/api/endpointvolume/nn-endpointvolume-iaudioendpointvolume)
- [Windows WMI brightness](https://learn.microsoft.com/en-us/windows/win32/wmicoreprov/wmimonitorbrightnessmethods)
- [Windows DDC/CI brightness](https://learn.microsoft.com/en-us/windows/win32/api/highlevelmonitorconfigurationapi/nf-highlevelmonitorconfigurationapi-setmonitorbrightness)

## Run from source

From the repository root on Windows x64, with Python 3.14 and Tk:

```powershell
python -m venv desktop/.venv
desktop/.venv/Scripts/python.exe -m pip install -r desktop/requirements.lock.txt
desktop/.venv/Scripts/python.exe desktop/app.py
desktop/.venv/Scripts/python.exe -m unittest discover -s desktop -v
desktop/.venv/Scripts/python.exe desktop/benchmark.py --hands 1 --frames 40
desktop/.venv/Scripts/python.exe desktop/benchmark.py --hands 2 --width 640 --height 480 --frames 40
desktop/.venv/Scripts/python.exe desktop/benchmark.py --camera 0 --hands 1 --seconds 20
```

Select a camera index, start the camera, and select a mode. Arming needs recent inference and a registered emergency hotkey. Use **Ctrl+Alt+F12** or right-click the tray icon to stop. Left-clicking the tray icon restores the window. The app starts disarmed. Changing mode, stale inference, losing the tracked hand and stopping the camera all clear gesture state. The action engine checks the interactive desktop. If a secure desktop temporarily prevents a held-button release, the app retries it after returning to an ordinary desktop. Input delivery is recorded separately from application behavior or verified hardware readback.

## Features and limitations

- The seven pretrained labels are included. The synthetic and photo fixtures do not constitute physical acceptance. Finger extension count, directional swipe and two-hand spread/contraction are diagnostic observations. They cannot trigger Windows commands.
- Mouse uses a mirrored normalized interaction region, fixed elapsed-time smoothing and virtual desktop coordinates. Thumb-index pinch is left hold/release. Thumb-middle pinch triggers right click after an eligible pointer pose. Scroll is a dedicated mode. Coordinate and pinch behavior still need physical trials.
- Volume uses the current default render endpoint through Pycaw and checks readback. Brightness uses the first readable active WMI panel or DDC/CI physical monitor, with readback. Monitor selection, volume device switching notifications and result timing on real hardware remain unverified.
- Media actions emit native media keys. Presentation, browser and productivity actions emit allowlisted shortcuts. Window commands submit a Win32 window-state change. Other applications can reject injected input or interpret shortcuts differently. There is no privilege elevation or protected-desktop bypass.
- The mapping editor reassigns mode-specific defaults and persists mappings in local app data. Profiles support static sample capture, separate session holdout evaluation, KNN distance and ambiguity rejection, and local JSON import/export. The format is shared with the web Gesture Studio. Custom mode can map a selected fitted class to one allowlisted action. Dynamic personalized training is unavailable.
- Session action history is in memory. Full application-specific profile switching, multi-gesture sequences, a radial selector and a floating overlay remain future work.

## Packaging and licenses

The reused model is the Apache-2.0 Google FP16 v1 artifact already documented in the [web README](../README.md), SHA-256 `97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482`. MediaPipe 1.3.0 and OpenCV 5.1 are Apache-2.0. NumPy, Pycaw and comtypes carry their own permissive terms. PyInstaller uses its bootloader distribution exception. Package metadata and local licenses are copied by the build. The packager drops OpenCV's separately distributed FFmpeg backend. The native app uses the built-in DirectShow path.

Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File desktop/build.ps1 -Zip` for the portable distribution. The compiled application directory includes the Python runtime, model and dependencies. If Inno Setup is installed, use `ISCC.exe desktop/installer.iss` to create the per-user installer with Start menu and uninstall support. Keep `desktop/dist` out of web publishing. Unsigned builds can trigger SmartScreen or be blocked by Smart App Control, including at the MediaPipe DLL. Do not disable protection to run a blocked binary.

## Physical acceptance

1. With the camera off and Standby selected, check zero Windows actions. Test the global stop with the window in front and minimized. Use a controlled non-elevated test window for subsequent input.
2. Run one- and two-hand benchmarks at 320x240, 640x480 and 1280x720. Record actual resolution, camera and inference FPS, preprocessing, median/P95, skipped frames, CPU and memory. Compare to the web edition using the same camera, browser, hand poses and lighting. Repeat for 60 seconds. Use 20 inference FPS and median under 50 ms as targets.
3. Evaluate all seven canned poses plus unknown poses and neutral motion with both hands individually, then both hands visible. Use the [Phase 1 protocol](../PHASE1.md) for per-class precision, recall, F1 and rejection. Dynamic diagnostics remain experimental.
4. In a disposable test surface, test 20 deliberate clicks, right clicks, scrolls and drags per tested gesture. Use loss, a mode switch and the global stop during a held drag. Require no stuck buttons and no second action from a held pose.
5. Read original volume/mute and hardware brightness before testing. In their dedicated modes, adjust to three distinct levels, verify via Windows readback, then restore originals. Treat a missing or failing brightness API as unsupported.
6. Test media shortcuts with a known media application, presentation shortcuts in a local presentation, and window operations on disposable windows. Verify each effect separately from input delivery.
7. Train a static custom class from independent sessions, capture unknowns, inspect held-out results, and verify one real action in Custom mode. Record every failed or extra action.
8. Install or extract the packaged build on a Windows test account with no Python or Node installation. Start offline, check logo and tray, exercise the camera and stop control, and verify uninstall when an installer build is available.

## Recorded results on this Windows machine

Windows reported build 26300 and one monitor. The sandboxed process could not open the camera. A read-only test outside the sandbox enumerated HP IR and HP HD cameras. Index 0 delivered frames, while index 1 could not be opened. No deliberate gesture or physical command was performed during capture. The installed Windows wheel rejected the GPU delegate with a build-flags error, so production uses CPU.

| Physical capture, index 0 | Capture FPS | Inference FPS | Model median | Model P95 | Captured / inferred |
| --- | ---: | ---: | ---: | ---: | ---: |
| 640x480, one-hand limit | 10.30 | 9.91 | 17.68 ms | 25.16 ms | 52 / 50 |
| 640x480, two-hand limit | 6.84 | 6.55 | 29.86 ms | 37.53 ms | 48 / 46 |
| 320x240, one-hand limit | 6.43 | 6.28 | 20.98 ms | 45.48 ms | 45 / 44 |

These short runs process nearly all delivered frames. Capture delivered fewer frames than the inference target, despite the lower fixture model latency. The tests do not isolate the effect of device mode, exposure, capture backend or host load. They do not establish a general performance improvement over the browser on the same physical camera.

| Native CPU fixture | Frames | Exact hand count | Processing FPS | Model median | Model P95 | Preprocessing median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| One hand, 320x240 | 30 | 30/30 | 58.19 | 15.66 ms | 20.54 ms | 0.23 ms |
| One hand, 640x480 | 30 | 30/30 | 62.11 | 15.34 ms | 20.03 ms | 0.42 ms |
| Two-hand composite, 640x480 | 30 | 0/30 | 60.43 | 15.62 ms | 18.65 ms | 0.41 ms |
| Two-hand composite, 960x480 | 30 | 30/30 | 45.98 | 20.12 ms | 22.53 ms | 1.04 ms |
| One hand, 640x480 sustained | 1,000 | 1,000/1,000 | 46.31 | 21.21 ms | 29.58 ms | 0.51 ms |

All positive source frames replayed the same CC0 photograph documented in the root README. The two-hand test composites the image and its reflection. The failed 640x480 composition was horizontally compressed, so scene framing and aspect ratio matter in this fixture. These counts are repeated observations on a single image, not independent evaluation samples. The prior browser production fixture measured 3.6 inference FPS, 224.1 ms median and 980.0 ms P95 in the workstation upgrade report. The native replay is not a controlled head-to-head comparison or a measurement of camera, screen lag or end-to-end actions.

Core Audio read actual master volume as 100% and unmuted. A same-value setter/readback round trip verified the endpoint path without altering the user's audio setting. WMI returned access denied and DDC/CI exposed no readable brightness setting. No cursor, key, media or window mutation was issued during automated testing. The native suite passed seven tests for temporal logic, KNN isolation and rejection, ABI layout and safe input contracts with mocked delivery. The web suite passed twelve unit tests and type checking and linting.


## Packaged verification

The portable Windows executable is `desktop/dist/windows-x64/Kinetic Interface/Kinetic Interface.exe`. The packaged process ran the real local model on the licensed fixture for 10 frames, exit code 0, with 10 raw Thumb_Up results, 19.81 ms median, and 27.45 ms P95. The unbundled application and packaged application keep the camera off on startup. The Inno Setup project is supplied, but the wizard installer has not been compiled or tested.

For reproducible inference verification without camera or Windows actions:

```powershell
$exe = Resolve-Path 'desktop/dist/windows-x64/Kinetic Interface/Kinetic Interface.exe'
$photo = Resolve-Path 'tests/fixtures/thumb.jpg'
$report = Join-Path (Get-Location) 'desktop-fixture-report.json'
Start-Process -FilePath $exe.Path -ArgumentList ('--fixture-report "' + $photo.Path + '" "' + $report + '"') -WindowStyle Hidden -Wait
Get-Content $report
```

The tested portable ZIP is `desktop/dist/windows-x64/Kinetic-Interface-Windows.zip` (121,383,829 bytes). Extract the entire directory before launching the executable. The packaged window launched and responded in the normal Windows session with controls disarmed.

The [corrective traceability report](TRACEABILITY.md) supersedes the earlier camera defaults and lists the current desktop redesign, capture matrix and remaining acceptance requirements.
