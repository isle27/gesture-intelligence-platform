"""Guided practice keeps recognition feedback separate from the Windows result."""
import tkinter as tk
from tkinter import ttk
from interface import BG, PANEL, MINT, MUTED, label, panel, draw_hand

GOALS = {
    "Volume": ("Thumb_Down", (1,0,0,0,0), "Hold thumbs down to lower volume, thumbs up to raise it. For continuous adjustment, pinch thumb and index and move vertically while holding."),
    "Mouse": ("Pointing_Up", (0,1,0,0,0), "Point with your index finger to move. Pinch thumb and index to press, and release to drop."),
    "Scroll": ("Index pinch", (1,1,0,0,0), "Pinch thumb and index, then move up or down. Release to stop scrolling."),
    "Keyboard": ("Victory", (0,1,1,0,0), "Hold a Victory sign to send Tab to the focused application."),
    "Media": ("Victory", (0,1,1,0,0), "Start playback in a media app, then hold Victory to send Play/pause."),
    "Window": ("Thumb_Up", (1,0,0,0,0), "Focus the window you want to maximize, then hold a thumbs-up."),
    "Apps": ("Thumb_Up", (1,0,0,0,0), "Hold a thumbs-up to launch Calculator."),
    "Browser": ("Thumb_Up", (1,0,0,0,0), "Focus your browser, then hold a thumbs-up to switch to the next tab."),
    "Brightness": ("Index pinch", (1,1,0,0,0), "On a supported display, pinch and move your hand vertically to adjust brightness."),
    "Presentation": ("Thumb_Up", (1,0,0,0,0), "Focus the slideshow, then hold a thumbs-up to go forward."),
}

class Guide:
    def __init__(self, app, page):
        self.app = app
        self.goal = "Volume"
        self.feedback = tk.StringVar(value="Start the camera, then show one relaxed hand.")
        self.instruction = tk.StringVar()
        self.latest = tk.StringVar(value="Waiting for a Windows action.")
        self.demo_title = tk.StringVar()
        self.active = False
        self.stage = 0
        self.since = None
        self.last_feedback = None
        choices = tk.Frame(page,bg=BG)
        choices.pack(fill="x")
        for i, name in enumerate(GOALS):
            choices.columnconfigure(i%5,weight=1,uniform="goal")
            ttk.Button(choices,text=name,command=lambda key=name:self.select(key)).grid(row=i//5,column=i%5,sticky="ew",padx=3,pady=3)
        layout=tk.Frame(page,bg=BG)
        layout.pack(fill="both",expand=True,pady=(15,0))
        layout.columnconfigure(1,weight=1)
        art=panel(layout,"Gesture to try")
        art.grid(row=0,column=0,sticky="nsew",padx=(0,12))
        self.canvas=tk.Canvas(art,width=215,height=207,bg=PANEL,highlightthickness=0)
        self.canvas.pack()
        label(art,value=self.demo_title,background=PANEL,color=MINT,size=14,weight="bold").pack(fill="x")
        self.preview = label(art,"Camera preview",background=PANEL,color=MUTED)
        self.preview.pack(fill="x",pady=(6,0))
        card=panel(layout,"Practice before controlling Windows")
        card.grid(row=0,column=1,sticky="nsew")
        for variable,color in ((self.instruction,MUTED),(self.feedback,MINT),(self.latest,MUTED)):
            widget=label(card,value=variable,background=PANEL,color=color)
            widget.pack(fill="x",pady=(0,12))
            card.bind("<Configure>",lambda e,item=widget:item.configure(wraplength=max(120,e.width-35)),add="+")
        bar=tk.Frame(card,bg=PANEL)
        bar.pack(fill="x")
        ttk.Button(bar,text="Start practice",style="Primary.TButton",command=self.practice).pack(side="left")
        ttk.Button(bar,text="Use this mode",command=self.use).pack(side="left",padx=6)
        self.select("Volume")

    def select(self, name):
        self.app.disarm()
        self.goal=name
        self.active=False
        self.latest.set("Waiting for a Windows action.")
        pose, fingers, instruction=GOALS[name]
        self.demo_title.set(pose.replace("_"," "))
        self.instruction.set(instruction)
        draw_hand(self.canvas,fingers,1 if pose=="Index pinch" else None)
        if pose=="Thumb_Down":
            for item in self.canvas.find_all():
                points=self.canvas.coords(item)
                self.canvas.coords(item,*[value if index%2==0 else 207-value for index,value in enumerate(points)])
        self.feedback.set("Practice checks whether the camera can recognize the pose. Use this mode to enable Windows control.")

    def practice(self):
        self.app.disarm()
        self.active=True
        self.stage=0
        self.since=None
        self.app.start()
        self.feedback.set("Step 1 of 2: hold one relaxed open hand in the camera view.")

    def use(self):
        self.active=False
        self.app.choose_mode(self.goal)
        self.app.start()
        self.app.shell.show("Live Intelligence")
        self.app.result.set("Press Arm control, show a neutral hand, then follow the active mode instructions.")

    def observe(self, frame, raw, score):
        if not self.active:
            return
        from gestures import pinch_ratio
        hands=frame.result.hand_landmarks
        target=GOALS[self.goal][0]
        if len(hands)!=1:
            self.since=None
            self.feedback.set("Show exactly one hand in the camera view.")
            return
        if self.stage==0:
            matches = raw=="Open_Palm" and score>=.65
            message = "Step 1 of 2: relax your hand and show an open palm."
        else:
            matches = pinch_ratio(hands[0],frame.aspect)<.26 if target=="Index pinch" else raw==target and score>=.72
            message = f"Step 2 of 2: hold {target.replace('_',' ')}. Camera sees {raw.replace('_',' ')} ({score:.0%})."
        if not matches:
            self.since=None
            self.feedback.set(message)
            return
        if self.since is None:
            self.since=frame.time
        if frame.time-self.since<.18:
            return
        self.since=None
        if self.stage==0:
            self.stage=1
            self.feedback.set(f"Step 2 of 2: now hold {target.replace('_',' ')}.")
        else:
            self.active=False
            self.feedback.set("Practice passed. Select Use this mode and arm control to send real Windows actions.")
