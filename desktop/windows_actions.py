"""Allowlisted Windows actions. Importing this module never emits input."""
import ctypes as c
from ctypes import wintypes as w
from dataclasses import dataclass
from enum import StrEnum
import os
from pathlib import Path
import webbrowser

USER = c.WinDLL("user32", use_last_error=True)
DXVA = c.WinDLL("dxva2", use_last_error=True)
ULONG_PTR = c.c_size_t


class MouseInput(c.Structure):
    _fields_ = [("x", w.LONG), ("y", w.LONG), ("data", w.DWORD), ("flags", w.DWORD),
                ("time", w.DWORD), ("extra", ULONG_PTR)]


class KeyInput(c.Structure):
    _fields_ = [("key", w.WORD), ("scan", w.WORD), ("flags", w.DWORD),
                ("time", w.DWORD), ("extra", ULONG_PTR)]


class InputData(c.Union):
    _fields_ = [("mouse", MouseInput), ("key", KeyInput)]


class Input(c.Structure):
    _fields_ = [("kind", w.DWORD), ("data", InputData)]


USER.SendInput.argtypes = (w.UINT, c.POINTER(Input), c.c_int)
USER.SendInput.restype = w.UINT
USER.OpenInputDesktop.argtypes = (w.DWORD, w.BOOL, w.DWORD)
USER.OpenInputDesktop.restype = w.HANDLE
USER.CloseDesktop.argtypes = (w.HANDLE,)
USER.GetUserObjectInformationW.argtypes = (w.HANDLE, c.c_int, w.LPVOID, w.DWORD, c.POINTER(w.DWORD))
USER.GetForegroundWindow.restype = w.HWND
USER.GetShellWindow.restype = w.HWND
USER.ShowWindowAsync.argtypes = (w.HWND, c.c_int)


def ordinary_desktop():
    desktop = USER.OpenInputDesktop(0, False, 1)
    if not desktop:
        return False
    try:
        name = c.create_unicode_buffer(256)
        needed = w.DWORD()
        return bool(USER.GetUserObjectInformationW(desktop, 2, name, c.sizeof(name), c.byref(needed))) and name.value.casefold() == "default"
    finally:
        USER.CloseDesktop(desktop)


def send(events):
    packet = (Input * len(events))(*events)
    return USER.SendInput(len(packet), packet, c.sizeof(Input))


def mouse(flags, x=0, y=0, data=0):
    return Input(0, InputData(mouse=MouseInput(x, y, data & 0xFFFFFFFF, flags, 0, 0)))


def key(code, up=False):
    extended = 1 if code in {0x21, 0x22, 0x25, 0x26, 0x27, 0x28, 0x5B, 0xB0, 0xB1, 0xB2, 0xB3} else 0
    return Input(1, InputData(key=KeyInput(code, 0, extended | (2 if up else 0), 0, 0)))


def shortcut(*keys):
    events = [key(code) for code in keys] + [key(code, True) for code in reversed(keys)]
    count = send(events)
    if count != len(events):
        if count:
            held = list(keys[:count]) if count <= len(keys) else list(keys[:2 * len(keys) - count])
            if held:
                send([key(code, True) for code in reversed(held)])
        raise OSError("Windows rejected one or more shortcut events.")
    return "Input delivered; destination behavior is application-dependent."


def endpoint():
    from pycaw.pycaw import AudioUtilities
    device = AudioUtilities.GetSpeakers()
    if device is None:
        raise Unsupported("No default audio output device.")
    return device.EndpointVolume


def audio_state():
    volume = endpoint()
    return round(volume.GetMasterVolumeLevelScalar() * 100), bool(volume.GetMute())


class Unsupported(RuntimeError):
    pass


class PhysicalMonitor(c.Structure):
    _fields_ = [("handle", w.HANDLE), ("description", w.WCHAR * 128)]


MONITOR_ENUM = c.WINFUNCTYPE(w.BOOL, w.HANDLE, w.HDC, c.POINTER(w.RECT), w.LPARAM)
USER.EnumDisplayMonitors.argtypes = (w.HDC, c.POINTER(w.RECT), MONITOR_ENUM, w.LPARAM)
DXVA.GetNumberOfPhysicalMonitorsFromHMONITOR.argtypes = (w.HANDLE, c.POINTER(w.DWORD))
DXVA.GetPhysicalMonitorsFromHMONITOR.argtypes = (w.HANDLE, w.DWORD, c.POINTER(PhysicalMonitor))
DXVA.DestroyPhysicalMonitors.argtypes = (w.DWORD, c.POINTER(PhysicalMonitor))
DXVA.GetMonitorBrightness.argtypes = (w.HANDLE, c.POINTER(w.DWORD), c.POINTER(w.DWORD), c.POINTER(w.DWORD))
DXVA.SetMonitorBrightness.argtypes = (w.HANDLE, w.DWORD)


def brightness(value=None):
    """Try one active WMI panel, then readable DDC/CI monitor brightness."""
    from comtypes import COMError
    from comtypes.client import CreateObject
    try:
        locator = CreateObject("WbemScripting.SWbemLocator", dynamic=True)
        service = locator.ConnectServer(".", r"root\wmi")
        panels = [panel for panel in service.ExecQuery("SELECT * FROM WmiMonitorBrightness") if panel.Active]
        if panels:
            panel = panels[0]
            name = panel.InstanceName
            if value is not None:
                methods = next(method for method in service.ExecQuery("SELECT * FROM WmiMonitorBrightnessMethods")
                               if method.InstanceName == name)
                if methods.WmiSetBrightness(0, round(value * 100)):
                    raise OSError("WMI rejected the brightness request.")
                panel = next(item for item in service.ExecQuery("SELECT * FROM WmiMonitorBrightness")
                             if item.InstanceName == name)
            return f"Internal panel brightness {panel.CurrentBrightness}%"
    except (COMError, OSError, StopIteration, AttributeError, ValueError):
        if value is not None and "panels" in locals() and panels:
            raise OSError("Unable to set brightness on the active internal panel.") from None

    handles = []

    @MONITOR_ENUM
    def collect(handle, _dc, _rect, _parameter):
        handles.append(handle)
        return True

    USER.EnumDisplayMonitors(None, None, collect, 0)
    for handle in handles:
        count = w.DWORD()
        if not DXVA.GetNumberOfPhysicalMonitorsFromHMONITOR(handle, c.byref(count)) or not count.value:
            continue
        monitors = (PhysicalMonitor * count.value)()
        if not DXVA.GetPhysicalMonitorsFromHMONITOR(handle, count, monitors):
            continue
        try:
            for monitor in monitors:
                minimum, current, maximum = w.DWORD(), w.DWORD(), w.DWORD()
                arguments = [c.byref(x) for x in (minimum, current, maximum)]
                if not DXVA.GetMonitorBrightness(monitor.handle, *arguments) or maximum.value <= minimum.value:
                    continue
                if value is not None:
                    desired = round(minimum.value + value * (maximum.value - minimum.value))
                    if not DXVA.SetMonitorBrightness(monitor.handle, desired):
                        raise OSError("Display rejected the DDC/CI brightness request.")
                    if not DXVA.GetMonitorBrightness(monitor.handle, *arguments):
                        raise OSError("DDC/CI brightness readback failed.")
                percent = round(100 * (current.value - minimum.value) / (maximum.value - minimum.value))
                return f"{monitor.description}: brightness {percent}%"
        finally:
            DXVA.DestroyPhysicalMonitors(count, monitors)
    raise Unsupported("No readable WMI or DDC/CI brightness control found.")


KEYS = {
    "Enter": (0x0D,), "Escape": (0x1B,), "Space": (0x20,), "Backspace": (8,), "Tab": (9,),
    "Left": (0x25,), "Up": (0x26,), "Right": (0x27,), "Down": (0x28,),
    "Page up": (0x21,), "Page down": (0x22,), "Copy": (0x11, 0x43),
    "Paste": (0x11, 0x56), "Undo": (0x11, 0x5A), "Redo": (0x11, 0x59),
    "Select all": (0x11, 0x41), "Find": (0x11, 0x46), "Save": (0x11, 0x53),
    "Switch app": (0x12, 9), "Next tab": (0x11, 9), "Previous tab": (0x11, 0x10, 9),
    "Snap left": (0x5B, 0x25), "Snap right": (0x5B, 0x27), "Show desktop": (0x5B, 0x44),
    "Previous desktop": (0x5B, 0x11, 0x25), "Next desktop": (0x5B, 0x11, 0x27),
    "Play/pause": (0xB3,), "Next track": (0xB0,), "Previous track": (0xB1,), "Stop media": (0xB2,),
    "Start slideshow": (0x74,),
}
VOLUME = ("Volume up", "Volume down", "Set volume", "Mute", "Unmute", "Toggle mute")
WINDOW = {"Minimize active": 6, "Maximize active": 3, "Restore active": 9}
APPS = {"Calculator": "calc.exe", "Notepad": "notepad.exe", "File Explorer": "explorer.exe"}
LIBRARY = (*KEYS, *VOLUME, *WINDOW, *APPS, "Browser", "Windows Settings", "Set brightness",
           "Pointer", "Left down", "Left up", "Right click", "Vertical scroll", "Horizontal scroll")


class Status(StrEnum):
    VERIFIED = "Verified"
    DELIVERED = "Delivered"
    FAILED = "Failed"
    UNSUPPORTED = "Unsupported"


@dataclass(frozen=True)
class Result:
    status: Status
    detail: str


class WindowsActions:
    def __init__(self):
        self.left_down = False

    def release(self):
        if self.left_down and ordinary_desktop() and send([mouse(4)]) == 1:
            self.left_down = False
        return not self.left_down

    def execute(self, name, value=None):
        if name not in LIBRARY:
            return Result(Status.UNSUPPORTED, "Unknown action.")
        if not ordinary_desktop():
            return Result(Status.UNSUPPORTED, "Interactive Windows desktop is unavailable.")
        try:
            return self.dispatch(name, value)
        except Unsupported as error:
            return Result(Status.UNSUPPORTED, str(error))
        except Exception as error:
            return Result(Status.FAILED, str(error))

    def dispatch(self, name, value):
        if name in KEYS:
            return Result(Status.DELIVERED, shortcut(*KEYS[name]))
        if name in VOLUME:
            device = endpoint()
            if name in ("Mute", "Unmute", "Toggle mute"):
                target = name == "Mute" or name == "Toggle mute" and not device.GetMute()
                device.SetMute(int(target), None)
                actual = bool(device.GetMute())
                return Result(Status.VERIFIED if actual == target else Status.FAILED, "Muted" if actual else "Unmuted")
            current = device.GetMasterVolumeLevelScalar()
            target = float(value) if name == "Set volume" else current + (.05 if name == "Volume up" else -.05)
            target = max(0., min(1., target))
            if abs(target-current) < .001:
                boundary = " (already at the limit)" if name != "Set volume" else " (unchanged)"
                return Result(Status.VERIFIED, f"Master volume {current:.0%}{boundary}")
            device.SetMasterVolumeLevelScalar(target, None)
            actual = device.GetMasterVolumeLevelScalar()
            return Result(Status.VERIFIED if abs(actual - target) <= .035 else Status.FAILED,
                          f"Master volume {current:.0%} to {actual:.0%} (requested {target:.0%})")
        if name == "Set brightness":
            return Result(Status.DELIVERED, brightness(max(0., min(1., float(value)))))
        if name in WINDOW:
            hwnd = USER.GetForegroundWindow()
            if not hwnd or hwnd == USER.GetShellWindow():
                raise Unsupported("No eligible foreground window.")
            if not USER.ShowWindowAsync(hwnd, WINDOW[name]):
                raise OSError("Window did not accept the state-change request.")
            return Result(Status.DELIVERED, "Window state change submitted.")
        if name in APPS:
            os.startfile(str(Path(os.environ["SystemRoot"]) / "System32" / APPS[name]))
        elif name == "Windows Settings":
            os.startfile("ms-settings:")
        elif name == "Browser":
            if not webbrowser.open("about:blank"):
                raise OSError("Unable to open the default browser.")
        elif name == "Pointer":
            x, y = [round(max(0., min(1., coordinate)) * 65535) for coordinate in value]
            if send([mouse(0xC001, x, y)]) != 1:
                raise OSError("Windows rejected cursor movement.")
        else:
            if name == "Right click":
                accepted = send([mouse(8), mouse(16)])
                if accepted != 2:
                    if accepted:
                        send([mouse(16)])
                    raise OSError("Windows rejected right-click input.")
            elif name in ("Left down", "Left up"):
                down = name == "Left down"
                if down != self.left_down:
                    if send([mouse(2 if down else 4)]) != 1:
                        raise OSError("Windows rejected left button input.")
                    self.left_down = down
            else:
                if send([mouse(0x800 if name == "Vertical scroll" else 0x1000, data=int(value))]) != 1:
                    raise OSError("Windows rejected scrolling input.")
        return Result(Status.DELIVERED, "Windows accepted the request.")

