# scripts/serve-sidestore.ps1
# Watches the latest GitHub Actions build on main, downloads the IPA,
# generates a SideStore-compatible source.json (0.5.4 + iconURL),
# and serves it over the local Wi-Fi LAN on port 8787.

$ErrorActionPreference = "Stop"

$Repo = "bleuzcluuz/hybrid-grind-ios"
$Branch = "main"
$Port = 8787
$Version = "0.5.4"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoDir = Split-Path -Parent $ScriptDir
$FeedDir = Join-Path $env:TEMP "sidestore-feed"

# 1. Detect active DHCP LAN IPv4 address (skips virtual/loopback adapters)
$LanIP = (Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object {
        $_.PrefixOrigin -eq "Dhcp" -and
        $_.IPAddress -notlike "169.254.*" -and
        $_.InterfaceAlias -notmatch "Loopback|vEthernet|WSL|Tailscale|WireGuard"
    } |
    Select-Object -First 1).IPAddress

if (-not $LanIP) {
    $LanIP = (Get-NetIPAddress -AddressFamily IPv4 |
        Where-Object { $_.IPAddress -match "^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)" } |
        Select-Object -First 1).IPAddress
}

if (-not $LanIP) {
    throw "Could not detect a valid LAN IPv4 address. Check your Wi-Fi connection."
}

# 2. Fetch latest GitHub Actions run ID on main and watch until completion
Write-Host "==> Checking latest GitHub Actions run on $Repo ($Branch)..." -ForegroundColor Cyan
$RunInfo = gh run list --repo $Repo --branch $Branch --limit 1 --json databaseId,status,conclusion | ConvertFrom-Json
if (-not $RunInfo -or $RunInfo.Count -eq 0) {
    throw "No GitHub Actions runs found for $Repo on branch $Branch."
}

$RunID = $RunInfo[0].databaseId
$RunStatus = $RunInfo[0].status
$RunConclusion = $RunInfo[0].conclusion

if ($RunStatus -ne "completed") {
    Write-Host "==> Watching GitHub Actions run #$RunID until it finishes..." -ForegroundColor Yellow
    gh run watch $RunID --repo $Repo --exit-status
} elseif ($RunConclusion -ne "success") {
    throw "Latest run #$RunID completed with status '$RunConclusion'. Fix the build before serving."
} else {
    Write-Host "==> Run #$RunID already succeeded." -ForegroundColor Green
}

# 3. Prepare feed directory and download the unsigned IPA artifact
if (Test-Path $FeedDir) {
    Remove-Item -Recurse -Force $FeedDir
}
New-Item -ItemType Directory -Force -Path $FeedDir | Out-Null

Write-Host "==> Downloading HybridGrind-unsigned.ipa from run #$RunID..." -ForegroundColor Cyan
gh run download $RunID --repo $Repo --name "HybridGrind-unsigned.ipa" --dir $FeedDir

$DownloadedIpa = Get-ChildItem -Path $FeedDir -Filter "*.ipa" -Recurse | Select-Object -First 1
if (-not $DownloadedIpa) {
    throw "Could not locate downloaded .ipa inside $FeedDir"
}

$TargetIpa = Join-Path $FeedDir "HybridGrind-unsigned.ipa"
if ($DownloadedIpa.FullName -ne $TargetIpa) {
    Move-Item -Force $DownloadedIpa.FullName $TargetIpa
}

$IpaSize = (Get-Item $TargetIpa).Length
$IsoDate = (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd")

# 4. Copy app icon so SideStore's required iconURL resolves cleanly
$IconTarget = Join-Path $FeedDir "icon.png"
$IconCandidates = @(
    (Join-Path $RepoDir "src-tauri\app-icon.png"),
    (Join-Path $RepoDir "src-tauri\icons\128x128@2x.png"),
    (Join-Path $RepoDir "src-tauri\icons\128x128.png"),
    (Join-Path $RepoDir "src-tauri\icons\icon.png")
)
$IconSource = $IconCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($IconSource) {
    Copy-Item -Force $IconSource $IconTarget
} else {
    [IO.File]::WriteAllBytes($IconTarget, [Convert]::FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="))
}

# 5. Generate SideStore-compatible source.json (matching CFBundleVersion 0.5.4)
$SourceJsonPath = Join-Path $FeedDir "source.json"
$Manifest = @{
    name       = "GR!ND (Local)"
    identifier = "com.personal.hybridgrind.source"
    sourceURL  = "http://${LanIP}:${Port}/source.json"
    apps       = @(
        @{
            name                 = "GR!ND"
            bundleIdentifier     = "com.personal.hybridgrind"
            developerName        = "HybridGrind"
            subtitle             = "Grindr Client with privacy features"
            localizedDescription = "GR!ND client for iOS with OpenGrind network core."
            iconURL              = "http://${LanIP}:${Port}/icon.png"
            tintColor            = "#f5a623"
            version              = $Version
            buildVersion         = $Version
            versionDate          = $IsoDate
            versionDescription   = "Automated build $Version (Run #$RunID)"
            downloadURL          = "http://${LanIP}:${Port}/HybridGrind-unsigned.ipa"
            size                 = $IpaSize
            minOSVersion         = "14.0"
            versions             = @(
                @{
                    version              = $Version
                    buildVersion         = $Version
                    date                 = $IsoDate
                    localizedDescription = "Automated build $Version (Run #$RunID)"
                    downloadURL          = "http://${LanIP}:${Port}/HybridGrind-unsigned.ipa"
                    size                 = $IpaSize
                    minOSVersion         = "14.0"
                }
            )
        }
    )
    news       = @()
}

$Manifest | ConvertTo-Json -Depth 6 | Set-Content -Encoding UTF8 $SourceJsonPath

# 6. Ensure Windows Firewall allows inbound TCP on port 8787 across all profiles
$RuleName = "SideStore Local Feed $Port"
if (-not (Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue)) {
    try {
        New-NetFirewallRule -DisplayName $RuleName -Direction Inbound -LocalPort $Port -Protocol TCP -Action Allow -Profile Any | Out-Null
        Write-Host "==> Added Windows Firewall rule '$RuleName'." -ForegroundColor Green
    } catch {
        Write-Host "==> Note: Run PowerShell as Administrator once if Windows Firewall blocks port $Port." -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Green
Write-Host " Serving Hybrid Grind ($Version / Run #$RunID)" -ForegroundColor Green
Write-Host " SideStore Source URL: http://${LanIP}:${Port}/source.json" -ForegroundColor Cyan
Write-Host " Press Ctrl + C after SideStore finishes installing." -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Green
Write-Host ""

python -m http.server $Port --bind 0.0.0.0 --directory $FeedDir