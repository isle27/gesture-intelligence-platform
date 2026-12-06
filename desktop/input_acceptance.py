"""Send real native input only to this explicitly focused disposable test window."""
import ctypes as c
from ctypes import wintypes as w
from time import perf_counter, sleep
import tkinter as tk

from windows_actions import USER, Status, WindowsActions

USER.GetAncestor.argtypes=(w.HWND,w.UINT)
USER.GetAncestor.restype=w.HWND
USER.GetCursorPos.argtypes=(c.POINTER(w.POINT),)
USER.SetCursorPos.argtypes=(c.c_int,c.c_int)

root=tk.Tk()
root.title("Kinetic Interface isolated input acceptance")
root.geometry("380x160")
root.attributes("-topmost",True)
events=[]
target=tk.Label(root,text="Isolated input target")
target.pack(fill="both",expand=True)
target.bind("<KeyPress-Tab>",lambda e:events.append("tab"))
target.bind("<ButtonRelease-1>",lambda e:events.append("click"))
root.update()
target.focus_force()
root.update()
hwnd=USER.GetAncestor(root.winfo_id(),2)
USER.SetForegroundWindow.argtypes=(w.HWND,)
USER.SetForegroundWindow(hwnd)
deadline=perf_counter()+1.5
while USER.GetForegroundWindow()!=hwnd and perf_counter()<deadline:
    root.update()
    sleep(.02)
start=w.POINT()
USER.GetCursorPos(c.byref(start))
actions=WindowsActions()
moved=False

def guard():
    if USER.GetForegroundWindow()!=hwnd:
        raise RuntimeError("Test window was not foreground; input was withheld.")

def wait_for(event):
    until=perf_counter()+1
    while event not in events and perf_counter()<until:
        root.update()
        sleep(.02)
    assert event in events, events

try:
    guard()
    assert actions.execute("Tab").status == Status.DELIVERED
    wait_for("tab")
    guard()
    x=target.winfo_rootx()+target.winfo_width()//2
    y=target.winfo_rooty()+target.winfo_height()//2
    nx=(x-USER.GetSystemMetrics(76))/max(1,USER.GetSystemMetrics(78)-1)
    ny=(y-USER.GetSystemMetrics(77))/max(1,USER.GetSystemMetrics(79)-1)
    assert actions.execute("Pointer",(nx,ny)).status == Status.DELIVERED
    moved=True
    pointer=w.POINT()
    USER.GetCursorPos(c.byref(pointer))
    assert abs(pointer.x-x)<=2 and abs(pointer.y-y)<=2
    guard()
    assert actions.execute("Left down").status == Status.DELIVERED
    assert actions.execute("Left up").status == Status.DELIVERED
    wait_for("click")
    print("Isolated window received a real Tab event and click; Windows cursor reached the target.")
finally:
    actions.release()
    if moved and USER.GetForegroundWindow()==hwnd:
        USER.SetCursorPos(start.x,start.y)
    root.destroy()

