#requires -Version 5.1
# Read-only observer. Never execute the selected file or registry commands.
[CmdletBinding()]
param(
    [string]$Installer,
    [ValidateSet('Check','Watch','Guided','History')][string]$Mode = 'Check',
    [ValidatePattern('^[a-fA-F0-9]{64}$')][string]$ExpectedSha256,
    [ValidateRange(1,600)][int]$Seconds = 180,
    [string]$OutputDirectory = [Environment]::GetFolderPath('Desktop')
)
$ErrorActionPreference = 'Stop'
# A parent shell can pass a different PowerShell version's modules. Load
# only the inbox cmdlets for the host that is actually running this file.
foreach ($module in @('Utility','Security','Management','Diagnostics')) {
    $moduleName = "Microsoft.PowerShell.$module"
    Import-Module -Name "$PSHOME\Modules\$moduleName\$moduleName.psd1" -Scope Local
}
$reference = '834FFDECB70224D028CC97197E1887C1D53695C137B8B3BE69F294C5041371E6'
$offlineReference = 'D8B0FB06E16321D0B9F74C8B3DE7C966A0F8FD3E47731909F6BEAEA71616CF7A'

function Get-DownloadZone([string]$Path) {
    # Never include HostUrl, ReferrerUrl or other ADS text in diagnostics.
    try {
        $ads = Get-Item -LiteralPath $Path -Stream '*' | Where-Object Stream -eq 'Zone.Identifier'
        if (!$ads) { return 'absent' }
        if ($ads.Length -gt 65536) { return 'present' }
        foreach ($line in (Get-Content -LiteralPath $Path -Stream Zone.Identifier)) {
            if ($line -match '^\s*ZoneId\s*=\s*(\d{1,2})\s*$') { return $Matches[1] }
        }
        return 'present'
    } catch { return 'unknown' }
}

function Get-InstallSnapshot {
    $registered = 0
    $legacy = 0
    $root = $null
    $ver = $null
    $unknown = $false
    $baseKey = 'SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall'
    foreach ($hive in @("HKCU:\$baseKey","HKLM:\$baseKey",
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall')) {
        try {
            if (!(Test-Path -LiteralPath $hive)) { continue }
            foreach ($key in (Get-ChildItem -LiteralPath $hive)) {
                $name = [string]$key.GetValue('DisplayName')
                if ($key.PSChildName -eq 'UGSci Desktop' -or $name -match '^UGSci(?:\s|$)') {
                    $registered++
                    $path = [string]$key.GetValue('InstallLocation')
                    if ($path -match '^[A-Za-z]:\\' -and $path -notmatch '[\r\n]') {
                        $root = $path
                        $ver = [string]$key.GetValue('DisplayVersion')
                        if ($ver -notmatch '^[\d][\w.+-]{0,49}$') { $ver = $null }
                    }
                } elseif ($name -match '^QwenPaw(?:\s|$)' -or $key.PSChildName -in @('QwenPaw','QwenPaw Desktop')) {
                    $legacy++
                }
            }
        } catch { $unknown = $true }
    }
    $markers = 0
    foreach ($base in @($env:ProgramFiles,[Environment]::GetEnvironmentVariable('ProgramFiles(x86)'),
        $env:LOCALAPPDATA,(Join-Path $env:LOCALAPPDATA 'Programs'))) {
        if (!$base) { continue }
        foreach ($name in @('UGSci','UGSci Desktop','QwenPaw Desktop','QwenPaw')) {
            $path = Join-Path $base $name
            foreach ($file in @('UGSci.exe','qwenpaw-desktop.exe','Uninstall.exe','version.json')) {
                try {
                    if (Test-Path -LiteralPath (Join-Path $path $file) -PathType Leaf) {
                        $markers++
                        break
                    }
                } catch { $unknown = $true }
            }
        }
    }
    if (Get-Process -Name 'UGSci','qwenpaw-desktop' -ErrorAction SilentlyContinue) { $markers++ }
    $valid = $false
    if ($root -and $registered -eq 1) {
        try {
            $manifest = Get-Content -LiteralPath (Join-Path $root 'version.json') -Raw -Encoding UTF8 | ConvertFrom-Json
            $valid = $manifest.product -eq 'UGSci Desktop' -and $ver -and $manifest.version -eq $ver
            foreach ($name in @('UGSci.exe','Setup.exe','Uninstall.exe','binaries\state\active.json')) {
                if (!(Test-Path -LiteralPath (Join-Path $root $name) -PathType Leaf)) { $valid = $false }
            }
        } catch { $valid = $false }
    }
    return [pscustomobject]@{
        Root = $root
        Data = [ordered]@{
            registered = $registered; legacy = $legacy; version = $ver
            filesAndVersionValid = $valid; checkIncomplete = $unknown
            clear = !$unknown -and ($registered + $legacy + $markers -eq 0)
        }
    }
}

function Get-TargetEvent([xml]$Record, [string]$Path) {
    # Only match the target field. A parent image or a command line mentioning
    # this EXE is not evidence that the EXE itself was created or blocked.
    $id = [int]$Record.SelectSingleNode("//*[local-name()='System']/*[local-name()='EventID']").InnerText
    $field = switch ($id) {
        4688 { 'NewProcessName' }
        { $_ -in 3076,3077 } { 'FileName' }
        { $_ -in 8003,8004 } { 'FilePath' }
        { $_ -in 1116,1117,1121,1122 } { 'Path' }
        default { return }
    }
    $target = $Record.SelectSingleNode("//*[local-name()='EventData']/*[@Name='$field'] | //*[local-name()='UserData']//*[local-name()='$field']")
    if (!$target) { return }
    $value = $target.InnerText -replace '^file:_','' -replace '^\\\?\?\\',''
    $value = $value -replace '^%OSDRIVE%', $env:SystemDrive
    $matchType = 'exact'
    if ($value -ine $Path) {
        # CI may log an NT device path. Never assert that volume N was C:.
        if ($value -notmatch '^\\Device\\HarddiskVolume\d+(\\.+)$' -or
            $Matches[1] -ine $Path.Substring(2)) { return }
        $matchType = 'volume_unconfirmed'
    }
    $kind = switch ($id) {
        4688 { 'created' }
        { $_ -in 3077,8004,1121 } { 'blocked' }
        { $_ -in 3076,8003,1122 } { 'audit' }
        1116 { 'detection' }
        1117 { 'action' }
    }
    [ordered]@{id=$id; kind=$kind; pathMatch=$matchType}
}

function Get-PolicyEvidence([string]$Path, [datetime]$Since, [datetime]$Until = [datetime]::UtcNow,
    [switch]$IncludeProcess) {
    $logs = [ordered]@{
        'Microsoft-Windows-Windows Defender/Operational' = @(1116,1117,1121,1122)
        'Microsoft-Windows-CodeIntegrity/Operational' = @(3076,3077)
        'Microsoft-Windows-AppLocker/EXE and DLL' = @(8003,8004)
    }
    if ($IncludeProcess) { $logs['Security'] = @(4688) }
    foreach ($log in $logs.Keys) {
        $stage = 'checked'
        $found = @()
        $filter = @{LogName=$log; Id=$logs[$log]; StartTime=$Since; EndTime=$Until}
        try {
            $events = @(Get-WinEvent -FilterHashtable $filter -MaxEvents 500 -ErrorAction Stop)
            if ($events.Count -eq 500) { $stage = 'latest500' }
            foreach ($event in $events) {
                $hit = Get-TargetEvent ([xml]$event.ToXml()) $Path
                if ($hit) {
                    $hit.utc = $event.TimeCreated.ToUniversalTime().ToString('o')
                    $found += $hit
                }
            }
        } catch {
            $stage = if ($_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*') { 'no_records' } else { 'unavailable' }
        }
        [ordered]@{ log=$log; status=$stage; events=$found }
    }
}

function Get-B6History {
    # Source: the four failed launches in the 2026-12-21 report. Use the
    # original Downloads folder even if the EXE has since been deleted.
    $path = Join-Path $env:USERPROFILE 'Downloads\UGSci-Tauri-2.3.1b6-Windows-setup.exe'
    foreach ($attempt in @(
        @{name='A'; time='22:46:53'; seconds=100},
        @{name='B'; time='22:50:58'; seconds=40},
        @{name='C'; time='23:12:50'; seconds=246},
        @{name='D'; time='23:17:20'; seconds=165}
    )) {
        $t = [datetimeoffset]::Parse("2026-12-21T$($attempt.time)+08:00").UtcDateTime
        $from = $t.AddSeconds(-5)
        $to = $t.AddSeconds($attempt.seconds + 5)
        $logs = @(Get-PolicyEvidence $path $from $to -IncludeProcess)
        $kinds = @($logs | ForEach-Object { $_.events } |
            Where-Object { $_.pathMatch -eq 'exact' } | ForEach-Object { $_.kind } | Sort-Object -Unique)
        [ordered]@{attempt=$attempt.name; startUtc=$from.ToString('s')+'Z'; endUtc=$to.ToString('s')+'Z'
            exactEvents=$kinds; logs=$logs}
    }
}

function Write-SetupReport($Report) {
    $reportPath = Join-Path $OutputDirectory ('UGSci-验收-' + (Get-Date -Format yyyyMMdd-HHmmss) + '-' + [guid]::NewGuid().ToString('N').Substring(0,8) + '.json')
    $Report | ConvertTo-Json -Depth 10 | Out-File -LiteralPath $reportPath -Encoding UTF8 -NoClobber
    Write-Host $Report.summary
    Write-Host "报告  $reportPath"
}

function Watch-Setup([IO.FileInfo]$File, [int]$Limit) {
    $old = @(Get-Process -Name $File.BaseName -ErrorAction SilentlyContinue | ForEach-Object Id)
    $start = [datetime]::UtcNow
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $seen = [ordered]@{sinceUtc=$start.ToString('o'); processMs=$null; windowMs=$null
        pathConfirmed=$false; bootstrap=$false; pid=$null; status='no_process_observed'}
    if ($old.Count) {
        $seen.status = 'already_running'
        return $seen
    }
    Write-Host '[WATCH] 监测已开始。现在请在资源管理器中双击一次已核实的原包。不要重复点击或更改安全设置。'
    do {
        foreach ($p in (Get-Process -Name $File.BaseName -ErrorAction SilentlyContinue)) {
            if ($p.Id -in $old -or ($seen.pid -and $p.Id -ne $seen.pid)) { continue }
            try {
                $path = $p.Path
                if ($path -and $path -ine $File.FullName) { continue }
                if ($path) { $seen.pathConfirmed = $true }
                $created = $p.StartTime.ToUniversalTime()
                if ($created -lt $start) { continue }
            } catch { $created = $null }
            if (!$seen.pid) {
                $seen.pid = $p.Id
                $seen.processMs = if ($created) { [math]::Round(($created-$start).TotalMilliseconds) } else { $timer.ElapsedMilliseconds }
                $seen.status = 'process_observed'
            }
            try {
                if ($p.MainWindowHandle -ne [IntPtr]::Zero) {
                    $seen.windowMs = $timer.ElapsedMilliseconds
                    $seen.status = 'window_observed'
                    break
                }
            } catch { }
        }
        if ($null -ne $seen.windowMs) { break }
        if ($seen.pid -and !(Get-Process -Id $seen.pid -ErrorAction SilentlyContinue)) {
            $seen.status = 'exited_before_window'
            break
        }
        Write-Progress -Activity '监测安装进程与窗口' -Status ("已等待 {0:N0} 秒，最多 {1} 秒" -f $timer.Elapsed.TotalSeconds,$Limit)
        Start-Sleep -Milliseconds 250
    } while ($timer.Elapsed.TotalSeconds -lt $Limit)
    Write-Progress -Activity '监测安装进程与窗口' -Completed
    if ($seen.pid) {
        $filter = "ugsci-desktop-bootstrap-*-$($seen.pid).log"
        $seen.bootstrap = @(Get-ChildItem -LiteralPath $env:TEMP -Filter $filter -File -ErrorAction SilentlyContinue |
            Where-Object { $_.CreationTimeUtc -ge $start }).Count -gt 0
    }
    $logs = @(Get-PolicyEvidence $File.FullName $start -IncludeProcess)
    $seen.policy = @($logs | Where-Object { $_.log -ne 'Security' })
    $seen.processAudit = $logs | Where-Object { $_.log -eq 'Security' }
    if (!$seen.pid -and ($seen.processAudit.events | Where-Object { $_.pathMatch -eq 'exact' })) {
        $seen.status = 'created_without_window'
    }
    return $seen
}

function Get-InstallEvidence([int]$SetupId, [datetime]$Since) {
    $data = [ordered]@{exitCode=$null; phasesSeconds=[ordered]@{}; runtimeMs=$null}
    $files = Get-ChildItem -LiteralPath $env:TEMP -File -Filter "ugsci-desktop-setup-*-$SetupId.log" -ErrorAction SilentlyContinue |
        Where-Object { $_.CreationTimeUtc -ge $Since }
    foreach ($item in $files) {
        foreach ($line in (Get-Content -LiteralPath $item.FullName -Tail 500 -ErrorAction SilentlyContinue)) {
            if ($line -match '\[UGSCI-INSTALL\] (Verifying package|Copying application files|Checking WebView2 runtime|Registering application|Committing installation) finished in ([0-9.,]+)s') {
                $data.phasesSeconds[$Matches[1]] = $Matches[2]
            } elseif ($line -match '\[setup\] Process exited with code (-?\d+)\.') {
                $data.exitCode = [int]$Matches[1]
            }
        }
    }
    foreach ($dir in @("$env:LOCALAPPDATA\io.agentscope.qwenpaw.desktop\logs\startup","$env:TEMP\qwenpaw-desktop\startup")) {
        foreach ($item in (Get-ChildItem -LiteralPath $dir -Filter 'startup-*.log' -File -ErrorAction SilentlyContinue)) {
            if ($item.CreationTimeUtc -lt $Since) { continue }
            foreach ($line in (Get-Content -LiteralPath $item.FullName -Tail 500 -ErrorAction SilentlyContinue)) {
                if ($line -match 'shared runtime .*?connected after (\d+)ms') { $data.runtimeMs = [long]$Matches[1] }
            }
        }
    }
    return $data
}

function Invoke-ManualAcceptance($Report, [string]$Version) {
    if (!$Report.before.clear) {
        Write-Host '已检测到原有安装、运行中的程序，或安装状态无法确认。仅观察打开过程，请取消向导，不要覆盖或卸载。'
        return 'protected_existing_install'
    }
    if (!$Report.watch.pathConfirmed -or !$Version) { return 'identity_unconfirmed' }
    if ((Read-Host '仅在确认没有原有数据的测试系统中，输入 TEST 进入手动新装验收。其他情况请取消向导并回车') -cne 'TEST') {
        return 'window_only'
    }
    $ready = Read-Host '请手动完成安装，启动 UGSci 并确认可以打开对话。成功输入 OK，其他情况直接回车'
    $installed = Get-InstallSnapshot
    $Report.installed = $installed.Data
    $Report.evidence = Get-InstallEvidence $Report.watch.pid ([datetime]::Parse($Report.watch.sinceUtc).ToUniversalTime())
    if (!$installed.Data.filesAndVersionValid -or $installed.Data.version -ne $Version -or
        $installed.Data.checkIncomplete -or $installed.Data.legacy -or $Report.evidence.exitCode -ne 0) {
        return 'installation_not_confirmed'
    }
    if ($ready -cne 'OK') { return 'startup_not_confirmed' }
    $Report.userConfirmedStartup = $true
    if ((Read-Host '如需验证卸载，请仅在此测试系统退出 UGSci，从 Windows 已安装的应用卸载本次新装的 UGSci。完成后输入 DONE，回车保留安装') -cne 'DONE') {
        return 'installed_and_kept'
    }
    $after = Get-InstallSnapshot
    $Report.after = $after.Data
    $remaining = @('UGSci.exe','Setup.exe','Uninstall.exe','binaries\state\active.json') |
        Where-Object { Test-Path -LiteralPath (Join-Path $installed.Root $_) -PathType Leaf }
    if (!$after.Data.clear -or $remaining) { return 'uninstall_not_confirmed' }
    return 'manual_cycle_confirmed'
}

if ($MyInvocation.InvocationName -eq '.') { return }
if (!(Test-Path -LiteralPath $OutputDirectory -PathType Container)) { throw '报告目录不存在。' }
if ($Mode -eq 'History') {
    Write-Host '正在核对 2026-12-21 四次启动记录。请在原测试机上使用当时的 Windows 账户。'
    $history = @(Get-B6History)
    foreach ($row in $history) {
        $text = if ($row.exactEvents.Count) { $row.exactEvents -join ', ' } else { '未找到完整路径匹配记录' }
        Write-Host "$($row.attempt)  $text"
    }
    $results = @($history | ForEach-Object { $_.exactEvents })
    $summary = if ('blocked' -in $results) { '命中拦截事件。请停止重试，交由管理员核对对应时段和策略。' }
        elseif ('created' -in $results) { '系统记录了安装器进程创建，请核对对应时段的退出和应用程序错误记录。' }
        elseif ($results.Count) { '找到相关记录，尚不能确认系统拦截。audit 仅为审计。' }
        else { '证据不足。日志可能未开启、已清理或不可读，不能据此排除拦截。' }
    Write-SetupReport ([ordered]@{schema=2; checkedUtc=[datetime]::UtcNow.ToString('o')
        version='2.3.1b6'; result='history'; assumedOffset='+08:00'; attempts=$history; summary=$summary})
    return
}
if (!$Installer) {
    Add-Type -AssemblyName System.Windows.Forms
    $dialog = New-Object Windows.Forms.OpenFileDialog
    $dialog.Filter = 'UGSci Windows 标准包或 b6 离线包|*.exe;*.zip'
    $dialog.Title = '选择浏览器下载的原始安装包'
    if ($dialog.ShowDialog() -ne 'OK') { return }
    $Installer = $dialog.FileName
    $dialog.Dispose()
}
$file = Get-Item -LiteralPath $Installer
if ($file -isnot [IO.FileInfo] -or $file.Extension -notin '.exe','.zip' -or $file.FullName -notmatch '^[a-zA-Z]:\\') {
    throw '请选择本地磁盘中的 EXE 或 ZIP 文件。'
}
if ($file.Extension -ieq '.zip') {
    if ($Mode -eq 'Watch') { throw 'ZIP 仅支持静态校验。' }
    if ($ExpectedSha256 -and $ExpectedSha256 -ne $offlineReference) { throw '仅支持官网 b6 离线包。' }
    Write-Host '正在校验 2.3.1b6 离线包，工具不会解压或启动任何文件。'
    $zone = Get-DownloadZone $file.FullName
    $hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
    $ok = $hash -eq $offlineReference
    $result = if ($ok) { 'offline_verified' } else { 'hash_mismatch' }
    $summary = if ($ok) {
        '与官网 b6 离线包完全一致。摘要无法证明发布者身份。如系统阻止请停止操作。若已经安装无需重装；首次安装请确认没有其他安装进程，将 ZIP 全部解压到较短的本地目录后打开最外层 Setup.exe。'
    } else { '与官网 b6 离线包摘要不符。请勿运行。请确认版本与来源，重新下载 b6 离线包后再校验。' }
    Write-SetupReport ([ordered]@{schema=2; checkedUtc=[datetime]::UtcNow.ToString('o')
        reference='b6_official_zip'; sha256=$hash; bytes=$file.Length; hashMatches=$ok
        zoneId=$zone; zoneAfter=(Get-DownloadZone $file.FullName); result=$result; summary=$summary})
    if (!$ok) { exit 2 }
    return
}
$version = $null
if ($file.BaseName -match '^UGSci-Tauri-([0-9][0-9A-Za-z.+-]{0,49})-Windows-setup(?: \(\d+\))?$') {
    $version = $Matches[1]
}
Write-Host '正在核对原包。工具不会启动安装器、修改下载标记或操作卸载项。'
$hash = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
$sig = Get-AuthenticodeSignature -LiteralPath $file.FullName
$zone = Get-DownloadZone $file.FullName
$source = 'not_provided'
if ($version -eq '2.3.1b6' -or $hash -eq $reference) {
    if ($ExpectedSha256 -and $ExpectedSha256 -ne $reference) { throw '指定的摘要与 b6 原始报告不符，请核对版本。' }
    $ExpectedSha256 = $reference
    $source = 'b6_test_report'
}
elseif ($ExpectedSha256) { $source = 'provided' }
if (!$ExpectedSha256 -and $Mode -eq 'Guided') {
    $inputHash = (Read-Host '请输入从独立可信发布渠道核对的 SHA-256。直接回车只做体检').Trim()
    if ($inputHash) { $ExpectedSha256 = $inputHash; $source = 'provided' }
}
$match = if ($ExpectedSha256) { $hash -eq $ExpectedSha256 } else { $null }
$before = Get-InstallSnapshot
$report = [ordered]@{
    schema=1; checkedUtc=[datetime]::UtcNow.ToString('o'); windows=[Environment]::OSVersion.Version.ToString()
    version=$version; bytes=$file.Length; sha256=$hash; reference=$source; hashMatches=$match
    zoneId=$zone; signature=$sig.Status.ToString(); timestampPresent=($null -ne $sig.TimeStamperCertificate)
    signerThumbprint=$sig.SignerCertificate.Thumbprint; before=$before.Data; result='check_only'
}
Write-Host "SHA-256  $hash"
Write-Host "Windows 签名  $($report.signature)    下载区域  $zone"
if ($match) { Write-Host '文件摘要与参考值一致。' }
if ($report.signature -eq 'NotSigned') { Write-Warning '未签名。摘要相符仅说明文件内容一致，无法证明发布者身份。' }
if ($zone -ne '3') { Write-Warning '未确认 Internet 下载标记 ZoneId=3，不能替代原下载场景验收。' }
if ($match -eq $false) { $report.result = 'hash_mismatch' }
elseif ($null -eq $match) { $report.result = 'no_reference' }
elseif ($report.signature -notin @('Valid','NotSigned')) { $report.result = 'signature_error' }
elseif ($Mode -ne 'Check' -and !$version) { $report.result = 'unsupported_name' }
elseif ($Mode -ne 'Check') {
    if (!$before.Data.clear) { Write-Host '检测到已有安装或环境不明确。看到向导后请取消，不要继续安装。' }
    if ($Mode -eq 'Watch' -or (Read-Host '核实来源后输入 WATCH 开始监测，直接回车完成体检。若系统阻止请停止操作') -ceq 'WATCH') {
        $report.watch = Watch-Setup $file $Seconds
        $report.result = $report.watch.status
        if ($report.result -eq 'window_observed' -and $Mode -eq 'Guided') {
            $report.result = Invoke-ManualAcceptance $report $version
        }
    }
}
$labels = @{
    check_only='已完成静态体检，未测试启动。'
    unsupported_name='只支持监测正式命名的 UGSci Windows 安装包。已完成静态体检。'
    already_running='已有同名安装进程。请不要重复启动，确认原进程状态后再测。'
    no_reference='缺少独立摘要，仅记录体检结果。请先核实文件来源。'
    hash_mismatch='摘要与参考值不符，请勿运行。请从正式发布渠道重新下载并复核。'
    signature_error='Windows 签名校验异常，请勿运行，先核对证书链和文件来源。'
    no_process_observed='监测期间未观察到新进程。先查系统保护历史、应用控制日志及授权提示，不能仅凭下载标记确定原因。'
    created_without_window='系统记录了安装器进程创建，但轮询未捕获窗口。请查对应时段的应用程序错误和退出记录。'
    process_observed='观察到进程，未观察到窗口。请核对启动日志、授权提示和任务栏。'
    exited_before_window='观察到进程退出，未捕获窗口。请核对本次安装日志。'
    window_observed='已观察到新窗口。仍需确认窗口内容，尚未验证安装和卸载。'
    window_only='已观察到新窗口，未做安装与卸载验收。'
    protected_existing_install='已观察到窗口。原有环境受保护，未继续新装或卸载验收。'
    identity_unconfirmed='只观察到同名进程，无法核实可执行文件路径。未继续安装验收。'
    installation_not_confirmed='安装证据不完整或版本不符。保留当前环境，请核对安装日志。'
    startup_not_confirmed='应用启动未确认，未进行卸载验收。'
    installed_and_kept='安装及人工启动确认完成，已保留安装，未验证卸载。'
    uninstall_not_confirmed='卸载后仍存在安装记录、程序文件或运行进程，或状态无法读取。'
    manual_cycle_confirmed='已复查安装记录、版本、启动人工确认和卸载后的程序文件及注册状态。'
}
$report.summary = $labels[$report.result]
$report.zoneAfter = Get-DownloadZone $file.FullName
$report.downloadScenario = ($zone -eq '3' -and $report.zoneAfter -eq '3')
if ($report.watch -and !$report.watch.pathConfirmed -and $report.watch.pid) {
    $report.summary += ' 只能确认同名进程，未能确认安装包路径。'
}
if ($zone -ne $report.zoneAfter) { $report.summary += ' 下载标记发生变化，本次不能作为原始下载验收。' }
if ($report.watch.policy.events | Where-Object { $_.kind -eq 'blocked' -and $_.pathMatch -eq 'exact' }) {
    $report.summary += ' 命中拦截事件。请停止操作并联系管理员核对策略。'
} elseif ($report.result -eq 'no_process_observed' -and $hash -eq $reference) {
    $report.summary += ' 如系统未提示阻止、当前没有安装任务且尚未安装，可使用 Start-Check.cmd 选择官网同版本离线 ZIP 校验。'
}
Write-SetupReport $report
if ($report.result -in @('hash_mismatch','signature_error','no_process_observed','process_observed','already_running',
    'created_without_window','exited_before_window','installation_not_confirmed','startup_not_confirmed','uninstall_not_confirmed')) { exit 2 }
if ($Mode -eq 'Watch' -and $report.result -ne 'window_observed') { exit 3 }
