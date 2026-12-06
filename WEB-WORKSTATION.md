# Browser workstation

Kinetic Interface now opens directly to four browser workspaces. **Start camera** enables gestures for the current workspace. **Stop camera** or Escape ends capture and clears continuous interaction. Switching workspaces keeps the camera session and resets gesture dispatch. Local files stay local; the web app has no connection to the preserved native project.

| Workspace | Actions |
| --- | --- |
| Media | Import browser-supported audio/video; toggle playback using Victory, adjust volume with thumbs. On-screen playback controls and a built-in motion clip are available. |
| Presentation | Import a PDF or slide images; use thumbs to move between slides, point to place the on-screen pointer, and use the slider to zoom. |
| Air Canvas | Point or move the cursor, pinch and release to draw, select the eraser or remove the last stroke, and export PNG. |
| Navigation | Use pinch-release to choose a topic and use pinch-drag, a thumb command to scroll the in-app reader. |

The MediaPipe worker remains CPU/WASM based. Only one hand is requested. The transfer pipeline holds at most one bitmap and downsizes camera frames wider than 512 pixels before transfer. Frame timestamps drive gesture confirmation and repeat suppression. Geometry corroborates borderline thumb classifications before they become commands. Recognition labels are separate from successful action feedback. The service worker precaches local scripts, the model, WASM, and the PDF worker. The Vercel build remains static.

## Verification scope

Chromium integration tests feed local photographs through a simulated camera and the real MediaPipe worker. Thumb recognition changes actual media-element volume and advances a slide. A pinch fixture writes real pixels to Air Canvas and selects content in Navigation. Transitions are controlled fixture motions, whose results establish behavior in those specific inputs. The project owner reported successful physical webcam checks apart from open-palm swipes. Those commands were removed. Sustained physical hardware performance remains unmeasured. The app does not claim OS cursor or system volume control.

The thumbs fixture is documented in the main README. The second fixture is a CC0 image by faceofwiki. [OK Hand Gesture (cropped)](https://commons.wikimedia.org/wiki/File:OK_Hand_Gesture_(cropped).jpg)

Development URL: http://localhost:5173/. To restart it from the repository root, run `npm.cmd run dev -- --host localhost`. The production preview is `npm.cmd run build` followed by `npm.cmd run preview -- --host localhost`.

## Reliability update

Confirmed poses remain pending through the repeat interval while the pose stays active. A held pose can dispatch once. Pinch entry and release use separate thresholds and elapsed time. A tracking interruption cancels continuous interactions, and drawing and selection require a fresh pinch. A stalled worker gets one restart on the existing camera track. Switching workspaces clears the previous interaction and discards stale action feedback.

The guide illustrates the mapped poses. The feedback panel shows raw recognition, command gating, and the latest action outcome. Camera and workspace controls stay accessible while scrolling. Media includes a built-in silent motion clip, and Presentation opens with a sample deck.

## Performance measurement

The benchmark uses production Chromium on Windows and the local CPU/WASM worker. The thumb fixture loops a still photo through a 640 × 480 simulated stream. The no-hand test uses Chromium's simulated camera. Latencies are in milliseconds.

| Condition | Camera FPS | Inference FPS | Median | P95 | Confirmation |
| --- | ---: | ---: | ---: | ---: | ---: |
| Thumb fixture, before | 31.4 | 8.7 | 94.9 | 106.3 | 416.3 |
| Thumb fixture, after (two runs) | 30.9–31.1 | 8.6–9.1 | 93.3–93.5 | 107.5–120.2 | 436.4–505.5 |
| No hand, 12 seconds, before | 20.4 | 6.8 | 90.5 | 119.5 | — |
| No hand, 12 seconds, after (two runs) | 18.9–19.8 | 5.1–6.6 | 95.9–107.6 | 160.3–230.3 | — |
| No hand, 30 seconds, after | 19.7 | 7.6 | 96.5 | 119.3 | — |

The fixture runs did not establish an inference throughput gain. The 20–30 FPS target on physical hardware remain unverified.

The final Windows Chromium run passed 17 browser tests. Nine production-only cases were skipped in development. Thirteen unit tests in that run, TypeScript, lint, and the production build passed. Real-model tests covered repeated volume changes without held repeats, slide navigation, drawing through a tracking-loss and recovery sequence, and pinch selection. A separate fault-injection test stalled the worker and checked recovery on the same camera track while switching workspaces. Offline tests covered model inference, demo playback and seeking, local media, and PDF import.

