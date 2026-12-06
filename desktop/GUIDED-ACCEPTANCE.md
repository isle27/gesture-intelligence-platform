# Guided Windows control

The desktop opens to **Get Started**. Choose Volume, Mouse, Scroll, Keyboard, Media, Window, Apps, Browser, Brightness or Presentation. Start practice and follow the two prompts. The diagram and live preview show the requested pose and camera input. Practice cannot send Windows input. Use this mode switches to Live Intelligence and explains the selected mode and explicit arming step. The latest action panel and Action History distinguish API delivery from confirmed system readback.

## What changed

- The guided workspace removes the need to discover the mode picker or configure a gesture before starting. The editor displays the current assignments for the selected mode next to its searchable gesture and action choices.
- Losing the tracked hand releases held input immediately. A brief interruption pauses dispatch and requires a new neutral pose. A sustained interruption disarms. A stale inference frame still stops dispatch.
- A deliberate held palm followed by a thumb–middle pinch opens the mode menu while armed. A separate thumb–index pinch selects a highlighted cell, with Windows dispatch suspended while the menu is open. The new mode starts disarmed. The app also exposes a clickable menu.
- The Gesture Library offers a guided qualification: a neutral sample, the requested candidate, release, then repeat across three trials. A neutral false positive blocks qualification. A single-hand candidate that passes becomes available to map for that process. Two-hand OS routing remains unavailable. These local trials do not constitute a general validation corpus or a claim of 30 reliable gestures. Experimental mappings do not persist.
- Media Foundation and the native recognition worker remain in use. The guided preview shares the same stream. The browser edition remains separate.
- The desktop still uses the native Tk runtime. The onboarding workspace and workflow changed. A React/WebView2 migration is not included in this build.

## Verified system behavior

The controlled volume probe used a synthetic timed pose stream with neutral, candidate, confirmation, and a held pose. It used the actual production controller and Core Audio endpoint. The test observed one action, from 100% to 95%, then restored 100%. Mute stayed unchanged. This verifies native dispatch, duplicate suppression and Windows readback. It does not verify a deliberate physical webcam pose.

The keyboard and mouse probe used a disposable test window. Windows did not grant the test window foreground focus, so the guard withheld input. No keyboard or mouse effect is counted as verified by that run. Brightness is still unsupported on the available display. Application switching, external media transport, cursor/drag ergonomics, and stand-alone physical pose-to-action reliability require guided live trials.

A synthetic onboarding smoke test advanced the neutral and pose prompts, verified the mode-specific instructions, and verified that practice did not arm the controller. Twelve native tests passed. The packaged fixture test verifies the separate native model path. Prior camera measurements and the original requirement matrix are in [TRACEABILITY.md](TRACEABILITY.md).

The two diagnostic probes can be repeated from the project root:

```powershell
desktop/.venv/Scripts/python.exe desktop/acceptance.py --allow-temporary-volume-change
desktop/.venv/Scripts/python.exe desktop/input_acceptance.py
```

The volume probe briefly changes the system level and restores it. The input probe targets only its own test window and aborts if focus is elsewhere.

A second controlled probe drove the default Apps mapping with a synthetic timed thumbs-up. The controller delivered Calculator launch and Windows exposed a new Calculator window. The probe closed that test window afterward. This verifies an application effect beyond the action log. As with the audio probe, physical hand recognition was not part of the controlled dispatch input.

A six-second Media Foundation capture of the unchanged native pipeline, while the packaging work was running, delivered 23.96 camera FPS and 14.64 inference FPS. That run alone does not establish the earlier 20 FPS target under concurrent load.


The guided camera smoke test opened Media Foundation outside the sandbox and rendered the live preview with Windows control disarmed. It captured 89 frames and completed 22 inference results over a 4.85-second startup-inclusive interval while packaging was active. A separate simulated menu test confirmed that the index pinch used by Mouse and Volume leaves the menu closed, while a held palm followed by a thumb–middle pinch opens it and disarms dispatch.

## Rebuilt package

The release output is under `desktop/dist/release-x64`. The packaged executable includes the updated Volume lesson, explicit release between candidate trials, and the distinct thumb–middle menu opener. Its bundled model processed ten fixture frames with ten raw Thumb_Up results, 21.14 ms median and 24.60 ms P95. The packaged window was launched with the camera off and remained responsive after the startup check.

The portable ZIP passed its archive integrity check. NSIS compiled the installer from the same release directory with warnings treated as errors. A clean-account install/uninstall was outside the verified checks. The separate browser edition responded successfully.
