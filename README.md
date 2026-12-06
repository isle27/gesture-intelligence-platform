# Kinetic Interface

Kinetic Interface is a browser workstation for local media, presentations, air drawing, and in-app touchless navigation. Choose a workspace and select **Start camera** to enable gestures. **Stop camera** or Escape releases the camera. Switch workspaces without reopening the camera. Relax your hand briefly between discrete commands.

| Workspace | Gesture controls | Manual controls |
| --- | --- | --- |
| Media | Victory toggles playback. Thumbs up and down change player volume. | Open local audio or video, play the built-in clip, seek with the timeline or 10-second buttons, and adjust volume and speed. |
| Presentation | Thumbs up and down advance or go back. Point to move the virtual pointer. | Browse the demo deck or import local PDFs and slide images. Use slide buttons, thumbnails, the zoom control, or keyboard navigation. |
| Air Canvas | Move your index finger to position the brush. Pinch thumb and index finger to draw or erase, then release. Victory undoes a stroke. The I-love-you hand shape toggles the eraser. | Draw with a mouse or touch, choose brush settings, erase, undo, redo, and export PNG. |
| Navigation | Point and pinch-release over a topic to open it. Pinch and drag or use thumbs up and down to scroll. | Click or use the keyboard to open topics, and use the scroll buttons, mouse wheel, or touch to scroll. |

The model can still report an open palm among its raw labels. Open-palm motion has no command mapping. The built-in media clip is silent. Gesture control applies only within the current workspace. The app tracks one hand and cannot control the operating system. Accuracy and throughput vary with the camera, lighting, browser, and hardware.

## Run and test

Use Node.js 24. In Windows PowerShell, run these commands from the repository root:

```powershell
npm.cmd ci
npm.cmd run dev -- --host localhost
```

Open http://localhost:5173/. To verify a release, run:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:browser
```

To inspect the production PWA locally, run `npm.cmd run preview -- --host localhost` and open http://localhost:4173/. Camera access requires localhost or HTTPS. Install the app using the browser's install control where supported. After the service worker finishes caching the production assets, the app and its model can load and run offline. Clearing site data removes the cached assets and locally saved artwork.

## Architecture and privacy

React and TypeScript render the workspaces. Vite builds static assets. The camera scheduler keeps at most one transferable frame in flight. A dedicated worker runs the same-origin MediaPipe model through CPU/WASM. The hand engine smooths the pointer and uses separate pinch entry and release thresholds. The router confirms sustained poses, requires release between repeated commands, and dispatches only within the active workspace. Tracking loss cancels drawing and selection.

Frames and landmarks stay in browser memory. Imported media and PDF files are processed locally. Drawing persistence uses browser storage. There is no backend, runtime CDN, account, telemetry or camera recording. The production service worker caches versioned assets, including the model, WASM, demo clip, and PDF worker.

## Verification and limitations

The project owner's physical webcam checks passed for the browser workspaces except open-palm swipes, which were removed from the release. Chromium integration tests run real MediaPipe inference on CC0 photo fixtures through a simulated camera and check actual media volume, slide navigation, canvas pixels, and reader selection. Additional tests cover tracking loss, repeated commands, camera cleanup, worker recovery, and offline use. Fixture outcomes do not establish a general accuracy rate. See the [browser verification notes](WEB-WORKSTATION.md) for conditions and measured performance.

## Static Vercel deployment

Import this repository into a personal, noncommercial Vercel Hobby project when ready to deploy. Use branch `main`, root directory `.`, **Vite**, Node.js **24.x**, install command `npm ci`, build command `npm run build`, and output directory `dist`. Leave environment variables empty. `vercel.json` disables automatic Git deployments. Start deployment manually when ready. [Vite hosting](https://vercel.com/docs/frameworks/frontend/vite) ? [Hobby plan](https://vercel.com/docs/plans/hobby)

## Archived native edition

The [native Windows edition](desktop/README.md) is **archived and unsupported**. Its source is retained separately from the web build. Generated Windows executables and installers are excluded.

## Inference research and decision

| Candidate | Findings and disposition |
| --- | --- |
| MediaPipe Gesture Recognizer FP16 v1, Tasks Vision 1.3.0 | Palm detector and 21 landmarks per hand, image and world points, handedness, per-hand canned classification, and video tracking. A dedicated module worker runs the CPU delegate through WASM. GPU remains an investigation item. The official benchmark is Pixel 6 native mean 16.76 ms CPU and 20.87 ms GPU, which is unsuitable as a Windows browser baseline. The original model card reports fairness metrics under its own evaluation protocol. |
| MediaPipe Hand Landmarker FP16 v1 | Related palm/landmark pipeline with 21 points, handedness and multi-hand video tracking. It requires a separate classifier and new validation to match the canned vocabulary. Its landmark component is already included in the selected bundle. |
| TensorFlow.js hand-pose-detection 2.0.1 | MediaPipeHands lite/full with 21 landmarks, handedness and multi-hand output. MediaPipe and TF.js runtimes are documented. TF.js WebGL and WASM demos exist. Local model URLs support static hosting after bundling all weights and runtime dependencies. CPU/backend-specific speed, workers, present artifact sizes, and exact TF Hub artifact redistribution terms were not independently validated. Apache-2.0 source does not establish licensing for arbitrary downloaded weights. |
| Legacy TF.js Handpose | Approximately 12 MB of upstream weights and one hand maximum. It fails the two-hand requirement. |

Google documents current browser WASM setup and provides a model card for the exact distribution. The project chose the CPU delegate as its initial reproducible configuration, and uses headless browser inference to validate the implementation. There is no independent head-to-head landmark or handedness accuracy comparison.

- [Google Gesture Recognizer guide and upstream benchmarks](https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer?tab=Web)
- [Google Hand Landmarker guide](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker)
- [Google Tasks Vision setup](https://developers.google.com/edge/mediapipe/solutions/setup_web)
- [Google-linked LiteRT exact bundle distribution, license and provenance](https://huggingface.co/litert-community/MediaPipe-GestureRecognizer)
- [Original Google gesture classification model card](https://storage.googleapis.com/mediapipe-assets/gesture_recognizer/model_card_hand_gesture_classification_with_faireness_2022.pdf)
- [MediaPipe Hands paper](https://arxiv.org/abs/2006.10214)
- [TensorFlow model repository](https://github.com/tensorflow/tfjs-models/tree/master/hand-pose-detection)

## Asset provenance

| Asset | Bytes | SHA-256 |
| --- | ---: | --- |
| gesture_recognizer.task | 8,373,440 | 97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482 |
| vision_wasm_module_internal.js | 336,995 | 60f92fa181c2f69b390936f1ecc8951279ecfb77758fe523be4963b600b11bb7 |
| vision_wasm_module_internal.wasm | 14,936,553 | d3c2e60a107080fe70d88992e7e688f26c4c549d7114ade2a72911957040a747 |

The model came from [Google Cloud Storage FP16 v1](https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task). Its independently measured hash matches the Apache-2.0 release linked by Google. The WASM loader and binary came unchanged from `@mediapipe/tasks-vision@1.3.0` on npm. Apache-2.0 permits redistribution subject to its license and notice terms. Original MediaPipe LICENSE and NOTICE ship in `public/licenses`. React and React DOM 19.3.1 are MIT and their license texts also ship. The lockfile pins tooling and transitive versions.

