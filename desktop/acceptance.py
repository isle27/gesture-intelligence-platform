"""Explicit native acceptance probe. Temporarily steps volume and restores it."""
import argparse
import json
from types import SimpleNamespace
import tkinter as tk

from app import App
from windows_actions import endpoint

parser = argparse.ArgumentParser()
parser.add_argument("--allow-temporary-volume-change", action="store_true", required=True)
parser.parse_args()

root = tk.Tk()
root.withdraw()
app = App(root)
device = endpoint()
before = device.GetMasterVolumeLevelScalar()
mute_before = bool(device.GetMute())
pose = "Thumb_Down" if before >= .06 else "Thumb_Up"
expected = before + (-.05 if pose == "Thumb_Down" else .05)
changed = None
try:
    app.mode.set("Volume")
    app.mappings["Volume"] = {"Thumb_Down": "Volume down", "Thumb_Up": "Volume up"}
    app.armed = True
    frame_result = SimpleNamespace(hand_landmarks=[[SimpleNamespace(x=i/50,y=i/48,z=0) for i in range(21)]])
    for at,label,score in ((0,"None",0),(.14,"None",0),(.22,pose,.96),(.41,pose,.96),(.95,pose,.96)):
        frame = SimpleNamespace(result=frame_result,time=at,aspect=1.33)
        app.interpret(frame,label,score)
    changed = device.GetMasterVolumeLevelScalar()
    events = list(app.history)
    assert changed != before and abs(changed-expected)<.035, (before,changed,expected,events)
    assert len(events)==1 and "Verified" in events[0], events
finally:
    if changed is None or abs(device.GetMasterVolumeLevelScalar()-changed)<.002:
        device.SetMasterVolumeLevelScalar(before,None)
    after = device.GetMasterVolumeLevelScalar()
    mute_after = bool(device.GetMute())
    app.close()
assert abs(after-before)<.002 and mute_before==mute_after, (before,after,mute_before,mute_after)
print(json.dumps(dict(input="synthetic timed pose stream", before=before, changed=changed, restored=after,
                      mute_unchanged=mute_after==mute_before, command=events[0])))
