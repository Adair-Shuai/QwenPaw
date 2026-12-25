using System;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace UGSci.PetrelBridge
{
    internal static class Approval
    {
        private static readonly TimeSpan Limit = TimeSpan.FromSeconds(60);

        // A native host window need not be a managed Form. Wrap the HWND
        // without subclassing it, changing its state or taking ownership.
        private sealed class MainWindow : IWin32Window
        {
            public IntPtr Handle { get; private set; }
            internal MainWindow(IntPtr handle) { Handle = handle; }
        }

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr handle, out uint pid);
        [DllImport("user32.dll")]
        private static extern IntPtr GetAncestor(IntPtr handle, uint flags);
        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr handle);
        [DllImport("user32.dll")]
        private static extern bool IsWindowEnabled(IntPtr handle);
        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr handle);

        [StructLayout(LayoutKind.Sequential)]
        private struct FlashInfo
        {
            internal uint Size;
            internal IntPtr Handle;
            internal uint Flags, Count, Timeout;
        }

        [DllImport("user32.dll")]
        private static extern bool FlashWindowEx(ref FlashInfo info);

        private static bool LocalTopLevel(IntPtr handle, int pid)
        {
            uint owner;
            return handle != IntPtr.Zero && GetWindowThreadProcessId(handle, out owner) != 0
                && owner == (uint)pid && GetAncestor(handle, 2 /* GA_ROOT */) == handle;
        }

        internal static IWin32Window SelectOwner(Form active, int pid, Func<IntPtr> mainWindow)
        {
            if (active != null && active.IsHandleCreated && !active.Disposing && !active.IsDisposed
                && LocalTopLevel(active.Handle, pid) && IsWindowEnabled(active.Handle))
                return active;
            var main = mainWindow();
            return LocalTopLevel(main, pid) && IsWindowEnabled(main) ? new MainWindow(main) : null;
        }

        internal static void RequireOwner(IWin32Window owner, int pid, string operation)
        {
            if (owner == null || !LocalTopLevel(owner.Handle, pid)
                || !IsWindowVisible(owner.Handle) || !IsWindowEnabled(owner.Handle))
                throw new BridgeException("APPROVAL_OWNER_UNAVAILABLE",
                    "本机 Petrel PID " + pid + " 主窗口不可用，本次操作未提交。请核对主窗口和待处理对话框后重试。", operation);
        }

        private static void NotifyTaskbar(IntPtr handle, int pid)
        {
            if (!LocalTopLevel(handle, pid)) return;
            var flash = new FlashInfo {
                Size = (uint)Marshal.SizeOf(typeof(FlashInfo)), Handle = handle,
                Flags = 2 /* FLASHW_TRAY */, Count = 3, Timeout = 0
            };
            FlashWindowEx(ref flash);
        }

        internal static Form CreateDialog(string details, int pid)
        {
            var dialog = new Form {
                Text = "UGSci · Petrel 操作确认（PID " + pid + "）", ClientSize = new Size(650, 370),
                MinimumSize = new Size(480, 320), StartPosition = FormStartPosition.CenterParent,
                MaximizeBox = false, MinimizeBox = false, ShowInTaskbar = false,
                AutoScaleMode = AutoScaleMode.Dpi
            };
            var controls = new FlowLayoutPanel {
                Dock = DockStyle.Bottom, Height = 48, Padding = new Padding(6),
                FlowDirection = FlowDirection.RightToLeft
            };
            var cancel = new Button { Text = "取消", AutoSize = true, DialogResult = DialogResult.Cancel };
            var allow = new Button { Text = "允许本次操作", AutoSize = true, DialogResult = DialogResult.OK };
            var header = new Label {
                Text = "Petrel PID " + pid + " · 本机程序请求修改工程、导出文件或启动计算。请核对目标和参数，60 秒后自动取消。",
                Dock = DockStyle.Top, Height = 56, Padding = new Padding(8)
            };
            controls.Controls.Add(cancel);
            controls.Controls.Add(allow);
            dialog.Controls.Add(new TextBox {
                ReadOnly = true, Text = details, Dock = DockStyle.Fill, Multiline = true,
                ScrollBars = ScrollBars.Vertical, TabStop = false
            });
            dialog.Controls.Add(header);
            dialog.Controls.Add(controls);
            dialog.AcceptButton = dialog.CancelButton = cancel;
            dialog.ActiveControl = cancel;
            return dialog;
        }

        internal static void Poll(Form dialog, TimeSpan elapsed, bool connected)
        {
            if (!connected || elapsed >= Limit) dialog.DialogResult = DialogResult.Cancel;
        }

        internal static Point CenterIn(Rectangle area, Size size)
        {
            return new Point(area.Left + Math.Max(0, (area.Width - size.Width) / 2),
                area.Top + Math.Max(0, (area.Height - size.Height) / 2));
        }

        internal static void Confirm(string operation, string details, Func<bool> connected)
        {
            int pid;
            IWin32Window owner;
            using (var process = Process.GetCurrentProcess())
            {
                pid = process.Id;
                owner = SelectOwner(Form.ActiveForm, pid, () => process.MainWindowHandle);
            }
            RequireOwner(owner, pid, operation);
            using (var dialog = CreateDialog(details, pid))
            using (var timer = new Timer { Interval = 500 })
            {
                // Iconic windows have an off-screen rectangle. Use the monitor
                // of the restored owner, without restoring or activating it.
                if (IsIconic(owner.Handle))
                {
                    dialog.StartPosition = FormStartPosition.Manual;
                    dialog.Load += delegate {
                        dialog.Location = CenterIn(Screen.FromHandle(owner.Handle).WorkingArea, dialog.Size);
                    };
                }
                dialog.Shown += delegate {
                    if (owner is MainWindow && Form.ActiveForm == null) NotifyTaskbar(owner.Handle, pid);
                };
                var clock = Stopwatch.StartNew();
                timer.Tick += delegate { Poll(dialog, clock.Elapsed, connected()); };
                timer.Start();
                var result = dialog.ShowDialog(owner);
                if (clock.Elapsed >= Limit)
                    throw new BridgeException("APPROVAL_TIMEOUT", "Approval expired. No changes were submitted.", operation);
                if (result != DialogResult.OK || !connected())
                    throw new BridgeException("APPROVAL_DECLINED", "The operation was not approved.", operation);
            }
        }
    }
}
