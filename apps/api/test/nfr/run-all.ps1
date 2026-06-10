# ============================================================================
# VentureLink AI — NFR test suite (master runner)
# ============================================================================
# Tüm NFR kategorilerini sırayla çalıştırır, ortak özet basar, CSV'ye yazar.
#
# Kullanım:
#   cd C:\Users\SERVET\Desktop\venturelink\apps\api
#   .\test\nfr\run-all.ps1
#
# Çalıştırmadan ÖNCE API ayakta olmalı (`docker compose up -d`).
# ----------------------------------------------------------------------------

. "$PSScriptRoot\_lib.ps1"

Write-Host ""
Write-Host (" VentureLink AI — NFR test suite ") -BackgroundColor DarkBlue -ForegroundColor White
Write-Host (" Target: $script:Base ") -BackgroundColor DarkBlue -ForegroundColor White
Write-Host ""

. "$PSScriptRoot\maintainability.ps1"
. "$PSScriptRoot\usability.ps1"
. "$PSScriptRoot\security.ps1"
. "$PSScriptRoot\scalability.ps1"

Print-Summary
Export-Results -Path "$PSScriptRoot\nfr-results.csv"

# Exit kodunu CI'ya bilgi olarak ver
$failed = ($script:Results | Where-Object { -not $_.Pass }).Count
if ($failed -gt 0) { exit 1 } else { exit 0 }
