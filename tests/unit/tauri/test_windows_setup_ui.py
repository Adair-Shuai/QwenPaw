# -*- coding: utf-8 -*-
"""Exercise the compiled Chinese wizard through its actual window controls."""

from __future__ import annotations

import hashlib
import json
import os
import importlib.util
import zipfile
from pathlib import Path
import subprocess
import sys

import pytest

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "scripts/pack-tauri/windows_portable_bootstrap.cs"
pytestmark = pytest.mark.skipif(
    sys.platform != "win32",
    reason="Requires Windows WinForms and the shipping .NET Framework",
)

HARNESS = r"""
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal static class InstallerUiProbe
{
    private const BindingFlags Fields = BindingFlags.NonPublic |
        BindingFlags.Instance;
    private const BindingFlags Methods = BindingFlags.NonPublic |
        BindingFlags.Public | BindingFlags.Instance;
    private static int activePage;
    private static bool expanded;
    private static object Get(object value, string name) { return
        value.GetType().GetField(name, Fields).GetValue(value); }
    private static void Check(bool valid, string message) { if (!valid) throw
        new Exception(message); }
    private static void CheckBounds(Control parent)
    {
        foreach (Control child in parent.Controls)
        {
            if (child.Name.StartsWith("page-") && child.Name != "page-" +
                activePage) continue;
            if (child.Name == "installation-details" && !expanded) continue;
            Rectangle available = parent.DisplayRectangle;
            Check(child.Left >= available.Left && child.Top >= available.Top
                && child.Right <= available.Right + 1 &&
                child.Bottom <= available.Bottom + 1,
                    "Control clipped: " + child.Text + " " +
                child.Bounds + " parent " + parent.GetType().Name + " " +
                    parent.ClientSize);
            CheckBounds(child);
        }
    }
    [STAThread]
    private static int Main(string[] args)
    {
        try { return Run(args); }
        catch (Exception error)
        {
            while (error.InnerException != null) error = error.InnerException;
            Console.WriteLine(error.GetType().Name + ": " + error.Message);
            return 1;
        }
    }
    private static int Run(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        var assembly = Assembly.LoadFrom(args[0]);
        assembly.GetType("PortableSetup").GetMethod("LogBootstrap",
            BindingFlags.Static | BindingFlags.NonPublic)
            .Invoke(null, new object[] { new[] { "--verify-only",
                "private-command-argument" }, true,
                Path.Combine(args[1], "payload", "UGSci.exe") });
        assembly.GetType("PortableSetup").GetMethod("VerifyPackage",
            BindingFlags.Static | BindingFlags.NonPublic)
            .Invoke(null, new object[] { args[1] });
        // The welcome page must work with the application file locked.
        using (var held = new FileStream(
            Path.Combine(args[1], "payload/UGSci.exe"),
            FileMode.Open, FileAccess.Read, FileShare.None))
        {
        Type stateType =
            assembly.GetType("PortableSetup+InstallProgressState");
        object state = Activator.CreateInstance(stateType, true);
        MethodInfo apply = stateType.GetMethod("Apply");
        var percentages = new List<int>();
        foreach (string line in new[] {
            "[UGSCI-PHASE] Verifying package|start",
            "[UGSCI-PROGRESS] verify|50|100",
            "[UGSCI-PHASE] Copying application files|start",
            "[UGSCI-PROGRESS] copy|90|100",
            "[UGSCI-PHASE] Preparing installed channels|start",
            "[UGSCI-PHASE] Committing installation|end",
            "[UGSCI-PHASE] Cleaning staging files|end" })
        {
            Check((bool)apply.Invoke(state, new object[] { line }),
                "Valid progress rejected");
            percentages.Add((int)stateType.GetField("Percent")
                .GetValue(state));
        }
        foreach (string invalid in new[] {
            "[UGSCI-PROGRESS] copy|-1|100", "[UGSCI-PROGRESS] copy|101|100",
            "[UGSCI-PROGRESS] copy|1|0", "[UGSCI-PROGRESS] verify|x|1",
            "[UGSCI-PROGRESS] other|1|1",
                "[UGSCI-PHASE] Copying application files|start",
            "[UGSCI-PHASE] not-a-phase|end",
                "[UGSCI-PHASE] Cleaning staging files|other" })
            Check(!(bool)apply.Invoke(state, new object[] { invalid }),
                "Unsafe progress accepted");
        Check((int)stateType.GetField("Percent").GetValue(state) == 99,
            "Premature 100 percent");
        object failed = Activator.CreateInstance(stateType, true);
        apply.Invoke(failed, new object[] {
            "[UGSCI-PHASE] Copying application files|start" });
        apply.Invoke(failed, new object[] { "[UGSCI-PROGRESS] copy|50|100" });
        apply.Invoke(failed, new object[] {
            "[UGSCI-PHASE] Cleaning staging files|end" });
        Check((int)stateType.GetField("Percent").GetValue(failed) == 48,
            "Failure cleanup reported success");

        Type formType = assembly.GetType("PortableSetup+SetupForm");
        for (int scaleIndex = 0; scaleIndex < 4; scaleIndex++)
        using (var form = (Form)Activator.CreateInstance(formType, new object[]
            { args[1], false }))
        {
            form.CreateControl();
            form.StartPosition = FormStartPosition.Manual;
            form.Location = new Point(-10000, -10000);
            form.ShowInTaskbar = false;
            form.Opacity = 0;
            form.Show();
            Application.DoEvents();
            Check(((Button)Get(form, "nextButton")).Enabled,
                "Welcome waits for a full scan");
            var showPage = formType.GetMethod("ShowPage", Methods);
            showPage.Invoke(form, new object[] { 0 });
            Check(form.Text == "UGSci 安装", "Window is not Chinese");
            Check(((Button)Get(form, "nextButton")).Text == "安装",
                "Install action missing");
            float scale = new[] { 1f, 1.25f, 1.5f, 2f }[scaleIndex];
            activePage = 0; expanded = false;
            // Scale the font as well as control bounds. Control.Scale alone
            // leaves point-sized text at the test machine's desktop DPI.
            float factor = scale * 160 / ((Control)Get(form, "sidebar")).Width;
            form.Scale(new SizeF(factor, factor));
            form.Font = new Font(form.Font.FontFamily, 9.75f * factor);
            foreach (var page in (Panel[])Get(form, "pages"))
                page.Controls[0].Font = new Font(form.Font.FontFamily,
                    14f * factor, FontStyle.Bold);
            formType.GetMethod("FitToWorkingArea", Methods).Invoke(form,
                new object[] { new Rectangle(0, 0, 1280, 700) });
            form.PerformLayout();
            CheckBounds(form);
            if (scaleIndex == 0) Save(form, Path.Combine(args[2],
                "settings.png"));
            if (scaleIndex == 0)
            {
                formType.GetMethod("ApplyDarkOrContrastPalette", Methods)
                    .Invoke(form, new object[] { false });
                Check(form.BackColor.GetBrightness() < 0.3f &&
                      form.ForeColor.GetBrightness() > 0.8f,
                    "Dark installer has unreadable text");
                Save(form, Path.Combine(args[2], "settings-dark.png"));
            }
            object current = Get(form, "progress");
            apply.Invoke(current, new object[] {
                "[UGSCI-PHASE] Verifying package|start" });
            apply.Invoke(current, new object[] {
                "[UGSCI-PROGRESS] verify|26970|53940" });
            formType.GetField("busy", Fields).SetValue(form, true);
            showPage.Invoke(form, new object[] { 1 });
            activePage = 1;
            if (scaleIndex == 0 || scaleIndex == 3) Thread.Sleep(2100);
            formType.GetMethod("RenderProgress", Methods).Invoke(form, null);
            var percent = (Label)Get(form, "installPercent");
            var metrics = (Label)Get(form, "installMetrics");
            var time = (Label)Get(form, "installTime");
            var eta = (Label)Get(form, "installEstimate");
            Check(metrics.Text.Contains("26970 / 53940") &&
                metrics.Text.Contains("50%") && percent.Text.Contains("11%"),
                "Incomplete verification feedback");
            Check(percent.Parent.ClientRectangle.Contains(percent.Bounds),
                "Total percentage outside the visible window");
            Check(eta.Parent.ClientRectangle.Contains(eta.Bounds),
                "Verification ETA outside the visible window");
            Check(metrics.Right <= percent.Left && time.Bottom <= eta.Top,
                "Verification labels overlap");
            if (scaleIndex == 0)
                Check(eta.Text.Contains("校验预计剩余约") &&
                    eta.Text.Contains("个文件/秒"), "ETA missing");
            foreach (Label label in new[] { metrics, percent, time, eta })
            {
                var measured = TextRenderer.MeasureText(
                    label.Text, label.Font);
                Check(measured.Width <= label.Width &&
                    measured.Height <= label.Height,
                    "Text clipped: " + label.Text + " measured " + measured +
                    " bounds " + label.Bounds + " scale " + scale);
            }
            var weight = formType.GetField("extractionWeight", Fields);
            weight.SetValue(form, 35);
            formType.GetMethod("RenderProgress", Methods).Invoke(form, null);
            Check(percent.Text.Contains("57%"),
                "Single-file progress missing");
            CheckBounds(form);
            Save(form, Path.Combine(args[2], "verify-" + scaleIndex + ".png"));
            weight.SetValue(form, 0);
            apply.Invoke(current, new object[] {
                "[UGSCI-PHASE] Copying application files|start" });
            apply.Invoke(current, new object[] {
                "[UGSCI-PROGRESS] copy|1932735284|2147483648" });
            formType.GetField("busy", Fields).SetValue(form, true);
            showPage.Invoke(form, new object[] { 1 });
            activePage = 1;
            formType.GetMethod("RenderProgress", Methods).Invoke(form, null);
            Check(!(bool)((Button)Get(form, "cancelButton")).Enabled,
                "Unsafe install interruption enabled");
            Check(((Label)Get(form, "installPercent")).Text.Contains("68%"),
                "Measured phase did not reach UI");
            Check(((Label)Get(form,
                "installMetrics")).Text.Contains("1.80 GB"),
                "Copied bytes missing");
            if (scaleIndex == 0) Save(form, Path.Combine(args[2],
                "installing.png"));
            formType.GetMethod("DetailsClicked", Methods).Invoke(form, new
                object[] { null, null });
            expanded = true;
            CheckBounds(form);
            if (scaleIndex == 0) Save(form, Path.Combine(args[2],
                "details.png"));
            showPage.Invoke(form, new object[] { 2 });
            activePage = 2; expanded = false;
            Check(!(bool)Get(form, "detailsExpanded"),
                "Details did not collapse on completion");
            var title = (Label)((Panel[])Get(form, "pages"))[2].Controls[0];
            Check(title.Height >= TextRenderer.MeasureText(title.Text,
                title.Font).Height, "Completion title clipped");
            ((Label)Get(form, "completeStatus")).Text =
                "UGSci 已安装完成。\n\n可以从开始菜单或桌面快捷方式启动应用。";
            CheckBounds(form);
            if (scaleIndex == 0) Save(form, Path.Combine(args[2],
                "complete.png"));
            var fit = formType.GetMethod("FitToWorkingArea", Methods);
            var workingArea = new Rectangle(0, 0, 1280, 700);
            fit.Invoke(form, new object[] { workingArea });
            form.PerformLayout();
            Check(workingArea.Contains(form.Bounds),
                "High-DPI dialog exceeds the available work area");
            CheckBounds(form);
            showPage.Invoke(form, new object[] { 1 });
            activePage = 1;
            int collapsed = form.Height;
            formType.GetMethod("DetailsClicked", Methods).Invoke(form,
                new object[] { null, null });
            expanded = true;
            fit.Invoke(form, new object[] { workingArea });
            form.PerformLayout(); CheckBounds(form);
            formType.GetMethod("DetailsClicked", Methods).Invoke(form,
                new object[] { null, null });
            expanded = false;
            Check(form.Height == collapsed,
                "Clipped details expansion changed the collapsed height");
            formType.GetField("allowClose", Fields).SetValue(form, true);
        }
        Console.WriteLine(new JavaScriptSerializer().Serialize(new {
            percentages = percentages, scales = 4 }));
        return 0;
        }
    }
    private static void Save(Form form, string path)
    {
        using (var bitmap = new Bitmap(form.Width, form.Height))
        {
            form.DrawToBitmap(bitmap, new Rectangle(Point.Empty, bitmap.Size));
            bitmap.Save(path, System.Drawing.Imaging.ImageFormat.Png);
        }
    }
}

"""


def _compile(source: Path, output: Path, target: str) -> None:
    compiler = (
        Path(os.environ["WINDIR"])
        / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    )
    assert compiler.is_file(), "Windows UI validation requires csc.exe"
    style = SOURCE.with_name("windows_installer_style.cs")
    result = subprocess.run(
        [
            str(compiler),
            "/nologo",
            "/codepage:65001",
            f"/target:{target}",
            f"/out:{output}",
            f"/win32icon:{ROOT / 'scripts/pack/assets/icon.ico'}",
            "/reference:System.dll",
            "/reference:System.Core.dll",
            "/reference:System.Drawing.dll",
            "/reference:System.Windows.Forms.dll",
            "/reference:System.Web.Extensions.dll",
            str(source),
            *([str(style)] if source == SOURCE else []),
        ],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    assert result.returncode == 0, result.stdout + result.stderr


def test_chinese_setup_renders_all_steps_and_measured_progress(
    tmp_path: Path,
) -> None:
    package = tmp_path / "package"
    required = [
        "Setup.exe",
        "install.ps1",
        "version.json",
        "payload/Setup.exe",
        "payload/Uninstall.exe",
        "payload/UGSci.exe",
        "payload/binaries/state/active.json",
        "payload/binaries/cli/qwenpaw.exe",
        "payload/binaries/update-assistant/UGSciUpdateAssistant.exe",
        "payload/MicrosoftEdgeWebView2RuntimeInstallerX64.exe",
    ]
    entries = []
    for name in required:
        path = package / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"isolated UI verification fixture\n")
        entries.append(
            f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {name}",
        )
    (package / "checksums.sha256").write_text(
        "\n".join(entries),
        encoding="utf-8",
    )
    harness = tmp_path / "probe.cs"
    harness.write_text(HARNESS, encoding="utf-8")
    assembly, executable = tmp_path / "setup.dll", tmp_path / "probe.exe"
    _compile(SOURCE, assembly, "library")
    _compile(harness, executable, "exe")
    (package / "payload/UGSci.exe:Zone.Identifier").write_bytes(
        b"[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://private.example\r\n",
    )
    result = subprocess.run(
        [str(executable), str(assembly), str(package), str(tmp_path)],
        capture_output=True,
        text=True,
        encoding="utf-8-sig",
        timeout=60,
        check=False,
        env={**os.environ, "TEMP": str(tmp_path), "TMP": str(tmp_path)},
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    logs = list(tmp_path.glob("ugsci-desktop-bootstrap-*.log"))
    assert len(logs) == 1
    entry = logs[0].read_text(encoding="utf-8-sig")
    assert "mode=verify" in entry and "Zone.Identifier=present" in entry
    assert "private-command-argument" not in entry
    assert "private.example" not in entry
    report = json.loads(result.stdout)
    assert report == {"percentages": [2, 11, 23, 68, 87, 98, 99], "scales": 4}
    for name in (
        "settings",
        "settings-dark",
        "installing",
        "verify-0",
        "verify-1",
        "verify-2",
        "verify-3",
        "details",
        "complete",
    ):
        assert (tmp_path / f"{name}.png").stat().st_size > 2000


def test_single_file_setup_extracts_the_checked_standard_payload(
    tmp_path: Path,
) -> None:
    builder = ROOT / "scripts/pack-tauri/build_windows_single_file.py"
    spec = importlib.util.spec_from_file_location("single_file_setup", builder)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    files = {
        "install.ps1": b"exit 0",
        "payload/app.exe": b"native application",
        "payload/" + "nested/" * 40 + "sample.txt": b"long path",
        module.OFFLINE_RUNTIME: b"offline redistributable",
    }
    offline = tmp_path / "offline.zip"
    manifest = "".join(
        f"{hashlib.sha256(data).hexdigest()}  {name}\n"
        for name, data in files.items()
    )
    with zipfile.ZipFile(offline, "w") as archive:
        archive.writestr(module.MANIFEST, manifest)
        for name, data in files.items():
            archive.writestr(name, data)
    exe = tmp_path / "standard.exe"
    with zipfile.ZipFile(offline) as archive:
        module.build(exe, archive)

    # Run the shipping extractor in a private, non-elevated test tree.
    probe = tmp_path / "extract.ps1"
    probe.write_text(
        r"""
param($Exe, $Dest)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$a = [Reflection.Assembly]::LoadFrom($Exe)
$flags = [Reflection.BindingFlags]"Static,NonPublic"
$method = $a.GetType("PortableSetup").GetMethod("ExtractBundle", $flags)
$archive = [IO.Compression.ZipFile]::OpenRead($Exe)
$pin = $a.GetManifestResourceStream("UGSci.ManifestDigest")
try { $method.Invoke($null, @($archive, $Dest, $pin, $null)) }
finally { $pin.Dispose(); $archive.Dispose() }
""",
        encoding="utf-8-sig",
    )

    def extract(root: Path) -> subprocess.CompletedProcess:
        root.mkdir()
        return subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(probe),
                str(exe),
                str(root),
            ],
            capture_output=True,
            check=False,
            timeout=30,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )

    root = tmp_path / "clean"
    result = extract(root)
    assert result.returncode == 0, result.stderr
    for name, data in files.items():
        if name == module.OFFLINE_RUNTIME:
            assert not (root / name).exists()
        else:
            assert Path("\\\\?\\" + str(root / name)).read_bytes() == data
    clean_exe = exe.read_bytes()
    # Change the manifest while preserving the pin in the executable.
    # Rejection must precede all payload writes.
    with zipfile.ZipFile(exe) as archive:
        entries = [
            (info.filename, archive.read(info)) for info in archive.infolist()
        ]
        stub_length = min(info.header_offset for info in archive.infolist())
    exe.write_bytes(clean_exe[:stub_length])
    with zipfile.ZipFile(exe, "a") as archive:
        for name, data in entries:
            archive.writestr(
                name,
                data + b"x" if name == module.MANIFEST else data,
            )
    invalid_manifest = tmp_path / "manifest-mismatch"
    assert extract(invalid_manifest).returncode != 0
    assert not list(invalid_manifest.iterdir())
    exe.write_bytes(clean_exe)
    with zipfile.ZipFile(exe, "a") as archive:
        archive.writestr("../escape", b"unexpected")
    assert extract(tmp_path / "invalid").returncode != 0
    assert not (tmp_path / "escape").exists()
    with zipfile.ZipFile(offline) as archive, pytest.raises(ValueError):
        module.verify_standard(exe, archive)


def test_publisher_verification_rejects_unsigned_windows_setup(
    tmp_path: Path,
) -> None:
    signer = ROOT / "scripts/pack-tauri/sign_windows_artifacts.ps1"
    exe = tmp_path / "Test Setup.exe"
    _compile(SOURCE, exe, "winexe")
    digest = hashlib.sha256(exe.read_bytes()).digest()
    for pin, expected in (
        ("", "Windows signing required"),
        ("invalid", "Invalid UGSCI_WINDOWS_SIGNING_THUMBPRINT"),
        ("0" * 40, "Authenticode verification failed"),
    ):
        result = subprocess.run(
            [
                "powershell.exe",
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(signer),
                "-Paths",
                str(exe),
                "-VerifyOnly",
            ],
            capture_output=True,
            env={
                **os.environ,
                "UGSCI_WINDOWS_SIGNING_THUMBPRINT": pin,
                "QWENPAW_REQUIRE_PLATFORM_SIGNING": "true",
            },
            timeout=60,
            check=False,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        assert result.returncode != 0
        assert expected.encode() in result.stderr, result.stderr
        assert hashlib.sha256(exe.read_bytes()).digest() == digest


def test_silent_uninstall_bootstrap_forwards_its_own_unicode_directory(
    tmp_path: Path,
) -> None:
    # Compile the shipping bootstrap without the elevation manifest. Only
    # capture its real PowerShell arguments, never uninstall the host's app.
    directory = tmp_path / "中文 安装目录"
    directory.mkdir()
    setup = directory / "Setup.exe"
    _compile(SOURCE, setup, "winexe")
    (directory / "uninstall.ps1").write_text(
        "param($InstallDir,$CleanupScript,$LauncherPid)\n"
        "if (!(Test-Path -LiteralPath $CleanupScript)) { exit 5 }\n"
        "if (!$LauncherPid) { exit 6 }\n"
        "[IO.File]::WriteAllText((Join-Path $InstallDir 'dir.txt'), "
        "$InstallDir)\n",
        encoding="utf-8-sig",
    )
    (directory / "uninstall-cleanup.ps1").write_text(
        "exit 0",
        encoding="utf-8",
    )
    result = subprocess.run(
        [str(setup), "--uninstall", "--silent"],
        env={**os.environ, "TMP": str(tmp_path), "TEMP": str(tmp_path)},
        timeout=45,
        check=False,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    assert result.returncode == 0
    forwarded = (directory / "dir.txt").read_text(encoding="utf-8")
    assert forwarded == str(directory) + "\\"
    entry = next(tmp_path.glob("ugsci-desktop-bootstrap-*.log"))
    assert "mode=uninstall" in entry.read_text(encoding="utf-8-sig")


@pytest.mark.parametrize("readonly", [False, True])
def test_real_cleanup_removes_only_the_verified_app_tree(tmp_path, readonly):
    """Run only the generated cleanup helper, never touch user registration."""
    builder = SOURCE.with_name("create_windows_portable_installer.ps1")
    code = (
        builder.read_text(encoding="utf-8-sig")
        .split(
            "'@ | Set-Content -LiteralPath $uninstallCleanupPs1",
            1,
        )[0]
        .rsplit("@'\n", 1)[1]
    )
    helper = tmp_path / "test-cleanup.ps1"
    helper.write_text(code, encoding="utf-8-sig")
    root = tmp_path / "UGSci 测试"
    root.mkdir()
    (root / "version.json").write_text(
        json.dumps({"product": "UGSci Desktop"}),
        encoding="utf-8",
    )
    (root / "Uninstall.exe").write_bytes(b"marker")
    sibling = tmp_path / "keep.txt"
    sibling.write_text("keep", encoding="utf-8")
    extended = Path("\\\\?\\" + str(root.resolve()))
    target = extended.joinpath(*(["nested-package"] * 18), "resource.txt")
    target.parent.mkdir(parents=True)
    target.write_text("fixture", encoding="utf-8")
    if readonly:
        target.chmod(0o444)
    assert root.resolve().parent == tmp_path.resolve()
    result = subprocess.run(
        [
            "powershell.exe",
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(helper),
            "-InstallDir",
            str(root),
        ],
        cwd=tmp_path,
        capture_output=True,
        timeout=45,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    assert not root.exists()
    assert sibling.read_text(encoding="utf-8") == "keep"
