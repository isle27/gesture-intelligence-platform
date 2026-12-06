"""Desktop shell components. Platform actions stay in the controller."""
import tkinter as tk
from tkinter import ttk

BG = "#101418"
SIDEBAR = "#171d23"
PANEL = "#1c252d"
LINE = "#35434e"
TEXT = "#ecf2f5"
MUTED = "#acbbc6"
MINT = "#a7e3d1"


def theme(root):
    root.configure(bg=BG)
    style = ttk.Style(root)
    style.theme_use("clam")
    style.configure(".", background=BG, foreground=TEXT, font=("Segoe UI", 10),
                    fieldbackground=PANEL, bordercolor=LINE, lightcolor=LINE, darkcolor=LINE,
                    selectbackground="#335550", selectforeground=TEXT, insertcolor=TEXT)
    style.configure("TButton", background=PANEL, foreground=TEXT, padding=(12, 8))
    style.map("TButton", background=[("active", "#303e49"), ("pressed", "#344a4e")])
    style.configure("Primary.TButton", background=MINT, foreground="#142923")
    style.map("Primary.TButton", background=[("active", "#caeee2")])
    style.configure("TEntry", padding=(8, 7))
    style.configure("TCombobox", padding=(8, 6), arrowsize=15)
    style.map("TCombobox", fieldbackground=[("readonly", PANEL)], foreground=[("readonly", TEXT)])
    root.option_add("*TCombobox*Listbox.background", PANEL)
    root.option_add("*TCombobox*Listbox.foreground", TEXT)
    root.option_add("*TCombobox*Listbox.selectBackground", "#335550")
    return style


def label(parent, text="", *, value=None, size=10, color=TEXT, background=BG, weight="normal", **kwargs):
    return tk.Label(parent, text=text, textvariable=value, fg=color, bg=background,
                    font=("Segoe UI", size, weight), anchor="w", justify="left", **kwargs)


def panel(parent, title):
    box = tk.Frame(parent, bg=PANEL, highlightbackground=LINE, highlightthickness=1, padx=16, pady=13)
    label(box, title, size=11, weight="bold", background=PANEL).pack(fill="x", pady=(0, 9))
    return box


def listing(parent, height=9):
    return tk.Listbox(parent, bg=PANEL, fg=TEXT, selectforeground=TEXT, selectbackground="#335550",
                      relief="flat", borderwidth=0, highlightcolor=MINT, highlightbackground=LINE,
                      highlightthickness=1, font=("Segoe UI", 10), height=height, exportselection=False)


def draw_hand(canvas, fingers=(1, 1, 1, 1, 1), pinch=None):
    canvas.delete("all")
    joints = [(95, 160), (78, 126), (108, 121), (139, 126), (163, 138)]
    tips = [(35, 101), (62, 53), (105, 36), (146, 51), (181, 83)]
    wrist = (123, 196)
    canvas.create_line(*wrist, *joints[0], *joints[1], *joints[2], *joints[3], *joints[4], *wrist,
                       fill="#527773", width=3, joinstyle="round")
    for index, (start, end) in enumerate(zip(joints, tips)):
        if pinch is not None and index in (0, pinch):
            end = (58, 101)
        elif not fingers[index]:
            end = (start[0] + (8 if index == 0 else 0), start[1] + 18)
        middle = ((start[0] + end[0]) / 2, (start[1] + end[1]) / 2)
        canvas.create_line(*start, *middle, *end, fill=MINT, width=3, capstyle="round")
        for x, y in (start, middle, end):
            canvas.create_oval(x-3, y-3, x+3, y+3, fill=MINT, outline="")
    x, y = wrist
    canvas.create_oval(x-4, y-4, x+4, y+4, fill=MINT, outline="")


class Shell:
    def __init__(self, root, icon):
        root.title("Kinetic Interface | Windows")
        root.geometry("1190x760")
        root.minsize(900, 640)
        if icon.exists():
            root.iconbitmap(str(icon))
        theme(root)
        self.root = root
        road = tk.Frame(root, bg=SIDEBAR, width=204)
        road.pack(side="left", fill="y")
        road.pack_propagate(False)
        brand = tk.Frame(road, bg=SIDEBAR)
        brand.pack(fill="x", padx=16, pady=(22, 26))
        mark = tk.Canvas(brand, width=26, height=28, bg=SIDEBAR, highlightthickness=0)
        mark.pack(side="left", padx=(0, 8))
        mark.create_line(6, 5, 6, 23, fill=MINT, width=2)
        mark.create_line(20, 5, 6, 15, 21, 23, fill=MINT, width=2)
        for x,y in ((6,5),(6,15),(6,23),(20,5),(21,23)):
            mark.create_oval(x-2,y-2,x+2,y+2, fill=MINT, outline="")
        label(brand, "Kinetic Interface", size=13, weight="bold", background=SIDEBAR).pack(side="left")
        self.nav = tk.Frame(road, bg=SIDEBAR)
        self.nav.pack(fill="x", padx=10)
        label(road, "Ctrl + Alt + F12", background=SIDEBAR, color=MINT).pack(side="bottom", anchor="w", padx=18, pady=(0,22))
        label(road, "Emergency stop", background=SIDEBAR, color=MUTED).pack(side="bottom", anchor="w", padx=18)
        self.main = tk.Frame(root, bg=BG, padx=22, pady=17)
        self.main.pack(side="left", fill="both", expand=True)
        self.header = tk.Frame(self.main, bg=BG)
        self.header.pack(fill="x", pady=(0,14))
        self.deck = tk.Frame(self.main, bg=BG)
        self.deck.pack(fill="both", expand=True)
        self.deck.grid_columnconfigure(0, weight=1)
        self.deck.grid_rowconfigure(0, weight=1)
        self.pages = {}

    def page(self, name, subtitle):
        container = tk.Frame(self.deck, bg=BG)
        container.grid(row=0,column=0,sticky="nsew")
        label(container, name, size=24, weight="bold").pack(fill="x")
        label(container, subtitle, color=MUTED).pack(fill="x", pady=(2, 15))
        def show():
            for key, (page, button) in self.pages.items():
                if key == name:
                    page.grid()
                else:
                    page.grid_remove()
                button.configure(bg="#2a4242" if key == name else SIDEBAR, fg=MINT if key == name else TEXT)
        button = tk.Button(self.nav, text=name, command=show, bg=SIDEBAR, fg=TEXT, activebackground="#2a4242",
                           activeforeground=MINT, anchor="w", padx=12, pady=9, relief="flat", borderwidth=0,
                           highlightthickness=1, highlightbackground=SIDEBAR, highlightcolor=MINT,
                           font=("Segoe UI", 10), cursor="hand2")
        button.pack(fill="x", pady=2)
        self.pages[name] = (container, button)
        if len(self.pages) == 1:
            show()
        return container

    def show(self, name):
        self.pages[name][1].invoke()
