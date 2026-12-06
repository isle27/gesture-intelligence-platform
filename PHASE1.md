# Phase 1 validation report

**Gate status: pending.** Development workstation: http://localhost:5173/.

## Measured results

| Evidence | Result |
| --- | --- |
| Raw static recognition | 1 distinct CC0 photo. Thumb_Up was the expected label and the raw prediction, so the result was 1/1 for that image. An observed raw model score was 0.54. |
| Stabilized static recognition | 0/1 for that photo at the production default in the smoke run. The score did not reach 0.72. The other six supported static poses and unknown-hand poses have zero evaluated physical samples. |
| Hand detection | 1/1 positive photo. The simulated no-hand stream also exercised empty output. These samples provide no reliable detection-rate estimate. |
| Static precision, recall, F1, confusion matrix, unknown rejection | Trial-based calculation is implemented. Corpus-level results are pending, with no held-out labeled acceptance corpus. |
| Dynamic recognition | Synthetic x/y trajectories exercised horizontal and vertical recognition and rejection cases. Real swipe trials: 0. The workstation leaves swipes unavailable. |
| False activation and duplicate actions | A deterministic sequence exercises neutral, confirm, hold and loss. It produced one event on deliberate confirmation and zero duplicate events. Physical neutral-movement and repeated-action trials: 0. |
| One-hand setting, no hands, Windows headless Chromium | One 12-second production simulated-camera run. Final diagnostic window: 18.9 observed camera FPS and 7.6 inference FPS. Rolling CPU median 69.8 ms and P95 104.0 ms. Session skipped 110 callbacks. |
| One-hand positive photo, Windows headless Chromium | One four-second stream per build from one distinct image. Development: 30.1 camera FPS, 10.6 inference FPS, median 33.8 ms, P95 94.3 ms, 47 skips. Production offline: 29.3 camera FPS, 11.7 inference FPS, median 41.5 ms, P95 91.7 ms, 58 skips. |
| Two-hand composite, Windows headless Chromium | One four-second production stream from two regions populated by the same image, one mirrored. Two hands detected. Final window: 29.6 camera FPS, 9.9 inference FPS, rolling median 77.4 ms, P95 142.0 ms, 62 session skips. |
| Confirmation latency | No accepted physical gesture measurements. |
| Memory and resources | Two native simulated-camera start/stop cycles per Chromium build ended their video tracks. The 12-second session continued to return results and stopped via Escape. Worker heap and longer-term memory growth were not profiled. |

The fixture sessions missed the provisional 15 inference FPS target. The positive one-hand fixture met both latency preferences in the last run. The two-hand fixture exceeded both. In that condition the detector repeatedly searches the frame. Worker timings show that the synchronous model call itself exceeded the desired 50/100 ms budgets. The browser, frame source, landmark tracking, number of hands, and initialization state all affect timings. The CPU path needs a controlled one-hand and two-hand comparison before choosing any resolution or delegate changes.

The selected model, exact license, SHA-256, artifact sizes, runtime architecture, default vocabulary and alternative models are documented in the [README](README.md).

## Browser and build verification

- Type check, Oxlint, and the Vite production build passed. Vitest passed 8 tests. The static output was about 25.6 MB including licenses, icons, model, WASM and application bundles.
- Playwright bundled Chromium on Windows passed 8 cases with 2 development-only skips. The suite covered both Vite builds, native simulated capture, local worker inference, repeated release, permission rejection, a short sustained run and a two-hand composited stream. Production served the offline navigation, worker module, WASM and model from the installed cache. The WASM loaded successfully through the Vite origin.
- Chrome and Edge each passed the photo stream in development and production offline, and the injected permission error cases. Each showed three failures in native simulated acquisition or its sustained case. Observed failures included an unavailable source and a track ending early. The branded-browser camera path remains unresolved.
- Brave passed all four targeted photo-stream and permission-rejection cases, including production offline inference. Native Brave capture was outside that run.
- Cache replacement across builds, Vercel delivery, desktop PWA installation and physical-camera behavior still require acceptance.

## Physical-camera checklist

Record date, browser/version, camera/resolution, FPS and delegate, lighting, distance, orientation, hand, test order, observed outcome and exact counts. Use physically separate sessions for calibration and acceptance. Every row below is pending.

| Test | Procedure and pass criteria |
| --- | --- |
| Static vocabulary | In controlled lighting, for each hand perform 10 randomized trials each of open palm, closed fist, pointing up, thumbs up, thumbs down, victory, and I love you. Hold each for 1 second and return to neutral between trials. Log all 140 results. Pass at macro F1 ≥ 0.90 and report every class's precision, recall and support. |
| Unknown / neutral | Perform 20 unsupported poses distinct from the canned classes and explicitly record no-hand cases separately. Require at least 18/20 unsupported poses rejected and no false counter events. |
| Handedness and mirroring | For each hand perform 10 entries per mirror setting. Require ≥ 95% subject-relative handedness across 40 entries. Landmark overlay and pointer must remain aligned in both mirror settings. |
| Distance, orientation, lighting | Repeat both hands at 30, 60 and 90 cm, straight and approximately ±45° yaw and roll, in even light, dim frontal light and moderate backlight. Log each condition distinctly. Require ≥95% detection on clearly visible, well-lit trials and report other strata without exclusions. |
| Two hands | Run 20 trials of both hands visible with independently labeled poses, including swapping screen sides. Require detection of both in at least 19/20 and report label accuracy and ID swaps. |
| Partial occlusion and tracking loss | Briefly cover fingers or leave the frame, then return. Run 20 trials, including overlap between hands. Require recovery within 500 ms in at least 19/20 deliberate returns, clean release on loss, and no stray drawing stroke or counter event. |
| Deliberate repeated actions | Arm, use neutral between 20 count gestures, hold each fist 3 seconds, then release. Require exactly one event for at least 19/20 gestures and zero duplicates. Escape must end the session immediately. |
| Natural movement | Arm and move naturally for five minutes with no intended command. Require zero action events. Record false events per minute if any occur. |
| Pinch and release | Run 20 deliberate pinches per hand across distances. Require at least 36/40 paired start and release outcomes, with drawing stopping on release. |
| Pointer and drawing | Trace horizontal, vertical and circular paths at two speeds, five trials each. Require continuous tracking without visible jumps during at least 27/30 trials and no drawing outside a pinch. Log stationary pointer spread and end-to-end response separately. |
| Swipe | Once connected to the evaluation harness, record 10 trials in each of four directions plus 20 natural/diagonal negatives. Require ≥90% per exposed direction and record every false positive. Live swipe acceptance is blocked by missing real-sequence integration. |
| Performance | Measure ≥60 seconds each in one-hand and two-hand modes. Aim for camera near 30 FPS, one-hand ≥20 FPS preferred and ≥15 provisional, median <50 ms, P95 <100 ms, confirmation <350 ms. Log two-hand results separately, including actual hand visibility and dropped frames. |
| Start, stop, denial | Run ten start/stop cycles, unplug or deny permission, then recover. Require no lingering camera indicator or live track after stop, actionable error, and successful restart. |
| Offline | Install the production PWA on Windows, then stop the local preview and disconnect networking. Reopen it and run at least one static trial per class and five pinch cycles. Require all static assets from cache and real model output. Repeat after building a new version online to verify cache replacement. |

## Remaining gaps

The evaluation harness has one still-image fixture plus synthetic sequences. Recorded clips and labeled landmark replay ingestion, per-finger geometry tests, capture-to-action benchmark instrumentation, dynamic replay integration, GPU comparison, longer memory profiling and physical-device evidence remain outstanding. The interaction demos are implemented and await real gesture trials. Desktop PWA install and cache migration across versions require manual verification. No production accuracy or readiness claim is made.


