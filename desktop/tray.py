"""A Win32 tray entry and global emergency shortcut on a private message thread."""
import ctypes as c
from ctypes import wintypes as w
from threading import Event, Thread

from windows_actions import USER

SHELL = c.WinDLL("shell32", use_last_error=True)
KERNEL = c.WinDLL("kernel32", use_last_error=True)
CALLBACK = c.WINFUNCTYPE(c.c_ssize_t, w.HWND, w.UINT, w.WPARAM, w.LPARAM)
TRAY_MESSAGE = 0x8001


class WindowClass(c.Structure):
    _fields_ = [("style", w.UINT), ("proc", CALLBACK), ("cls_extra", c.c_int), ("win_extra", c.c_int),
                ("instance", w.HINSTANCE), ("icon", w.HICON), ("cursor", w.HANDLE),
                ("background", w.HBRUSH), ("menu", w.LPCWSTR), ("name", w.LPCWSTR)]


class TrayData(c.Structure):
    _fields_ = [("size", w.DWORD), ("window", w.HWND), ("id", w.UINT), ("flags", w.UINT),
                ("callback", w.UINT), ("icon", w.HICON), ("tip", w.WCHAR * 128)]


KERNEL.GetModuleHandleW.argtypes = (w.LPCWSTR,)
KERNEL.GetModuleHandleW.restype = w.HMODULE
USER.CreateWindowExW.argtypes = (w.DWORD, w.LPCWSTR, w.LPCWSTR, w.DWORD, c.c_int, c.c_int, c.c_int, c.c_int,
                                w.HWND, w.HMENU, w.HINSTANCE, w.LPVOID)
USER.CreateWindowExW.restype = w.HWND
USER.RegisterClassW.argtypes = (c.POINTER(WindowClass),)
USER.RegisterClassW.restype = w.ATOM
USER.DestroyWindow.argtypes = (w.HWND,)
USER.UnregisterClassW.argtypes = (w.LPCWSTR, w.HINSTANCE)
USER.DefWindowProcW.argtypes = (w.HWND, w.UINT, w.WPARAM, w.LPARAM)
USER.DefWindowProcW.restype = c.c_ssize_t
USER.RegisterHotKey.argtypes = (w.HWND, c.c_int, w.UINT, w.UINT)
USER.UnregisterHotKey.argtypes = (w.HWND, c.c_int)
USER.LoadImageW.argtypes = (w.HINSTANCE, w.LPCWSTR, w.UINT, c.c_int, c.c_int, w.UINT)
USER.LoadImageW.restype = w.HANDLE
USER.DestroyIcon.argtypes = (w.HICON,)
SHELL.Shell_NotifyIconW.argtypes = (w.DWORD, c.POINTER(TrayData))


class Emergency:
    def __init__(self, icon):
        self.stop = Event()
        self.ready = Event()
        self.triggered = Event()
        self.show = Event()
        self.available = False
        self.icon = str(icon)
        self.thread = Thread(target=self.listen, daemon=True)
        self.thread.start()

    def listen(self):
        @CALLBACK
        def on_event(hwnd, message, param, detail):
            if message == 0x0312 or message == TRAY_MESSAGE and detail == 0x0205:
                self.triggered.set()
                return 0
            if message == TRAY_MESSAGE and detail == 0x0202:
                self.show.set()
                return 0
            return USER.DefWindowProcW(hwnd, message, param, detail)

        name = "KineticInterface.Tray"
        instance = KERNEL.GetModuleHandleW(None)
        window_class = WindowClass(proc=on_event, instance=instance, name=name)
        registered = USER.RegisterClassW(c.byref(window_class))
        hwnd = USER.CreateWindowExW(0, name, name, 0, 0, 0, 0, 0, None, None, instance, None) if registered else None
        self.available = bool(USER.RegisterHotKey(hwnd, 19, 0x4003, 0x7B))
        self.ready.set()
        icon = USER.LoadImageW(None, self.icon, 1, 32, 32, 0x0010) if hwnd else None
        data = TrayData(TrayData.tip.offset + 64 * c.sizeof(w.WCHAR), hwnd, 1, 7, TRAY_MESSAGE, icon, "Kinetic Interface: right-click to stop")
        installed = bool(icon and SHELL.Shell_NotifyIconW(0, c.byref(data)))
        try:
            msg = w.MSG()
            while not self.stop.wait(.015):
                while USER.PeekMessageW(c.byref(msg), None, 0, 0, 1):
                    if msg.message == 0x0312 and not hwnd:
                        self.triggered.set()
                    else:
                        USER.TranslateMessage(c.byref(msg))
                        USER.DispatchMessageW(c.byref(msg))
        finally:
            if self.available:
                USER.UnregisterHotKey(hwnd, 19)
            if installed:
                SHELL.Shell_NotifyIconW(2, c.byref(data))
            if icon:
                USER.DestroyIcon(icon)
            if hwnd:
                USER.DestroyWindow(hwnd)
            if registered:
                USER.UnregisterClassW(name, instance)
