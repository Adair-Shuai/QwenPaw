using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Web.Script.Serialization;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;
using Microsoft.Win32.SafeHandles;

[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.6.2")]

internal static class UGSciUpdateAssistant
{
    private const int InvalidArguments = 2;
    private const int UpdateFailed = 3;

    [STAThread]
    private static int Main(string[] args)
    {
        Options options;
        try { options = Options.Parse(args); }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "UGSci Update",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return InvalidArguments;
        }

        using (var singleton = new Mutex(false, "Local\\UGSciDesktopUpdateAssistant"))
        {
            bool acquired;
            try { acquired = singleton.WaitOne(0); }
            catch (AbandonedMutexException) { acquired = true; }
            if (!acquired)
            {
                WriteFailure(options, new InvalidOperationException(
                    "Another UGSci update is already running."));
                return UpdateFailed;
            }
            try
            {
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                using (var form = new UpdateForm(options))
                {
                    Application.Run(form);
                    return form.ResultCode;
                }
            }
            finally
            {
                try { singleton.ReleaseMutex(); } catch (ApplicationException) { }
            }
        }
    }

    private sealed class Options
    {
        public string PackagePath;
        public string ExpectedSha256;
        public string TargetVersion;
        public string ReadyFile;
        public int ParentPid;

        public static Options Parse(string[] args)
        {
            var options = new Options();
            for (int i = 0; i < args.Length; i++)
            {
                string value = i + 1 < args.Length ? args[i + 1] : null;
                switch (args[i].ToLowerInvariant())
                {
                    case "--package": options.PackagePath = Require(value, args[i]); i++; break;
                    case "--sha256": options.ExpectedSha256 = Require(value, args[i]); i++; break;
                    case "--version": options.TargetVersion = Require(value, args[i]); i++; break;
                    case "--ready-file": options.ReadyFile = Require(value, args[i]); i++; break;
                    case "--parent-pid":
                        if (!int.TryParse(Require(value, args[i]), NumberStyles.None,
                                CultureInfo.InvariantCulture, out options.ParentPid) || options.ParentPid <= 0)
                            throw new ArgumentException("--parent-pid must be a positive process ID.");
                        i++;
                        break;
                    default: throw new ArgumentException("Unknown update assistant argument: " + args[i]);
                }
            }
            options.PackagePath = Path.GetFullPath(Require(options.PackagePath, "--package"));
            options.ReadyFile = Path.GetFullPath(Require(options.ReadyFile, "--ready-file"));
            Require(options.TargetVersion, "--version");
            string hash = Require(options.ExpectedSha256, "--sha256").Trim().ToLowerInvariant();
            if (hash.Length != 64)
                throw new ArgumentException("--sha256 must be a 64-character hexadecimal digest.");
            foreach (char c in hash)
                if (!Uri.IsHexDigit(c)) throw new ArgumentException("--sha256 is not hexadecimal.");
            options.ExpectedSha256 = hash;
            if (!File.Exists(options.PackagePath))
                throw new FileNotFoundException("The cached update package is missing.", options.PackagePath);
            return options;
        }

        private static string Require(string value, string name)
        {
            if (string.IsNullOrWhiteSpace(value))
                throw new ArgumentException("Missing required update assistant argument " + name + ".");
            return value;
        }
    }

    private sealed class UpdateForm : Form
    {
        private readonly Options options;
        private readonly Label title;
        private readonly Label stageLabel;
        private readonly Label detailLabel;
        private readonly InstallerStyle.Sidebar sidebar;
        private readonly InstallerStyle.Progress progress;
        private readonly Label percentLabel, versionLabel, footerNote;
        private readonly Panel rule;
        private InstallerStyle theme;
        private readonly Button logButton;
        private readonly Button closeButton;
        private Button locateInstaller;
        private readonly string stateRoot;
        private readonly string logPath;
        private readonly string journalPath;
        private string stagingRoot;
        private string fullInstallerPath;
        private bool preserveStaging;
        private Dictionary<string, string> payloadHashes;
        private InstallTransaction transaction;
        private Process launchedApplication;
        private bool allowClose;
        public int ResultCode { get; private set; }

        public UpdateForm(Options value) : this(value, Path.Combine(Environment.GetFolderPath(
            Environment.SpecialFolder.LocalApplicationData), "UGSci", "updates"))
        {
            Shown += delegate { SignalReadyAndStart(); };
        }

        private UpdateForm(Options value, string updates)
        {
            options = value;
            ResultCode = UpdateFailed;
            stateRoot = Path.GetFullPath(updates);
            Directory.CreateDirectory(stateRoot);
            logPath = Path.Combine(stateRoot, "update-" + DateTime.UtcNow.ToString(
                "yyyyMMdd-HHmmss-fff", CultureInfo.InvariantCulture) + ".log");
            journalPath = Path.Combine(stateRoot, "update-journal.json");

            SuspendLayout();
            Text = Localized("UGSci 更新", "UGSci Update");
            Icon = TryLoadIcon();
            Font = InstallerStyle.BodyFont();
            AutoScaleDimensions = new SizeF(96, 96);
            AutoScaleMode = AutoScaleMode.Dpi;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = true;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(740, 374);
            sidebar = new InstallerStyle.Sidebar(Icon, Localized("准备更新", "Prepare"),
                Localized("安装更新", "Install"), Localized("重新启动", "Restart"));
            title = new Label {
                Text = Localized("正在更新 UGSci", "Updating UGSci"), UseMnemonic = false,
                Font = InstallerStyle.HeadingFont(), AutoEllipsis = true, TextAlign = ContentAlignment.MiddleLeft
            };
            versionLabel = new Label {
                Text = Localized("目标版本  ", "Target version  ") + options.TargetVersion,
                Tag = "muted", AutoEllipsis = true, UseMnemonic = false
            };
            stageLabel = new Label {
                Text = Localized("正在准备更新…", "Preparing update..."), AutoEllipsis = true,
                TextAlign = ContentAlignment.MiddleLeft, UseMnemonic = false
            };
            detailLabel = new Label {
                Text = Localized("准备完成后将自动关闭旧版 UGSci。", "UGSci will close after this update window is ready."),
                AutoEllipsis = true, UseMnemonic = false, Tag = "muted"
            };
            progress = new InstallerStyle.Progress { AccessibleName = Localized("更新进度", "Update progress") };
            percentLabel = new Label { Text = "0%", Tag = "accent", TextAlign = ContentAlignment.MiddleRight };
            rule = new Panel { Tag = "rule" };
            footerNote = new Label {
                Tag = "muted", AutoEllipsis = true, TextAlign = ContentAlignment.MiddleRight,
                Text = Localized("更新期间请保持窗口打开。", "Keep this window open during the update.")
            };
            logButton = new InstallerStyle.ActionButton { Name = "openLog", Text = Localized("查看日志", "Open log"),
                Quiet = true, Cursor = Cursors.Hand, Enabled = false, Visible = false };
            closeButton = new InstallerStyle.ActionButton { Text = Localized("关闭", "Close"), Enabled = false, Visible = false };
            logButton.Click += delegate { OpenLog(); };
            closeButton.Click += delegate { allowClose = true; Close(); };
            Controls.AddRange(new Control[] { sidebar, title, versionLabel, stageLabel, detailLabel, progress,
                percentLabel, rule, footerNote, logButton, closeButton });
            ApplyPalette(InstallerStyle.WindowsDark(), SystemInformation.HighContrast);
            logButton.EnabledChanged += delegate { logButton.Visible = logButton.Enabled; ArrangeContent(); };
            closeButton.EnabledChanged += delegate {
                closeButton.Visible = closeButton.Enabled;
                footerNote.Visible = !closeButton.Enabled;
                ArrangeContent();
            };
            stageLabel.TextChanged += delegate { ArrangeContent(); };
            progress.VisibleChanged += delegate { ArrangeContent(); };
            Resize += delegate { ArrangeContent(); };
            Shown += delegate { FitToWorkingArea(Screen.FromControl(this).WorkingArea); };
            ResumeLayout(true);
            ArrangeContent();
            FormClosing += delegate(object sender, FormClosingEventArgs e) {
                if (!allowClose)
                {
                    e.Cancel = true;
                    MessageBox.Show(this, Localized("更新进行中，请等待完成后再关闭。", "Please wait for the update to finish."), Text,
                        MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
            };
        }

        private void ApplyPalette(bool dark, bool contrast)
        {
            theme = new InstallerStyle(dark, contrast);
            theme.Apply(this);
        }

        private void FitToWorkingArea(Rectangle area)
        {
            Size = new Size(Math.Min(Width, area.Width), Math.Min(Height, area.Height));
            Location = new Point(Math.Max(area.Left, Math.Min(Left, area.Right - Width)),
                Math.Max(area.Top, Math.Min(Top, area.Bottom - Height)));
            ArrangeContent();
        }

        private void ArrangeContent()
        {
            // Use actual scaled bounds, including controls added after the DPI pass.
            if (sidebar == null || sidebar.Width == 0 || closeButton == null || IsDisposed) return;
            double scale = sidebar.Width / 160d;
            Func<int, int> px = delegate(int n) { return (int)Math.Round(n * scale); };
            int left = sidebar.Width + px(30), right = ClientSize.Width - px(30);
            int width = Math.Max(1, right - left);
            var primary = Controls["continueInstall"] ?? Controls["retryUpdate"];
            int gap = px(10), logWidth = px(103), closeWidth = px(96);
            int actionWidth = px(CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh" ? 113 : 148);
            int actionGroup = (primary != null && primary.Visible && primary.Enabled) ? actionWidth + gap : 0;
            if (closeButton.Visible) actionGroup += closeWidth;
            int utilityGroup = logButton.Visible ? logWidth : 0;
            if (locateInstaller != null && locateInstaller.Visible) utilityGroup += gap + px(136);
            // When DPI or the available work area leaves less room, give the
            // utility buttons their own row above the close and install actions.
            bool stackFooter = utilityGroup > 0 && actionGroup > 0 && width < utilityGroup + gap + actionGroup;
            int rowOffset = stackFooter ? px(46) : 0;
            int footer = ClientSize.Height - px(72) - rowOffset;
            bool compact = footer < px(278);
            int stageTop = px(compact ? 88 : 111);
            int stageWidth = Math.Max(1, width - (progress.Visible ? px(78) : 0));
            int stageHeight = Math.Max(px(32), TextRenderer.MeasureText(stageLabel.Text, stageLabel.Font,
                new Size(stageWidth, 4096), TextFormatFlags.NoPrefix | TextFormatFlags.NoPadding | TextFormatFlags.WordBreak).Height);
            int barY = stageTop + stageHeight + px(11);
            int detailTop = progress.Visible ? barY + px(26) : barY;
            title.SetBounds(left, px(compact ? 10 : 22), width, px(46));
            versionLabel.SetBounds(left, px(compact ? 56 : 70), width, px(24));
            percentLabel.Visible = progress.Visible;
            percentLabel.SetBounds(right - px(73), stageTop, px(73), px(32));
            stageLabel.SetBounds(left, stageTop, stageWidth, stageHeight);
            progress.SetBounds(left, barY, width, px(8));
            detailLabel.SetBounds(left, detailTop, width, Math.Max(1, footer - detailTop - px(10)));
            rule.SetBounds(sidebar.Width, footer, ClientSize.Width - sidebar.Width, Math.Max(1, px(1)));
            int y = footer + px(17), h = px(38);
            logButton.SetBounds(left, y, logWidth, h);
            footerNote.SetBounds(left + px(115), y, width - px(115), h);
            int closeRight = right;
            if (primary != null)
            {
                primary.SetBounds(right - actionWidth, y + rowOffset, actionWidth, h);
                if (primary.Visible && primary.Enabled) closeRight -= actionWidth + gap;
            }
            closeButton.SetBounds(closeRight - closeWidth, y + rowOffset, closeWidth, h);
            if (locateInstaller != null)
            {
                int utilityRight = stackFooter ? right : closeButton.Left - gap;
                int available = utilityRight - logButton.Right - gap;
                int locateWidth = Math.Min(px(136), available);
                locateInstaller.SetBounds(logButton.Right + gap, y, Math.Max(1, locateWidth), h);
                if (locateInstaller.Visible)
                    locateInstaller.Text = locateWidth < px(112) ? Localized("定位", "File") : Localized("定位安装文件", "Show Setup file");
            }
        }

        private Button AddAction(string name, string caption, bool primary)
        {
            var action = new InstallerStyle.ActionButton { Name = name, Text = caption, Primary = primary };
            action.VisibleChanged += delegate { ArrangeContent(); };
            action.EnabledChanged += delegate { ArrangeContent(); };
            Controls.Add(action);
            theme.Apply(action);
            ArrangeContent();
            return action;
        }

        private void SignalReadyAndStart()
        {
            try
            {
                WithSetupIdle(delegate {
                    foreach (string guard in Directory.GetFiles(stateRoot, "install-transaction-*-guarded.json.writer"))
                    {
                        CheckLegacyWriter(guard);
                        try { using (File.Open(guard, FileMode.Open, FileAccess.Read, FileShare.None)) { } }
                        catch (IOException) { throw new SetupStillRunningException(); }
                    }
                });
                string parent = Path.GetDirectoryName(options.ReadyFile);
                if (!string.IsNullOrWhiteSpace(parent)) Directory.CreateDirectory(parent);
                File.WriteAllText(options.ReadyFile, Process.GetCurrentProcess().Id.ToString(
                    CultureInfo.InvariantCulture), Encoding.ASCII);
                WriteJournal("assistant-ready", null);
            }
            catch (Exception error)
            {
                FinishFailure(error);
                return;
            }
            var worker = new Thread(RunUpdate) { IsBackground = true };
            worker.Start();
        }

        private static bool SupportsSetupHealth(string root)
        {
            var metadata = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(
                File.ReadAllText(Path.Combine(root, "version.json")));
            object writer, health;
            return metadata != null &&
                metadata.TryGetValue("setup_writer_protocol", out writer) && object.Equals(writer, 1) &&
                metadata.TryGetValue("setup_health_protocol", out health) && object.Equals(health, 1);
        }

        // Setup owns privileged filesystem operations until the original user
        // has actually started the new app. Only fixed signals cross this boundary.
        private sealed class SetupHealthSession : IDisposable
        {
            private readonly List<EventWaitHandle> handles = new List<EventWaitHandle>();
            private readonly EventWaitHandle ready, commit, rollback, committed, restored;
            public bool Committed { get { return committed.WaitOne(0); } }
            public bool Restored { get { return restored.WaitOne(0); } }

            public SetupHealthSession(string transactionFile)
            {
                const string prefix = "install-transaction-", suffix = "-health-guarded.json";
                string name = Path.GetFileName(transactionFile);
                Guid id;
                if (name.Length != prefix.Length + 32 + suffix.Length ||
                    !Guid.TryParseExact(name.Substring(prefix.Length, 32), "N", out id) ||
                    name != prefix + id.ToString("N") + suffix)
                    throw new ArgumentException("Invalid health transaction name.");
                string key = @"Local\UGSciUpdate-" + WindowsIdentity.GetCurrent().User.Value +
                    "-" + id.ToString("N") + "-";
                try
                {
                    ready = CreateSignal(key + "ready");
                    commit = CreateSignal(key + "commit");
                    rollback = CreateSignal(key + "rollback");
                    committed = CreateSignal(key + "committed");
                    restored = CreateSignal(key + "restored");
                }
                catch { Dispose(); throw; }
            }

            private EventWaitHandle CreateSignal(string name)
            {
                bool created;
                var signal = new EventWaitHandle(false, EventResetMode.ManualReset, name, out created);
                handles.Add(signal);
                if (!created) throw new InvalidOperationException("Update session is already in use.");
                return signal;
            }

            public void Monitor(Process setup, TimeSpan budget, Action verify)
            {
                var clock = Stopwatch.StartNew();
                while (!ready.WaitOne(0))
                {
                    if (setup.HasExited) throw new InvalidOperationException("Setup exited before activation.");
                    if (clock.Elapsed >= budget)
                    {
                        rollback.Set();
                        throw new SetupStillRunningException();
                    }
                    ready.WaitOne(100);
                }
                if (setup.HasExited || Committed || Restored)
                    throw new InvalidDataException("Setup did not wait for startup verification.");
                try
                {
                    verify();
                    if (setup.HasExited || Committed || Restored)
                        throw new InvalidDataException("Setup stopped during startup verification.");
                }
                catch
                {
                    rollback.Set();
                    WaitForSetupExit(setup, TimeSpan.FromMinutes(3));
                    throw;
                }
                commit.Set();
                WaitForSetupExit(setup, TimeSpan.FromMinutes(3));
                if (!Committed || Restored || setup.ExitCode != 0)
                    throw new InvalidOperationException("Setup did not confirm the installation.");
            }

            public void Dispose()
            {
                foreach (var signal in handles) signal.Dispose();
                handles.Clear();
            }
        }

        private string StartAndVerify(string target)
        {
            WriteJournal("installed", null);
            SetStage("Checking the new installation", "Verifying the installed executable and version...", 94,
                "正在核对安装版本", "正在检查程序文件和安装位置。");
            string installed = FindInstalledExecutable();
            if (!string.Equals(Path.GetDirectoryName(installed), target, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("The installed location has changed: " + installed);
            DateTime markerBefore = LatestStartupMarkerTime();
            SetStage("Starting UGSci", "Waiting for the new backend and plugins to become ready...", 96,
                "正在重新打开 UGSci", "正在等待后台服务和插件启动。");
            // Direct launch inherits the per-update restart token from Tauri.
            // Do not launch the desktop from the elevated Setup process.
            launchedApplication = Process.Start(new ProcessStartInfo {
                FileName = installed,
                WorkingDirectory = Path.GetDirectoryName(installed),
                UseShellExecute = false
            });
            if (launchedApplication == null)
                throw new InvalidOperationException("The updated UGSci process did not start.");
            WaitForStartupHealth(markerBefore, options.TargetVersion, launchedApplication, TimeSpan.FromMinutes(3));
            WriteJournal("health-checked", null);
            return installed;
        }

        private void RunUpdate()
        {
            try
            {
                SetStage("Verifying update package", "Checking the signed download before installation...", 2,
                    "正在验证更新包", "正在检查已下载的签名更新包。");
                string target;
                bool protectedInstall;
                // Keep the package read-locked across verification and extraction.
                using (var package = File.Open(options.PackagePath, FileMode.Open, FileAccess.Read, FileShare.Read))
                {
                    VerifySha256(package, options.ExpectedSha256);
                    package.Position = 0;
                    WriteJournal("verified", null);
                    target = ResolveInstallTarget();
                    InstallBlock blocked = FindProtectedTransactionPath(stateRoot, target);
                    if (blocked != null && blocked.Journal != null)
                    {
                        RequireProtectedRecovery(blocked);
                        return;
                    }
                    protectedInstall = blocked != null;

                    string extraction = Path.Combine(Environment.GetFolderPath(
                        Environment.SpecialFolder.LocalApplicationData), "UGSci", "u",
                        Guid.NewGuid().ToString("N"));
                    if (Directory.Exists(extraction) || File.Exists(extraction))
                        throw new IOException("Update extraction directory already exists.");
                    stagingRoot = extraction;
                    SetStage("Extracting update", "Preparing application files.", 5,
                        "正在准备更新", "正在准备程序文件。");
                    ExtractSafely(package, stagingRoot, delegate(int percent, string entry) {
                        SetStage("Extracting update", "Extracting " + entry, 5 + (percent * 65 / 100),
                            "正在解压更新包", "正在解压 " + entry);
                    });
                    string setup = Path.Combine(stagingRoot, "Setup.exe");
                    if (!File.Exists(setup)) throw new InvalidDataException("The update package does not contain Setup.exe.");
                    if (protectedInstall && !SupportsSetupHealth(stagingRoot))
                    {
                        // Older signed packages cannot keep their privileged writer
                        // alive during startup. Never silently discard that backup.
                        fullInstallerPath = setup;
                        OfferFullInstaller(target);
                        return;
                    }
                    InstallExtractedUpdate(package, setup, target, protectedInstall);
                }
            }
            catch (Exception error) { FinishFailure(error); }
        }

        private void InstallExtractedUpdate(Stream package, string setup, string target, bool protectedInstall)
        {
            if (!protectedInstall) payloadHashes = ReadPayloadHashes(Path.Combine(stagingRoot, "checksums.sha256"));
            WriteJournal("extracted", null);

            SetStage("Waiting for UGSci to close", "Finishing the hand-off from the running application...", 72,
                "正在关闭旧版 UGSci", "正在等待旧进程退出。");
            WaitForParent(options.ParentPid, TimeSpan.FromMinutes(2));
            WriteJournal("parent-exited", null);

            SetStage("Recovering previous update", "Checking for an interrupted installation transaction...", 74,
                "正在检查安装状态", "正在检查上次更新是否中断。");
            if (protectedInstall)
            {
                if (!MayStartSetup(target)) { CleanupStaging(); return; }
            }
            else WithSetupIdle(delegate { RecoverInterruptedTransactions(stateRoot, options, payloadHashes, AppendLog); });

            SetStage("Installing update", "Approve the Windows prompt if shown. UGSci will restart automatically.", 76,
                "正在安装更新", "如 Windows 提示，请允许更新。安装完成后将自动重启 UGSci。");
            string transactionFile = Path.Combine(stateRoot, "install-transaction-" +
                Path.GetFileName(stagingRoot) + (protectedInstall ? "-health" : "") + "-guarded.json");
            string installed, cleanup;
            if (protectedInstall)
            {
                installed = RunProtectedSetup(package, setup, transactionFile, target, out cleanup);
                if (installed == null) return; // A remaining recovery receipt blocks retry.
            }
            else
            {
                try { RunSetup(setup, stagingRoot, transactionFile, target, null, null); }
                catch (SetupStillRunningException) { preserveStaging = true; throw; }
                catch
                {
                    // A remaining journal still needs recovery.
                    if (File.Exists(transactionFile)) transaction = ReadTransaction(transactionFile);
                    throw;
                }
                transaction = ReadTransaction(transactionFile);
                installed = StartAndVerify(target);
                cleanup = CommitTransaction(transaction);
                transaction = null;
            }
            try { RepairApplicationShortcuts(installed, Path.GetDirectoryName(installed)); }
            catch (Exception error) { AppendLog("Shortcut refresh failed: " + error.Message); }
            if (cleanup != null) AppendLog(cleanup);
            TryWriteFinalJournal(cleanup == null ? "restarted" : "restarted-cleanup-pending", cleanup);
            CleanupStaging();
            SetStage(cleanup == null ? Localized("更新完成", "Update complete") :
                Localized("已重启，备份待清理", "Update running; cleanup pending"),
                cleanup ?? ("UGSci " + options.TargetVersion + Localized(" 已安装并重新启动。", " has been installed and restarted.")), 100);
            BeginInvoke((MethodInvoker)delegate {
                ResultCode = 0;
                allowClose = true;
                closeButton.Enabled = true;
                closeButton.Text = Localized("完成", "Done");
                if (cleanup != null) { logButton.Enabled = true; return; }
                var timer = new System.Windows.Forms.Timer { Interval = 1800 };
                timer.Tick += delegate { timer.Stop(); Close(); };
                timer.Start();
            });
        }

        private void FinishFailure(Exception error)
        {
            string rollback = null;
            bool setupPending = error is SetupStillRunningException;
            string outcome = setupPending ? "setup-pending" : "failed";
            bool cancelled = error is OperationCanceledException;
            if (error is SetupRestoredException)
            {
                outcome = "rolled-back";
                rollback = Localized(" 已恢复原版本。", " The previous version was restored.");
            }
            if (transaction != null)
            {
                try
                {
                    SetStage("Restoring previous version", "The new version did not pass its health check.", 0,
                        "正在恢复原版本", "新版本未通过启动检查。");
                    WithSetupIdle(delegate { RollbackTransaction(transaction, launchedApplication, true, payloadHashes, AppendLog); });
                    rollback = " The previous UGSci version was restored and restarted.";
                    outcome = "rolled-back";
                    transaction = null;
                }
                catch (Exception rollbackError)
                {
                    rollback = " Automatic rollback also failed: " + rollbackError.Message;
                    outcome = "rollback-failed";
                }
            }
            AppendLog(error.ToString() + rollback);
            TryWriteFinalJournal(outcome, error.Message + rollback);
            if (!preserveStaging) CleanupStaging();
            BeginInvoke((MethodInvoker)delegate {
                ResultCode = UpdateFailed;
                progress.Value = 0;
                progress.Visible = false;
                title.Text = Localized("UGSci 更新", "UGSci Update");
                stageLabel.Text = setupPending ? Localized("安装程序仍在运行", "Setup still running") :
                    Localized("更新未完成", "Update failed");
                detailLabel.Text = error.Message + rollback;
                if (outcome == "rolled-back")
                {
                    stageLabel.Text = Localized("已恢复原版本", "Previous version restored");
                    detailLabel.Text = Localized("更新未完成，原版本已恢复。可查看日志了解详情。",
                        "The update did not finish. The previous installation is available. See the log for details.");
                }
                if (outcome == "rollback-failed")
                {
                    stageLabel.Text = Localized("原版本恢复失败", "Could not restore the previous version");
                    detailLabel.Text = Localized("请保留原安装目录和备份。查看更新日志，联系管理员恢复安装。",
                        "Keep the installation folder and backup. See the update log and ask your administrator to recover the installation.");
                }
                if (cancelled)
                {
                    stageLabel.Text = Localized("已取消更新", "Update cancelled");
                    progress.Visible = false;
                    var retry = Controls["retryUpdate"] as Button;
                    if (retry == null)
                    {
                        retry = AddAction("retryUpdate", Localized("重试更新", "Retry update"), true);
                        retry.Click += delegate {
                            if (!retry.Visible) return;
                            retry.Visible = allowClose = closeButton.Enabled = false;
                            title.Text = Localized("正在更新 UGSci", "Updating UGSci");
                            progress.Visible = true;
                            new Thread(RunUpdate) { IsBackground = true }.Start();
                        };
                    }
                    retry.Visible = true;
                }
                logButton.Enabled = true;
                closeButton.Enabled = true;
                allowClose = true;
            });
        }

        private void SetStage(string stage, string detail, int percent, string chineseStage = null, string chineseDetail = null)
        {
            if (IsDisposed) return;
            BeginInvoke((MethodInvoker)delegate {
                stageLabel.Text = Localized(chineseStage ?? stage, stage);
                detailLabel.Text = Localized(chineseDetail ?? detail, detail);
                progress.Value = Math.Max(progress.Minimum, Math.Min(progress.Maximum, percent));
                percentLabel.Text = progress.Value.ToString(CultureInfo.InvariantCulture) + "%";
                sidebar.Step = progress.Value >= 96 ? 2 : progress.Value >= 76 ? 1 : 0;
                if (fullInstallerPath == null)
                    title.Text = progress.Value == 100 ? Localized("UGSci 已更新", "UGSci updated") :
                        Localized("正在更新 UGSci", "Updating UGSci");
                logButton.Enabled = true;
            });
            AppendLog(stage + ": " + detail);
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern SafeFileHandle CreateFile(string name, uint access, uint share,
            IntPtr security, uint creation, uint flags, IntPtr template);

        [DllImport("advapi32.dll", SetLastError = true)]
        private static extern bool CreateRestrictedToken(SafeAccessTokenHandle existingToken, uint flags,
            uint disabledSidCount, IntPtr disabledSids, uint deletedPrivilegeCount, IntPtr deletedPrivileges,
            uint restrictedSidCount, IntPtr restrictedSids, out SafeAccessTokenHandle restrictedToken);

        private static bool HasDirectoryAccess(string directory, uint access)
        {
            // Opening a directory requires BACKUP_SEMANTICS. Drop backup and restore
            // privileges for this check so it measures the ordinary installer's ACL rights.
            const uint disableMaxPrivilege = 1;
            using (var identity = WindowsIdentity.GetCurrent(TokenAccessLevels.Duplicate | TokenAccessLevels.Query))
            {
                SafeAccessTokenHandle token;
                if (!CreateRestrictedToken(identity.AccessToken, disableMaxPrivilege, 0, IntPtr.Zero,
                    0, IntPtr.Zero, 0, IntPtr.Zero, out token)) return false;
                using (token)
                    return WindowsIdentity.RunImpersonated(token, delegate {
                        using (var handle = CreateFile(PathForIo(directory), access, 7,
                            IntPtr.Zero, 3, 0x02200000, IntPtr.Zero))
                            return !handle.IsInvalid;
                    });
            }
        }

        private static bool CanManageTree(string path)
        {
            const uint addDirectory = 4, deleteChild = 0x40, delete = 0x10000;
            string parent = Path.GetDirectoryName(path);
            if (string.IsNullOrEmpty(parent) || !Directory.Exists(parent) || IsLink(parent) ||
                !HasDirectoryAccess(parent, addDirectory)) return false;
            if (!Directory.Exists(path)) return true;
            // Windows grants rename/delete via DELETE on the existing object
            // or FILE_DELETE_CHILD on its parent. A standard Modify ACL uses DELETE.
            return !IsLink(path) && (HasDirectoryAccess(parent, deleteChild) || HasDirectoryAccess(path, delete));
        }

        private sealed class InstallBlock
        {
            public string Directory;
            public string Journal;
            public string Backup;
        }

        private static InstallBlock FindProtectedTransactionPath(string state, string target)
        {
            bool protectedTarget = !CanManageTree(target);
            if (protectedTarget)
                foreach (string invalid in Directory.GetFiles(state, "install-transaction-*.json.invalid-*"))
                    return new InstallBlock { Directory = target, Journal = invalid };
            foreach (string path in Directory.GetFiles(state, "install-transaction-*.json"))
            {
                InstallTransaction prior;
                try { prior = ReadTransaction(path); }
                catch (Exception error)
                {
                    if (protectedTarget) return new InstallBlock { Directory = target, Journal = path };
                    if (!(error is InvalidDataException || error is ArgumentException ||
                        error is InvalidOperationException || error is FormatException)) throw;
                    continue; // Normal recovery isolates malformed journals.
                }
                foreach (string tree in new[] { prior.install_dir, prior.backup_dir, prior.staging_dir })
                    if (protectedTarget || (!string.IsNullOrEmpty(tree) && !CanManageTree(tree)))
                        return new InstallBlock { Directory = prior.install_dir, Journal = path, Backup = prior.backup_dir };
            }
            return protectedTarget ? new InstallBlock { Directory = target } : null;
        }

        private static string ResolveInstallTarget()
        {
            string target = FindTrustedRegisteredInstallLocation() ?? Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "UGSci");
            if (!Path.IsPathRooted(target))
                throw new InvalidDataException("Cannot determine the UGSci installation folder.");
            return target;
        }

        private static string Localized(string chinese, string english)
        {
            return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh" ? chinese : english;
        }

        private void RequireProtectedRecovery(InstallBlock blocked)
        {
            string detail = "An earlier installation must be recovered before any new Setup. Install folder: " +
                blocked.Directory + ". Previous transaction: " + blocked.Journal +
                (blocked.Backup == null ? "" : ". Recorded backup: " + blocked.Backup);
            AppendLog(detail);
            TryWriteFinalJournal("protected-recovery-required", detail);
            BeginInvoke((MethodInvoker)delegate {
                title.Text = Localized("UGSci 更新", "UGSci Update");
                var action = Controls["continueInstall"];
                if (action != null) action.Visible = false;
                stageLabel.Text = Localized("请先恢复上次安装", "Previous installation needs recovery");
                detailLabel.Text = Localized("请保留安装目录和备份。打开日志查看上次安装记录的位置，联系管理员恢复后再更新。",
                    "Keep the installation and its backup. Open the log for the transaction location and ask your administrator to recover it before updating.");
                progress.Visible = false;
                logButton.Text = Localized("查看日志", "Open log");
                closeButton.Text = Localized("关闭", "Close");
                allowClose = true;
                closeButton.Enabled = true;
                logButton.Enabled = true;
            });
        }

        private void OfferFullInstaller(string blocked)
        {
            AppendLog("Automatic recovery requires directory permissions at " + blocked +
                ". No installation files were changed. Verified package: " + options.PackagePath);
            TryWriteFinalJournal("full-installer-offered", "Automatic recovery requires directory permissions at " + blocked);
            BeginInvoke((MethodInvoker)delegate {
                Text = Localized("UGSci 更新", "UGSci Update");
                title.Text = Localized("安装 UGSci", "Install UGSci");
                stageLabel.Text = Localized("更新包已验证，需要管理员确认", "Download verified. Administrator approval needed");
                detailLabel.Text = Localized(
                    "请点击“继续安装”，在 Windows 提示中确认，然后按向导完成安装。",
                    "Choose Continue, approve the Windows prompt, then finish in Setup.") +
                    Environment.NewLine + Localized("安装后若启动失败，无法自动回滚。",
                        "Startup rollback is unavailable with this package.") +
                    Environment.NewLine + Localized("安装目录  ", "Install folder  ") + blocked;
                progress.Visible = false;
                allowClose = closeButton.Enabled = logButton.Enabled = true;
                logButton.Text = Localized("查看日志", "Open log");
                closeButton.Text = Localized("暂不更新", "Not now");
                var full = AddAction("continueInstall", Localized("继续安装", "Continue to Setup"), true);
                locateInstaller = AddAction("locateSetup", Localized("定位安装文件", "Show Setup file"), false);
                locateInstaller.Visible = false;
                ArrangeContent();
                EventHandler onClick = delegate(object sender, EventArgs args) {
                    if (!full.Enabled) return;
                    bool locateOnly = sender == locateInstaller;
                    full.Visible = full.Enabled = locateInstaller.Visible = allowClose = closeButton.Enabled = false;
                    stageLabel.Text = Localized("正在准备安装向导", "Preparing Setup");
                    detailLabel.Text = Localized("正在复核本地更新包，无需重新下载。", "Checking the downloaded package again.");
                    progress.Value = 0;
                    percentLabel.Text = "0%";
                    progress.Visible = true;
                    TryWriteFinalJournal("full-installer-selected", null);
                    var worker = new Thread(delegate() { StartInteractiveSetup(blocked, full, locateOnly); }) { IsBackground = true };
                    worker.SetApartmentState(ApartmentState.STA);
                    worker.Start();
                };
                full.Click += onClick;
                locateInstaller.Click += onClick;
            });
        }

        // A user may leave the offer open for hours. Check the same installation
        // again, including any transactions created while extraction was running.
        private bool MayStartSetup(string target)
        {
            string pending = null;
            WithSetupIdle(delegate {
                if (!string.Equals(target, ResolveInstallTarget(), StringComparison.OrdinalIgnoreCase))
                    throw new IOException(Localized("安装位置已变更，请从当前版本重新检查更新。",
                        "Installation location changed. Check for updates again from the current installation."));
                foreach (string pattern in new[] { "install-transaction-*.json", "install-transaction-*.json.invalid-*" })
                    foreach (string path in Directory.GetFiles(stateRoot, pattern)) { pending = path; return; }
                // A timed-out UAC prompt can leave a writer guard with no
                // transaction. Revoke it atomically to prevent a late launch.
                foreach (string guard in Directory.GetFiles(stateRoot, "install-transaction-*-guarded.json.writer"))
                    RevokeWriter(guard);
            });
            if (pending == null) return true;
            RequireProtectedRecovery(new InstallBlock { Directory = target, Journal = pending });
            return false;
        }

        private void StartInteractiveSetup(string target, Button full, bool locateOnly)
        {
            try
            {
                if (!MayStartSetup(target)) return;
                if (options.ParentPid > 0) WaitForParent(options.ParentPid, TimeSpan.FromMinutes(2));
                // Keep the original locked while preparing the files and comparing
                // the launch inputs. Never trust a previous path alone on retry.
                using (var package = File.Open(options.PackagePath, FileMode.Open, FileAccess.Read, FileShare.Read))
                {
                    if (fullInstallerPath == null)
                    {
                        string root = Path.Combine(stateRoot, "full-" + Guid.NewGuid().ToString("N"));
                        fullInstallerPath = PrepareVerifiedFullInstaller(options.PackagePath,
                            options.ExpectedSha256, root, delegate(int n, string entry) {
                                SetStage(Localized("正在准备安装向导", "Preparing Setup"), entry, n * 90 / 100);
                            });
                    }
                    else VerifySha256(package, options.ExpectedSha256);
                    package.Position = 0;
                    using (var archive = new ZipArchive(package, ZipArchiveMode.Read, true))
                    using (var setup = LockVerifiedMember(archive, fullInstallerPath, "Setup.exe"))
                    using (var script = LockVerifiedMember(archive, fullInstallerPath, "install.ps1"))
                    using (var checksums = LockVerifiedMember(archive, fullInstallerPath, "checksums.sha256"))
                    using (var version = LockVerifiedMember(archive, fullInstallerPath, "version.json"))
                    {
                        if (!MayStartSetup(target)) return;
                        AppendLog("Verified full installer ready for explicit installation: " + fullInstallerPath);
                        TryWriteFinalJournal("full-installer-ready", null);
                        if (locateOnly)
                        {
                            Process.Start(new ProcessStartInfo {
                                FileName = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"),
                                Arguments = "/select," + Quote(fullInstallerPath), UseShellExecute = false
                            });
                            ShowInteractiveRetry(full, "full-installer-located", Localized(
                                "请双击已选中的 Setup.exe，按向导完成安装。也可以在此重试。",
                                "Run the selected Setup.exe to finish installing, or retry here."));
                            return;
                        }
                        SetStage(Localized("请确认 Windows 权限提示", "Approve the Windows prompt"),
                            Localized("确认后会打开安装向导，请按向导完成安装。", "Continue in the Setup window after approval."), 90);
                        // Setup's own manifest requests administrator approval.
                        // No silent or deferred-commit flags on this manual path.
                        var process = Process.Start(new ProcessStartInfo {
                            FileName = fullInstallerPath, WorkingDirectory = Path.GetDirectoryName(fullInstallerPath),
                            UseShellExecute = true
                        });
                        if (process == null) throw new InvalidOperationException("Windows did not start Setup.");
                        BeginInvoke((MethodInvoker)delegate { ObserveInteractiveSetup(process, target, full); });
                    }
                }
            }
            catch (SetupStillRunningException error)
            {
                AppendLog(error.ToString());
                ShowInteractiveRetry(full, "full-installer-busy", Localized(
                    "另一个安装向导可能仍在运行。请先完成或关闭该向导，再重试安装。",
                    "Another Setup may still be running. Finish or close it before retrying."));
            }
            catch (System.ComponentModel.Win32Exception error)
            {
                bool cancelled = error.NativeErrorCode == 1223;
                AppendLog(error.ToString());
                ShowInteractiveRetry(full, cancelled ? "full-installer-cancelled" : "full-installer-launch-failed",
                    cancelled ? Localized("已取消管理员确认。准备好后可继续安装，无需重新下载。",
                        "Approval cancelled. Retry when ready without downloading again.") : error.Message);
            }
            catch (Exception error)
            {
                AppendLog(error.ToString());
                bool invalid = error is InvalidDataException || error is FileNotFoundException;
                if (invalid) fullInstallerPath = null;
                ShowInteractiveRetry(full, invalid ? "full-installer-verification-failed" : "full-installer-preparation-failed",
                    error.Message);
            }
        }

        private static FileStream LockVerifiedMember(ZipArchive archive, string setupPath, string name)
        {
            string root = Path.GetDirectoryName(setupPath);
            string path = Path.Combine(root, name);
            var entry = archive.GetEntry(name);
            if (entry == null || IsLink(root) || IsLink(path))
                throw new InvalidDataException("Missing or unsafe installer file: " + name);
            var file = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read);
            try
            {
                using (var original = entry.Open())
                    if (file.Length != entry.Length || FileDigest(original) != FileDigest(file))
                        throw new InvalidDataException(Localized("安装文件已变化，已阻止启动。重试将重新准备文件。",
                            "Setup files changed. Launch blocked. Retry to prepare fresh files.") + " " + name);
                return file;
            }
            catch { file.Dispose(); throw; }
        }

        private void ShowInteractiveRetry(Button full, string stage, string detail)
        {
            AppendLog(stage + ": " + detail);
            TryWriteFinalJournal(stage, stage == "full-installer-located" ? null : detail);
            BeginInvoke((MethodInvoker)delegate {
                stageLabel.Text = Localized("更新尚未完成", "Update not completed");
                detailLabel.Text = detail;
                progress.Visible = false;
                progress.Value = 0;
                full.Visible = true;
                full.Text = Localized("重试安装", "Retry Setup");
                locateInstaller.Visible = fullInstallerPath != null &&
                    stage != "full-installer-preparation-failed" && stage != "full-installer-busy";
                full.Enabled = allowClose = closeButton.Enabled = true;
                ArrangeContent();
            });
        }

        private void ObserveInteractiveSetup(Process process, string target, Button full)
        {
            AppendLog("Interactive Setup launched, PID " + process.Id);
            TryWriteFinalJournal("full-installer-launched", null);
            stageLabel.Text = Localized("请在安装向导中继续", "Continue in Setup");
            detailLabel.Text = Localized("请按向导提示完成安装。关闭此窗口不会关闭安装向导。",
                "Finish installing in the Setup window. Closing this assistant will not close Setup.");
            progress.Visible = full.Visible = false;
            closeButton.Text = Localized("关闭", "Close");
            allowClose = closeButton.Enabled = true;
            var timer = new System.Windows.Forms.Timer { Interval = 500 };
            // Closing the assistant detaches, it never kills an installer.
            FormClosedEventHandler detach = delegate { timer.Dispose(); process.Dispose(); };
            FormClosed += detach;
            timer.Tick += delegate {
                int code;
                try
                {
                    if (!process.HasExited) return;
                    code = process.ExitCode;
                }
                catch (Exception error)
                {
                    FormClosed -= detach;
                    detach(null, null);
                    ReportUnconfirmedSetup(error);
                    return;
                }
                FormClosed -= detach;
                detach(null, null);
                AppendLog("Interactive Setup exit code: " + code);
                if (code != 0)
                {
                    full.Visible = true;
                    ShowInteractiveRetry(full, "full-installer-incomplete", Localized(
                        "安装向导未完成。请查看安装提示，确认后可以重试。",
                        "Setup did not finish. Review its message before retrying.") + " (" + code + ")");
                    return;
                }
                try
                {
                    string installed = FindInstalledExecutable();
                    if (!string.Equals(Path.GetDirectoryName(installed), target, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("Setup completed in a different location: " + installed);
                    AppendLog("Interactive Setup version verified: " + options.TargetVersion + " at " + installed);
                    TryWriteFinalJournal("full-installer-version-verified", null);
                    stageLabel.Text = Localized("已核对安装版本", "Installed version verified");
                    detailLabel.Text = "UGSci " + options.TargetVersion + Environment.NewLine +
                        Localized("请打开应用确认是否正常启动。", "Open UGSci to check startup.");
                }
                catch (Exception error) { ReportUnconfirmedSetup(error); }
            };
            timer.Start();
        }

        private void ReportUnconfirmedSetup(Exception error)
        {
            AppendLog(error.ToString());
            TryWriteFinalJournal("full-installer-unconfirmed", error.Message);
            stageLabel.Text = Localized("安装版本尚未确认", "Installed version not confirmed");
            detailLabel.Text = Localized("请在安装向导结束后打开 UGSci 核对版本，详情见日志。",
                "After Setup exits, open UGSci to check the version. See the log for details.");
        }

        private static string PrepareVerifiedFullInstaller(string packagePath, string digest, string root, Action<int, string> report)
        {
            root = Path.GetFullPath(root);
            using (var archive = File.Open(packagePath, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                VerifySha256(archive, digest);
                archive.Position = 0;
                if (Directory.Exists(root) || File.Exists(root)) throw new IOException("Full installer folder already exists.");
                try
                {
                    ExtractSafely(archive, root, report);
                    foreach (string required in new[] { "Setup.exe", "install.ps1", "checksums.sha256", "version.json", "payload/UGSci.exe" })
                        if (!File.Exists(Path.Combine(root, required))) throw new InvalidDataException("Missing full installer member: " + required);
                    return Path.Combine(root, "Setup.exe");
                }
                catch
                {
                    if (Directory.Exists(root) && !IsLink(root)) Directory.Delete(PathForIo(root), true);
                    throw;
                }
            }
        }

        private void TryWriteFinalJournal(string stage, string error)
        {
            try { WriteJournal(stage, error); }
            catch (Exception journalError) { AppendLog("Could not save update journal: " + journalError.Message); }
        }

        private void WriteJournal(string stage, string error)
        {
            string json = "{\n" +
                "  \"schemaVersion\": 1,\n" +
                "  \"targetVersion\": \"" + Json(options.TargetVersion) + "\",\n" +
                "  \"package\": \"" + Json(options.PackagePath) + "\",\n" +
                "  \"sha256\": \"" + options.ExpectedSha256 + "\",\n" +
                "  \"stage\": \"" + Json(stage) + "\",\n" +
                "  \"fullInstallerPath\": " + (fullInstallerPath == null ? "null" : "\"" + Json(fullInstallerPath) + "\"") + ",\n" +
                "  \"updatedAt\": \"" + DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture) + "\",\n" +
                "  \"error\": " + (error == null ? "null" : "\"" + Json(error) + "\"") + "\n" +
                "}\n";
            string temporary = journalPath + "." + Process.GetCurrentProcess().Id.ToString(
                CultureInfo.InvariantCulture) + ".tmp";
            File.WriteAllText(temporary, json, new UTF8Encoding(false));
            if (File.Exists(journalPath)) File.Replace(temporary, journalPath, null);
            else File.Move(temporary, journalPath);
        }

        private static void VerifySha256(Stream stream, string expected)
        {
            using (var sha = SHA256.Create())
            {
                string actual = BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
                if (!string.Equals(actual, expected, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("The cached update package failed SHA-256 verification.");
            }
        }

        private static void EnsureFreeSpace(string destination, long contentBytes, string purpose)
        {
            string full = Path.GetFullPath(destination);
            string root = Path.GetPathRoot(full);
            if (string.IsNullOrWhiteSpace(root))
                throw new IOException("Cannot determine the destination volume for " + purpose + ".");
            long headroom = Math.Max(512L * 1024L * 1024L,
                (long)Math.Ceiling(contentBytes * 0.05d));
            long required = checked(contentBytes + headroom);
            long available;
            try { available = new DriveInfo(root).AvailableFreeSpace; }
            catch (Exception error)
            {
                throw new IOException("Cannot determine available disk space on " + root + ".", error);
            }
            if (available < required)
                throw new IOException("Insufficient disk space on " + root + " for " + purpose +
                    ". The update needs at least " + FormatBytes(required) + " free (" +
                    FormatBytes(contentBytes) + " data plus " + FormatBytes(headroom) +
                    " safety headroom), but only " + FormatBytes(available) + " is available.");
        }

        private static string FormatBytes(long value)
        {
            const double GiB = 1024d * 1024d * 1024d;
            const double MiB = 1024d * 1024d;
            return value >= GiB
                ? (value / GiB).ToString("N2", CultureInfo.InvariantCulture) + " GB"
                : (value / MiB).ToString("N1", CultureInfo.InvariantCulture) + " MB";
        }

        private static string ToExtendedPath(string path)
        {
            if (path.StartsWith(@"\\?\", StringComparison.Ordinal)) return path;
            if (path.StartsWith(@"\\", StringComparison.Ordinal))
                return @"\\?\UNC\" + path.Substring(2);
            return @"\\?\" + path;
        }

        private static string PathForIo(string path)
        {
            // Reserve the extended prefix for genuinely deep members so the
            // short-path profile keeps working for the common case.
            return path.Length < 248 ? path : ToExtendedPath(path);
        }

        private static void ExtractSafely(Stream package, string destination, Action<int, string> report)
        {
            string root = Path.GetFullPath(destination).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            using (var archive = new ZipArchive(package, ZipArchiveMode.Read, true))
            {
                long total = 0;
                foreach (ZipArchiveEntry entry in archive.Entries)
                    total = checked(total + Math.Max(0, entry.Length));
                EnsureFreeSpace(destination, total, "update package extraction");
                Directory.CreateDirectory(destination);
                long completed = 0;
                // A desktop runtime contains tens of thousands of small files.
                // Keep one buffer for the operation rather than allocating a
                // large object (and scheduling a UI/log update) for every file.
                byte[] buffer = new byte[1024 * 1024];
                var progressClock = Stopwatch.StartNew();
                int lastReportedPercent = -1;
                string lastEntry = "";
                foreach (ZipArchiveEntry entry in archive.Entries)
                {
                    string name = entry.FullName.Replace('/', Path.DirectorySeparatorChar);
                    if (string.IsNullOrWhiteSpace(name)) continue;
                    if (Path.IsPathRooted(name) || name.IndexOf(':') >= 0)
                        throw new InvalidDataException("Unsafe absolute ZIP entry: " + entry.FullName);
                    foreach (string segment in name.Split(Path.DirectorySeparatorChar))
                        if (segment == ".." || segment == ".")
                            throw new InvalidDataException("Unsafe ZIP entry path: " + entry.FullName);
                    // Path.GetFullPath cannot be applied to members that exceed
                    // MAX_PATH on .NET Framework, so containment is derived from
                    // the validated relative segments above plus the trusted
                    // destination root.
                    string output = Path.Combine(destination, name);
                    if (!output.StartsWith(root, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("ZIP entry escapes the staging directory: " + entry.FullName);
                    int unixType = (entry.ExternalAttributes >> 16) & 0xF000;
                    if (unixType == 0xA000)
                        throw new InvalidDataException("ZIP symbolic links are not allowed: " + entry.FullName);
                    if (entry.FullName.EndsWith("/", StringComparison.Ordinal) ||
                        entry.FullName.EndsWith("\\", StringComparison.Ordinal))
                    {
                        Directory.CreateDirectory(PathForIo(output));
                        continue;
                    }
                    string parent = Path.GetDirectoryName(output);
                    if (!string.IsNullOrWhiteSpace(parent)) Directory.CreateDirectory(PathForIo(parent));
                    string ioOutput = PathForIo(output);
                    if (File.Exists(ioOutput)) throw new InvalidDataException("Duplicate ZIP output path: " + entry.FullName);
                    using (Stream input = entry.Open())
                    using (var target = new FileStream(ioOutput, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                    {
                        int read;
                        while ((read = input.Read(buffer, 0, buffer.Length)) > 0)
                        {
                            target.Write(buffer, 0, read);
                            completed += read;
                            int percent = total == 0 ? 0 : (int)Math.Min(99, completed * 100 / total);
                            if (lastReportedPercent < 0 || progressClock.ElapsedMilliseconds >= 100)
                            {
                                report(percent, entry.FullName);
                                lastReportedPercent = percent;
                                progressClock.Restart();
                            }
                        }
                    }
                    lastEntry = entry.FullName;
                }
                // Empty files and directory-only packages still finish their
                // progress stage; errors leave before this success notification.
                report(100, lastEntry);
            }
        }

        private static void WaitForParent(int pid, TimeSpan timeout)
        {
            try
            {
                using (Process parent = Process.GetProcessById(pid))
                    if (!parent.WaitForExit((int)timeout.TotalMilliseconds))
                        throw new TimeoutException("UGSci did not close in time. Close it and retry the update.");
            }
            catch (ArgumentException) { }
        }

        private sealed class SetupRestoredException : Exception
        {
            public SetupRestoredException(Exception reason) : base(reason.Message, reason) { }
        }

        private string RunProtectedSetup(Stream package, string setup, string path, string target, out string cleanup)
        {
            string installed = null;
            cleanup = null;
            package.Position = 0;
            using (var archive = new ZipArchive(package, ZipArchiveMode.Read, true))
            using (LockVerifiedMember(archive, setup, "Setup.exe"))
            using (LockVerifiedMember(archive, setup, "install.ps1"))
            using (LockVerifiedMember(archive, setup, "checksums.sha256"))
            using (LockVerifiedMember(archive, setup, "version.json"))
            using (var health = new SetupHealthSession(path))
            {
                if (!SupportsSetupHealth(stagingRoot))
                    throw new InvalidDataException("Setup cannot supervise startup recovery.");
                try
                {
                    RunSetup(setup, stagingRoot, path, target, health, delegate {
                        var receipt = ReadTransaction(path);
                        if (receipt.stage != "registered" ||
                            !string.Equals(receipt.install_dir, target, StringComparison.OrdinalIgnoreCase) ||
                            !string.Equals(NormalizeVersion(receipt.target_version),
                                NormalizeVersion(options.TargetVersion), StringComparison.OrdinalIgnoreCase) ||
                            !Directory.Exists(receipt.backup_dir))
                            throw new InvalidDataException("Setup did not register the requested recoverable installation.");
                        installed = StartAndVerify(target);
                        SetStage("Finishing update", "Startup verified. Cleaning the backup.", 99,
                            "正在完成更新", "启动检查通过，正在清理备份。");
                    });
                }
                catch (SetupStillRunningException) { preserveStaging = true; throw; }
                catch (Exception error)
                {
                    if (health.Restored && !health.Committed && !File.Exists(path))
                    {
                        string executable = Path.Combine(target, "UGSci.exe");
                        if (!File.Exists(executable)) executable = Path.Combine(target, "qwenpaw-desktop.exe");
                        if (!File.Exists(executable)) throw new IOException("Restored executable not found.", error);
                        try
                        {
                            Process.Start(new ProcessStartInfo {
                                FileName = executable, WorkingDirectory = target, UseShellExecute = false
                            });
                        }
                        catch (Exception startError) { AppendLog(startError.ToString()); }
                        throw new SetupRestoredException(error);
                    }
                    if (File.Exists(path))
                    {
                        AppendLog(error.ToString());
                        var block = new InstallBlock { Directory = target, Journal = path };
                        try { block.Backup = ReadTransaction(path).backup_dir; }
                        catch (Exception invalid) { AppendLog(invalid.ToString()); }
                        RequireProtectedRecovery(block);
                        CleanupStaging();
                        return null;
                    }
                    throw;
                }
                if (installed == null || File.Exists(path))
                    throw new InvalidDataException("The installation receipt was not committed.");
                if (File.Exists(path + ".cleanup"))
                    cleanup = Localized("备份待清理，记录位于 ", "Backup cleanup pending. Receipt: ") + path + ".cleanup";
            }
            return installed;
        }

        private void RunSetup(string setup, string workingDirectory, string transactionFile, string expectedInstall,
            SetupHealthSession health, Action verify)
        {
            var start = new ProcessStartInfo {
                FileName = setup,
                Arguments = "--silent --deferred-commit --transaction-file " + Quote(transactionFile) +
                    " --expected-install-dir " + Quote(expectedInstall),
                WorkingDirectory = workingDirectory,
                UseShellExecute = true,
                Verb = "runas",
                WindowStyle = ProcessWindowStyle.Hidden
            };
            DateTime started = DateTime.UtcNow;
            Process process;
            string guard = transactionFile + ".writer";
            var metadata = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(
                File.ReadAllText(Path.Combine(workingDirectory, "version.json")));
            object protocol;
            bool guarded = metadata.TryGetValue("setup_writer_protocol", out protocol) &&
                object.Equals(protocol, 1);
            // Legacy installers do not lock their own worker receipt. If
            // interrupted, only a subsequent boot proves no orphan can write.
            using (var stream = new FileStream(guard, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            using (var writer = new StreamWriter(stream))
                if (!guarded) writer.Write(CurrentBootId());
            var budget = TimeSpan.FromMinutes(30);
            var elapsed = Stopwatch.StartNew();
            try
            {
                process = WaitForSetupLaunch(Task.Factory.StartNew(() => Process.Start(start)), budget);
            }
            catch (SetupStillRunningException) { if (!guarded) throw LegacyWriterPending(); throw; }
            catch (System.ComponentModel.Win32Exception error)
            {
                File.Delete(guard);
                if (error.NativeErrorCode == 1223)
                    throw new OperationCanceledException(Localized("已取消 Windows 授权，原安装未更改。",
                        "Administrator approval was cancelled. The installation is unchanged."), error);
                throw new InvalidOperationException(
                    "Administrator approval was cancelled or could not be started.");
            }
            using (process)
            {
                if (process == null) throw new InvalidOperationException("UGSci Setup did not start.");
                Exception healthError = null;
                try
                {
                    if (health == null) WaitForSetupExit(process, budget - elapsed.Elapsed);
                    else health.Monitor(process, budget - elapsed.Elapsed, verify);
                }
                catch (SetupStillRunningException) { if (!guarded) throw LegacyWriterPending(); throw; }
                catch (Exception error)
                {
                    if (health == null || !process.HasExited) throw new SetupStillRunningException();
                    healthError = error;
                }
                if (!guarded && process.ExitCode != 0)
                    throw LegacyWriterPending(ReadSetupFailure(Path.GetTempPath(), process.Id, started, AppendLog));
                try { File.Delete(guard); }
                catch (IOException) { throw new SetupStillRunningException(); }
                catch (UnauthorizedAccessException) { throw new SetupStillRunningException(); }
                if (process.ExitCode == 0 && healthError == null) return;
                string detail = ReadSetupFailure(Path.GetTempPath(), process.Id, started, AppendLog);
                if (healthError != null) AppendLog(healthError.ToString());
                throw new InvalidOperationException("UGSci Setup failed with exit code " +
                    process.ExitCode.ToString(CultureInfo.InvariantCulture) + ". " + detail, healthError);
            }
        }

        private sealed class SetupStillRunningException : IOException
        {
            public SetupStillRunningException(string message =
                "Setup has not finished. You can close this window. Once Setup exits, retry the update to recover the installation.") : base(message) { }
        }

        [DllImport("ntdll.dll")]
        private static extern int NtQuerySystemInformation(int kind, [Out] byte[] data, int size, out int used);

        private static string CurrentBootId()
        {
            // SYSTEM_BOOT_ENVIRONMENT_INFORMATION starts with BootIdentifier.
            byte[] data = new byte[32], uuid = new byte[16];
            int used;
            if (NtQuerySystemInformation(90, data, data.Length, out used) != 0 || used < uuid.Length)
                throw new IOException("Could not identify this Windows boot for legacy Setup recovery.");
            Array.Copy(data, uuid, uuid.Length);
            return new Guid(uuid).ToString("N");
        }

        private static SetupStillRunningException LegacyWriterPending(string detail = null)
        {
            return new SetupStillRunningException("Legacy Setup stopped before confirming completion. " +
                "Restart Windows, then retry the update to restore the installation. " + detail);
        }

        private static void CheckLegacyWriter(string guard)
        {
            string boot = File.ReadAllText(guard);
            if (boot.Length == 0) return;
            Guid parsed;
            if (!Guid.TryParseExact(boot, "N", out parsed))
                throw new InvalidDataException("The Setup writer guard is damaged: " + guard);
            if (boot == CurrentBootId()) throw LegacyWriterPending();
        }

        private static void WaitForSetupExit(Process process, TimeSpan budget)
        {
            if (!process.WaitForExit((int)Math.Max(0, budget.TotalMilliseconds)))
                throw new SetupStillRunningException();
        }

        private static Process WaitForSetupLaunch(Task<Process> launch, TimeSpan budget)
        {
            try
            {
                if (launch.Wait(budget)) return launch.Result;
            }
            catch (AggregateException error)
            {
                if (error.InnerException is System.ComponentModel.Win32Exception)
                    throw (System.ComponentModel.Win32Exception)error.InnerException;
                throw;
            }
            // ShellExecute may still be displaying the UAC prompt. Leave the
            // writer guard intact so a late approval cannot race a retry.
            launch.ContinueWith(task => {
                if (task.Status == TaskStatus.RanToCompletion && task.Result != null) task.Result.Dispose();
                if (task.IsFaulted) GC.KeepAlive(task.Exception);
            });
            throw new SetupStillRunningException("Administrator approval timed out. Close the outstanding approval prompt, then retry the update.");
        }

        private static void WithSetupIdle(Action work)
        {
            // The portable bootstrap (including older releases) owns this mutex
            // until its elevated installer exits. Hold it throughout recovery.
            Mutex setup;
            try { setup = new Mutex(false, "Local\\UGSciDesktopPortableSetup"); }
            catch (UnauthorizedAccessException) { throw new SetupStillRunningException(); }
            using (setup)
            {
                try { if (!setup.WaitOne(0)) throw new SetupStillRunningException(); }
                catch (AbandonedMutexException) { }
                try { work(); }
                finally { setup.ReleaseMutex(); }
            }
        }

        private static string ReadSetupFailure(string temp, int pid, DateTime started, Action<string> log)
        {
            // Previous Setup releases already write timestamped logs with their own PID.
            // Never attach the shared "latest" file, which may describe another install.
            try
            {
                string pattern = "ugsci-desktop-setup-*-" + pid.ToString(CultureInfo.InvariantCulture) + ".log";
                string earliest = "ugsci-desktop-setup-" + started.ToString("yyyyMMdd-HHmmss-fff", CultureInfo.InvariantCulture);
                string[] candidates = Directory.GetFiles(temp, pattern);
                Array.Sort(candidates, StringComparer.Ordinal);
                for (int index = candidates.Length - 1; index >= 0; index--)
                {
                    string path = candidates[index];
                    if (String.CompareOrdinal(Path.GetFileName(path), earliest) < 0) break;
                    if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0) continue;
                    using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                    {
                        stream.Position = Math.Max(0, stream.Length - 16384);
                        using (var reader = new StreamReader(stream, Encoding.UTF8))
                        {
                            if (stream.Position > 0) reader.ReadLine();
                            string tail = reader.ReadToEnd();
                            log("Setup log: " + path + Environment.NewLine + tail);
                            string reason = null;
                            foreach (string line in tail.Split('\n'))
                            {
                                int marker = line.IndexOf(" [setup-error] ", StringComparison.Ordinal);
                                if (marker >= 0) return line.Substring(marker + " [setup-error] ".Length).Trim();
                                marker = line.IndexOf(" [stderr] ", StringComparison.Ordinal);
                                if (marker >= 0 && string.IsNullOrEmpty(reason))
                                    reason = line.Substring(marker + " [stderr] ".Length).Trim();
                            }
                            if (string.IsNullOrEmpty(reason) && tail.StartsWith("System.", StringComparison.Ordinal))
                                reason = tail.Split('\n')[0].Trim();
                            return string.IsNullOrEmpty(reason) ? "Open the update log for Setup details." : reason;
                        }
                    }
                }
            }
            catch (IOException error) { log("Could not read Setup log: " + error.Message); }
            catch (UnauthorizedAccessException error) { log("Could not read Setup log: " + error.Message); }
            return "Check the installing account's %TEMP% for the Setup log.";
        }

        private sealed class InstallTransaction
        {
            public int schema_version { get; set; }
            public string stage { get; set; }
            public string install_dir { get; set; }
            public string backup_dir { get; set; }
            public string staging_dir { get; set; }
            public string target_version { get; set; }
            public string previous_version { get; set; }
            public string previous_user_path { get; set; }
            public string previous_uninstall_key_path { get; set; }
            public RegistryValueSnapshot[] previous_uninstall_values { get; set; }
            public bool canonical_uninstall_previously_existed { get; set; }
            public string start_menu_shortcut_path { get; set; }
            public string start_menu_shortcut_base64 { get; set; }
            public string desktop_shortcut_path { get; set; }
            public string desktop_shortcut_base64 { get; set; }
            public string transaction_file { get; set; }
        }

        private sealed class RegistryValueSnapshot
        {
            public string name { get; set; }
            public string kind { get; set; }
            public object value { get; set; }
        }

        private static InstallTransaction ReadTransaction(string path)
        {
            var serializer = new JavaScriptSerializer();
            InstallTransaction value = serializer.Deserialize<InstallTransaction>(File.ReadAllText(path, Encoding.UTF8));
            if (value == null || (value.schema_version != 1 && value.schema_version != 2) ||
                string.IsNullOrWhiteSpace(value.install_dir) || string.IsNullOrWhiteSpace(value.backup_dir))
                throw new InvalidDataException("The deferred update transaction is invalid.");
            if (value.schema_version == 1 && string.IsNullOrWhiteSpace(value.stage)) value.stage = "registered";
            if (value.schema_version == 2 &&
                value.stage != "prepared" && value.stage != "old-moved" &&
                value.stage != "new-activated" && value.stage != "registered")
                throw new InvalidDataException("The deferred update transaction stage is invalid.");
            value.install_dir = Path.GetFullPath(value.install_dir).TrimEnd(Path.DirectorySeparatorChar);
            value.backup_dir = Path.GetFullPath(value.backup_dir).TrimEnd(Path.DirectorySeparatorChar);
            if (!string.IsNullOrWhiteSpace(value.staging_dir))
                value.staging_dir = Path.GetFullPath(value.staging_dir).TrimEnd(Path.DirectorySeparatorChar);
            value.transaction_file = path;
            string parent = Path.GetDirectoryName(value.install_dir);
            string backupParent = Path.GetDirectoryName(value.backup_dir);
            if (!string.Equals(parent, backupParent, StringComparison.OrdinalIgnoreCase))
            {
                // Beta 4 wrote paired short names at the drive root. Require the
                // live registered target as independent evidence before using them.
                string root = Path.GetPathRoot(value.install_dir);
                string backup = Path.GetFileName(value.backup_dir);
                if (value.schema_version != 2 || root.Length != 3 || root[1] != ':' ||
                    !string.Equals(backupParent, root, StringComparison.OrdinalIgnoreCase) ||
                    !backup.StartsWith(".ug-b-", StringComparison.Ordinal) ||
                    string.IsNullOrWhiteSpace(value.staging_dir) ||
                    !string.Equals(value.staging_dir, Path.Combine(root, ".ug-i-" + backup.Substring(6)),
                        StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("The deferred update backup is outside the installation parent.");
                if (!string.Equals(FindTrustedRegisteredInstallLocation(), value.install_dir,
                        StringComparison.OrdinalIgnoreCase))
                    throw new IOException("Cannot confirm the registered target of the previous update: " + value.install_dir);
                parent = root;
            }
            foreach (string directory in new[] { value.backup_dir, value.staging_dir })
                if (!string.IsNullOrEmpty(directory) && Directory.Exists(directory) &&
                    (File.GetAttributes(directory) & FileAttributes.ReparsePoint) != 0)
                    throw new InvalidDataException("The deferred update transaction directory is a link.");
            string trustedInstall = NormalizeRegisteredInstallLocation(
                SnapshotValue(value, "InstallLocation") ?? FindTrustedRegisteredInstallLocation());
            if (string.IsNullOrWhiteSpace(trustedInstall) || !Path.IsPathRooted(trustedInstall) ||
                !string.Equals(value.install_dir, Path.GetFullPath(trustedInstall).TrimEnd(Path.DirectorySeparatorChar),
                    StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("The deferred update target does not match the registered installation.");
            string backupName = Path.GetFileName(value.backup_dir);
            const string backupPrefix = ".ug-b-";
            const string legacyBackupPrefix = ".UGSci Desktop.backup-";
            string backupId = backupName != null && backupName.StartsWith(backupPrefix, StringComparison.Ordinal)
                ? backupName.Substring(backupPrefix.Length) :
                backupName != null && backupName.StartsWith(legacyBackupPrefix, StringComparison.Ordinal)
                    ? backupName.Substring(legacyBackupPrefix.Length) : "";
            Guid parsedBackupId;
            if (backupId.Length != 32 || !Guid.TryParseExact(backupId, "N", out parsedBackupId))
                throw new InvalidDataException("The deferred update backup name is invalid.");
            if (!string.IsNullOrWhiteSpace(value.staging_dir))
            {
                string stagingName = Path.GetFileName(value.staging_dir);
                const string stagingPrefix = ".ug-i-";
                const string legacyStagingPrefix = ".UGSci Desktop.install-";
                string stagingId = stagingName != null && stagingName.StartsWith(stagingPrefix, StringComparison.Ordinal)
                    ? stagingName.Substring(stagingPrefix.Length) :
                    stagingName != null && stagingName.StartsWith(legacyStagingPrefix, StringComparison.Ordinal)
                        ? stagingName.Substring(legacyStagingPrefix.Length) : "";
                Guid parsedStagingId;
                if (!string.Equals(Path.GetDirectoryName(value.staging_dir), parent, StringComparison.OrdinalIgnoreCase) ||
                    stagingId.Length != 32 || !Guid.TryParseExact(stagingId, "N", out parsedStagingId))
                    throw new InvalidDataException("The deferred update staging directory is invalid.");
            }
            ValidateShortcutPath(value.start_menu_shortcut_path, true);
            ValidateShortcutPath(value.desktop_shortcut_path, false);
            ValidateRegistrySnapshot(value);
            if (value.stage != "prepared" && !Directory.Exists(value.backup_dir))
                throw new DirectoryNotFoundException("The deferred update backup directory is unavailable: " + value.backup_dir);
            return value;
        }

        private static string SnapshotValue(InstallTransaction value, string name)
        {
            if (value.previous_uninstall_values == null) return null;
            foreach (RegistryValueSnapshot entry in value.previous_uninstall_values)
                if (entry != null && string.Equals(entry.name, name, StringComparison.OrdinalIgnoreCase))
                    return Convert.ToString(entry.value, CultureInfo.InvariantCulture);
            return null;
        }

        private static void ValidateRegistrySnapshot(InstallTransaction value)
        {
            if (value.schema_version < 2 || string.IsNullOrWhiteSpace(value.previous_uninstall_key_path)) return;
            const string root = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\";
            string keyPath = value.previous_uninstall_key_path;
            if (!keyPath.StartsWith(root, StringComparison.OrdinalIgnoreCase) ||
                keyPath.Substring(root.Length).IndexOf('\\') >= 0)
                throw new InvalidDataException("The previous uninstall registry key is outside the uninstall hive.");
            string display = SnapshotValue(value, "DisplayName");
            string location = SnapshotValue(value, "InstallLocation");
            if (string.IsNullOrWhiteSpace(display) ||
                (display.IndexOf("UGSci", StringComparison.OrdinalIgnoreCase) < 0 &&
                 display.IndexOf("QwenPaw", StringComparison.OrdinalIgnoreCase) < 0) ||
                string.IsNullOrWhiteSpace(location))
                throw new InvalidDataException("The previous uninstall registry snapshot is not a UGSci installation.");
        }

        private static string FindTrustedRegisteredInstallLocation()
        {
            string rootPath = @"Software\Microsoft\Windows\CurrentVersion\Uninstall";
            string[] keys = { "UGSci Desktop", "QwenPaw Desktop", "QwenPaw" };
            foreach (string keyName in keys)
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(rootPath + "\\" + keyName))
                {
                    string location = NormalizeRegisteredInstallLocation(
                        key == null ? null : key.GetValue("InstallLocation") as string);
                    if (IsTrustedInstallLocation(location))
                        return Path.GetFullPath(location).TrimEnd(Path.DirectorySeparatorChar);
                }
            }
            using (RegistryKey root = Registry.CurrentUser.OpenSubKey(rootPath))
            {
                if (root == null) return null;
                foreach (string keyName in root.GetSubKeyNames())
                using (RegistryKey key = root.OpenSubKey(keyName))
                {
                    string display = key == null ? null : key.GetValue("DisplayName") as string;
                    string location = NormalizeRegisteredInstallLocation(
                        key == null ? null : key.GetValue("InstallLocation") as string);
                    if (!string.IsNullOrWhiteSpace(display) &&
                        (display.IndexOf("UGSci", StringComparison.OrdinalIgnoreCase) >= 0 ||
                         display.IndexOf("QwenPaw", StringComparison.OrdinalIgnoreCase) >= 0) &&
                        IsTrustedInstallLocation(location))
                        return Path.GetFullPath(location).TrimEnd(Path.DirectorySeparatorChar);
                }
            }
            return null;
        }

        private static string NormalizeRegisteredInstallLocation(string value)
        {
            if (string.IsNullOrWhiteSpace(value)) return null;
            value = value.Trim();
            if (value.Length >= 2 && value[0] == '"' && value[value.Length - 1] == '"')
                value = value.Substring(1, value.Length - 2).Trim();
            try
            {
                if (!Path.IsPathRooted(value)) return null;
                return Path.GetFullPath(value).TrimEnd(Path.DirectorySeparatorChar,
                    Path.AltDirectorySeparatorChar);
            }
            catch { return null; }
        }

        private static bool IsTrustedInstallLocation(string location)
        {
            if (string.IsNullOrWhiteSpace(location) || !Path.IsPathRooted(location)) return false;
            try
            {
                string root = Path.GetFullPath(location);
                return Directory.Exists(root) &&
                    (File.Exists(Path.Combine(root, "UGSci.exe")) ||
                     File.Exists(Path.Combine(root, "qwenpaw-desktop.exe")));
            }
            catch { return false; }
        }

        private static void ValidateShortcutPath(string path, bool startMenu)
        {
            if (string.IsNullOrWhiteSpace(path)) return;
            string expectedRoot = startMenu
                ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                    "Microsoft", "Windows", "Start Menu", "Programs")
                : Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            string full = Path.GetFullPath(path);
            string expected = Path.Combine(Path.GetFullPath(expectedRoot), "UGSci Desktop.lnk");
            string current = Path.Combine(Path.GetFullPath(expectedRoot), "UGSci.lnk");
            if (!string.Equals(full, expected, StringComparison.OrdinalIgnoreCase) &&
                !string.Equals(full, current, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("The deferred update shortcut path is outside the expected Windows folder.");
        }

        private static string CommitTransaction(InstallTransaction value)
        {
            if (value == null) return null;
            // Atomically retire the rollback journal before touching the backup.
            // An incomplete cleanup must retain the exact location without being
            // mistaken for an interrupted installation on the next launch.
            string receipt = value.transaction_file + ".cleanup";
            File.Move(value.transaction_file, receipt);
            try
            {
                try
                {
                    if (IsLink(value.backup_dir)) throw new InvalidDataException("Backup is a link.");
                    Directory.Delete(PathForIo(value.backup_dir), true);
                }
                catch (DirectoryNotFoundException) { }
                catch (FileNotFoundException) { }
                File.Delete(receipt);
                return null;
            }
            catch (Exception error)
            {
                return "The updated application is running. Cleanup is pending at " + value.backup_dir +
                    ". Receipt: " + receipt + ". " + error.Message;
            }
        }

        private static void RecoverInterruptedTransactions(string stateDirectory, Options options,
            Dictionary<string, string> hashes, Action<string> log)
        {
            if (!Directory.Exists(stateDirectory)) return;
            foreach (string guard in Directory.GetFiles(stateDirectory, "install-transaction-*-guarded.json.writer"))
                RevokeWriter(guard);
            foreach (string path in Directory.GetFiles(stateDirectory, "install-transaction-*.json"))
            {
                InstallTransaction interrupted;
                try
                {
                    interrupted = ReadTransaction(path);
                }
                catch (Exception error)
                {
                    if (!(error is InvalidDataException || error is ArgumentException ||
                          error is InvalidOperationException || error is FormatException)) throw;
                    string isolated = path + ".invalid-" + Guid.NewGuid().ToString("N");
                    File.Move(path, isolated);
                    WriteFailure(options, new InvalidDataException(
                        "An unsafe or corrupt interrupted update transaction was isolated: " + path, error));
                    continue;
                }
                // A busy installation or unavailable backup is still recoverable.
                // Leave its journal intact and stop before starting another Setup.
                RollbackTransaction(interrupted, null, false, hashes, log);
            }
            foreach (string retired in Directory.GetFiles(stateDirectory, "install-transaction-*-guarded.json.writer.released"))
            {
                const string prefix = "install-transaction-", suffix = "-guarded.json.writer.released";
                string name = Path.GetFileName(retired);
                string id = name.Substring(prefix.Length, name.Length - prefix.Length - suffix.Length);
                if (id.EndsWith("-health", StringComparison.Ordinal)) id = id.Substring(0, id.Length - 7);
                Guid parsed;
                if (!Guid.TryParseExact(id, "N", out parsed)) continue;
                string root = Path.Combine(Path.GetDirectoryName(stateDirectory), "u");
                string extraction = Path.Combine(root, id);
                if (Directory.Exists(extraction))
                {
                    if (IsLink(root) || IsLink(extraction)) continue;
                    Directory.Delete(PathForIo(extraction), true);
                }
                File.Delete(retired);
            }
        }

        private static void RevokeWriter(string guard)
        {
            // The rename is atomic with the elevated writer opening this path.
            // A late worker must open the original name before it can install.
            CheckLegacyWriter(guard);
            try { File.Move(guard, guard + ".released"); }
            catch (IOException) { throw new SetupStillRunningException(); }
        }

        private static void RollbackTransaction(InstallTransaction value, Process application,
            bool restartApplication, Dictionary<string, string> hashes, Action<string> log)
        {
            if (value == null) return;
            if (application != null && !application.HasExited)
            {
                try
                {
                    using (Process killer = Process.Start(new ProcessStartInfo {
                        FileName = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "taskkill.exe"),
                        Arguments = "/PID " + application.Id.ToString(CultureInfo.InvariantCulture) + " /T /F",
                        UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden
                    })) { if (killer != null) killer.WaitForExit(15000); }
                }
                catch { try { application.Kill(); } catch { } }
            }
            // A process can die after the atomic old -> backup rename but
            // before the next transaction-file replacement. Infer that narrow
            // transition from the trusted sibling backup instead of assuming
            // that a persisted "prepared" stage means no filesystem mutation.
            if (value.stage == "prepared" && !Directory.Exists(value.backup_dir))
            {
                if (!Directory.Exists(value.install_dir))
                    throw new InvalidDataException("A prepared update lost both the installation and its backup.");
                RestorePreviousWindowsState(value);
                RestorePreviousShortcuts(value, Path.Combine(value.install_dir, "UGSci.exe"), value.install_dir);
                DeleteTransactionAndStaging(value);
                return;
            }
            string failed = value.install_dir + ".failed-" + Guid.NewGuid().ToString("N");
            if (Directory.Exists(value.install_dir))
                MoveDirectoryWithRetry(value.install_dir, failed, TimeSpan.FromSeconds(30));
            try
            {
                if (!Directory.Exists(value.install_dir))
                    MoveDirectoryWithRetry(value.backup_dir, value.install_dir, TimeSpan.FromSeconds(30));
            }
            catch
            {
                // Never leave InstallLocation empty. If restoring the old tree
                // fails, put the complete new tree back before surfacing the error.
                if (!Directory.Exists(value.install_dir) && Directory.Exists(failed))
                    MoveDirectoryWithRetry(failed, value.install_dir, TimeSpan.FromSeconds(30));
                throw;
            }
            string executable = Path.Combine(value.install_dir, "UGSci.exe");
            if (!File.Exists(executable))
                throw new InvalidDataException("Rollback restored a directory without UGSci.exe.");
            ValidateRestoredRuntime(value.install_dir);
            RestorePreviousWindowsState(value);
            RestorePreviousShortcuts(value, executable, value.install_dir);
            if (restartApplication)
                Process.Start(new ProcessStartInfo {
                    FileName = executable, WorkingDirectory = value.install_dir, UseShellExecute = true
                });
            DeleteTransactionAndStaging(value);
            if (Directory.Exists(failed))
            {
                try
                {
                    string recovery = CleanupFailedTree(failed, value.install_dir, hashes);
                    if (recovery != null)
                        log("Preserved additional files from the unsuccessful update at " + recovery);
                }
                catch (Exception error) { log("Could not finish cleanup of " + failed + ": " + error.Message); }
            }
        }

        private static bool IsLink(string path)
        {
            return (File.GetAttributes(PathForIo(path)) & FileAttributes.ReparsePoint) != 0;
        }

        private static string CleanupFailedTree(string failed, string restored, Dictionary<string, string> hashes)
        {
            PruneFailedTree(failed, restored, "", hashes);
            if (!Directory.Exists(failed)) return null;
            string recovery = restored + ".recovered-" + Guid.NewGuid().ToString("N");
            Directory.Move(failed, recovery);
            return recovery;
        }

        private static Dictionary<string, string> ReadPayloadHashes(string manifest)
        {
            var hashes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (!File.Exists(manifest)) return hashes;
            foreach (string line in File.ReadLines(manifest))
            {
                const string prefix = "  payload/";
                // Setup copies the verified top-level version manifest into
                // the activated tree after staging the payload directory.
                if (line.Length == 64 + "  version.json".Length && line.EndsWith("  version.json", StringComparison.OrdinalIgnoreCase))
                    hashes["version.json"] = line.Substring(0, 64);
                if (line.Length <= 64 + prefix.Length ||
                    !line.Substring(64).StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) continue;
                hashes[line.Substring(64 + prefix.Length).Replace('/', '\\')] = line.Substring(0, 64);
            }
            return hashes;
        }

        private static string FileDigest(Stream stream)
        {
            using (var sha = SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "");
        }

        private static void PruneFailedTree(string failed, string restored, string relative,
            Dictionary<string, string> hashes)
        {
            // Only process the one tree we just renamed. Never follow links.
            if (IsLink(failed)) return;
            if (restored != null && (!Directory.Exists(PathForIo(restored)) || IsLink(restored))) restored = null;
            string[] entries = Directory.GetFileSystemEntries(PathForIo(failed));
            foreach (string entry in entries)
            {
                try
                {
                    if (IsLink(entry)) continue;
                    string name = Path.GetFileName(entry);
                    string key = Path.Combine(relative, name);
                    string previous = restored == null ? null : Path.Combine(restored, name);
                    if (Directory.Exists(entry)) PruneFailedTree(entry, previous, key, hashes);
                    else PruneFailedFile(entry, previous, key, hashes);
                }
                catch (IOException) { } // Leave busy files in the recovery copy.
                catch (UnauthorizedAccessException) { }
            }
            if (entries.Length == 0 && restored == null && relative.Length != 0) return;
            if (Directory.GetFileSystemEntries(PathForIo(failed)).Length == 0)
                Directory.Delete(PathForIo(failed), false);
        }

        private static void PruneFailedFile(string entry, string previous, string key,
            Dictionary<string, string> hashes)
        {
            using (var candidate = File.Open(entry, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete))
            {
                string digest = null, expected;
                // User roots can overlay a packaged default. Keep changed
                // data even if its bytes match the shipped version.
                string root = key.Split(Path.DirectorySeparatorChar)[0].ToLowerInvariant();
                bool userData = root == "execution-runtime" || root == "optional-components" || root == "engines" ||
                    root == "data" || root == "state" || root == "user-data" || root == "workspace" || root == "models";
                if (!userData && hashes != null && hashes.TryGetValue(key, out expected))
                {
                    digest = FileDigest(candidate);
                    if (string.Equals(digest, expected, StringComparison.OrdinalIgnoreCase))
                    {
                        File.Delete(entry);
                        return;
                    }
                }
                if (previous == null || !File.Exists(PathForIo(previous)) || IsLink(previous)) return;
                using (var original = File.OpenRead(PathForIo(previous)))
                    if (candidate.Length == original.Length && (digest ?? FileDigest(candidate)) == FileDigest(original))
                        File.Delete(entry);
            }
        }

        private static void RestorePreviousWindowsState(InstallTransaction value)
        {
            if (value.schema_version >= 2)
                Environment.SetEnvironmentVariable("Path", value.previous_user_path, EnvironmentVariableTarget.User);
            const string canonical = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\UGSci Desktop";
            try { Registry.CurrentUser.DeleteSubKeyTree(canonical, false); } catch { }
            if (value.schema_version >= 2 && !string.IsNullOrWhiteSpace(value.previous_uninstall_key_path))
            {
                try { Registry.CurrentUser.DeleteSubKeyTree(value.previous_uninstall_key_path, false); } catch { }
                using (RegistryKey key = Registry.CurrentUser.CreateSubKey(value.previous_uninstall_key_path))
                {
                    foreach (RegistryValueSnapshot entry in value.previous_uninstall_values ?? new RegistryValueSnapshot[0])
                    {
                        if (entry == null || entry.name == null || string.IsNullOrWhiteSpace(entry.kind)) continue;
                        RegistryValueKind kind = (RegistryValueKind)Enum.Parse(typeof(RegistryValueKind), entry.kind, true);
                        key.SetValue(entry.name, ConvertRegistryValue(entry.value, kind), kind);
                    }
                }
                return;
            }
            using (RegistryKey key = Registry.CurrentUser.CreateSubKey(canonical))
            {
                key.SetValue("InstallLocation", value.install_dir, RegistryValueKind.String);
                key.SetValue("DisplayIcon", "\"" + Path.Combine(value.install_dir, "UGSci.exe") + "\",0", RegistryValueKind.String);
                if (!string.IsNullOrWhiteSpace(value.previous_version))
                    key.SetValue("DisplayVersion", value.previous_version, RegistryValueKind.String);
            }
        }

        private static object ConvertRegistryValue(object raw, RegistryValueKind kind)
        {
            if (kind == RegistryValueKind.DWord) return Convert.ToInt32(raw, CultureInfo.InvariantCulture);
            if (kind == RegistryValueKind.QWord) return Convert.ToInt64(raw, CultureInfo.InvariantCulture);
            if (kind == RegistryValueKind.MultiString)
            {
                object[] values = raw as object[];
                if (values == null) return new string[0];
                var converted = new string[values.Length];
                for (int i = 0; i < values.Length; i++) converted[i] = Convert.ToString(values[i], CultureInfo.InvariantCulture);
                return converted;
            }
            if (kind == RegistryValueKind.Binary)
            {
                object[] values = raw as object[];
                if (values == null) return new byte[0];
                var converted = new byte[values.Length];
                for (int i = 0; i < values.Length; i++) converted[i] = Convert.ToByte(values[i], CultureInfo.InvariantCulture);
                return converted;
            }
            return raw ?? string.Empty;
        }

        private static void DeleteTransactionAndStaging(InstallTransaction value)
        {
            try { File.Delete(value.transaction_file); } catch { }
            if (!string.IsNullOrWhiteSpace(value.staging_dir))
                try { if (Directory.Exists(value.staging_dir)) Directory.Delete(value.staging_dir, true); } catch { }
        }

        private static void ValidateRestoredRuntime(string installDirectory)
        {
            string binaries = Path.Combine(installDirectory, "binaries");
            string frozenBackend = Path.Combine(binaries, "qwenpaw-backend", "qwenpaw-backend.exe");
            string activePath = Path.Combine(binaries, "state", "active.json");
            if (File.Exists(frozenBackend)) return;
            if (!File.Exists(activePath))
                throw new InvalidDataException(
                    "Rollback restored UGSci.exe but no backend runtime was found.");
            var serializer = new JavaScriptSerializer();
            var active = serializer.Deserialize<System.Collections.Generic.Dictionary<string, object>>(
                File.ReadAllText(activePath, Encoding.UTF8));
            object rawComponents;
            if (active == null || !active.TryGetValue("components", out rawComponents))
                throw new InvalidDataException("Rollback active.json has no components.");
            var components = rawComponents as System.Collections.Generic.Dictionary<string, object>;
            if (components == null || !components.ContainsKey("backend") ||
                !components.ContainsKey("python-runtime"))
                throw new InvalidDataException(
                    "Rollback active.json is missing backend or Python runtime components.");
        }

        private static void MoveDirectoryWithRetry(string source, string destination, TimeSpan timeout)
        {
            DateTime deadline = DateTime.UtcNow + timeout;
            Exception last = null;
            do
            {
                try { Directory.Move(source, destination); return; }
                catch (Exception error) { last = error; Thread.Sleep(500); }
            } while (DateTime.UtcNow < deadline);
            throw new IOException("Could not move " + source + " to " + destination + ".", last);
        }

        private static DateTime LatestStartupMarkerTime()
        {
            DateTime latest = DateTime.MinValue;
            foreach (string path in StartupMarkers())
                if (File.Exists(path) && File.GetLastWriteTimeUtc(path) > latest)
                    latest = File.GetLastWriteTimeUtc(path);
            return latest;
        }

        private static string[] StartupMarkers()
        {
            string profile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            var markers = new System.Collections.Generic.List<string>();
            AddWorkingDirectoryMarker(markers, Environment.GetEnvironmentVariable("QWENPAW_WORKING_DIR"));
            AddWorkingDirectoryMarker(markers, Environment.GetEnvironmentVariable("COPAW_WORKING_DIR"));
            markers.Add(Path.Combine(profile, ".qwenpaw", "cache", "startup-complete.json"));
            markers.Add(Path.Combine(profile, ".copaw", "cache", "startup-complete.json"));
            return markers.ToArray();
        }

        private static void AddWorkingDirectoryMarker(System.Collections.Generic.List<string> markers, string value)
        {
            if (string.IsNullOrWhiteSpace(value)) return;
            try
            {
                string candidate = value.Trim();
                if (candidate == "~" || candidate.StartsWith("~\\", StringComparison.Ordinal) ||
                    candidate.StartsWith("~/", StringComparison.Ordinal))
                {
                    string profile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                    candidate = candidate.Length == 1 ? profile :
                        Path.Combine(profile, candidate.Substring(2));
                }
                // Match Python's Path(...).expanduser().resolve(): relative
                // values are resolved against the inherited process cwd.
                string root = Path.GetFullPath(candidate);
                string marker = Path.Combine(root, "cache", "startup-complete.json");
                if (!markers.Exists(item => string.Equals(
                    item, marker, StringComparison.OrdinalIgnoreCase))) markers.Add(marker);
            }
            catch { }
        }

        private static void WaitForStartupHealth(DateTime previousMarker, string targetVersion,
            Process application, TimeSpan timeout)
        {
            DateTime deadline = DateTime.UtcNow + timeout;
            var serializer = new JavaScriptSerializer();
            while (DateTime.UtcNow < deadline)
            {
                if (application.HasExited)
                    throw new InvalidOperationException("The updated UGSci exited before startup completed.");
                foreach (string path in StartupMarkers())
                {
                    if (!File.Exists(path) || File.GetLastWriteTimeUtc(path) <= previousMarker) continue;
                    try
                    {
                        var payload = serializer.Deserialize<System.Collections.Generic.Dictionary<string, object>>(
                            File.ReadAllText(path, Encoding.UTF8));
                        object version;
                        if (payload.TryGetValue("version", out version) &&
                            string.Equals(NormalizeVersion(Convert.ToString(version, CultureInfo.InvariantCulture)),
                                NormalizeVersion(targetVersion), StringComparison.OrdinalIgnoreCase)) return;
                    }
                    catch { }
                }
                Thread.Sleep(1000);
            }
            throw new TimeoutException("The updated backend did not report healthy startup in time.");
        }

        private static string Quote(string value)
        {
            return "\"" + value.Replace("\"", "\\\"") + "\"";
        }

        private string FindInstalledExecutable()
        {
            const string keyPath = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\UGSci Desktop";
            using (RegistryKey key = Registry.CurrentUser.OpenSubKey(keyPath))
            {
                string location = key == null ? null : key.GetValue("InstallLocation") as string;
                string version = key == null ? null : key.GetValue("DisplayVersion") as string;
                if (string.IsNullOrWhiteSpace(location))
                    throw new InvalidDataException("Setup did not register an installation location.");
                string executable = Path.Combine(location, "UGSci.exe");
                if (!File.Exists(executable))
                    throw new FileNotFoundException("Setup completed but UGSci.exe is missing.", executable);
                if (string.IsNullOrWhiteSpace(version))
                    throw new InvalidDataException("Setup did not register an installed version.");
                if (!string.Equals(NormalizeVersion(version), NormalizeVersion(options.TargetVersion),
                        StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("Installed version " + version +
                        " does not match the requested update " + options.TargetVersion + ".");
                return executable;
            }
        }

        private static void RepairApplicationShortcuts(string executable, string installDirectory)
        {
            if (!File.Exists(executable))
                throw new FileNotFoundException("Cannot create a shortcut for a missing UGSci.exe.", executable);
            string startMenu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                "Microsoft", "Windows", "Start Menu", "Programs", "UGSci.lnk");
            string desktop = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
                "UGSci.lnk");
            CreateShortcut(startMenu, executable, installDirectory);
            RemoveLegacyShortcut(startMenu, executable);
            string legacyDesktop = Path.Combine(Path.GetDirectoryName(desktop), "UGSci Desktop.lnk");
            if (ShortcutTargetsExecutable(desktop, executable) || ShortcutTargetsExecutable(legacyDesktop, executable))
            {
                CreateShortcut(desktop, executable, installDirectory);
                RemoveLegacyShortcut(desktop, executable);
            }
            RefreshShellIcons(executable, new[] { startMenu, desktop });
        }

        private static void RemoveLegacyShortcut(string currentPath, string executable)
        {
            string legacyPath = Path.Combine(Path.GetDirectoryName(currentPath), "UGSci Desktop.lnk");
            if (ShortcutTargetsExecutable(legacyPath, executable)) File.Delete(legacyPath);
        }

        private static bool ShortcutTargetsExecutable(string path, string executable)
        {
            if (!File.Exists(path)) return false;
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType == null) return false;
            object shell = Activator.CreateInstance(shellType);
            object shortcut = null;
            try
            {
                shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod,
                    null, shell, new object[] { path });
                string target = shortcut.GetType().InvokeMember("TargetPath", BindingFlags.GetProperty,
                    null, shortcut, null) as string;
                return string.Equals(target, executable, StringComparison.OrdinalIgnoreCase);
            }
            finally
            {
                if (shortcut != null && Marshal.IsComObject(shortcut)) Marshal.FinalReleaseComObject(shortcut);
                if (Marshal.IsComObject(shell)) Marshal.FinalReleaseComObject(shell);
            }
        }

        private static void RestorePreviousShortcuts(InstallTransaction value, string executable,
            string installDirectory)
        {
            bool hasPersistedState = !string.IsNullOrWhiteSpace(value.start_menu_shortcut_path) ||
                !string.IsNullOrWhiteSpace(value.desktop_shortcut_path);
            if (!hasPersistedState)
            {
                RepairApplicationShortcuts(executable, installDirectory);
                return;
            }
            RestoreShortcutBytes(value.start_menu_shortcut_path, value.start_menu_shortcut_base64);
            RestoreShortcutBytes(value.desktop_shortcut_path, value.desktop_shortcut_base64);
            RefreshShellIcons(executable, new[] { value.start_menu_shortcut_path, value.desktop_shortcut_path });
        }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
        private static extern void SHChangeNotify(uint eventId, uint flags, string item, IntPtr unused);

        private static void RefreshShellIcons(string executable, string[] shortcuts)
        {
            try
            {
                // Invalidate cached icons, then refresh the executable and links
                // with SHCNF_PATHW | SHCNF_FLUSHNOWAIT.
                SHChangeNotify(0x08000000, 0, null, IntPtr.Zero);
                if (File.Exists(executable)) SHChangeNotify(0x00002000, 0x2005, executable, IntPtr.Zero);
                foreach (string path in shortcuts)
                    if (File.Exists(path)) SHChangeNotify(0x00002000, 0x2005, path, IntPtr.Zero);
            }
            catch (Exception error) { Debug.WriteLine("UGSci icon refresh: " + error.Message); }
        }

        private static void RestoreShortcutBytes(string path, string base64)
        {
            if (string.IsNullOrWhiteSpace(path)) return;
            if (string.IsNullOrWhiteSpace(base64))
            {
                try { File.Delete(path); } catch { }
                return;
            }
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            File.WriteAllBytes(path, Convert.FromBase64String(base64));
        }

        private static void CreateShortcut(string shortcutPath, string target, string workingDirectory)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(shortcutPath));
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType == null) throw new InvalidOperationException("Windows Script Host is unavailable.");
            object shell = Activator.CreateInstance(shellType);
            object shortcut = null;
            try
            {
                shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod,
                    null, shell, new object[] { shortcutPath });
                Type shortcutType = shortcut.GetType();
                shortcutType.InvokeMember("TargetPath", BindingFlags.SetProperty,
                    null, shortcut, new object[] { target });
                shortcutType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty,
                    null, shortcut, new object[] { workingDirectory });
                shortcutType.InvokeMember("IconLocation", BindingFlags.SetProperty,
                    null, shortcut, new object[] { target + ",0" });
                shortcutType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
            }
            finally
            {
                if (shortcut != null && Marshal.IsComObject(shortcut)) Marshal.FinalReleaseComObject(shortcut);
                if (Marshal.IsComObject(shell)) Marshal.FinalReleaseComObject(shell);
            }
            if (!File.Exists(shortcutPath))
                throw new IOException("UGSci shortcut was not created: " + shortcutPath);
        }

        private static string NormalizeVersion(string value)
        {
            return (value ?? string.Empty).Trim().Replace("-beta.", "b").Replace("-beta", "b");
        }

        private void CleanupStaging()
        {
            if (string.IsNullOrWhiteSpace(stagingRoot)) return;
            try
            {
                if (Directory.Exists(stagingRoot) &&
                    (File.GetAttributes(stagingRoot) & FileAttributes.ReparsePoint) == 0)
                    Directory.Delete(ToExtendedPath(stagingRoot), true);
            }
            catch (Exception error) { AppendLog("Could not clean update extraction directory: " + error.Message); }
        }

        private void AppendLog(string message)
        {
            try { File.AppendAllText(logPath, DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture) + " " + message + Environment.NewLine); }
            catch { }
        }

        private void OpenLog()
        {
            try { Process.Start(new ProcessStartInfo { FileName = logPath, UseShellExecute = true }); }
            catch { }
        }

        private static Icon TryLoadIcon()
        {
            try { return Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { return null; }
        }
    }

    private static string Sanitize(string value)
    {
        var builder = new StringBuilder();
        foreach (char c in value)
            builder.Append(char.IsLetterOrDigit(c) || c == '.' || c == '-' || c == '_' ? c : '_');
        return builder.Length == 0 ? "unknown" : builder.ToString();
    }

    private static string Json(string value)
    {
        return (value ?? string.Empty).Replace("\\", "\\\\").Replace("\"", "\\\"")
            .Replace("\r", "\\r").Replace("\n", "\\n");
    }

    private static void WriteFailure(Options options, Exception error)
    {
        string root = Path.Combine(Environment.GetFolderPath(
            Environment.SpecialFolder.LocalApplicationData), "UGSci", "updates");
        Directory.CreateDirectory(root);
        WriteFailure(options, error, Path.Combine(root, "update-launch-failure.log"));
    }

    private static void WriteFailure(Options options, Exception error, string path)
    {
        try { File.WriteAllText(path, DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture) + Environment.NewLine + error); }
        catch { }
    }
}
