# ============================================================================
# Usability NFR tests
# ============================================================================
# Geliştirici-deneyimi: tutarlı hata formatı, anlamlı HTTP kodları, response
# süresi, content-type, JSON-only response.
# Çalışan API gerektirir (varsayılan: http://localhost:3000).
# ----------------------------------------------------------------------------

. "$PSScriptRoot\_lib.ps1"
Write-Section "USABILITY"

# U-1) /health 200 + JSON + tutarlı şekil
$r = Try-VL -Path "/health"
$ok = $r.ok -and ($r.status -eq 200) -and ($r.body -match '"status"\s*:\s*"ok"')
Record-Result -Category "Usability" -Name "U-1 /health returns 200 + JSON" -Pass $ok -Detail ("status=" + $r.status)

# U-2) /ready 200 ve DB+Redis sağlık
$r = Try-VL -Path "/ready"
$ok = $r.ok -and ($r.status -eq 200) -and ($r.body -match '"status"\s*:\s*"ready"')
Record-Result -Category "Usability" -Name "U-2 /ready integrates DB+Redis check" -Pass $ok -Detail ("status=" + $r.status)

# U-3) Olmayan route → 404 + tutarlı error JSON
$r = Try-VL -Path "/api/this-route-does-not-exist"
$ok = ($r.status -eq 404) -and ($r.body -match '"code"\s*:\s*"not_found"')
Record-Result -Category "Usability" -Name "U-3 404 uses {error:{code,message}} envelope" -Pass $ok -Detail ("status=" + $r.status)

# U-4) Validation hatası → 400 (Zod)
$r = Try-VL -Path "/api/auth/register/startup" -Method POST -Body @{ email="bad"; password="x" }
$ok = ($r.status -eq 400)
Record-Result -Category "Usability" -Name "U-4 Validation errors return 400" -Pass $ok -Detail ("status=" + $r.status)

# U-5) /health <100ms (lokal, no-DB)
$sw = [Diagnostics.Stopwatch]::StartNew()
Try-VL -Path "/health" | Out-Null
$sw.Stop()
$ms = $sw.ElapsedMilliseconds
Record-Result -Category "Usability" -Name "U-5 /health responds <100ms" -Pass ($ms -lt 100) -Detail ("$ms ms")

# U-6) Bearer eksik korumalı endpoint → 401
$r = Try-VL -Path "/api/auth/me"
$ok = ($r.status -eq 401)
Record-Result -Category "Usability" -Name "U-6 Missing Bearer returns 401" -Pass $ok -Detail ("status=" + $r.status)

# U-7) Error response JSON (HTML değil)
$r = Try-VL -Path "/api/auth/me"
$ok = $false
$u7Detail = "empty body"
if ($r.body) {
  $ok = $r.body.TrimStart().StartsWith("{")
  $u7Detail = "first char: " + $r.body.Substring(0, [Math]::Min(1, $r.body.Length))
}
Record-Result -Category "Usability" -Name "U-7 Errors are JSON not HTML" -Pass $ok -Detail $u7Detail

# U-8) Register → response shape (user + tokens)
$email = Random-Email
$reg = Try-VL -Path "/api/auth/register/startup" -Method POST -Body @{ email=$email; password="testpass1234" }
$ok = ($reg.status -eq 201) -and ($reg.body -match '"accessToken"') -and ($reg.body -match '"refreshToken"')
Record-Result -Category "Usability" -Name "U-8 Register returns 201 + {user,tokens}" -Pass $ok -Detail ("status=" + $reg.status)
