# ============================================================================
# Maintainability NFR tests
# ============================================================================
# Statik kod kalitesi: typecheck, lint, modül sayımı, dosya yapısı, format.
# API'yi ÇALIŞTIRMAZ — kod tabanına bakar.
# ----------------------------------------------------------------------------

. "$PSScriptRoot\_lib.ps1"
Write-Section "MAINTAINABILITY"

$apiRoot = (Resolve-Path "$PSScriptRoot\..\..").Path
Push-Location $apiRoot
try {
  # M-1) TypeScript strict typecheck temiz mi?
  Write-Host "  Running tsc --noEmit ..."
  $tscOut = & npm run -s typecheck 2>&1
  $tscPass = ($LASTEXITCODE -eq 0)
  Record-Result -Category "Maintainability" -Name "M-1 TypeScript strict typecheck" `
                -Pass $tscPass -Detail ("exit=$LASTEXITCODE")

  # M-2) ESLint kuralları temiz mi?
  Write-Host "  Running eslint ..."
  $lintOut = & npm run -s lint 2>&1
  $lintPass = ($LASTEXITCODE -eq 0)
  Record-Result -Category "Maintainability" -Name "M-2 ESLint clean" `
                -Pass $lintPass -Detail ("exit=$LASTEXITCODE")

  # M-3) Modüler ayrışma: her bounded context kendi dizininde
  $modules = "auth","chat","matchmaking","dm","documents","analytics"
  $missing = @()
  foreach ($m in $modules) {
    if (-not (Test-Path "src\modules\$m")) { $missing += $m }
  }
  $m3Detail = if ($missing.Count -gt 0) { "missing: " + ($missing -join ",") } else { "all 6 contexts" }
  Record-Result -Category "Maintainability" -Name "M-3 Bounded contexts present" `
                -Pass ($missing.Count -eq 0) -Detail $m3Detail

  # M-4) Shared katmanı katmanlı: crypto, http, llm, persistence, pipeline, queue, ws
  $sharedDirs = "crypto","http","llm","persistence","pipeline","queue","ws","events","storage","errors"
  $missingShared = @()
  foreach ($s in $sharedDirs) {
    if (-not (Test-Path "src\shared\$s")) { $missingShared += $s }
  }
  $m4Detail = if ($missingShared.Count -gt 0) { "missing: " + ($missingShared -join ",") } else { "$($sharedDirs.Count) subsystems" }
  Record-Result -Category "Maintainability" -Name "M-4 Shared layer present" `
                -Pass ($missingShared.Count -eq 0) -Detail $m4Detail

  # M-5) Worker dosyaları (8 adet) — Plan v2 §14.3 ile uyum
  $expectedWorkers = @(
    "extract-profile.worker.ts",
    "embed-profile.worker.ts",
    "parse-document.worker.ts",
    "embed-document.worker.ts",
    "extract-known-facts.worker.ts",
    "send-email.worker.ts",
    "widget-audit.worker.ts",
    "retention.worker.ts"
  )
  $found = 0
  foreach ($w in $expectedWorkers) {
    if (Test-Path "src\workers\$w") { $found++ }
  }
  Record-Result -Category "Maintainability" -Name "M-5 BullMQ workers (8/8)" `
                -Pass ($found -eq 8) -Detail ("$found/8 workers present")

  # M-6) Dosya/LoC sayımı — kod tabanı bir başkasının okuyabileceği büyüklükte mi?
  $tsFiles = Get-ChildItem -Path "src" -Recurse -Filter "*.ts" | Measure-Object
  $loc = (Get-ChildItem -Path "src" -Recurse -Filter "*.ts" | Get-Content | Measure-Object -Line).Lines
  Record-Result -Category "Maintainability" -Name "M-6 Source tree size sane (<6k LoC for MVP)" `
                -Pass ($loc -lt 6000 -and $tsFiles.Count -gt 40) `
                -Detail ("$($tsFiles.Count) files, $loc LoC")

  # M-7) Hiçbir controller Prisma'ya doğrudan bağlı değil (Repository pattern)
  $offenders = Select-String -Path "src\modules\**\*.controller.ts" -Pattern "from '@prisma/client'" -ErrorAction SilentlyContinue
  Record-Result -Category "Maintainability" -Name "M-7 Controllers do not import Prisma directly" `
                -Pass ($offenders.Count -eq 0) `
                -Detail ("violations: " + $offenders.Count)

  # M-8) Test dosyası var mı (smoke)
  Record-Result -Category "Maintainability" -Name "M-8 Test scaffolding present" `
                -Pass (Test-Path "test\smoke.test.ts") `
                -Detail "vitest config + smoke.test.ts"

  # M-9) Şema migration ile uyumlu — schema.prisma var ve 15 model içeriyor
  $schemaPath = "prisma\schema.prisma"
  if (Test-Path $schemaPath) {
    $modelCount = (Select-String -Path $schemaPath -Pattern "^model\s+\w+" | Measure-Object).Count
    Record-Result -Category "Maintainability" -Name "M-9 Prisma schema (>=15 models)" `
                  -Pass ($modelCount -ge 15) -Detail "$modelCount models"
  } else {
    Record-Result -Category "Maintainability" -Name "M-9 Prisma schema (>=15 models)" -Pass $false -Detail "schema.prisma missing"
  }

  # M-10) README & env.example bulunuyor
  $hasReadme = Test-Path "README.md"
  $hasEnvEx  = Test-Path ".env.example"
  $m10Detail = "README=$hasReadme, env.example=$hasEnvEx"
  Record-Result -Category "Maintainability" -Name "M-10 README + .env.example present" `
                -Pass ($hasReadme -and $hasEnvEx) -Detail $m10Detail

} finally {
  Pop-Location
}
