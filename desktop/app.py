"""Kinetic Interface for Windows. Starts with camera off and actions disarmed."""
from collections import deque
import json
import os
import sys
from pathlib import Path
from statistics import median
from threading import Thread
from time import perf_counter
import tkinter as tk
from uuid import uuid4
from tkinter import ttk, filedialog

from guide import Guide, GOALS
from qualification import Qualification
from volume_gate import corroborates_thumb
from interface import Shell, label, panel, listing, draw_hand, PANEL, BG, LINE, MINT, MUTED
from inference import Camera, ROOT
from advanced import PRETRAINED, feature, predict, profile_data
from candidates import CATALOG, Observe
from gestures import Discrete, Pinch, pinch_ratio, pointer
from tray import Emergency
from windows_actions import KEYS, WindowsActions, Status, audio_state, brightness, ordinary_desktop

DEFAULTS = {
    "Keyboard": {"Thumb_Up": "Enter", "Thumb_Down": "Backspace", "Victory": "Tab"},
    "Volume": {"Thumb_Up": "Volume up", "Thumb_Down": "Volume down", "Victory": "Toggle mute"},
    "Media": {"Victory": "Play/pause", "Thumb_Up": "Next track", "Thumb_Down": "Previous track"},
    "Presentation": {"Thumb_Up": "Right", "Thumb_Down": "Left", "Victory": "Start slideshow", "ILoveYou": "Escape"},
    "Window": {"Thumb_Up": "Maximize active", "Thumb_Down": "Minimize active", "Victory": "Switch app"},
    "Browser": {"Thumb_Up": "Next tab", "Thumb_Down": "Previous tab"},
    "Apps": {"Thumb_Up": "Calculator", "Thumb_Down": "Notepad", "Victory": "File Explorer"},
}
CHOICES = {mode: tuple(actions.values()) for mode, actions in DEFAULTS.items()}
CHOICES["Keyboard"] = tuple(key for key in KEYS if key not in ("Play/pause", "Next track", "Previous track", "Stop media"))
CHOICES["Media"] += ("Stop media", "Volume up", "Volume down", "Toggle mute")
CHOICES["Volume"] += ("Mute", "Unmute")
CHOICES["Window"] += ("Restore active", "Snap left", "Snap right", "Show desktop", "Next desktop", "Previous desktop")
CHOICES["Browser"] += ("Find", "Tab", "Page up", "Page down", "Copy", "Paste")
CHOICES["Apps"] += ("Browser", "Windows Settings")
MODES = ("Standby", "Mouse", "Scroll", "Brightness", *DEFAULTS, "Custom")
CUSTOM_ACTIONS = ("Enter", "Space", "Page up", "Page down", "Play/pause", "Volume up", "Volume down", "Next tab", "Previous tab")
GESTURES = ("Open_Palm", "Closed_Fist", "Pointing_Up", "Thumb_Up", "Thumb_Down", "Victory", "ILoveYou")
CONFIG = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "KineticInterface" / "mappings.json"


def load_mappings():
    try:
        data = json.loads(CONFIG.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {mode: options.copy() for mode, options in DEFAULTS.items()}
    output = {}
    for mode, options in DEFAULTS.items():
        stored = data.get(mode) if isinstance(data, dict) else None
        output[mode] = {gesture: action for gesture, action in stored.items()
                        if gesture in GESTURES and action in CHOICES[mode]} if isinstance(stored, dict) else options.copy()
    return output


class App:
    def __init__(self, root):
        self.root = root
        self.camera = None
        self.actions = WindowsActions()
        self.emergency = Emergency(ROOT / "public/kinetic.ico")
        self.discrete = Discrete()
        self.mappings = load_mappings()
        self.qualified = set()
        self.qualification = None
        self.current_candidates = ()
        self.qualify_feedback = tk.StringVar(value="Experimental poses need three guided trials before mapping.")
        self.armed = False
        self.last = None
        self.cursor = None
        self.scroll_anchor = None
        self.geometry_time = 0.
        self.lost_since = None
        self.volume_neutral_before_loss = False
        self.trace_text = tk.StringVar(value="Start the camera to trace gesture decisions.")
        self.trace_last = {}
        self.trace_path = Path(sys.argv[2]) if len(sys.argv)==3 and sys.argv[1]=="--volume-trace" else None
        self.control_hint = tk.StringVar(value='Choose a control mode before arming.')
        self.last_action = 0.
        self.initial_time = self.rate_time = perf_counter()
        self.rate_counts = (0, 0)
        self.photo = None
        self.closing = False
        self.probe_running = False
        self.probe_output = None
        self.history = deque(maxlen=30)
        self.motion = Observe()
        self.profile = None
        self.profile_json = None
        self.samples = []
        self.sample_label = tk.StringVar(value="")
        self.sample_session = tk.StringVar(value="Session 1")
        self.holdout = tk.StringVar(value="Session 2")
        self.neighbors = tk.IntVar(value=1)
        self.sample_count = tk.StringVar(value="0 samples")
        self.custom_label = tk.StringVar(value="")
        self.custom_action = tk.StringVar(value="Enter")
        self.profile_status = tk.StringVar(value="Import a Gesture Studio profile to evaluate and use its static classes.")
        self.left = Pinch()
        self.right = Pinch()
        self.mode = tk.StringVar(value="Standby")
        self.backend = tk.StringVar(value="Media Foundation")
        self.codec = tk.StringVar(value="Auto")
        self.menu_enabled = tk.BooleanVar(value=True)
        self.menu = None
        self.menu_since = None
        self.menu_until = None
        self.menu_pinch = Pinch()
        self.preview_at = 0.
        self.index = tk.IntVar(value=0)
        self.hands = tk.IntVar(value=1)
        self.resolution = tk.StringVar(value="640x480")
        self.sensitivity = tk.DoubleVar(value=1.)
        self.inset = tk.DoubleVar(value=.12)
        self.state = tk.StringVar(value="Camera off / Disarmed")
        self.metrics = tk.StringVar(value="Start camera for performance measurements.")
        self.result = tk.StringVar(value="No Windows action executed.")
        self.capabilities = tk.StringVar(value="Use Read system state to check available hardware.")
        self.pose = tk.StringVar(value="No hand")
        self.build()
        root.protocol("WM_DELETE_WINDOW", self.close)
        root.bind("<Escape>", lambda _: self.halt())
        root.after(20, self.poll)

    def build(self):
        shell = Shell(self.root, ROOT / "public/kinetic.ico")
        self.shell = shell
        ttk.Button(shell.header, text="Start camera", style="Primary.TButton", command=self.start).pack(side="left")
        ttk.Button(shell.header, text="Stop", command=self.halt).pack(side="left", padx=6)
        self.arm_button = ttk.Button(shell.header, text="Arm control", command=self.toggle)
        self.arm_button.pack(side="left")
        label(shell.header, value=self.state, color=MINT, weight="bold").pack(side="right")
        start = shell.page("Get Started", "Choose what you want to control and practice a gesture before arming Windows input.")
        live = shell.page("Live Intelligence", "Camera, recognition and recent Windows action")
        system = shell.page("System Controls", "Select an interaction mode or read system state")
        mappings = shell.page("Action Mapping", "Choose a pose and an allowlisted action within one mode")
        library = shell.page("Gesture Library", "Model poses and experimental recognition methods")
        profiles = shell.page("Gesture Studio", "Capture poses locally and evaluate a separate session")
        history = shell.page("Action History", "Windows delivery and hardware readback results")
        setup = shell.page("Settings", "Camera format and pointer calibration")
        self.guide = Guide(self,start)

        main = tk.Frame(live, bg=BG)
        main.pack(fill="both", expand=True)
        main.grid_columnconfigure(0, weight=3, uniform="live")
        main.grid_columnconfigure(1, weight=2, uniform="live")
        main.grid_rowconfigure(0, weight=1)
        stage = tk.Frame(main, bg="#0b1014", highlightbackground=LINE, highlightthickness=1)
        stage.grid(row=0, column=0, sticky="nsew", padx=(0, 12))
        self.view = label(stage, "Camera off", size=15, color=MUTED, background="#0b1014")
        self.view.configure(anchor="center")
        self.view.place(relx=.5, rely=.5, anchor="center")
        self.stage = stage
        side = tk.Frame(main, bg=BG)
        side.grid(row=0, column=1, sticky="nsew")
        for title, field in (("Recognition", self.pose), ("Performance", self.metrics), ("Latest action", self.result), ("Why it did or did not execute", self.trace_text)):
            card = panel(side, title)
            card.pack(fill="x", pady=(0,10))
            value = label(card, value=field, background=PANEL, color=MINT if title == "Recognition" else MUTED)
            value.pack(fill="x")
            card.bind("<Configure>", lambda e, widget=value: widget.configure(wraplength=max(90,e.width-34)))
        card = panel(side, "Interaction mode")
        card.pack(fill="x")
        mode = ttk.Combobox(card, textvariable=self.mode, values=MODES, state="readonly")
        mode.pack(fill="x")
        mode.bind("<<ComboboxSelected>>", self.mode_change)
        ttk.Button(card, text="Open command menu", command=self.open_menu).pack(fill="x", pady=(8,0))
        hint = label(card,value=self.control_hint,background=PANEL,color=MUTED,wraplength=260)
        hint.pack(fill="x",pady=(10,0))
        card.bind("<Configure>",lambda event:hint.configure(wraplength=max(100,event.width-34)),add="+")
        ttk.Button(card, text="Practice a gesture", command=lambda:shell.show("Get Started")).pack(fill="x",pady=(10,0))

        grid = tk.Frame(system, bg=BG)
        grid.pack(fill="x")
        for i, name in enumerate(MODES):
            grid.columnconfigure(i % 3, weight=1)
            ttk.Button(grid, text=name, command=lambda value=name: self.choose_mode(value)).grid(
                row=i // 3, column=i % 3, sticky="ew", padx=4, pady=4)
        controls = panel(system, "Audio and display")
        controls.pack(fill="x", pady=(16,0))
        label(controls, value=self.capabilities, background=PANEL, color=MUTED, wraplength=570).pack(fill="x")
        ttk.Button(controls, text="Read system state", command=self.probe).pack(anchor="w", pady=(7,0))
        label(system, "Volume and brightness: pinch, then move vertically while holding.", color=MUTED).pack(fill="x", pady=12)

        self.map_mode = tk.StringVar(value="Media")
        self.map_pose = tk.StringVar(value="Victory")
        self.map_action = tk.StringVar()
        self.mapping_text = tk.StringVar()
        self.mapping_summary = tk.StringVar()
        label(mappings,value=self.mapping_summary,color=MUTED,wraplength=550).pack(fill="x",pady=(8,0))
        pose_search, action_search = tk.StringVar(), tk.StringVar()
        mode = ttk.Combobox(mappings, textvariable=self.map_mode, values=tuple(CHOICES), state="readonly")
        mode.pack(anchor="w")

        lists = tk.Frame(mappings,bg=BG)
        lists.pack(fill="both",expand=True,pady=(10,0))
        columns = [panel(lists, "Gesture"),panel(lists, "Windows action")]
        for i, box in enumerate(columns):
            lists.columnconfigure(i,weight=1,uniform="mapping")
            lists.rowconfigure(0,weight=1)
            box.grid(row=0,column=i,sticky="nsew",padx=(0,8))
        for column, state, title in zip(columns,(pose_search,action_search),("Find gesture","Find action")):
            label(column,title,background=PANEL,color=MUTED).pack(fill="x")
            ttk.Entry(column,textvariable=state).pack(fill="x",pady=(0,8))
        poses, actions = [listing(box) for box in columns]
        for box in (poses, actions):
            bar = ttk.Scrollbar(box.master, orient="vertical", command=box.yview)
            bar.pack(side="right", fill="y")
            box.configure(yscrollcommand=bar.set)
            box.pack(fill="both", expand=True)
        def describe():
            self.mapping_text.set(f"{self.map_mode.get()}  /  {self.map_pose.get().replace('_', ' ')}  ?  {self.map_action.get()}")
        def fill(*_):
            for widget, filter_text, options in ((poses, pose_search, (*GESTURES, *sorted(self.qualified))), (actions, action_search, ("Disabled", *CHOICES[self.map_mode.get()]))):
                query = filter_text.get().strip().casefold()
                widget.delete(0,"end")
                for item in options:
                    if query in item.replace("_"," ").casefold():
                        widget.insert("end", item)
            describe()
        def pick_pose(_):
            if poses.curselection():
                self.map_pose.set(poses.get(poses.curselection()[0]))
                self.refresh_mapping()
                describe()
        def pick_action(_):
            if actions.curselection():
                self.map_action.set(actions.get(actions.curselection()[0]))
                describe()
        def pick_mode(_):
            self.refresh_mapping()
            fill()
        mode.bind("<<ComboboxSelected>>", pick_mode)
        self.refresh_mapping_lists = fill
        poses.bind("<<ListboxSelect>>", pick_pose)
        actions.bind("<<ListboxSelect>>", pick_action)
        pose_search.trace_add("write", fill)
        action_search.trace_add("write", fill)
        ttk.Button(mappings, text="Save mapping", style="Primary.TButton", command=self.save_mapping).pack(side="bottom", anchor="e", pady=8)
        label(mappings, value=self.mapping_text, color=MINT).pack(fill="x", pady=6)
        self.refresh_mapping()
        fill()

        body = tk.Frame(library, bg=BG)
        body.pack(fill="both",expand=True)
        choices = listing(body)
        choices.pack(side="left",fill="both",expand=True,padx=(0,15))
        diagram = panel(body,"Pose demonstration")
        diagram.pack(side="left",fill="y")
        canvas = tk.Canvas(diagram,width=225,height=215,bg=PANEL,highlightthickness=0)
        canvas.pack()
        caption = label(diagram, "Select a gesture", background=PANEL, color=MUTED, wraplength=230)
        caption.pack(fill="x")
        label(diagram,value=self.qualify_feedback,background=PANEL,color=MINT,wraplength=230).pack(fill="x",pady=8)
        ttk.Button(diagram,text="Start three-trial check",command=lambda:self.begin_qualification(
            definitions[choices.curselection()[0]] if choices.curselection() else definitions[0])).pack(fill="x")
        definitions = (*PRETRAINED.values(), *CATALOG)
        for item in definitions:
            choices.insert("end", f"{item.label}   /   {item.method}")
        poses_by_name = {"Closed_Fist": (0,0,0,0,0), "Pointing_Up": (0,1,0,0,0), "Victory": (0,1,1,0,0),
                         "ILoveYou": (1,1,0,0,1), "Thumb_Up": (1,0,0,0,0), "Thumb_Down": (1,0,0,0,0)}
        def illustrate(_=None):
            item = definitions[choices.curselection()[0] if choices.curselection() else 0]
            draw_hand(canvas, getattr(item,'shape',None) or poses_by_name.get(item.id,(1,1,1,1,1)), getattr(item, "pinch", None))
            if item.id == "Thumb_Down":
                for vertex in canvas.find_all():
                    coords = canvas.coords(vertex)
                    canvas.coords(vertex, *[v if i % 2 == 0 else 215-v for i,v in enumerate(coords)])
            caption.configure(text=f"{item.label}\n\n{item.activation}\n\n{item.validation}")
        choices.bind("<<ListboxSelect>>", illustrate)
        illustrate()

        self.log = listing(history)
        self.log.pack(fill="both",expand=True)
        camera = panel(setup,"Camera format")
        camera.pack(fill="x")
        for title, value, options in (
            ("Camera index", self.index, tuple(range(8))), ("Hand limit", self.hands, (1,2)),
            ("Resolution", self.resolution, ("640x480","320x240","1280x720")),
            ("Backend", self.backend, ("DirectShow","Media Foundation")), ("Pixel format", self.codec, ("Auto","MJPG","YUY2")),
        ):
            row = tk.Frame(camera,bg=PANEL)
            row.pack(fill="x",pady=3)
            label(row,title,background=PANEL,width=18).pack(side="left")
            ttk.Combobox(row,textvariable=value,values=options,state="readonly",width=21).pack(side="left")
        pointer_card = panel(setup, "Pointer calibration")
        pointer_card.pack(fill="x", pady=10)
        for title, value, low, high in (("Sensitivity", self.sensitivity,.6,1.8), ("Camera inset",self.inset,0,.35)):
            row = tk.Frame(pointer_card,bg=PANEL)
            row.pack(fill="x",pady=4)
            label(row,title,background=PANEL,width=18).pack(side="left")
            ttk.Scale(row,variable=value,from_=low,to=high).pack(side="left",fill="x",expand=True)
        ttk.Checkbutton(setup,text="Open the command menu with a held palm, then pinch thumb and middle finger",variable=self.menu_enabled).pack(anchor="w")
        label(setup,"Camera format changes apply after restarting capture.",color=MUTED).pack(fill="x",pady=10)

        bar = tk.Frame(profiles,bg=BG)
        bar.pack(fill="x")
        ttk.Button(bar,text="Import profile",command=self.import_profile).pack(side="left")
        ttk.Button(bar,text="Export profile",command=self.export_profile).pack(side="left",padx=6)
        self.custom_picker = ttk.Combobox(bar,textvariable=self.custom_label,state="readonly",width=14)
        self.custom_picker.pack(side="left",padx=6)
        ttk.Combobox(bar,textvariable=self.custom_action,values=CUSTOM_ACTIONS,state="readonly",width=16).pack(side="left")
        fields = panel(profiles,"Capture and evaluate")
        fields.pack(fill="x",pady=12)
        for i,(name,var) in enumerate((("Pose name",self.sample_label),("Session",self.sample_session),("Holdout",self.holdout))):
            row = tk.Frame(fields,bg=PANEL)
            row.pack(fill="x",pady=3)
            label(row,name,width=14,background=PANEL).pack(side="left")
            ttk.Entry(row,textvariable=var).pack(side="left",fill="x",expand=True)
        bar = tk.Frame(fields,bg=PANEL)
        bar.pack(fill="x",pady=(7,0))
        for title,callback in (("Capture pose",lambda:self.capture_sample(self.sample_label.get())),
                               ("Capture neutral",lambda:self.capture_sample("None")),
                               ("Remove last",self.delete_sample),("Evaluate",self.fit)):
            ttk.Button(bar,text=title,command=callback).pack(side="left",padx=(0,4))
        ttk.Combobox(bar,textvariable=self.neighbors,values=(1,3),state="readonly",width=3).pack(side="right")
        label(profiles,value=self.profile_status,color=MUTED,wraplength=600).pack(fill="x",pady=(0,5))
        label(profiles,value=self.sample_count).pack(fill="x")
        self.sample_list = listing(profiles,5)
        self.sample_list.pack(fill="both",expand=True)
        shell.show("Get Started")

    def begin_qualification(self,item):
        if item.id in GESTURES:
            self.qualify_feedback.set("Use Get Started to practice a pretrained pose.")
            return
        self.disarm()
        self.guide.active = False
        self.qualification = Qualification(item.label)
        self.qualify_feedback.set("Hold neutral, then perform the selected gesture on the prompt.")
        self.start()

    def capture_sample(self, label):
        self.disarm()
        label, session = label.strip(), self.sample_session.get().strip()
        frame = self.last
        if not 1 <= len(label) <= 32 or not session or len(self.samples) >= 2000:
            self.profile_status.set("Enter a pose name and session. The sample limit is 2,000.")
            return
        if not self.camera or not frame or perf_counter() - frame.time > .25 or len(frame.result.hand_landmarks) != 1:
            self.profile_status.set("Show exactly one well-lit hand before capturing.")
            return
        side = frame.result.handedness
        vector = feature(frame.result.hand_landmarks[0], frame.aspect, side[0][0].category_name) if side and side[0] else None
        if vector is None:
            self.profile_status.set("Landmarks are too uncertain to capture.")
            return
        self.samples.append({"id": str(uuid4()), "label": label, "session": session, "feature": vector})
        self.refresh_samples()

    def refresh_samples(self):
        self.sample_count.set(f"{len(self.samples)} samples")
        self.sample_list.delete(0, "end")
        for row in reversed(self.samples):
            self.sample_list.insert("end", f'{row["label"]} / {row["session"]}')

    def delete_sample(self):
        if self.samples:
            self.samples.pop()
            self.refresh_samples()

    def fit(self):
        self.disarm()
        try:
            self.set_profile({"version": 1, "examples": self.samples.copy(), "method": self.neighbors.get(), "holdout": self.holdout.get().strip()})
        except ValueError as error:
            self.profile_status.set(str(error))

    def export_profile(self):
        self.disarm()
        if not self.profile_json:
            self.profile_status.set("Evaluate a profile before exporting.")
            return
        name = filedialog.asksaveasfilename(defaultextension=".json", filetypes=[("Gesture profile", "*.json")])
        if name:
            try:
                Path(name).write_text(json.dumps(self.profile_json, indent=2), encoding="utf-8")
                self.profile_status.set("Profile exported.")
            except OSError as error:
                self.profile_status.set(str(error))

    def set_profile(self, data):
        train, test, neighbors = profile_data(data)
        names = sorted({row["label"] for row in train if row["label"] != "None"})
        self.profile = train, neighbors
        self.profile_json = data
        self.custom_picker["values"] = names
        self.custom_label.set(names[0] if names else "")
        matches = {}
        for row in test:
            label = row["label"]
            counts = matches.setdefault(label, [0, 0])
            counts[1] += 1
            counts[0] += predict(train, row["feature"], neighbors) == label
        summary = ", ".join(f"{label}: {correct}/{total}" for label, (correct, total) in matches.items())
        self.profile_status.set(f"Held-out recall by class: {summary} / {len(train)} training samples")

    def import_profile(self):
        self.disarm()
        name = filedialog.askopenfilename(filetypes=[("Gesture profile", "*.json")])
        if not name:
            return
        try:
            path = Path(name)
            if path.stat().st_size > 5_000_000:
                raise ValueError("Maximum profile size is 5 MB.")
            data = json.loads(path.read_text(encoding="utf-8-sig"))
            self.set_profile(data)
            self.samples = data["examples"].copy()
            self.holdout.set(data["holdout"])
            self.neighbors.set(data["method"])
            self.refresh_samples()
        except (ValueError, OSError) as error:
            self.profile_status.set(str(error))

    def refresh_mapping(self, _=None):
        mode, pose = self.map_mode.get(), self.map_pose.get()
        self.map_action.set(self.mappings[mode].get(pose, "Disabled"))
        self.refresh_mapping_summary()

    def refresh_mapping_summary(self):
        assignments = self.mappings[self.map_mode.get()]
        self.mapping_summary.set("Current assignments: " + ("  /  ".join(f"{g.replace('_',' ')} ? {a}" for g,a in assignments.items()) or "None"))

    def save_mapping(self):
        mode, pose, action = self.map_mode.get(), self.map_pose.get(), self.map_action.get()
        choices = self.mappings[mode].copy()
        if action == "Disabled":
            choices.pop(pose, None)
        elif action in CHOICES[mode]:
            choices[pose] = action
        self.disarm()
        updated = {**self.mappings, mode: choices}
        try:
            CONFIG.parent.mkdir(parents=True, exist_ok=True)
            temp = CONFIG.with_suffix(".tmp")
            temp.write_text(json.dumps(updated, indent=2), encoding="utf-8")
            temp.replace(CONFIG)
        except OSError as error:
            self.result.set(str(error))
            return
        self.mappings = updated
        self.refresh_mapping_summary()
        self.result.set("Mapping saved.")

    def choose_mode(self, value):
        self.close_menu()
        self.mode.set(value)
        self.mode_change()

    def open_menu(self):
        if self.menu:
            return
        self.disarm()
        self.menu_since = None
        self.menu_pinch = Pinch()
        window = tk.Toplevel(self.root)
        window.transient(self.root)
        window.title("Kinetic command menu")
        window.configure(bg=BG, padx=22, pady=20)
        window.protocol("WM_DELETE_WINDOW", self.close_menu)
        window.bind("<Escape>", lambda _: self.close_menu())
        label(window, "Switch interaction mode", size=20, weight="bold").pack(fill="x")
        label(window, "Point to highlight a mode, then pinch. The selected mode starts disarmed.",
              color=MUTED, wraplength=550).pack(fill="x", pady=(5,12))
        cells = tk.Frame(window, bg=BG)
        cells.pack(fill="both", expand=True)
        self.menu_buttons = []
        for index, mode in enumerate(MODES):
            button = ttk.Button(cells, text=mode, command=lambda value=mode: self.choose_mode(value))
            button.grid(row=index // 3, column=index % 3, padx=4, pady=4, sticky="ew")
            cells.columnconfigure(index % 3, weight=1)
            self.menu_buttons.append(button)
        self.menu = window
        window.lift()

    def close_menu(self):
        if self.menu:
            self.menu.destroy()
            self.menu = None

    def menu_frame(self, frame, label, score):
        if len(frame.result.hand_landmarks) != 1:
            self.menu_since = None
            self.menu_pinch = Pinch()
            return self.menu is not None
        hand = frame.result.hand_landmarks[0]
        if self.menu:
            if not self.menu_enabled.get():
                return True
            x, y = 1-hand[8].x, hand[8].y
            column = min(2, max(0, int(x * 3)))
            rows = (len(MODES) + 2) // 3
            row = min(rows - 1, max(0, int(y * rows)))
            choice = row * 3 + column
            for i, button in enumerate(self.menu_buttons):
                button.configure(style="Primary.TButton" if i == choice else "TButton")
            previous = self.menu_pinch.closed
            if self.menu_pinch.update(pinch_ratio(hand, frame.aspect), frame.time) and not previous and choice < len(MODES):
                self.choose_mode(MODES[choice])
            return True
        if not self.menu_enabled.get() or not self.armed:
            self.menu_since = self.menu_until = None
            return False
        if label == "Open_Palm" and score >= .85:
            if self.menu_since is None:
                self.menu_since = frame.time
            elif frame.time-self.menu_since >= 1 and self.menu_until is None and not self.actions.left_down:
                self.menu_until = frame.time + 1.25
                self.menu_pinch = Pinch()
                self.menu_pinch.update(pinch_ratio(hand,frame.aspect,12),frame.time)
                self.state.set("Pinch thumb and middle finger to open the mode menu")
            return False
        self.menu_since = None
        if self.menu_until is not None:
            if frame.time <= self.menu_until and pinch_ratio(hand,frame.aspect,12) < .37:
                if self.menu_pinch.update(pinch_ratio(hand,frame.aspect,12),frame.time):
                    self.menu_until = None
                    self.open_menu()
                return True
            self.menu_until = None
            self.state.set(self.mode.get() + " / Armed")
        return False

    def mode_change(self, _=None):
        self.disarm()
        mode = self.mode.get()
        self.state.set(mode + " / Disarmed")
        self.control_hint.set(GOALS[mode][2] if mode in GOALS else "Select a control mode, or open Get Started to practice first.")

    def start(self):
        if self.camera:
            return
        width, height = (int(value) for value in self.resolution.get().split("x"))
        self.camera = Camera(self.index.get(), width, height, self.hands.get(), self.backend.get(), self.codec.get())
        self.initial_time = self.rate_time = perf_counter()
        self.rate_counts = (0, 0)
        self.state.set("Opening camera and native recognizer.")

    def toggle(self):
        if self.mode.get() == "Custom" and not self.armed and (not self.profile or not self.custom_label.get()):
            self.state.set("Import a profile and select a custom class before arming.")
            return
        if self.armed:
            self.disarm()
        elif not self.emergency.available:
            self.state.set("Cannot arm: Ctrl+Alt+F12 is already in use. Close other Kinetic windows and reopen this one.")
        elif self.camera and self.last and perf_counter() - self.last.time < .25 and self.mode.get() != "Standby" and ordinary_desktop():
            self.guide.active = False
            self.qualification = None
            self.armed = True
            self.lost_since = None
            self.control_hint.set((GOALS[self.mode.get()][2] if self.mode.get() in GOALS else "Show one hand.") +
                                  " To switch modes, hold an open palm for one second, then pinch thumb and middle finger. Ctrl+Alt+F12 stops.")
            self.arm_button.configure(text="Disarm")
            self.state.set(self.mode.get() + " / Armed")
        else:
            if self.mode.get() == "Standby":
                self.state.set("Choose a control mode in Get Started.")
            else:
                self.start()
                self.state.set("Camera starting. Show one hand, then press Arm control.")

    def disarm(self):
        self.armed = False
        self.menu_since = self.menu_until = None
        self.discrete.reset()
        self.left = Pinch()
        self.right = Pinch()
        self.cursor = self.scroll_anchor = None
        released = self.actions.release()
        self.arm_button.configure(text="Arm Windows control")
        self.state.set(self.mode.get() + (" / Disarmed" if released else " / Mouse release pending"))

    def halt(self):
        self.close_menu()
        self.disarm()
        self.guide.active = False
        self.qualification = None
        if self.camera:
            self.camera.stop()
        self.view.configure(image="", text="Camera preview")
        self.guide.preview.configure(image="", text="Camera preview")
        self.photo = None
        self.state.set("Camera stopped / Disarmed")

    def close(self):
        self.closing = True
        self.halt()
        self.emergency.stop.set()
        self.emergency.thread.join(.25)
        if self.camera and self.camera.active():
            self.root.after(40, self.finish_close)
        else:
            self.root.destroy()

    def finish_close(self):
        if self.camera and self.camera.active():
            self.root.after(40, self.finish_close)
        else:
            self.root.destroy()

    def probe(self):
        if self.probe_running:
            return
        self.probe_running = True
        self.capabilities.set("Reading Windows audio and display capabilities.")

        def read():
            from comtypes import CoInitialize, CoUninitialize
            CoInitialize()
            try:
                details = []
                try:
                    value, muted = audio_state()
                    details.append(f"Default audio: {value}% / {'muted' if muted else 'unmuted'}")
                except Exception as error:
                    details.append(f"Audio unavailable: {error}")
                try:
                    details.append(brightness())
                except Exception as error:
                    details.append(f"Brightness unavailable: {error}")
                self.probe_output = "\n".join(details)
            finally:
                CoUninitialize()
        Thread(target=read, daemon=True).start()

    def perform(self, action, value=None, quiet=False):
        result = self.actions.execute(action, value)
        if self.mode.get()=="Volume":
            self.trace("Windows", f"{action}: {result.status} / {result.detail}")
        if not quiet or result.status in (Status.FAILED, Status.UNSUPPORTED):
            message = f"{action} / {result.status} / {result.detail}"
            self.result.set(message)
            self.guide.latest.set(message)
            self.history.appendleft(message)
            self.log.delete(0, "end")
            self.log.insert("end", *self.history)
        return result.status

    def trace(self, stage, reason):
        message = f"{stage}: {reason}"
        if self.trace_text.get()!=message:
            self.trace_text.set(message)
        if self.trace_path and self.mode.get()=="Volume":
            # Keep enough signal to diagnose a live run without recording images or landmarks.
            key = stage
            now = perf_counter()
            if stage != "Windows" and now-self.trace_last.get(key,float("-inf"))<.5:
                return
            self.trace_last[key] = now
            try:
                with self.trace_path.open("a",encoding="utf-8") as log:
                    log.write(json.dumps({"elapsed_s":round(now-self.initial_time,2),
                                          "stage":stage,"reason":reason})+"\n")
            except OSError as error:
                self.trace_path = None
                self.trace_text.set(f"{message} / Trace file unavailable: {error}")

    def interpret(self, frame, label, score):
        if not self.armed:
            self.trace("Arming", "Windows control is disarmed.")
            return
        if not ordinary_desktop():
            self.disarm()
            self.trace("Arming", "Windows input desktop is unavailable.")
            return
        if len(frame.result.hand_landmarks) != 1:
            self.trace("Landmarks", f"Found {len(frame.result.hand_landmarks)} hands; show exactly one.")
            self.actions.release()
            if self.lost_since is None:
                self.volume_neutral_before_loss = (self.mode.get()=="Volume" and
                    not frame.result.hand_landmarks and self.discrete.ready)
            elif frame.result.hand_landmarks:
                self.volume_neutral_before_loss = False
            self.discrete.reset()
            self.left, self.right = Pinch(), Pinch()
            self.cursor = self.scroll_anchor = None
            if self.lost_since is None:
                self.lost_since = frame.time
                self.state.set("Paused / show one hand")
            elif frame.time - self.lost_since >= 2:
                self.disarm()
            return
        if self.lost_since is not None:
            if self.mode.get()=="Volume" and self.volume_neutral_before_loss and frame.time-self.lost_since <= .18:
                self.discrete.ready = True
            self.volume_neutral_before_loss = False
            self.lost_since = None
            self.state.set(self.mode.get() + " / Armed ? show neutral first")
        mode = self.mode.get()
        points = frame.result.hand_landmarks[0]
        timestamp = frame.time
        if mode in ("Mouse", "Scroll", "Volume", "Brightness"):
            left = self.left.update(pinch_ratio(points, frame.aspect), timestamp)
            right_was = self.right.closed
            right = self.right.update(pinch_ratio(points, frame.aspect, 12), timestamp)
            x, y = 1 - points[8].x, points[8].y
            old = self.cursor
            if mode == "Mouse":
                if label == "Pointing_Up" and score >= .65 or left:
                    scale = self.sensitivity.get() / (1 - 2 * self.inset.get())
                    mapped = tuple((value - .5) * scale + .5 for value in (x, y))
                    self.cursor = pointer(old, mapped, timestamp - self.geometry_time) if old else mapped
                    self.perform("Pointer", self.cursor, quiet=True)
                if left and old and not self.actions.left_down:
                    self.perform("Left down")
                if not left and self.actions.left_down:
                    self.perform("Left up")
                if right and not right_was and not left and not self.actions.left_down and old:
                    self.perform("Right click")
            elif left and timestamp - self.last_action >= (.16 if mode == "Brightness" else .10):
                if mode == "Scroll":
                    if self.scroll_anchor is not None:
                        dx, dy = x - self.scroll_anchor[0], y - self.scroll_anchor[1]
                        axis = dx if abs(dx) > abs(dy) else -dy
                        if abs(axis) > .035:
                            self.perform("Horizontal scroll" if abs(dx) > abs(dy) else "Vertical scroll", 120 if axis > 0 else -120)
                    self.scroll_anchor = (x, y)
                else:
                    status = self.perform("Set volume" if mode == "Volume" else "Set brightness", (1 - y - .15) / .70)
                    if status in (Status.FAILED, Status.UNSUPPORTED):
                        self.disarm()
                self.last_action = timestamp
                if mode == "Volume":
                    return
            elif not left:
                self.scroll_anchor = None
            self.geometry_time = timestamp
            if mode == "Volume" and left:
                self.trace("Volume pinch", "Hold pinch and move vertically; updates are rate-limited.")
                return
        mappings = self.mappings.get(mode, {})
        if mode == "Custom" and self.profile:
            side = frame.result.handedness[0][0].category_name if frame.result.handedness and frame.result.handedness[0] else ""
            vector = feature(points, frame.aspect, side)
            train, neighbors = self.profile
            label = predict(train, vector, neighbors) if vector is not None and side else "None"
            self.pose.set(f"Personalized / {label}")
            chosen = self.custom_action.get()
            mappings = {self.custom_label.get(): chosen} if chosen in CUSTOM_ACTIONS else {}
            # The fixed threshold below is a gate input, not a probability.
            score = float(label != "None")
        mappings = {gesture: action for gesture,action in mappings.items()
                    if gesture in GESTURES or gesture in self.qualified or mode=="Custom"}
        if mode != "Custom" and label not in mappings:
            options = [item for item in self.current_candidates if item in self.qualified and item in mappings]
            if len(options)>1:
                self.discrete.reset()
                return
            if len(options)==1:
                label,score = options[0],1.
                if any(word in label.casefold() for word in ("swipe","circle","then","double")):
                    if action := self.discrete.pulse(label, mappings, timestamp):
                        self.perform(action)
                    return
        threshold = .72
        hold = .32 if mode == "Volume" and label in ("Thumb_Up","Thumb_Down") else .17
        evidence = ""
        if mode == "Volume" and score < .72 and label in ("Thumb_Up", "Thumb_Down"):
            if corroborates_thumb(points, frame.aspect, label):
                threshold = .50
                evidence = " / thumb geometry agrees"
            else:
                evidence = " / thumb geometry did not corroborate"
        action = self.discrete.update(label, score, mappings, timestamp, hold=hold, threshold=threshold)
        raw = f"{label.replace('_', ' ')} {score:.0%}{evidence}"
        reason = self.discrete.reason
        if label not in mappings:
            reason = f"No {mode} mapping for this pose. {reason}"
        self.trace("Gesture gate", f"{raw} ? {mappings.get(label, 'no action')}: {reason}")
        if action:
            self.perform(action)

    def poll(self):
        if self.closing:
            return
        if self.emergency.show.is_set():
            self.emergency.show.clear()
            self.root.deiconify()
            self.root.lift()
        if self.emergency.triggered.is_set():
            self.emergency.triggered.clear()
            self.halt()
        if self.probe_output is not None:
            self.capabilities.set(self.probe_output)
            self.probe_output = None
            self.probe_running = False
        if self.actions.left_down and not self.armed:
            self.actions.release()
        camera = self.camera
        if camera:
            if camera.closed.is_set():
                if self.armed:
                    self.disarm()
                if camera.error:
                    self.state.set(camera.error)
                if not camera.active():
                    self.camera, self.last = None, None
            else:
                frame, captured, processed, skipped, durations = camera.snapshot()
                now = perf_counter()
                if self.armed and (not frame or now - frame.time > .25):
                    self.disarm()
                    self.trace("Frame freshness", "Disarmed: no inference frame newer than 250 ms.")
                if frame is not None and frame is not self.last:
                    first = self.last is None
                    self.last = frame
                    if first:
                        self.state.set(self.mode.get() + " / Disarmed")
                    gestures = frame.result.gestures
                    top = gestures[0][0] if gestures and gestures[0] else None
                    label, score = (top.category_name, top.score) if top else ("None", 0.)
                    self.pose.set(f"{len(frame.result.hand_landmarks)} hand(s) / {label}" + (f" / raw {score:.2f}" if top else ""))
                    self.guide.observe(frame,label,score)
                    observations = self.motion.update(frame.result, frame.time, frame.aspect, label)
                    self.current_candidates = observations
                    if self.qualification is not None:
                        test = self.qualification
                        self.qualify_feedback.set(test.update(observations,frame.time,bool(frame.result.hand_landmarks)))
                        if test.trials >= 3:
                            if test.rejected:
                                self.qualify_feedback.set("Target appeared during neutral. Mapping stays locked; try again.")
                            elif test.target.startswith("Two-hand"):
                                self.qualify_feedback.set("Trials passed. Two-hand system routing remains unavailable.")
                            else:
                                self.qualified.add(test.target)
                                self.refresh_mapping_lists()
                            self.qualification = None
                    if observations:
                        self.pose.set(self.pose.get() + " / Candidates: " + ", ".join(observations))
                    age_ms = (perf_counter() - frame.time) * 1000
                    self.trace("Camera and model", f"{len(frame.result.hand_landmarks)} hand(s), {label} {score:.0%}, frame {age_ms:.0f} ms old.")
                    if age_ms > 250:
                        self.trace("Frame freshness", f"Frame is {age_ms:.0f} ms old. Input withheld at 250 ms.")
                    elif self.menu_frame(frame, label, score):
                        self.trace("Mode menu", "Windows actions are suspended during mode selection.")
                    else:
                        self.interpret(frame, label, score)
                    preview = self.view if self.view.winfo_viewable() else self.guide.preview
                    if preview.winfo_viewable() and now - self.preview_at >= .065:
                        import cv2
                        self.preview_at = now
                        height, width = frame.image.shape[:2]
                        box = (self.stage.winfo_width(),self.stage.winfo_height()) if preview is self.view else (215,125)
                        scale = min(box[0] / width, box[1] / height, 1)
                        w, h = max(1, round(width*scale)), max(1, round(height*scale))
                        image = cv2.resize(frame.image, (w, h), interpolation=cv2.INTER_AREA)
                        for hand in frame.result.hand_landmarks:
                            for point in hand:
                                cv2.circle(image, (round(point.x*w), round(point.y*h)), 3, (205, 225, 134), -1)
                        rgb = cv2.cvtColor(cv2.flip(image, 1), cv2.COLOR_BGR2RGB)
                        self.photo = tk.PhotoImage(data=f"P6 {w} {h} 255\n".encode() + rgb.tobytes(), format="PPM")
                        preview.configure(image=self.photo, text="")
                if durations and now - self.rate_time >= 1:
                    seconds = now - self.rate_time
                    ordered = sorted(durations)
                    c_fps = (captured - self.rate_counts[0]) / seconds
                    i_fps = (processed - self.rate_counts[1]) / seconds
                    self.metrics.set(f"Camera {c_fps:.1f} FPS / Inference {i_fps:.1f} FPS / CPU median {median(ordered):.1f} ms / P95 {ordered[int(.95 * (len(ordered)-1))]:.1f} ms / skipped {skipped}")
                    self.rate_time, self.rate_counts = now, (captured, processed)
        self.root.after(20, self.poll)


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "--fixture-report":
        output = Path(sys.argv[3])
        try:
            from benchmark import fixture
            measurement = fixture(Path(sys.argv[2]), 1, 640, 480, 10)
            output.write_text(json.dumps(measurement, indent=2), encoding="utf-8")
        except Exception as error:
            output.write_text(json.dumps({"error": str(error)}), encoding="utf-8")
            raise SystemExit(1)
        raise SystemExit(0)
    window = tk.Tk()
    App(window)
    window.mainloop()

