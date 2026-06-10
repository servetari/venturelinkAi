# NFR test suite

The PowerShell scripts under `apps/api/test/nfr/` run the non-functional
requirement tests. Each category can run on its own; `run-all.ps1` runs them
all in sequence and produces a summary plus a CSV.

## Categories

| File                   | Category        | What it measures |
|------------------------|-----------------|------------------|
| `maintainability.ps1`  | Maintainability | strict tsc, ESLint, module separation, file structure, LoC |
| `usability.ps1`        | Usability       | error-envelope consistency, HTTP status codes, response time |
| `security.ps1`         | Security        | Argon2id + JWT + rate-limit, refresh reuse, helmet, CORS, SQL injection |
| `scalability.ps1`      | Scalability     | concurrent-load p50/p95, queue retry, HNSW, pooled DB |

## Running

```powershell
# 1) The backend must be up
cd C:\Users\SERVET\Desktop\venturelink\infrastructure
docker compose up -d

# 2) Run the NFR suite
cd C:\Users\SERVET\Desktop\venturelink\apps\api
.\test\nfr\run-all.ps1

# A single category only
.\test\nfr\security.ps1
.\test\nfr\scalability.ps1
```

## Changing the target host

```powershell
$env:VL_BASE_URL = "http://staging.venturelink.local"
.\test\nfr\run-all.ps1
```

## Output

Each test prints a PASS/FAIL line plus a category summary. At the end,
`run-all.ps1` writes every result to `test/nfr/nfr-results.csv` (for historical
tracking). Earlier snapshots (`nfr-results1.csv` → `nfr-results3.csv`) are kept
on purpose to document the discover-and-fix progression.

## Exit code

`run-all.ps1` returns `exit 1` if any test fails — this can be wired to a
`failOnError` parameter in CI.
