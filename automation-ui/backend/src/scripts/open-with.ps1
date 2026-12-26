param(
    [Parameter(Mandatory=$true)]
    [string]$FilePath
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $FilePath)) {
    Write-Error "File not found: $FilePath"
    exit 1
}

# Resolve full absolute normalized path
$fullPath = (Get-Item -LiteralPath $FilePath).FullName

$csharp = @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

public class ShellHelper {
    [Flags]
    public enum OPEN_AS_INFO_FLAGS : uint {
        OAIF_ALLOW_REGISTRATION = 0x00000001,
        OAIF_REGISTER_EXT       = 0x00000002,
        OAIF_EXEC               = 0x00000004,
        OAIF_FORCE_REGISTRATION = 0x00000008,
        OAIF_HIDE_REGISTRATION  = 0x00000020,
        OAIF_URL_PROTOCOL       = 0x00000040,
        OAIF_FILE_IS_URI        = 0x00000080
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct OPENASINFO {
        [MarshalAs(UnmanagedType.LPWStr)]
        public string cszFile;
        [MarshalAs(UnmanagedType.LPWStr)]
        public string cszClass;
        public OPEN_AS_INFO_FLAGS oaifInFlags;
    }

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("shell32.dll", EntryPoint = "SHOpenWithDialog", CharSet = CharSet.Unicode, SetLastError = true)]
    public static extern int SHOpenWithDialog(IntPtr hwndParent, ref OPENASINFO poa_info);

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern bool AllowSetForegroundWindow(int dwProcessId);

    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, int dwExtraInfo);

    [DllImport("user32.dll")]
    public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    public static extern bool EnumWindows(EnumWindowsProc enumProc, IntPtr lParam);

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    public static extern bool IsWindowVisible(IntPtr hWnd);

    public const int ASFW_ANY = -1;
    public const byte VK_MENU = 0x12;
    public const uint KEYEVENTF_KEYUP = 0x0002;
    public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
    public static readonly IntPtr HWND_NOTOPMOST = new IntPtr(-2);
    public const uint SWP_NOMOVE = 0x0002;
    public const uint SWP_NOSIZE = 0x0001;
    public const uint SWP_SHOWWINDOW = 0x0040;

    public static void ForceForeground(IntPtr hWnd) {
        if (hWnd == IntPtr.Zero) return;
        AllowSetForegroundWindow(ASFW_ANY);
        keybd_event(VK_MENU, 0, 0, 0);
        keybd_event(VK_MENU, 0, KEYEVENTF_KEYUP, 0);
        SetWindowPos(hWnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        SetForegroundWindow(hWnd);
        SetWindowPos(hWnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
    }

    public static void BringProcessWindowsToFront(int pid) {
        EnumWindows((hWnd, lParam) => {
            uint windowPid;
            GetWindowThreadProcessId(hWnd, out windowPid);
            if (windowPid == (uint)pid && IsWindowVisible(hWnd)) {
                ForceForeground(hWnd);
            }
            return true;
        }, IntPtr.Zero);
    }

    public static int Show(string fullPath, string ext) {
        AllowSetForegroundWindow(ASFW_ANY);

        // Tap Alt to lift foreground lock so new dialog gets immediate focus
        keybd_event(VK_MENU, 0, 0, 0);
        keybd_event(VK_MENU, 0, KEYEVENTF_KEYUP, 0);

        IntPtr parentHwnd = GetForegroundWindow();

        // Start watcher thread to continuously ensure OpenWith dialog is popped to the front
        Thread watcher = new Thread(() => {
            for (int i = 0; i < 30; i++) {
                Thread.Sleep(100);
                Process[] procs = Process.GetProcessesByName("OpenWith");
                foreach (Process p in procs) {
                    try {
                        BringProcessWindowsToFront(p.Id);
                    } catch {}
                }
            }
        });
        watcher.IsBackground = true;
        watcher.Start();

        OPENASINFO info = new OPENASINFO();
        info.cszFile = fullPath;
        info.cszClass = ext;
        info.oaifInFlags = OPEN_AS_INFO_FLAGS.OAIF_EXEC | OPEN_AS_INFO_FLAGS.OAIF_REGISTER_EXT;

        return SHOpenWithDialog(parentHwnd, ref info);
    }
}
'@

Add-Type -TypeDefinition $csharp -ErrorAction Stop

$ext = [System.IO.Path]::GetExtension($fullPath)
$result = [ShellHelper]::Show($fullPath, $ext)
Write-Output "HRESULT: $result"
