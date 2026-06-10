# ============================================================================
# Scalability NFR tests
# ============================================================================
# Paralel istek yuku, p50/p95 latency, /ready throughput, hata orani.
# Calisan API gerektirir.
#
# NOT: Start-Job tabanli onceki implementation PS 5.1'de zaman zaman hang
# ediyordu; bu surum HttpClient + Task'larla asenkron paralel istek atar.
# ----------------------------------------------------------------------------

. "$PSScriptRoot\_lib.ps1"
Write-Section "SCALABILITY"

Add-Type -AssemblyName System.Net.Http

function Run-Burst {
  param([string]$Path, [int]$Total, [int]$MaxParallel = 10)
  $client = New-Object System.Net.Http.HttpClient
  $client.Timeout = [TimeSpan]::FromSeconds(15)
  $uri = "$script:Base$Path"

  $lat = New-Object System.Collections.Generic.List[int]
  $err = 0
  $sw = [Diagnostics.Stopwatch]::StartNew()

  $tasks = New-Object System.Collections.Generic.List[object]
  for ($i = 0; $i -lt $Total; $i++) {
    $started = [Diagnostics.Stopwatch]::StartNew()
    $t = $client.GetAsync($uri)
    $tasks.Add(@{ Task = $t; Started = $started })

    if ($tasks.Count -ge $MaxParallel) {
      $first = $tasks[0]
      try {
        $resp = $first.Task.Result
        $first.Started.Stop()
        if ($resp.IsSuccessStatusCode) { $lat.Add([int]$first.Started.ElapsedMilliseconds) } else { $err++ }
      } catch { $err++ }
      $tasks.RemoveAt(0)
    }
  }
  foreach ($t in $tasks) {
    try {
      $resp = $t.Task.Result
      $t.Started.Stop()
      if ($resp.IsSuccessStatusCode) { $lat.Add([int]$t.Started.ElapsedMilliseconds) } else { $err++ }
    } catch { $err++ }
  }
  $sw.Stop()
  $client.Dispose()

  if ($lat.Count -eq 0) {
    return @{ ok = 0; err = $err; p50 = -1; p95 = -1; elapsed = $sw.ElapsedMilliseconds; total = $Total }
  }
  $sorted = $lat | Sort-Object
  $p50 = $sorted[[int][Math]::Floor($sorted.Count * 0.50)]
  $p95 = $sorted[[int][Math]::Floor($sorted.Count * 0.95)]
  return @{ ok = $lat.Count; err = $err; p50 = $p50; p95 = $p95; elapsed = $sw.ElapsedMilliseconds; total = $Total }
}

# SC-1)
Write-Host "  Burst /health 100 reqs (10 parallel) ..."
$b = Run-Burst -Path "/health" -Total 100 -MaxParallel 10
$ok = ($b.err -eq 0) -and ($b.ok -eq 100)
Record-Result -Category "Scalability" -Name "SC-1 /health 100 reqs: zero errors" -Pass $ok `
              -Detail ("ok=$($b.ok)/100, err=$($b.err), p50=$($b.p50)ms, p95=$($b.p95)ms, total=$($b.elapsed)ms")

# SC-2)
$ok = ($b.p95 -gt 0 -and $b.p95 -lt 200)
Record-Result -Category "Scalability" -Name "SC-2 /health p95 < 200ms under load" -Pass $ok -Detail ("p95=$($b.p95)ms")

# SC-3)
Write-Host "  Burst /ready 20 reqs (5 parallel) ..."
$b = Run-Burst -Path "/ready" -Total 20 -MaxParallel 5
$ok = ($b.err -le 2) -and ($b.ok -ge 18)
Record-Result -Category "Scalability" -Name "SC-3 /ready 20 reqs: pool resilient" -Pass $ok `
              -Detail ("ok=$($b.ok)/20, err=$($b.err), p50=$($b.p50)ms, p95=$($b.p95)ms")

# SC-4)
Start-Sleep -Milliseconds 500
$sc4Ok = $false
$sc4Detail = ""
for ($attempt = 1; $attempt -le 3; $attempt++) {
  try {
    $health = Invoke-WebRequest -Uri "$script:Base/health" -UseBasicParsing -ErrorAction Stop
    if ($health.StatusCode -eq 200) { $sc4Ok = $true; $sc4Detail = "/health after burst = 200 (attempt ${attempt})"; break }
  } catch {
    $sc4Detail = "attempt ${attempt}: " + $_.Exception.Message
    Start-Sleep -Milliseconds 500
  }
}
Record-Result -Category "Scalability" -Name "SC-4 API alive after burst" -Pass $sc4Ok -Detail $sc4Detail

# SC-5)
$compose = (Resolve-Path "$PSScriptRoot\..\..\..\..\infrastructure\docker-compose.yml" -ErrorAction SilentlyContinue).Path
$hasWorker = $false
$hasApi = $false
if ($compose) {
  $txt = Get-Content $compose -Raw
  $hasWorker = $txt -match "worker:"
  $hasApi    = $txt -match "api:"
}
Record-Result -Category "Scalability" -Name "SC-5 Stateless worker tier exists (compose)" -Pass ($hasWorker -and $hasApi) `
              -Detail ("worker svc=$hasWorker, api svc=$hasApi")

# SC-6)
$qFile = (Resolve-Path "$PSScriptRoot\..\..\src\shared\queue\queues.ts" -ErrorAction SilentlyContinue).Path
$ok = $false
if ($qFile) {
  $t = Get-Content $qFile -Raw
  $ok = ($t -match "exponential") -and ($t -match "attempts")
}
Record-Result -Category "Scalability" -Name "SC-6 Queue retry/backoff configured" -Pass $ok -Detail "exponential + attempts in queues.ts"

# SC-7)
$pmig = (Resolve-Path "$PSScriptRoot\..\..\prisma\post_migrate.sql" -ErrorAction SilentlyContinue).Path
$ok = $false
if ($pmig) {
  $t = Get-Content $pmig -Raw
  $ok = ($t -match "USING hnsw")
}
Record-Result -Category "Scalability" -Name "SC-7 pgvector HNSW index for ANN scaling" -Pass $ok -Detail "post_migrate.sql"

# SC-8)
$envFile = (Resolve-Path "$PSScriptRoot\..\..\.env" -ErrorAction SilentlyContinue).Path
$ok = $false
if ($envFile) {
  $t = Get-Content $envFile -Raw
  $ok = ($t -match "pgbouncer=true") -and ($t -match ":6543/")
}
Record-Result -Category "Scalability" -Name "SC-8 DB connection via pooled (PgBouncer 6543)" -Pass $ok -Detail "pgbouncer=true on 6543"
