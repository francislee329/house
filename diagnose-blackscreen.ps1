#Requires -Version 5.1
<#
.SYNOPSIS
    Diagnose black screen issues while gaming (Apex Legends) on Windows 11
.DESCRIPTION
    Collects GPU, driver, event log, temperature, and crash data,
    then performs automated root cause analysis.
.USAGE
    .\diagnose-blackscreen.ps1
    .\diagnose-blackscreen.ps1 -MinutesBack 120
    .\diagnose-blackscreen.ps1 -OutputDir C:\Users\Public\diag
#>

param(
    [int]$MinutesBack = 120,
    [string]$OutputDir = "$env:USERPROFILE\Desktop\Diag_$(Get-Date -Format 'yyyyMMdd_HHmmss')"
)

# -- Setup --
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
$report = [System.Collections.Generic.List[string]]::new()
$issues = [System.Collections.Generic.List[string]]::new()

function Add-Report($text) { $report.Add($text) }
function Add-Issue($severity, $text) { $issues.Add("[$severity] $text") }

$startTime = (Get-Date).AddMinutes(-$MinutesBack)
Add-Report "=== Black Screen Diagnostic Report ==="
Add-Report "Generated: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
Add-Report "Scan window: last $MinutesBack minutes (since $startTime)"
Add-Report ""

# -- 1. System Info --
Add-Report "--- SYSTEM INFO ---"
$os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
Add-Report "OS: $($os.Caption) $($os.Version) Build $($os.BuildNumber)"
Add-Report "CPU: $($cpu.Name)"
Add-Report "Uptime: $((Get-Date) - $os.LastBootUpTime)"
Add-Report ""

# -- 2. GPU and Driver Info --
Add-Report "--- GPU and DRIVER INFO ---"
$gpus = Get-CimInstance Win32_VideoController
foreach ($gpu in $gpus) {
    Add-Report "GPU: $($gpu.Name)"
    Add-Report "  Driver Version: $($gpu.DriverVersion)"
    Add-Report "  Driver Date:    $($gpu.DriverDate)"
    Add-Report "  Status:         $($gpu.Status)"
    Add-Report "  AdapterRAM:     $([math]::Round($gpu.AdapterRAM / 1GB, 1)) GB"
    Add-Report "  VideoMode:      $($gpu.CurrentHorizontalResolution)x$($gpu.CurrentVerticalResolution) @ $($gpu.CurrentRefreshRate)Hz"

    if ($gpu.Name -match 'AMD|Radeon|ATI') {
        Add-Report "  >> AMD GPU detected -- checking for known issues..."
        $driverVersion = $gpu.DriverVersion
        Add-Report "  >> RX 5700 series: known for TDR issues, hotspot throttling"
    }
}
Add-Report ""

# -- 3. Event Logs --
Add-Report "--- EVENT LOGS (last $MinutesBack min) ---"

# 3a. System log - Critical, Error and Warning
$systemEvents = Get-WinEvent -FilterHashtable @{
    LogName      = 'System'
    Level        = 1,2,3
    StartTime    = $startTime
} -ErrorAction SilentlyContinue

Add-Report "System events (Critical/Error/Warning): $($systemEvents.Count)"
if ($systemEvents) {
    $systemEvents | Select-Object -First 50 | ForEach-Object {
        $line = "  [$($_.TimeCreated.ToString('HH:mm:ss'))] Level=$($_.Level) ID=$($_.Id) Provider=$($_.ProviderName)"
        Add-Report $line
        $msg = ($_.Message -split "`n")[0]
        if ($msg.Length -gt 200) { $msg = $msg.Substring(0, 200) + "..." }
        Add-Report "    $msg"

        if ($_.Message -match 'display|video|atikmdag|amdkmdag|TDR|dxgkrnl|nvlddmkm|GPU') {
            Add-Issue "HIGH" "GPU/display related event: $($_.ProviderName) ID=$($_.Id)"
        }
    }
}
Add-Report ""

# 3b. Application log - Crash events
$appEvents = Get-WinEvent -FilterHashtable @{
    LogName      = 'Application'
    Level        = 1,2
    StartTime    = $startTime
} -ErrorAction SilentlyContinue

Add-Report "Application events (Critical/Error): $($appEvents.Count)"
if ($appEvents) {
    $appEvents | Select-Object -First 30 | ForEach-Object {
        $line = "  [$($_.TimeCreated.ToString('HH:mm:ss'))] $($_.ProviderName) ID=$($_.Id)"
        Add-Report $line
        $msg = ($_.Message -split "`n")[0]
        if ($msg.Length -gt 200) { $msg = $msg.Substring(0, 200) + "..." }
        Add-Report "    $msg"

        if ($_.Message -match 'Apex|Respawn|EasyAntiCheat|r5apex') {
            Add-Issue "HIGH" "Apex Legends crash event detected: $($_.ProviderName)"
        }
        if ($_.Message -match 'faulting|exception|crash') {
            Add-Issue "MEDIUM" "Application crash: $($_.ProviderName)"
        }
    }
}
Add-Report ""

# 3c. Display driver-specific events (TDR = Timeout Detection and Recovery)
Add-Report "--- DISPLAY DRIVER EVENTS ---"
$tdrEvents = Get-WinEvent -AllUsers -FilterHashtable @{
    LogName   = 'System'
    Id        = 4101, 4116, 4115, 13
    StartTime = $startTime
} -ErrorAction SilentlyContinue

if ($tdrEvents) {
    Add-Report "TDR/Display driver reset events found: $($tdrEvents.Count)"
    $tdrEvents | ForEach-Object {
        Add-Report "  [$($_.TimeCreated.ToString('HH:mm:ss'))] ID=$($_.Id)"
        Add-Report "    $($_.Message)"
        Add-Issue "HIGH" "Display driver TDR/reset detected (Event ID $($_.Id))"
    }
} else {
    Add-Report "No TDR events found (driver may have crashed without TDR log)"
}
Add-Report ""

# 3d. DriverFrameworks UserMode
Add-Report "--- DRIVER FRAMEWORK EVENTS ---"
$driverEvents = Get-WinEvent -FilterHashtable @{
    LogName      = 'Microsoft-Windows-DriverFrameworks-UserMode/Operational'
    Level        = 1,2
    StartTime    = $startTime
} -ErrorAction SilentlyContinue

if ($driverEvents) {
    Add-Report "Driver framework events: $($driverEvents.Count)"
    $driverEvents | Select-Object -First 20 | ForEach-Object {
        Add-Report "  [$($_.TimeCreated.ToString('HH:mm:ss'))] $($_.ProviderName) ID=$($_.Id)"
        $msg = ($_.Message -split "`n")[0]
        if ($msg.Length -gt 150) { $msg = $msg.Substring(0, 150) + "..." }
        Add-Report "    $msg"
    }
} else {
    Add-Report "No driver framework events found"
}
Add-Report ""

# -- 4. Reliability Monitor Data --
Add-Report "--- RELIABILITY MONITOR ---"
Add-Report "Run 'perfmon /rel' to view the Reliability Monitor visually."
Add-Report "Look for red X marks in the last $MinutesBack minute window."

$relPath = "$env:ProgramData\Microsoft\RAC\PublishedData\ReliabilityData"
if (Test-Path $relPath) {
    Add-Report "Reliability data directory found at: $relPath"
    Get-ChildItem $relPath -Filter "*.dat" | Select-Object -First 5 | ForEach-Object {
        Add-Report "  $($_.Name) - $($_.LastWriteTime)"
    }
} else {
    Add-Report "Reliability data directory not found at default path"
}
Add-Report ""

# -- 5. Apex Legends Crash Dumps --
Add-Report "--- APEX LEGENDS CRASH DATA ---"
$apexPaths = @(
    "$env:USERPROFILE\Documents\My Games\Apex Legends\crash",
    "$env:LOCALAPPDATA\Temp\Respawn\Apex\crash",
    "$env:LOCALAPPDATA\Temp\Respawn"
)

$foundCrash = $false
foreach ($path in $apexPaths) {
    if (Test-Path $path) {
        Add-Report "Crash dump path found: $path"
        $dumps = Get-ChildItem $path -Recurse -File -ErrorAction SilentlyContinue |
            Where-Object { $_.LastWriteTime -gt $startTime } |
            Sort-Object LastWriteTime -Descending
        if ($dumps) {
            Add-Report "  Recent crash dumps:"
            $dumps | Select-Object -First 10 | ForEach-Object {
                Add-Report "    $($_.Name) ($([math]::Round($_.Length/1MB,1)) MB) - $($_.LastWriteTime)"
            }
            Add-Issue "HIGH" "Apex crash dumps found in $path"
            $foundCrash = $true
        } else {
            Add-Report "  No recent crash dumps in this path"
        }
    }
}

if (-not $foundCrash) {
    Add-Report "No Apex crash dump paths found or no recent dumps"
}
Add-Report ""

# -- 6. GPU Temperature (via LibreHardwareMonitor/OpenHardwareMonitor WMI) --
Add-Report "--- GPU TEMPERATURE ---"
$tempSources = @(
    "OpenHardwareMonitor",
    "LibreHardwareMonitor"
)

$tempFound = $false
foreach ($source in $tempSources) {
    try {
        $ns = "root\$source"
        $temps = Get-CimInstance -Namespace $ns -ClassName Sensor -ErrorAction Stop |
            Where-Object { $_.SensorType -eq 'Temperature' -and $_.Name -match 'GPU|Core' }
        if ($temps) {
            Add-Report "Temperature data from ${source}:"
            $temps | ForEach-Object {
                $val = [math]::Round($_.Value, 1)
                Add-Report "  $($_.Name): ${val} C"
                if ($val -gt 90) {
                    Add-Issue "CRITICAL" "GPU temperature critical: $($_.Name) = ${val} C"
                } elseif ($val -gt 80) {
                    Add-Issue "HIGH" "GPU temperature high: $($_.Name) = ${val} C"
                }
            }
            $tempFound = $true
            break
        }
    } catch { }
}

if (-not $tempFound) {
    Add-Report "No temperature data from OpenHardwareMonitor/LibreHardwareMonitor"
    Add-Report "Note: Install LibreHardwareMonitor for real-time GPU temp monitoring"
    Add-Report "  Download: https://github.com/LibreHardwareMonitor/LibreHardwareMonitor"
}
Add-Report ""

# -- 7. Power Supply and Thermal --
Add-Report "--- POWER and THERMAL ---"
$battery = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue
if ($battery) {
    Add-Report "Battery: $($battery.ChargingChargeRate)%, Status=$($battery.BatteryStatus)"
} else {
    Add-Report "Desktop system (no battery)"
}

# Check for thermal throttling events
$thermalEvents = Get-WinEvent -FilterHashtable @{
    LogName      = 'System'
    Id           = 37, 47
    StartTime    = $startTime
} -ErrorAction SilentlyContinue

if ($thermalEvents) {
    Add-Report "Thermal throttling events: $($thermalEvents.Count)"
    $thermalEvents | ForEach-Object {
        Add-Report "  [$($_.TimeCreated.ToString('HH:mm:ss'))] ID=$($_.Id): $($_.Message)"
        Add-Issue "HIGH" "Thermal throttling detected"
    }
} else {
    Add-Report "No thermal throttling events in window"
}
Add-Report ""

# -- 8. DXGI / DirectX Events --
Add-Report "--- DXGI / DIRECTX EVENTS ---"
$dxgiEvents = Get-WinEvent -FilterHashtable @{
    LogName      = 'System'
    ProviderName = 'dxgkrnl'
    StartTime    = $startTime
} -ErrorAction SilentlyContinue

if ($dxgiEvents) {
    Add-Report "DXGI/DirectX kernel events: $($dxgiEvents.Count)"
    $dxgiEvents | ForEach-Object {
        Add-Report "  [$($_.TimeCreated.ToString('HH:mm:ss'))] ID=$($_.Id)"
        Add-Report "    $($_.Message)"
    }
} else {
    Add-Report "No DXGI kernel events in window"
}
Add-Report ""

# -- 9. AMD Specific Checks --
Add-Report "--- AMD DRIVER CHECKS ---"
$amdLogs = @(
    "C:\Windows\Minidump",
    "C:\Windows\MEMORY.DMP",
    "C:\ProgramData\AMD\CN",
    "C:\Program Files\AMD\CNext\CNext\Logs"
)

foreach ($amdLog in $amdLogs) {
    if (Test-Path $amdLog) {
        Add-Report "AMD log/dump path exists: $amdLog"
        Get-ChildItem $amdLog -File -ErrorAction SilentlyContinue |
            Where-Object { $_.LastWriteTime -gt $startTime } |
            Select-Object -First 5 | ForEach-Object {
                Add-Report "  $($_.Name) - $($_.LastWriteTime)"
            }
    }
}

# Check for AMD driver store
$driverStore = "C:\Windows\System32\DriverStore\FileRepository"
$amdDrivers = Get-ChildItem $driverStore -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match 'u0[0-9]+_amd|c[0-9]+_amd' }

if ($amdDrivers) {
    Add-Report "AMD drivers in DriverStore:"
    $amdDrivers | ForEach-Object {
        Add-Report "  $($_.Name) (modified: $($_.LastWriteTime))"
    }
}
Add-Report ""

# == ANALYSIS ==
Add-Report "============================================"
Add-Report "=== ROOT CAUSE ANALYSIS ==="
Add-Report "============================================"
Add-Report ""

# Determine most likely root cause
$hasTDR = $issues | Where-Object { $_ -match 'TDR|driver reset' }
$hasGPUError = $issues | Where-Object { $_ -match 'GPU|display|video' }
$hasThermal = $issues | Where-Object { $_ -match 'thermal|temperature|throttl' }
$hasApexCrash = $issues | Where-Object { $_ -match 'Apex|crash dump' }

$rootCause = "UNKNOWN"
$recommendations = @()

if ($hasTDR) {
    $rootCause = "GPU DRIVER CRASH (TDR)"
    $recommendations += "1. GPU driver timed out and Windows reset it"
    $recommendations += "   - Update AMD driver to latest Adrenalin version"
    $recommendations += "   - Or try a known-stable older version"
    $recommendations += "2. Increase TDR timeout (registry edit):"
    $recommendations += "   HKLM\SYSTEM\CurrentControlSet\Control\GraphicsDrivers"
    $recommendations += "   TdrDelay = 8 (DWORD)"
    $recommendations += "3. Disable hardware acceleration in other apps"
}
elseif ($hasGPUError -and $hasThermal) {
    $rootCause = "GPU OVERHEATING + DRIVER CRASH"
    $recommendations += "1. GPU temperature exceeded safe limits"
    $recommendations += "   - Clean dust from GPU heatsink/fans"
    $recommendations += "   - Improve case airflow"
    $recommendations += "   - Repaste GPU thermal compound if >3 years old"
    $recommendations += "2. Set custom fan curve (AMD Adrenalin > Tuning)"
    $recommendations += "3. Reduce game graphics settings (cap FPS, lower resolution)"
}
elseif ($hasThermal) {
    $rootCause = "THERMAL THROTTLING"
    $recommendations += "1. GPU/CPU overheating caused performance drop and signal loss"
    $recommendations += "   - Clean dust filters and fans"
    $recommendations += "   - Check case airflow"
    $recommendations += "   - Monitor temps with HWiNFO64 while gaming"
}
elseif ($hasGPUError) {
    $rootCause = "GPU DRIVER ERROR (without TDR)"
    $recommendations += "1. GPU driver crashed without logging a TDR event"
    $recommendations += "   - RX 5700 series is known for this behavior"
    $recommendations += "   - Try DDU (Display Driver Uninstall) + fresh driver install"
    $recommendations += "   - Roll back to AMD driver 23.x or 24.x if on 25.x"
}
elseif ($hasApexCrash) {
    $rootCause = "APEX LEGENDS GAME CRASH"
    $recommendations += "1. The game itself crashed (not a GPU driver issue)"
    $recommendations += "   - Verify game files in Steam/EA App"
    $recommendations += "   - Update EasyAntiCheat"
    $recommendations += "   - Check Apex crash dumps for specific error"
}
else {
    $rootCause = "POSSIBLE HARDWARE ISSUE (no software logs)"
    $recommendations += "1. No software-level errors logged -- likely hardware level:"
    $recommendations += "   - GPU lost power or signal without OS knowledge"
    $recommendations += "   - Check PSU power cables (reseat GPU power connectors)"
    $recommendations += "   - Check display cable (HDMI/DP) -- try a different cable"
    $recommendations += "   - Check if monitor is the issue (test with another monitor)"
    $recommendations += "2. Could also be a monitor-side issue:"
    $recommendations += "   - Monitor lost signal and did not recover"
    $recommendations += "   - Try toggling monitor input manually"
    $recommendations += "3. Power supply under load:"
    $recommendations += "   - RX 5700 draws ~220W -- ensure PSU is adequate (500W+ recommended)"
    $recommendations += "   - Check 12V rail under load"
}

Add-Report "ROOT CAUSE: $rootCause"
Add-Report ""
Add-Report "RECOMMENDATIONS:"
foreach ($rec in $recommendations) {
    Add-Report "  $rec"
}
Add-Report ""

if ($issues.Count -gt 0) {
    Add-Report "--- ALL DETECTED ISSUES ---"
    foreach ($issue in $issues) {
        Add-Report "  $issue"
    }
}

# -- Output --
$reportText = $report -join "`n"
$reportPath = "$OutputDir\diagnostic_report.txt"
$reportText | Out-File $reportPath -Encoding ASCII

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DIAGNOSIS COMPLETE" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Root Cause: $rootCause" -ForegroundColor Yellow
Write-Host ""
Write-Host "Report saved to: $reportPath" -ForegroundColor Cyan
Write-Host ""

# Print summary to console
if ($issues.Count -gt 0) {
    Write-Host "Issues found:" -ForegroundColor Red
    foreach ($issue in $issues) {
        Write-Host "  $issue" -ForegroundColor Yellow
    }
} else {
    Write-Host "No specific issues detected in logs." -ForegroundColor Green
    Write-Host "This suggests a hardware-level problem." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Quick actions:" -ForegroundColor Cyan
Write-Host "  1. Open report: notepad $reportPath"
Write-Host "  2. View Reliability Monitor: perfmon /rel"
Write-Host "  3. Monitor GPU temps: install LibreHardwareMonitor"
