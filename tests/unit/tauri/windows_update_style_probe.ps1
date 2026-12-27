param(
    [Parameter(Mandatory)][string]$Assistant,
    [Parameter(Mandatory)][string]$Workspace
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($Assistant))
$formType = $assembly.GetType("UGSciUpdateAssistant+UpdateForm", $true)
$optionsType = $assembly.GetType("UGSciUpdateAssistant+Options", $true)
$private = [Reflection.BindingFlags]"NonPublic,Instance"
# Only the private constructor omits the Shown handler which starts an update.
$constructor = $formType.GetConstructor($private, $null, [type[]]@($optionsType, [string]), $null)
$palette = $formType.GetMethod("ApplyPalette", $private)
$fit = $formType.GetMethod("FitToWorkingArea", $private)
$setStage = $formType.GetMethod("SetStage", $private)
$offer = $formType.GetMethod("OfferFullInstaller", $private)
$previews = [IO.Directory]::CreateDirectory("$Workspace\previews").FullName
$options = [Activator]::CreateInstance($optionsType, $true)
$options.TargetVersion = "2.3.1b7"
$options.PackagePath = "$Workspace\fixture.zip"
$options.ExpectedSha256 = "0" * 64
$area = [Drawing.Rectangle]::new(-10000, -10000, 1280, 700)
$longPath = "C:\Program Files\UGSci\" + ("plugins\long-module-name\" * 24) + "model.bin"

function Fit-UpdateWindow {
    $fit.Invoke($form, [object[]]@($area))
    $form.PerformLayout()
    if (-not $area.Contains($form.Bounds)) { throw "$case exceeds the working area: $($form.Bounds)" }
}

function Assert-UpdateLayout {
    $visible = @("sidebar", "title", "versionLabel", "stageLabel", "detailLabel", "rule")
    if ($mode -eq "installing") {
        $visible += "progress", "percentLabel", "footerNote"
        foreach ($name in "logButton", "closeButton") {
            if ($ui[$name].Visible) {
                if (-not $ui[$name].Enabled) { throw "$case has a disabled $name on display" }
                $visible += $name
            }
        }
    } else {
        $visible += "logButton", "closeButton", "continueInstall"
        if ($ui.locateSetup.Visible) { $visible += "locateSetup" }
        if (-not $ui.continueInstall.CanSelect -or -not $ui.logButton.CanSelect -or
            -not $ui.closeButton.CanSelect -or $ui.progress.Visible -or $ui.percentLabel.Visible) {
            throw "$case does not present the approval action in place of progress"
        }
    }
    $rectangles = @{}
    foreach ($name in $visible) {
        $item = $ui[$name]
        if (-not $item.Visible -or $item.Width -le 0 -or $item.Height -le 0) { throw "$case missing $name" }
        $rect = $item.Bounds
        for ($parent = $item.Parent; $parent; $parent = $parent.Parent) {
            if (-not $parent.ClientRectangle.Contains($rect)) {
                throw "$case clips $name at $rect inside $($parent.ClientSize)"
            }
            if ($parent -ne $form) { $rect.Offset($parent.Location) }
        }
        foreach ($other in $rectangles.Keys) {
            if ($rect.IntersectsWith($rectangles[$other])) {
                throw "$case overlaps $name $rect and $other $($rectangles[$other])"
            }
        }
        $rectangles[$name] = $rect
        if ($name -in "sidebar", "progress", "rule") { continue }
        if ([string]::IsNullOrWhiteSpace($item.Text)) { throw "$case blank $name" }
        if ($name -ne "percentLabel" -and (($item.Text -match '[一-鿿]') -ne $chinese)) {
            throw "$case wrong language for $name : $($item.Text)"
        }
        if ($name -eq "detailLabel") { continue } # Long paths can intentionally elide.
        $flags = [Windows.Forms.TextFormatFlags]"NoPrefix,NoPadding,WordBreak"
        if ($item -is [Windows.Forms.Button]) { $flags = [Windows.Forms.TextFormatFlags]::SingleLine }
        $limit = [Drawing.Size]::new($item.ClientSize.Width, 4096)
        $size = [Windows.Forms.TextRenderer]::MeasureText($item.Text, $item.Font, $limit, $flags)
        if ($size.Width -gt $item.ClientSize.Width -or $size.Height -gt $item.ClientSize.Height) {
            throw "$case cannot fit $name text $size in $($item.ClientSize)"
        }
    }
}

function Set-UpdateProgress([int]$Value, [string]$EnDetail, [string]$ZhDetail) {
    $setStage.Invoke($form, [object[]]@("Installing update", $EnDetail, $Value, "正在安装更新", $ZhDetail))
    [Windows.Forms.Application]::DoEvents()
    $expected = if ($chinese) { "正在安装更新" } else { "Installing update" }
    if ($ui.stageLabel.Text -ne $expected -or $ui.progress.Value -ne $Value -or
        $ui.progress.AccessibleRole -ne [Windows.Forms.AccessibleRole]::ProgressBar -or
        $ui.progress.AccessibleDescription -ne "$Value%" -or
        $ui.percentLabel.Text -notmatch "(?<!\d)$Value\s*%") {
        throw "$case mismatched stage or percentage for $Value"
    }
}

function Save-UpdatePreview {
    $bitmap = [Drawing.Bitmap]::new($form.Width, $form.Height)
    try {
        $form.DrawToBitmap($bitmap, [Drawing.Rectangle]::new([Drawing.Point]::Empty, $bitmap.Size))
        $bitmap.Save("$previews\$case.png", [Drawing.Imaging.ImageFormat]::Png)
    } finally { $bitmap.Dispose() }
}

foreach ($language in "zh-CN", "en-US") {
    $chinese = $language -eq "zh-CN"
    [Threading.Thread]::CurrentThread.CurrentUICulture = [Globalization.CultureInfo]::GetCultureInfo($language)
    foreach ($mode in "installing", "approval") {
        $scenario = "$language-$mode"
        $case = $scenario
        $form = $constructor.Invoke([object[]]@($options, "$Workspace\$scenario"))
        $fonts = @()
        $icon = $null
        try {
            $form.StartPosition = "Manual"
            $form.Location = $area.Location
            $form.ShowInTaskbar = $false
            $form.Opacity = 0
            $form.Show()
            [Windows.Forms.Application]::DoEvents()
            $ui = @{}
            foreach ($name in "sidebar", "title", "versionLabel", "stageLabel", "detailLabel",
                "progress", "percentLabel", "rule", "footerNote", "logButton", "closeButton") {
                $ui[$name] = $formType.GetField($name, $private).GetValue($form)
            }
            if ($ui.sidebar.GetType().FullName -ne "InstallerStyle+Sidebar" -or
                [string]::IsNullOrWhiteSpace($ui.sidebar.AccessibleName)) {
                throw "$case is missing the shared installer step indicator"
            }
            # Application.ExecutablePath identifies the PowerShell host here.
            # Use the shipping EXE's icon for the two preview surfaces.
            $icon = [Drawing.Icon]::ExtractAssociatedIcon($Assistant)
            $form.Icon = $icon
            $ui.sidebar.GetType().GetField("logo", $private).SetValue($ui.sidebar, $icon)
            if ($mode -eq "approval") {
                $offer.Invoke($form, [object[]]@("C:\Program Files\UGSci"))
                [Windows.Forms.Application]::DoEvents()
                $ui.continueInstall = $form.Controls.Find("continueInstall", $true)[0]
                $ui.locateSetup = $form.Controls.Find("locateSetup", $true)[0]
            }

            if ($mode -eq "installing") { Set-UpdateProgress 0 "Preparing files" "正在准备文件" }
            # Reuse each live form across display changes. Normalize against
            # actual sidebar width and scale point fonts along with bounds.
            foreach ($scale in 100, 125, 150, 200) {
                $case = "$scenario-$scale"
                $factor = 1.6 * $scale / $ui.sidebar.Width
                if ([Math]::Abs($factor - 1) -gt 0.001) {
                    $form.Scale([Drawing.SizeF]::new($factor, $factor))
                    foreach ($control in $ui.title, $form) {
                        $font = $control.Font
                        $scaled = [Drawing.Font]::new($font.FontFamily, $font.SizeInPoints * $factor, $font.Style)
                        $fonts += $scaled
                        $control.Font = $scaled
                    }
                }
                Fit-UpdateWindow
                if ($mode -eq "installing") {
                    Set-UpdateProgress 37 "Extracting $longPath" "正在解压 $longPath"
                    Assert-UpdateLayout
                    if (-not $ui.detailLabel.AutoEllipsis -and $ui.detailLabel.Text -notmatch '…|\.\.\.') {
                        throw "$case long path has no ellipsis"
                    }
                    Set-UpdateProgress 76 "Approve the Windows prompt if shown. UGSci will restart automatically." "如 Windows 提示，请允许更新。安装完成后将自动重启 UGSci。"
                }
                foreach ($theme in "light", "dark", "contrast") {
                    $case = "$scenario-$scale-$theme"
                    $palette.Invoke($form, [object[]]@(($theme -eq "dark"), ($theme -eq "contrast")))
                    Assert-UpdateLayout
                    if ($theme -eq "contrast") {
                        if ($form.BackColor.ToArgb() -ne [Drawing.SystemColors]::Window.ToArgb() -or
                            $form.ForeColor.ToArgb() -ne [Drawing.SystemColors]::WindowText.ToArgb()) {
                            throw "$case ignores the system window colors"
                        }
                        if ($mode -eq "approval" -and
                            ($ui.continueInstall.BackColor.ToArgb() -ne [Drawing.SystemColors]::Highlight.ToArgb() -or
                             $ui.continueInstall.ForeColor.ToArgb() -ne [Drawing.SystemColors]::HighlightText.ToArgb())) {
                            throw "$case ignores the system action colors"
                        }
                    } else {
                        $brightness = $form.BackColor.GetBrightness() - $form.ForeColor.GetBrightness()
                        if (($theme -eq "dark" -and $brightness -gt -0.45) -or
                            ($theme -eq "light" -and $brightness -lt 0.45)) {
                            throw "$case foreground/background contrast is insufficient"
                        }
                    }
                    if ($scale -eq 100 -and $theme -ne "contrast") { Save-UpdatePreview }
                }
            }
            if ($mode -eq "approval") {
                # A hosted Windows desktop can cap the dialog below its requested
                # width. Exercise the same narrow work area on larger monitors.
                $previousArea = $area
                try {
                    $area = [Drawing.Rectangle]::new(-10000, -10000, 1000, 700)
                    $case = "$scenario-200-narrow"
                    Fit-UpdateWindow
                    Assert-UpdateLayout
                    # The recovery state exposes the optional file locator.
                    $ui.locateSetup.Visible = $true
                    Assert-UpdateLayout
                } finally {
                    $area = $previousArea
                }
            }
            if ($mode -eq "installing") { Set-UpdateProgress 100 "Files ready" "文件已就绪" }
        } finally {
            $form.Dispose()
            if ($icon) { $icon.Dispose() }
            foreach ($font in $fonts) { $font.Dispose() }
        }
    }
}
