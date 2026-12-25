using System;
using System.Diagnostics;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;

namespace UGSci.PetrelBridge
{
    // Use only hidden HWNDs belonging to this test process. No message loop,
    // displayed form, desktop input, taskbar notifications, Petrel or IPC.
    internal static class ApprovalTests
    {
        private static int checks;

        private static void Expect(bool condition, string message)
        {
            if (!condition) throw new Exception(message);
            checks++;
        }

        private static void ExpectUnavailable(IWin32Window owner, int pid)
        {
            try
            {
                Approval.RequireOwner(owner, pid, "cases.run");
                throw new Exception("Unavailable owner accepted");
            }
            catch (BridgeException error)
            {
                Expect(error.Code == "APPROVAL_OWNER_UNAVAILABLE" && error.Target == "cases.run"
                    && error.Message.Contains("PID " + pid) && error.Message.Contains("未提交"), "owner error");
            }
        }

        private static void CheckOwners(int pid)
        {
            using (var active = new Form())
            using (var main = new Form())
            using (var child = new Button())
            {
                main.Controls.Add(child);
                IntPtr activeHandle = active.Handle;
                IntPtr mainHandle = main.Handle;
                Expect(activeHandle != IntPtr.Zero && mainHandle != IntPtr.Zero, "hidden handles");
                var selected = Approval.SelectOwner(active, pid,
                    delegate { throw new Exception("Unnecessary fallback"); });
                Expect(Object.ReferenceEquals(selected, active), "preserve foreground Form");
                var background = Approval.SelectOwner(null, pid, () => mainHandle);
                Expect(background != null && background.Handle == mainHandle, "native main window fallback");
                ExpectUnavailable(background, pid); // hidden even though its PID is correct
                ExpectUnavailable(null, pid);
                Expect(Approval.SelectOwner(null, pid, () => IntPtr.Zero) == null, "null handle");
                Expect(Approval.SelectOwner(active, pid + 1, () => mainHandle) == null, "mismatched PID");
                Expect(Approval.SelectOwner(null, pid, () => child.Handle) == null, "child handle");
                active.Enabled = false;
                Expect(Approval.SelectOwner(active, pid, () => mainHandle).Handle == mainHandle, "disabled foreground");
                active.Dispose();
                Expect(Approval.SelectOwner(active, pid, () => mainHandle).Handle == mainHandle, "disposed foreground");
                Expect(Approval.SelectOwner(null, pid, () => activeHandle) == null, "stale handle");
                main.Enabled = false;
                Expect(Approval.SelectOwner(null, pid, () => mainHandle) == null, "disabled main");
                Expect(!main.Visible && !child.Visible, "must stay hidden");
            }
            var work = new Rectangle(-1920, -200, 1920, 1040);
            Expect(Approval.CenterIn(work, new Size(650, 370)) == new Point(-1285, 135), "secondary monitor");
            Expect(Approval.CenterIn(work, new Size(2200, 1200)) == work.Location, "small work area");
        }

        private sealed class CancelProbe : Control
        {
            internal void ClickCancel(Form dialog)
            {
                var button = (Button)dialog.AcceptButton;
                Expect(button.DialogResult == DialogResult.Cancel, "default must cancel");
                // PerformClick requires a visible window. Exercise WinForms'
                // actual Button.OnClick through Control.InvokeOnClick instead.
                InvokeOnClick(button, EventArgs.Empty);
            }
        }

        private static void CheckDialog(int pid)
        {
            using (var dialog = Approval.CreateDialog("工程 A\r\n目标 B", pid))
            using (var probe = new CancelProbe())
            {
                Expect(dialog.Text.StartsWith("UGSci · Petrel 操作确认") && dialog.Text.Contains("PID " + pid), "title");
                var header = dialog.Controls.OfType<Label>().Single().Text;
                Expect(header.Contains("PID " + pid) && header.Contains("60 秒"), "warning");
                var details = dialog.Controls.OfType<TextBox>().Single();
                Expect(details.ReadOnly && details.Text == "工程 A\r\n目标 B", "read-only target");
                Expect(!dialog.TopMost && dialog.StartPosition == FormStartPosition.CenterParent, "owner placement");
                Expect(dialog.ActiveControl == dialog.CancelButton && dialog.AcceptButton == dialog.CancelButton,
                    "initial control and Enter/Escape");
                Expect(dialog.DialogResult == DialogResult.None && !dialog.Visible, "unanswered");
                probe.ClickCancel(dialog);
                Expect(dialog.DialogResult == DialogResult.Cancel && !dialog.Visible, "WinForms cancellation");
                dialog.DialogResult = DialogResult.None;
                Approval.Poll(dialog, TimeSpan.FromMilliseconds(59999), true);
                Expect(dialog.DialogResult == DialogResult.None, "deadline not reached");
                Approval.Poll(dialog, TimeSpan.FromSeconds(60), true);
                Expect(dialog.DialogResult == DialogResult.Cancel, "timeout");
                dialog.DialogResult = DialogResult.None;
                Approval.Poll(dialog, TimeSpan.Zero, false);
                Expect(dialog.DialogResult == DialogResult.Cancel, "disconnected");
            }
        }

        [STAThread]
        public static int Main()
        {
            try
            {
                using (var process = Process.GetCurrentProcess())
                {
                    CheckOwners(process.Id);
                    CheckDialog(process.Id);
                }
                Console.WriteLine("PASS {0} hidden WinForms owner, placement, PID, cancel, timeout and disconnect checks", checks);
                return 0;
            }
            catch (Exception error)
            {
                Console.Error.WriteLine(error);
                return 1;
            }
        }
    }
}
