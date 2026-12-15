# Starts the IPL Auction Portal on this computer for a local-network game: backend API (port 8000)
# and frontend (port 5173), each in its own PowerShell window. Phones and laptops on the same Wi-Fi
# join at http://<this PC's IP>:5173; the frontend forwards their API calls to the backend, which
# itself only listens on this PC. Close a window (or press Ctrl+C in it) to stop that server.
#
#   .\start-local.ps1            start both servers
#   .\start-local.ps1 -Migrate   apply database migrations first (after pulling new code)
#   .\start-local.ps1 -Seed      reload the IPL 2027 player pool (wipes players, bids and purses)

param(
    [switch]$Migrate,
    [switch]$Seed
)

$ErrorActionPreference = 'Stop'
$root    = $PSScriptRoot
$backend = Join-Path $root 'backend'
$python  = Join-Path $backend '.venv\Scripts\python.exe'

if (-not (Test-Path $python)) {
    Write-Host "Backend virtualenv not found. Create it once with:" -ForegroundColor Yellow
    Write-Host "  cd backend; python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt"
    exit 1
}
if (-not (Test-Path (Join-Path $backend '.env'))) {
    Write-Host "backend\.env is missing. Copy backend\.env.example to backend\.env and set DATABASE_URL." -ForegroundColor Yellow
    exit 1
}

# Validate the database host before launching two windows that would otherwise
# leave Vite running while the API repeatedly fails during startup.
$databaseUrl = Get-Content (Join-Path $backend '.env') |
    Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } |
    Select-Object -First 1
if (-not $databaseUrl -or $databaseUrl -match 'USER:PASSWORD@HOST|YOUR_|<.*>') {
    Write-Host "backend\.env has no usable DATABASE_URL. Set it to your PostgreSQL connection string." -ForegroundColor Red
    exit 1
}
$databaseValue = ($databaseUrl -split '=', 2)[1].Trim().Trim('"').Trim("'")
try {
    $uriValue = $databaseValue -replace '^postgresql\+asyncpg://', 'postgresql://'
    $databaseUri = [Uri]$uriValue
    $databaseHost = $databaseUri.Host
    $databasePort = if ($databaseUri.IsDefaultPort) { 5432 } else { $databaseUri.Port }
    if (-not $databaseHost) { throw 'Database host is empty.' }
    $databaseCheck = Test-NetConnection -ComputerName $databaseHost -Port $databasePort -WarningAction SilentlyContinue
    if (-not $databaseCheck.TcpTestSucceeded) {
        Write-Host "PostgreSQL is not reachable at ${databaseHost}:${databasePort}. Check your DATABASE_URL, network connection, and database provider status." -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "Could not validate DATABASE_URL in backend\.env. Use a PostgreSQL URL such as postgresql://user:password@host/database?sslmode=require." -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor DarkYellow
    exit 1
}
if (-not (Test-Path (Join-Path $root 'node_modules'))) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Cyan
    Push-Location $root; npm install; Pop-Location
}

if ($Migrate -or $Seed) {
    Push-Location $backend
    try {
        Write-Host "Applying database migrations..." -ForegroundColor Cyan
        & $python -m alembic upgrade head
        if ($LASTEXITCODE -ne 0) { throw "alembic upgrade failed" }
        if ($Seed) {
            Write-Host "Seeding teams (if missing) and the IPL 2027 player pool..." -ForegroundColor Cyan
            & $python seed_teams.py
            & $python seed_players.py
            if ($LASTEXITCODE -ne 0) { throw "seeding failed" }
        }
    } finally { Pop-Location }
}

Write-Host "Starting backend on http://localhost:8000 ..." -ForegroundColor Green
Start-Process powershell -WorkingDirectory $backend -ArgumentList '-NoExit', '-Command',
    "`$host.UI.RawUI.WindowTitle = 'Auction backend'; & '$python' -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload"

Write-Host "Starting frontend on http://localhost:5173 ..." -ForegroundColor Green
Start-Process powershell -WorkingDirectory $root -ArgumentList '-NoExit', '-Command',
    "`$host.UI.RawUI.WindowTitle = 'Auction frontend'; npm.cmd run dev"

Start-Sleep -Seconds 4
try {
    $apiHealth = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/' -TimeoutSec 3
    Write-Host 'Backend health check passed.' -ForegroundColor Green
} catch {
    Write-Host 'Backend has not started successfully. Check the Auction backend window for the database error.' -ForegroundColor Red
}
try {
    Start-Process 'http://localhost:5173'
} catch {
    Write-Host 'Open http://localhost:5173 in your browser.' -ForegroundColor Yellow
}
# This PC's local-network addresses (skip loopback, link-local and virtual adapters)
$ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' -and $_.InterfaceAlias -notmatch 'vEthernet|VirtualBox|VMware|Loopback' } |
    Select-Object -ExpandProperty IPAddress

Write-Host ""
Write-Host "On this PC:        http://localhost:5173" -ForegroundColor Green
foreach ($ip in $ips) {
    Write-Host "Other devices:     http://${ip}:5173   (same Wi-Fi)" -ForegroundColor Green
}
Write-Host ""
Write-Host "Logins:  admin / admin123   presenter / presenter123"
Write-Host "Teams:   csk / csk2027, mi / mi2027, rcb / rcb2027 ... (team code in lower case + 2027)"
Write-Host ""
Write-Host "If other devices can't connect, allow port 5173 through Windows Firewall once"
Write-Host "(run in an Administrator PowerShell):"
Write-Host '  New-NetFirewallRule -DisplayName "IPL Auction (LAN)" -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow -Profile Private'
