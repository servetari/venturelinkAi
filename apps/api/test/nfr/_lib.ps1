# ============================================================================
# VentureLink AI — NFR test harness — shared helpers
# ============================================================================
# Bu dosya doğrudan çalıştırılmaz; diğer .ps1'ler `dot-source` (`. .\_lib.ps1`)
# ile içe aktarır.
# ----------------------------------------------------------------------------

$script:Base = $env:VL_BASE_URL
if (-not $script:Base) { $script:Base = "http://localhost:3000" }

# Sub-scriptler `. _lib.ps1` ile re-source ettiginde Results listesi sifirlanmasin.
# Sadece ilk yuklemede initialize et.
if (-not (Get-Variable -Name 'Results' -Scope Script -ErrorAction SilentlyContinue)) {
  $script:Results = @()
}

function Write-Section($title) {
  Write-Host ""
  Write-Host ("=" * 78) -ForegroundColor Cyan
  Write-Host (" $title") -ForegroundColor Cyan
  Write-Host ("=" * 78) -ForegroundColor Cyan
}

function Record-Result {
  param(
    [string]$Category,
    [string]$Name,
    [bool]  $Pass,
    [string]$Detail = ""
  )
  $script:Results += [pscustomobject]@{
    Category = $Category
    Name     = $Name
    Pass     = $Pass
    Detail   = $Detail
  }
  if ($Pass) {
    Write-Host ("  [PASS] {0}" -f $Name) -ForegroundColor Green
  } else {
    Write-Host ("  [FAIL] {0}" -f $Name) -ForegroundColor Red
  }
  if ($Detail) { Write-Host ("         {0}" -f $Detail) -ForegroundColor DarkGray }
}

function Invoke-VL {
  param(
    [string]$Path,
    [string]$Method = "GET",
    [hashtable]$Headers = @{},
    $Body = $null
  )
  $uri = "$script:Base$Path"
  $params = @{ Uri = $uri; Method = $Method; Headers = $Headers; UseBasicParsing = $true; ErrorAction = "Stop" }
  if ($Body) {
    $params.ContentType = "application/json"
    $params.Body = ($Body | ConvertTo-Json -Compress)
  }
  return Invoke-WebRequest @params
}

function Try-VL {
  # Like Invoke-VL but returns @{ ok=bool; status=int; body=string }
  param(
    [string]$Path,
    [string]$Method = "GET",
    [hashtable]$Headers = @{},
    $Body = $null
  )
  try {
    $r = Invoke-VL -Path $Path -Method $Method -Headers $Headers -Body $Body
    return @{ ok = $true; status = $r.StatusCode; body = $r.Content; headers = $r.Headers }
  } catch {
    $resp = $_.Exception.Response
    $status = -1
    if ($resp) { $status = [int]$resp.StatusCode }
    $body = ""

    # PS 5.1: ErrorDetails.Message usually holds the response body verbatim
    if ($_.ErrorDetails -and $_.ErrorDetails.Message) {
      $body = $_.ErrorDetails.Message
    }
    # Fallback: read the response stream (may already be consumed on PS 5.1)
    if (-not $body -and $resp) {
      try {
        $resp.GetResponseStream().Position = 0
        $reader = New-Object System.IO.StreamReader $resp.GetResponseStream()
        $body = $reader.ReadToEnd()
      } catch {}
    }
    return @{ ok = $false; status = $status; body = $body }
  }
}

function Random-Email {
  $stamp = Get-Random -Maximum 1000000
  return "nfr+$stamp@vl.test"
}

function Print-Summary {
  Write-Host ""
  Write-Host ("=" * 78) -ForegroundColor Cyan
  Write-Host " NFR TEST SUMMARY" -ForegroundColor Cyan
  Write-Host ("=" * 78) -ForegroundColor Cyan

  $byCat = $script:Results | Group-Object Category
  foreach ($g in $byCat) {
    $total = $g.Count
    $pass  = ($g.Group | Where-Object { $_.Pass }).Count
    $fail  = $total - $pass
    $colour = if ($fail -eq 0) { "Green" } else { "Yellow" }
    Write-Host ("  {0,-18}  {1,2}/{2,2} pass" -f $g.Name, $pass, $total) -ForegroundColor $colour
  }

  $totalPass = ($script:Results | Where-Object { $_.Pass }).Count
  $totalAll  = $script:Results.Count
  Write-Host ""
  $color = if ($totalPass -eq $totalAll) { "Green" } else { "Red" }
  Write-Host ("  TOTAL: {0}/{1}" -f $totalPass, $totalAll) -ForegroundColor $color
  Write-Host ""
}

function Export-Results {
  param([string]$Path)
  $script:Results | Export-Csv -Path $Path -NoTypeInformation -Encoding UTF8
  Write-Host ("  Exported to {0}" -f $Path) -ForegroundColor DarkGray
}
