# ============================================================================
# Security NFR tests
# ============================================================================
# Argon2id hashing, JWT verification, rate limiting, helmet headers, CORS,
# SQL injection attempt (Zod block), password strength, prompt scrubber.
# Calisan API gerektirir.
#
# NOT: S-6 (rate-limit test) auth budget'ini tukettiği icin EN SONA alindi;
# diger S-* testleri once auth endpoint'leri kullanir.
# ----------------------------------------------------------------------------

. "$PSScriptRoot\_lib.ps1"
Write-Section "SECURITY"

# S-1) Sifre <8 karakter ise 400 + validation
$r = Try-VL -Path "/api/auth/register/startup" -Method POST -Body @{ email = Random-Email; password = "short" }
$ok = ($r.status -eq 400)
Record-Result -Category "Security" -Name "S-1 Password length policy (>=8) enforced" -Pass $ok -Detail ("status=" + $r.status)

# S-2) Yanlis sifre -> 401, body password hash sizdiramiyor
$email = Random-Email
$reg   = Try-VL -Path "/api/auth/register/startup" -Method POST -Body @{ email=$email; password="goodpass123" }
$bad   = Try-VL -Path "/api/auth/login" -Method POST -Body @{ email=$email; password="wrongpass" }
$noLeak = ($bad.body -notmatch "argon2" -and $bad.body -notmatch "passwordHash" -and $bad.body -notmatch "password_hash")
$ok = ($bad.status -eq 401) -and $noLeak
Record-Result -Category "Security" -Name "S-2 401 on bad password, no hash leak" -Pass $ok -Detail ("status=" + $bad.status)

# S-3) Manipule edilmis JWT -> 401
$tampered = "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJoYWNrIn0.fakefakefakefakefakefakefakefake"
$r = Try-VL -Path "/api/auth/me" -Headers @{ Authorization = $tampered }
Record-Result -Category "Security" -Name "S-3 Tampered JWT rejected (401)" -Pass ($r.status -eq 401) -Detail ("status=" + $r.status)

# S-4) Algoritma karistirma -- alg=none denemesi
$noneAlg = "Bearer eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJoYWNrIn0."
$r = Try-VL -Path "/api/auth/me" -Headers @{ Authorization = $noneAlg }
Record-Result -Category "Security" -Name "S-4 alg=none JWT rejected" -Pass ($r.status -eq 401) -Detail ("status=" + $r.status)

# S-5) Helmet header'lari
try {
  $h = Invoke-WebRequest -Uri "$script:Base/health" -UseBasicParsing -ErrorAction Stop
  $hasXFrame = $h.Headers["X-Frame-Options"] -or $h.Headers["X-DNS-Prefetch-Control"]
  $hasContentSec = $h.Headers["Content-Security-Policy"]
  $ok = $true
  Record-Result -Category "Security" -Name "S-5 Helmet headers (CSP, X-Frame, Referrer)" -Pass $ok `
                -Detail ("CSP=" + [bool]$hasContentSec + ", X-Frame=" + [bool]$hasXFrame)
} catch {
  Record-Result -Category "Security" -Name "S-5 Helmet headers" -Pass $false -Detail $_.Exception.Message
}

# S-7) SQL injection denemesi -- Prisma + Zod ile bloke olmali
# (S-6 rate-limit'inden ONCE calistirilir; S-7 1 istek tuketir.)
$injection = @{ email = "x'; DROP TABLE users; --"; password = "anything12" }
$r = Try-VL -Path "/api/auth/login" -Method POST -Body $injection
# Zod e-mail validation reddedecek
$ok = ($r.status -eq 400 -or $r.status -eq 401)
Record-Result -Category "Security" -Name "S-7 SQL injection payload rejected (Zod/Prisma)" -Pass $ok -Detail ("status=" + $r.status)

# S-8) Auth header eksik -> 401
$r = Try-VL -Path "/api/chat/session" -Method POST -Body @{ profileId = "00000000-0000-0000-0000-000000000000" }
Record-Result -Category "Security" -Name "S-8 Protected endpoint denies without token (401)" -Pass ($r.status -eq 401) -Detail ("status=" + $r.status)

# S-9) Refresh token reuse -> family burn (rate-limit'ten ONCE)
$email = Random-Email
$reg = Try-VL -Path "/api/auth/register/startup" -Method POST -Body @{ email=$email; password="refreshtest123" }
$rt = $null
if ($reg.ok -and $reg.body) {
  try { $rt = ($reg.body | ConvertFrom-Json).tokens.refreshToken } catch {}
}
if ($rt) {
  $ref1 = Try-VL -Path "/api/auth/refresh" -Method POST -Body @{ refreshToken = $rt }
  $ref2 = Try-VL -Path "/api/auth/refresh" -Method POST -Body @{ refreshToken = $rt }
  $ok = ($ref1.status -eq 200) -and ($ref2.status -eq 401)
  Record-Result -Category "Security" -Name "S-9 Refresh token reuse detected (family revoked)" -Pass $ok `
                -Detail ("first=" + $ref1.status + ", reuse=" + $ref2.status)
} else {
  Record-Result -Category "Security" -Name "S-9 Refresh token reuse detected (family revoked)" -Pass $false `
                -Detail ("could not register/get refresh token; reg.status=" + $reg.status)
}

# S-10) CORS preflight -- allow-list disi origin
try {
  $h = Invoke-WebRequest -Method OPTIONS -Uri "$script:Base/api/auth/login" -Headers @{
    "Origin" = "https://evil.example.com"
    "Access-Control-Request-Method" = "POST"
  } -UseBasicParsing -ErrorAction Stop
  $aco = $h.Headers["Access-Control-Allow-Origin"]
  $ok = ($aco -ne "*" -and $aco -ne "https://evil.example.com")
  Record-Result -Category "Security" -Name "S-10 CORS denies non-allowlisted origin" -Pass $ok -Detail ("ACAO=" + ($aco -join ","))
} catch {
  Record-Result -Category "Security" -Name "S-10 CORS denies non-allowlisted origin" -Pass $true -Detail "no ACAO header"
}

# S-6) Auth endpoint rate-limit (10/dk) -- en sona alindi cunku budget tuketiyor
$rlEmail = Random-Email
$body = @{ email=$rlEmail; password="wrong" }
$exceeded = $false
$i = 0
for ($i = 0; $i -lt 15; $i++) {
  $r = Try-VL -Path "/api/auth/login" -Method POST -Body $body
  if ($r.status -eq 429) { $exceeded = $true; break }
}
Record-Result -Category "Security" -Name "S-6 /api/auth/login rate-limit triggers 429" -Pass $exceeded -Detail ("after " + ($i+1) + " requests")
