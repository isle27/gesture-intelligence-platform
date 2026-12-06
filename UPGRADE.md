# Workstation upgrade report

## Status and physical baseline

The user reported one successful physical-camera Victory observation: 28.9 camera FPS, 15.4 inference FPS, 37.8 ms median, 68.5 ms P95, 239.3 ms confirmation latency, 0.93 gesture confidence, and 0.99 handedness confidence. This is one physical observation for one class. The comprehensive physical acceptance checklist in [PHASE1.md](PHASE1.md) remains open.

## Workspaces and routing

- Live Intelligence exposes the shared camera, one/two-hand caps, overlay, model outputs, threshold controls, and a fist counter.
- Presentation Studio imports local image files and PDFs, supports ordered thumbnails, fullscreen, timer, slide commands, laser and local per-slide annotations. The three demonstration slides are original content.
- Media Studio plays browser-decodable local audio or video with native progress and fullscreen controls, volume, seek, mute and rate. Use a click if the browser rejects gesture-initiated playback.
- Air Canvas draws with pinch or mouse, with brush sizes, palette, eraser, undo/redo, confirmation before clear, IndexedDB persistence and PNG export.
- Touchless Navigation maps an index pointer to its own workspace. It supports pinch-release selection, hover, pinch-drag scrolling and static scroll commands. It activates only designated in-app workspace buttons.
- Gesture Studio captures transient landmarks into named session/class samples on request. It allows deletion, uses IndexedDB, computes holdout metrics and imports/exports versioned JSON profiles.
- Intelligence Lab records labeled live static trials and exports JSON/CSV. Session History records actual frame, raw/confirmed pose, action, scope and interruption counts, with deletion/export. Settings stores mappings, named calibration profiles and pointer settings locally.

Every workspace uses one camera session. A workspace change disarms and cancels continuous interaction. Armed discrete commands require a visible neutral interval, a fresh confirmed pose, an unambiguous enabled mapping and cooldown. The router reports a command as executed only when a handler reports success. Escape stops camera capture and disarms. The fullscreen browser may consume Escape to exit fullscreen first.

| Workspace | Default mappings |
| --- | --- |
| Live Intelligence | Closed fist counts |
| Presentation | Thumbs up/down next/previous; open palm disarms; pointing moves laser |
| Media | Victory toggles play/pause; thumbs up/down adjust volume; open palm disarms |
| Air Canvas | Pinch lifecycle draws; Victory undoes; I love you toggles eraser |
| Touchless Navigation | Pointing moves cursor; pinch-release activates designated targets; a pinch-drag or thumbs up/down scrolls |

The pretrained vocabulary remains Open_Palm, Closed_Fist, Pointing_Up, Thumb_Up, Thumb_Down, Victory, ILoveYou and None. Pinch/release and cursor movement are geometry-driven. Horizontal/vertical swipe, two-hand spread/contraction and in-plane rotation have temporal algorithms and synthetic tests. They remain disabled in live command routing while physical trials are pending.

## Training methodology

Features use 21 wrist-relative 3D landmarks, aspect correction, palm-scale normalization, in-plane orientation alignment and handedness reflection. KNN offers an inspectable static baseline with no iterative optimizer. The user selects 1 or 3 neighbors and an explicitly named holdout session. That session is excluded from live training examples. The classifier rejects overly distant and ambiguous neighbors, can learn a neutral class, and reports distances through its decision logic rather than interpreting them as model probabilities. Use a genuinely separate capture session for evaluation. Repeated frames of the same fixture exercise persistence and wiring only.

Logistic regression and small MLPs remain candidates for a comparison using independent data. DTW is a candidate for personalized motion. No recorded corpus supports a comparative choice or a claim about generalization.

## Model, offline and branding

The inference worker, MediaPipe version, model binaries and WASM hashes are preserved. Joint assignment now minimizes distance across the detected set and handles short losses without making identity claims. A GPU delegate was not adopted. The prior Google native benchmark did not establish an advantage for GPU and a controlled Windows CPU/GPU comparison is still outstanding. The latest-frame scheduler and worker binary are unchanged.

PDF.js 6.5.438 is pinned and bundled lazily with its same-origin worker. The shipped Apache-2.0 license is in public/licenses. The supported smoke case is a basic unencrypted PDF. Password workflows and the full range of optional font, color and codec resources have not been verified. [Mozilla PDF.js](https://github.com/mozilla/pdf.js)

The new landmark K is delivered as SVG, ICO, 16/32 PNG favicons, an Apple touch icon, 192/512 icons and a separate centered 512 maskable icon. New URLs avoid retaining the previous icon. Build-generated precaching includes the icons and lazy PDF assets. Favicon references and asset delivery are covered in development and production. Native Windows icon painting and installed-app chrome require manual review.

## Acceptance additions

Run the full physical checklist in [PHASE1.md](PHASE1.md) first. Keep the 15 provisional and 20 preferred one-hand inference FPS targets, and the Phase 1 recognition and latency thresholds.

1. **Workspace isolation.** With a camera active, arm Presentation. Confirm each navigation gesture ten times with neutral releases. Expect one corresponding action per accepted gesture and no Media or Canvas event. Change workspace while holding the pose. Expect actions to stop and the camera to stay active.
2. **Media.** Open a local WAV and video and start each with a click. Test ten play/pause pairs, volume steps, seek and mute. A gesture is successful only if the native player state changes as requested. Separately verify browser handling of play without prior interaction.
3. **Touchless Navigation.** Select each of the three destination buttons five times. Start drag and tracking-loss trials on and off targets. Require no click when the pinch is released outside its target, after a drag, or after loss.
4. **Drawing and annotations.** Use each hand for at least 20 pinch/release cycles. Require 90% successful start/release pairs and zero strokes bridging a loss. Verify brush, erasing, undo/redo, PNG export, saved drawing reload, and slide-specific annotations.
5. **Training.** Capture at least two sessions per class plus neutral samples. Use a separate holdout session. Report counts, confusion, precision, recall, F1 and neutral rejection. Test a saved profile after offline restart and route a custom class to one action. Repeat with deliberate lookalike gestures to evaluate rejection.
6. **Offline and PWA.** Load the production preview, wait for cache readiness, install, and disconnect. Verify startup, model output, PDF/media import, artwork, profile fit/reload and history. Check tab and installed icons, then update to an online new build and retest old local data.
7. **Performance and recovery.** Run controlled one/two-hand sessions for 60 seconds each with the same camera, lighting and browser on the Phase 1 and upgraded builds. Switch workspaces during a sustained run, verify no second stream and compare result FPS, latency, misses, session memory and track cleanup.

## Open work

Full physical gesture acceptance, real two-hand movement validation, controlled A/B performance and memory profiling, broader browser native-capture diagnosis and installed Windows PWA verification remain open. The guided calibration captures one relaxed pose and one pinch and saves the preferred hand and suggested threshold. Comfortable region and pointer settings are manual. Continuous media volume, two-hand canvas transforms and SVG artwork export are outside the implemented surface. Webcam frames are never persisted. Local media and slide decks are scoped to their mounted workspace.
## Automated results and performance comparison

Type checking, lint and production build passed. The Vitest suite passed 12 cases. The full Windows Playwright Chromium suite passed 12 cases, with four scoped skips. Browser cases covered local PDF import, drawing reload and undo, offline audio playback, explicit synthetic pose-to-slide dispatch and held-pose suppression, model inference on the licensed real-photo fixture, local training and profile reload with synthetic inputs, repeated track release, permission errors, an inference run lasting 12 seconds, and a two-hand composite. Synthetic classifier inputs test wiring and leakage controls only.

Chrome and Brave each passed seven targeted cases and skipped the development-only offline audio case. Edge passed six targeted cases and had an intermittent preview navigation failure during the audio test while the build was refreshed. Edge recognized the real-photo fixture offline and rendered a PDF offline. The branded runs used browser-provided canvas streams for recognition. Earlier native fake-camera errors on branded Chrome and Edge still require separate reproduction under clean capture conditions.

| Windows run | Camera FPS | Inference FPS | Median model call | P95 model call |
| --- | ---: | ---: | ---: | ---: |
| User's physical Victory observation | 28.9 | 15.4 | 37.8 ms | 68.5 ms |
| Phase 1 one-hand photo, offline production | 29.3 | 11.7 | 41.5 ms | 91.7 ms |
| Upgrade one-hand photo, offline production, four-second observation | 23.4 | 3.6 | 224.1 ms | 980.0 ms |
| Upgrade native simulated no-hand stream, 12 seconds | 19.5 | 4.2 | 204.4 ms | 259.9 ms |

The upgrade run skipped 36 callbacks in the one-hand photo test and 140 in the simulated no-hand test. Its two-hand compositor detected both hands but yielded only a startup measurement in the recorded diagnostics, 2,006.3 ms. These results are below target. The inference worker bundle retained the same content-hashed filename, and the delay appears inside the worker's model-call timer. Conditions were not controlled between runs, so the data do not distinguish browser or host load from an application regression. A same-machine physical A/B run and longer memory profile are pending.

No new physical samples were collected by the assistant. The licensed photo remains one distinct positive Thumb_Up sample, recognized raw and rejected by the default stabilized threshold in the fixture run. There is no new complete per-gesture precision/recall table. The offline tests verify cold application navigation after cache installation, the real recognizer, PDF rendering and local audio. Manual PWA installation and lifecycle updates remain pending.
The final targeted Chromium rerun passed all four selected cases with two scoped skips, including profile capture, holdout evaluation and reload. Edge passed offline audio playback on an isolated retry. The final static output is 27,365,709 bytes.
