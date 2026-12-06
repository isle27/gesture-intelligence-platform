# Corrective desktop implementation and traceability

## Decisions and measured results

The Windows edition keeps native MediaPipe and direct Win32 execution. The old notebook UI has been replaced by a bespoke desktop shell with a fixed sidebar, flexible workspace panels, a separate action-history workspace, a searchable two-column mapping editor, and illustrated gesture cards. The existing React workstation remains the browser edition. An embedded React surface with an authenticated native message bridge would also preserve native inference, but would add a privileged rendering boundary and a browser runtime dependency. Qt offers a more extensive native widget set with LGPL or commercial licensing terms. The new shell uses the Python distribution's Tk runtime and adds no third-party UI or network dependency. [Qt for Python licensing options](https://pypi.org/project/PySide6-Essentials/)

Camera index 0, eight-second end-to-end capture/inference observations:

| Backend | Hand cap | Camera FPS | Inference FPS | Median model call | Captured / inferred / evicted |
| --- | ---: | ---: | ---: | ---: | --- |
| Media Foundation | 1 | 24.75 | 21.12 | 22.38 ms | 198 / 169 / 28 |
| Media Foundation | 2 | 23.12 | 19.50 | 23.75 ms | 185 / 156 / 27 |
| DirectShow | 1 | 6.75 | 6.62 | 18.36 ms | 54 / 53 / 1 |
| DirectShow | 2 | 7.62 | 6.88 | 21.86 ms | 61 / 55 / 5 |

Capture-only sweeps at 320×240, 640×480 and 1280×720 measured 10.25–10.29 FPS with DirectShow Auto and 25.16–25.32 FPS with Media Foundation Auto. Requesting MJPEG produced 10.29–10.62 FPS with DirectShow and 25.10–25.24 FPS with Media Foundation. The driver reported approximately 30 FPS throughout. This identifies the capture backend as a practical bottleneck on this host. It does not establish a hardware exposure limit. Media Foundation is the default and DirectShow remains selectable. The UI preview updates at most approximately 15 times per second independently of the inference worker. In a separate six-second-window desktop run after warmup, visible preview measured 29.16 camera FPS and 20.00 inference FPS, while hidden preview measured 30.11 camera FPS and 23.79 inference FPS. Those windows recorded 55 and 37 evictions respectively. The preview was hidden by navigating to Action History. Run order and transient host load may affect the comparison. Native photo-processing results are not live-camera throughput. These camera runs did not exercise deliberate gestures.

The library includes seven pretrained classes and 32 experimental candidates. Geometric and trajectory candidates report observations in the live view. They are excluded from the OS mapping editor until validated. The explicit experimental setting enables command-menu gestures. While armed, hold an open palm for 1.15 seconds to show the menu, point to a cell, then pinch. Menu entry suspends Windows actions and releases held input. Mode selection leaves control disarmed. Mouse selection remains available. This sequence has UI smoke evidence and awaits physical acceptance.

## Original requirements

**Verified** identifies a specific executed check. **Implemented** means code exists and end-to-end acceptance is still pending. **Incomplete** marks partial delivery. **Unsupported** identifies a feature deliberately unavailable in this build or hardware configuration.

| Original section and requirement | Status | Evidence or gap |
| --- | --- | --- |
| 1. Free, offline, local inference and control; no cloud, accounts, telemetry or payment | Implemented | No backend or cross-device data path. Offline model fixture ran with bundled files. Full clean offline install remains pending. |
| 1. Permissive model and software dependencies; browser/Vercel preservation | Implemented | Existing Apache-2.0 model and engine remain pinned. Desktop distribution is outside the web output. Third-party notices travel with the desktop build. |
| 2. Compare Python, native companion, Tauri, acceleration, OS APIs and packaging | Implemented | Architecture comparison and API references are in the [native README](README.md). A React bridge was considered. The app opens no local port. |
| 3. Existing PWA, local presentation/media/canvas/training/evaluation and desktop separation | Implemented | No browser source changes in this corrective pass. Native UI and window actions stay in the native edition. Static profile JSON is shared. |
| 4. Browser/native CPU/GPU, resolution, scheduling, preprocessing, model and end-to-end benchmarks | Incomplete | Backend and format matrix above, real CPU fixtures, bounded latest-frame scheduling. The prior Windows GPU wheel returned unsupported. Controlled gesture-to-action latency, capture exposure audit and matched browser A/B remain open. |
| 5. Structured gesture registry with criteria, other geometry/static families and rejection | Incomplete | Canned poses and experimental joint-angle poses have a named catalog. Physical precision/recall, facing orientation classes, dependable finger counts and per-class conflict policies remain open. |
| 5. Individual pinches, release, hold, drag, double pinch, taps, distance adjustment | Incomplete | Index/middle continuous paths are wired. Four pinch observations and double index pinch diagnostics exist. Ring/little Windows dispatch, tap families and independent pose acceptance remain open. |
| 5. Swipes, diagonal motion, circles, push/pull, waving, tracing, rotation and transitions | Incomplete | Eight directional swipes, both circular directions and palm/fist transitions added as diagnostics. Depth movement, wave, tracing, wrist rotation, repeated sequences and pinch-plus-motion acceptance remain open. |
| 5. Two-hand spread, contraction, pan, zoom, rotation, paired states and modifier hand | Incomplete | Two-hand separation and directional pan diagnostics. Two-hand modifier routing, zoom/rotation and paired pose actions are pending. |
| 5. At least 30 validated, distinct gestures and supported/experimental/unavailable states | Incomplete | The library exposes 32 experimental candidates plus the model classes. Experimental counts are not validated capability counts. |
| 6. Typed restricted action library, scoped routing, cancellation, results and custom mappings | Implemented | The native registry separates verified hardware readback from delivered input. Foreground-app-specific profile selection and configurable sequence routing remain incomplete. |
| 7. System master volume, live adjustment, set/read, mute and device changes | Implemented | Core Audio read and unchanged-value round trip were verified previously. Live changes and audio endpoint switching are pending physical acceptance. |
| 8. Real brightness via WMI/DDC/CI, dedicated mode, device selection and readback | Unsupported here | Setter/readback paths exist. This host exposed no readable control. Per-monitor selection remains incomplete. |
| 9. Cursor, click, hold/drag, both scroll axes, release, calibration and multi-monitor | Incomplete | Win32 input paths, sensitivity and camera inset exist. Physical click/drag/scroll reliability, double click and multi-monitor acceptance remain open. |
| 10. Keyboard and shortcut actions, safe modifiers, repeat and input boundaries | Implemented | Fixed allowlisted shortcuts and modifiers are tested with mocked delivery. Arbitrary user-composed key combinations and destination-app acceptance remain incomplete. |
| 11. Global media playback, track, seek, volume and active media session | Incomplete | Media transport keys and volume are implemented. Explicit play/pause separation, active-session metadata and seek via GSMTC are pending. |
| 12. App launch, window states, tab/snap/desktop actions, user files/folders/screenshots | Incomplete | Built-in app launch, window state, tabs, snap and desktop shortcut paths. User application/folder selection, screenshot consent and real destination tests pending. Destructive commands are unavailable. |
| 13. External presentation actions and dedicated productivity application profiles | Incomplete | Slide and show keyboard mode exists. Compatibility testing against actual presentation applications and app-specific profile switching remain open. |
| 14. Explicit modes, deliberate arming, gesture selector and feedback | Implemented | Sidebar controls and a command grid. Gesture opening and selection are optional experimental interactions, with physical testing pending. |
| 15. Configurable advanced sequences and two-hand modifiers | Incomplete | Double pinch and palm/fist transitions are diagnostic. No configurable sequence authoring or destructive commands. |
| 16. Personalized static/dynamic learning, held-out evaluation, repositories, retraining | Incomplete | Static capture, neutral examples, KNN rejection, session split, import/export and assigned actions exist. Dynamic learning, persisted named profile library, classifier comparisons and a full confusion matrix are pending. |
| 17. Searchable editor, control tuning, conflicts, configuration interchange and 40 verified actions | Incomplete | Search and mode-scoped editing are implemented. Native calls are not counted as verified physical gesture actions. Conflict inspection, per-mapping tuning and configuration interchange remain incomplete. |
| 18. Safety, disarmed start, tray/global stop, rejection, cooldown, secure desktop | Implemented | Guard behavior, input layout and partial-shortcut release have unit coverage. Secure desktop and hardware stop tests with a held drag are pending. |
| 19. Native launch, tray, capture preferences, settings, history, startup and overlay | Incomplete | Responsive sidebar, tray and on-window state, persisted mappings and bounded in-memory history. Launch-at-login, compact overlay and retained history remain pending. |
| 20. Original branding, modern workspaces and scaling | Implemented | Redesigned shell, native title/icon and Win32 tray. Cross-monitor DPI and a broader accessibility audit remain open. |
| 21. Hardware and capability reporting | Incomplete | Backend, format and hand-cap selection plus audio/brightness probe. Device names, benchmarked monitor matrix and GSMTC capability detection remain incomplete. |
| 22. Ground-truth evaluation of gestures, stability, actions, latency, resources | Incomplete | Real photo and camera performance, synthetic motion tests, verified no-change audio round trip. Conditioned physical evaluation and sustained CPU/memory and false activation studies remain pending. |
| 23. Full physical chain from recognition to real OS effect | Incomplete | Camera feeds native recognition and the controlled tests separate API delivery and readback. No end-to-end confirmation for a deliberate physical OS gesture during this run. |
| 24. Self-contained installer, icon, Start menu, uninstall and offline test | Implemented | Portable executable/ZIP and per-user installer definition, outside Vercel assets. Clean-account install/uninstall and signing/SmartScreen acceptance remain open. |
| 25–27. Staged development, truthful docs, local launch, no commit/push/deploy | Implemented | Corrective stages and gaps recorded here. No repository publishing action. |


The capture sweep can be repeated with `desktop/.venv/Scripts/python.exe desktop/capture_matrix.py --camera 0 --seconds 3`. For the inference path, run `desktop/.venv/Scripts/python.exe desktop/benchmark.py --camera 0 --backend "Media Foundation" --hands 1 --seconds 8`, and repeat with the other backend and hand limit. Compare the readback of dimensions, codec and camera timings instead of assuming that the driver honored a request.

## Delivery checks

The packaged desktop started and responded with the camera off and controls disarmed. Its fixture command processed 10 images and returned 10 raw Thumb_Up observations, with an 11.43 ms median model call and 12.87 ms P95. The 121,400,764-byte portable ZIP passed archive integrity validation. The 117,308,355-byte per-user NSIS installer compiled with warnings treated as errors. Start menu and uninstall entries are declared by the installer. Installation and removal on a clean Windows account remain pending.

The source UI smoke run switched through all seven sidebar workspaces at 900×640, 1190×760, and 1400×870 and opened the command menu. The native suite passed 10 tests. The web suite passed 12 tests, type checking, lint and production build. No commit, push or deployment was made.
