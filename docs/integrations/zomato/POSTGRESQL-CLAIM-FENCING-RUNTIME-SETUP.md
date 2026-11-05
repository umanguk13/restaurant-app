# Prompt 080 PostgreSQL Runtime Setup

This is local test infrastructure for the provider-neutral aggregator claim-fencing acceptance only. It does not configure the application, enable retries, activate a mapping, or authorize partner access.

## Fixed disposable target

This section describes the original host-based Prompt 080 path. The separately opt-in Prompt 085 container path below uses different task-specific identities and no host port; it does not change these host requirements.

| Resource | Required identity |
|---|---|
| Docker container | `restaurant_prompt080_postgres` |
| Test database | `restaurant_prompt080_claim_fencing` |
| Test database user | `prompt080_runtime` |
| Host endpoint | `127.0.0.1:55480` |
| Docker volume | `restaurant_prompt080_claim_fencing_data` |
| Docker network | `restaurant_prompt080_isolated` |

The compose file runs only PostgreSQL, binds its port to loopback, and uses an internal Docker network. It does not mount application data or load application/production environment files. The database password must be supplied through `PROMPT080_DB_PASSWORD` and must be test-only.

## Docker Desktop host-port publishing check

Prompt 083 diagnosed a host-port publishing failure on Docker Desktop 4.93.0 / Engine 29.8.1. A disposable Nginx probe published successfully on the default bridge, but the same loopback publish on an `internal: true` network had no effective port mapping and was unreachable from the host. Docker Desktop logged that the internal-network container had port bindings but no suitable container IP for forwarding. The probes and their network were removed.

The internal network is intentional. Do not remove `internal: true`, switch to an unverified local PostgreSQL service, or proceed based only on `HostConfig.PortBindings`. Before any database connection, require all of the following for the task-created PostgreSQL container:

- `NetworkSettings.Ports` contains the active `127.0.0.1:55480` mapping.
- `docker port restaurant_prompt080_postgres` reports `5432/tcp -> 127.0.0.1:55480`.
- A host-side connection to that endpoint returns the same database, user, and PostgreSQL system identifier as the container-side query below.

If Docker Desktop again reports no suitable container IP or the effective host mapping is absent, stop before connecting or writing. Use Docker Desktop's supported **Troubleshoot > Get support > Run diagnostics** workflow and provide the diagnostic result for review. Do not weaken this setup's network isolation as a workaround.

## Provision and verify before writes

Run these commands from the repository root in PowerShell. Do not proceed if Docker is unavailable, the named container/volume/network already exists, or any identity check differs.

```powershell
$randomBytes = New-Object byte[] 32
$random = [Security.Cryptography.RandomNumberGenerator]::Create()
$random.GetBytes($randomBytes)
$env:PROMPT080_DB_PASSWORD = [Convert]::ToBase64String($randomBytes)
$random.Dispose()
docker info --format '{{.ServerVersion}}'
docker inspect restaurant_prompt080_postgres 2>$null
if ($LASTEXITCODE -eq 0) { throw 'Prompt 080 container name already exists; do not reuse it.' }
docker volume inspect restaurant_prompt080_claim_fencing_data 2>$null
if ($LASTEXITCODE -eq 0) { throw 'Prompt 080 volume already exists; do not reuse it.' }
docker network inspect restaurant_prompt080_isolated 2>$null
if ($LASTEXITCODE -eq 0) { throw 'Prompt 080 network already exists; do not reuse it.' }
docker compose -f infrastructure/docker/docker-compose.prompt080-aggregator.yml config --quiet
docker compose -p restaurant-prompt080-aggregator -f infrastructure/docker/docker-compose.prompt080-aggregator.yml up -d
$prompt080ContainerId = docker inspect --format '{{.Id}}' restaurant_prompt080_postgres
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($prompt080ContainerId)) { throw 'Prompt 080 container identity could not be recorded.' }
```

Keep this PowerShell session open through cleanup. Wait for the container health check to report `healthy`. Before migrations or fixture writes, verify the container ID, label, named volume, loopback port binding, network, database, user, and PostgreSQL system identifier:

```powershell
$label = docker inspect --format '{{index .Config.Labels "com.restaurant.test-purpose"}}' restaurant_prompt080_postgres
$mounts = docker inspect --format '{{range .Mounts}}{{.Name}}|{{.Destination}}{{end}}' restaurant_prompt080_postgres
$ports = docker inspect --format '{{json .NetworkSettings.Ports}}' restaurant_prompt080_postgres
$volumeDetails = docker volume inspect --format '{{.Name}}|{{index .Labels "com.docker.compose.project"}}' restaurant_prompt080_claim_fencing_data
$networkDetails = docker network inspect --format '{{.Internal}}|{{index .Labels "com.docker.compose.project"}}' restaurant_prompt080_isolated
$health = docker inspect --format '{{.State.Health.Status}}' restaurant_prompt080_postgres
$publishedPort = docker port restaurant_prompt080_postgres
if ($label -ne 'prompt080-aggregator-claim-fencing') { throw 'Unexpected Prompt 080 container label.' }
if ($mounts -ne 'restaurant_prompt080_claim_fencing_data|/var/lib/postgresql') { throw 'Unexpected Prompt 080 volume mount.' }
if ($ports -notmatch '"HostIp":"127\.0\.0\.1","HostPort":"55480"') { throw 'Unexpected Prompt 080 port binding.' }
if ($publishedPort -notmatch '^5432/tcp -> 127\.0\.0\.1:55480$') { throw 'Prompt 080 host port is not actively published.' }
if ($volumeDetails -ne 'restaurant_prompt080_claim_fencing_data|restaurant-prompt080-aggregator') { throw 'Unexpected Prompt 080 volume owner.' }
if ($networkDetails -ne 'true|restaurant-prompt080-aggregator') { throw 'Unexpected Prompt 080 internal network owner/state.' }
if ($health -ne 'healthy') { throw 'Prompt 080 PostgreSQL container is not healthy.' }
$containerIdentity = docker exec restaurant_prompt080_postgres psql -X -U prompt080_runtime -d restaurant_prompt080_claim_fencing -Atc "SELECT current_database() || '|' || current_user || '|' || (SELECT system_identifier::text FROM pg_control_system())"
if ($LASTEXITCODE -ne 0 -or $containerIdentity -notmatch '^restaurant_prompt080_claim_fencing\|prompt080_runtime\|\d+$') { throw 'Unexpected database identity inside the Prompt 080 container.' }
$env:PGPASSWORD = $env:PROMPT080_DB_PASSWORD
$hostIdentity = & 'C:\Program Files\PostgreSQL\18\bin\psql.exe' -X -w -h 127.0.0.1 -p 55480 -U prompt080_runtime -d restaurant_prompt080_claim_fencing -Atc "SELECT current_database() || '|' || current_user || '|' || (SELECT system_identifier::text FROM pg_control_system())"
$hostPsqlExitCode = $LASTEXITCODE
Remove-Item Env:PGPASSWORD
if ($hostPsqlExitCode -ne 0 -or $hostIdentity -ne $containerIdentity) { throw 'Host database identity did not match the task container.' }
```

Stop on any mismatch. Do not use the existing runtime suite fallback database name.

## Migration and test opt-in

Only after verifying the target above, configure the host migration/test process explicitly. `DATABASE_URL` is deliberately empty to prevent a value from a developer `.env` file from overriding the isolated target.

```powershell
$env:DATABASE_URL = ''
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '55480'
$env:DB_NAME = 'restaurant_prompt080_claim_fencing'
$env:DB_USER = 'prompt080_runtime'
$env:DB_PASSWORD = $env:PROMPT080_DB_PASSWORD
$env:AGGREGATOR_RUNTIME = '0'
npm run server:migrate -- status
npm run server:migrate -- up
```

The migration runner's `down` command rolls back every applied migration, not only migration 036. Do not run it as a selective rollback. The opt-in aggregator runtime suite now performs a controlled migration check after its target/migration preflight and before claim-specific fixtures:

- It records the `aggregator_external_events` column definition, full `schema_migrations` ledger, and all event-row data excluding the transient `claim_id`.
- It requires no active processing claim before rollback.
- It calls only the exported migration 036 `down` function directly; it does not invoke the all-migrations runner rollback or alter the ledger.
- It verifies that precisely the `claim_id` column is removed and all other schema, migration ledger entries, and event-row data remain unchanged.
- A `finally` path reapplies migration 036 if its down operation completed, then verifies the original schema, unchanged ledger/data, and that the pre-existing `RECEIVED` event has a null claim identity but can be claimed with a fresh UUID.

This procedure is valid only for the verified task-created disposable database. It intentionally drops claim UUID values as part of removing the column; do not use it against a shared or retained database.

The runtime suite is a separate, explicit opt-in and now rejects any target other than the fixed Prompt 080 host, port, database, user, and non-empty test password. It also verifies `current_database()` and `current_user` before creating fixtures:

```powershell
$env:AGGREGATOR_RUNTIME = '1'
npm run server:test -- --runTestsByPath server\tests\integration\aggregator.postgres.runtime.test.ts
```

This opt-in only gates that synthetic test suite. It does not enable any production retry worker or aggregator mapping. The suite includes direct PostgreSQL repository assertions for normal claim/completion, concurrent claims, stale reclaim with old-worker success/failure, competing stale recovery, retry exhaustion/terminal protection, and the migration check above. Its existing HTTP tests cover duplicate delivery, changed-raw-body conflict, canonical Orders idempotency, and retry recovery. A pass counts as runtime evidence only when this opt-in ran against the verified target and every required test passed; a skipped suite is not acceptance.

## Cleanup

Cleanup only resources created by this setup. First compare the container ID/labels/volume with the values recorded in the still-open PowerShell session. If they do not match exactly, stop and do not remove anything. Once verified, remove the compose project and its named test volume:

```powershell
$currentPrompt080ContainerId = docker inspect --format '{{.Id}}' restaurant_prompt080_postgres
if ($LASTEXITCODE -ne 0 -or $currentPrompt080ContainerId -ne $prompt080ContainerId) { throw 'Prompt 080 container identity changed; refusing cleanup.' }
if ((docker inspect --format '{{index .Config.Labels "com.restaurant.test-purpose"}}' restaurant_prompt080_postgres) -ne 'prompt080-aggregator-claim-fencing') { throw 'Prompt 080 container label changed; refusing cleanup.' }
if ((docker inspect --format '{{range .Mounts}}{{.Name}}|{{.Destination}}{{end}}' restaurant_prompt080_postgres) -ne 'restaurant_prompt080_claim_fencing_data|/var/lib/postgresql') { throw 'Prompt 080 volume identity changed; refusing cleanup.' }
if ((docker volume inspect --format '{{.Name}}|{{index .Labels "com.docker.compose.project"}}' restaurant_prompt080_claim_fencing_data) -ne 'restaurant_prompt080_claim_fencing_data|restaurant-prompt080-aggregator') { throw 'Prompt 080 volume owner changed; refusing cleanup.' }
docker compose -p restaurant-prompt080-aggregator -f infrastructure/docker/docker-compose.prompt080-aggregator.yml down --volumes --remove-orphans
```

Verify the task-specific container, volume, and network no longer exist. Never substitute another project name or use broad Docker pruning commands.

## Prompt 085 isolated container runner (runtime validated in Prompt 088)

The separate `infrastructure/docker/docker-compose.prompt085-aggregator-runtime.yml` topology keeps PostgreSQL 18 and a disposable Linux test runner on one dedicated `internal: true` bridge. Neither service publishes a port. The database is `restaurant_prompt085_claim_fencing`, user `prompt085_runtime`, at `prompt085-postgres:5432`; its sole data volume is `restaurant_prompt085_claim_fencing_data`. The runner has no source/host or Docker-socket mounts, a read-only root filesystem, and only a temporary `/tmp` filesystem. The old host-based suite remains opt-in and unchanged in target.

**Dependency prerequisite cleared in Prompt 086:** the lockfile now includes 99 missing optional-platform package records without changing any existing locked version or root dependency declaration. A no-cache Linux runner build on Node 20.20.2 / npm 10.8.2 passed `npm ci --legacy-peer-deps --no-audit --no-fund`, checked that the manifests were unchanged, and verified the Linux native optional packages were installed. A separate clean Node 24.22.0 / npm 11.19.1 install also passed. The runner now follows the application's Node 20 Alpine baseline. Do not substitute Windows `node_modules`, use an unlocked install, or disable optional dependencies.

**Runtime evidence:** Prompt 087 reached the verified disposable database but failed four test-harness cases. After test-only corrections, [Prompt 088](../../implementation-reports/PROMPT-088-RUNTIME-HARNESS-CORRECTIONS-FINAL.md) passed all 12 real PostgreSQL tests, including scenarios A-G and migration 036 direct down/preservation/reapply. Claim fixtures are cleaned up by exact event/restaurant identity after their assertions; retry tests observe the real global due scan and use an explicit clock. No production query, retry behavior, guard, or migration changed. Organizational Phase A remains `PHASE_A_BLOCKED`.

The existing orchestrator removed the execution image along with its owned database resources during cleanup; no task-specific image is currently retained. It intentionally refuses all pre-existing task resource names, including its runner image. If a future attempt encounters a retained image, verify its actual current ID and purpose against that attempt's ownership evidence before removing only the authorized task tag. Historical Prompt 086/087 image IDs are not current removal authority. Do not remove or bypass any pre-existing-resource guard.

Only in a separately authorized runtime task, the explicit orchestration entry point from the repository root is:

```powershell
.\scripts\run-prompt085-runtime.ps1 -Execute
```

The script refuses pre-existing task resources and generates an ephemeral test-only password without printing it. It builds dependencies before provisioning a database. It checks exact Compose project/purpose/service labels, the internal network, the sole named database mount, and absence of published ports. It obtains the PostgreSQL system identifier inside the verified database container, then supplies the independently observed identifier, container ID and IP to the runner. Before migrations or fixtures, the runner checks the exact database/user, server IP/port, PostgreSQL 18 version and matching system identifier with `pg_control_system()`. Missing or mismatched evidence fails closed.

The runner requires **both** `AGGREGATOR_RUNTIME=1` and `AGGREGATOR_CONTAINER_RUNTIME=1`; explicit DB environment values are mandatory and `DATABASE_URL` is rejected. Do not set the verification environment flags manually or invoke the entry point in an unverified container. The orchestrator starts the runner idle, verifies its image and network attachments, and only then executes the guarded entry point. That entry point requires an empty public schema, calls the existing `MigrationRunner.status()` / `up()` implementation, and runs the existing PostgreSQL Jest suite. It never invokes the broad migration `down` command.

The migration test compares all public-table columns excluding the transient claim column, indexes, constraints and unrelated table data, as well as event rows and the migration ledger. It checks no active claim exists, directly removes only migration 036's column, and restores that column in `finally` if absent before verifying the restored schema/data and claimability.

The orchestrator's `finally` cleanup removes only positively identified task-owned containers, network, volume and runner image, and checks that they are absent. It restores the caller's task environment variables. BuildKit's shared default-builder/cache infrastructure is not pruned or reset by this script; inspect any build-side resources separately rather than treating them as task-labeled database resources.
