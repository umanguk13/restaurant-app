# Prompt 083 — Docker Port-Publishing Diagnosis & PostgreSQL Runtime Acceptance

**Final status:** `RUNTIME_BLOCKED_SAFE_DATABASE_UNAVAILABLE`
**Organizational Phase A gate:** `PHASE_A_BLOCKED`

## Outcome

Docker Desktop and its Linux engine were responsive, but the documented task-specific PostgreSQL target could not be safely exposed to the host. A narrowly scoped comparison confirmed host publishing worked for a disposable container on the default bridge and failed for the same loopback publish on an `internal: true` network. Docker Desktop logged that the internal-network container had port bindings but no suitable container IP for forwarding. This explains the Prompt 082 symptom in this environment, but does not justify removing the intentional network isolation or using an unverified database. No PostgreSQL connection, migration, fixture write, or runtime acceptance test was attempted.

## Environment and preflight

- Inspected Git status before making documentation changes. The worktree contained extensive unrelated modifications and untracked files; none were reverted or cleaned.
- `docker version`: client/server `29.8.1`; Docker Desktop reports Engine `29.8.1`.
- `docker info --format 'engine={{.ServerVersion}} name={{.Name}} os={{.OperatingSystem}} id={{.ID}}'`: exit 0; Docker Desktop daemon responded.
- `docker context show`: `desktop-linux`.
- `docker compose version`: `v5.5.1`.
- `docker desktop status`: `running`.
- The Prompt 080 container, named volume, and network were absent before diagnostics. `127.0.0.1:55480` was free.
- The Windows PostgreSQL 18 service was observed as running, but is not verified as disposable and was not contacted. The PostgreSQL client is installed but was not used.
- The intended target remains `restaurant_prompt080_claim_fencing`, user `prompt080_runtime`, loopback endpoint `127.0.0.1:55480`, in the task-specific container `restaurant_prompt080_postgres`. None of those PostgreSQL resources was provisioned in Prompt 083.

## Port-publishing diagnosis

The existing Compose configuration specifies `127.0.0.1:55480:5432` and the intentionally isolated `restaurant_prompt080_isolated` internal network. Prompt 082's retained Docker Desktop backend log for the task container recorded:

> container has port bindings but no suitable container IP found

It also recorded an attempted forward from `127.0.0.1:55480` to `127.0.0.1:0`, which was removed. The host had no listener on port 55480 after the previous task's cleanup.

To distinguish a general engine/host-port failure from the internal-network path, two diagnostic-only Nginx probes used the already available `nginx:alpine` image and the same host port. No PostgreSQL image, database, application data, or credentials were involved.

| Probe | Docker result | Host result |
|---|---|---|
| Disposable Nginx on Docker default bridge, published to `127.0.0.1:55480` | Effective `NetworkSettings.Ports` mapping present; `docker port` returned `80/tcp -> 127.0.0.1:55480`; container had a bridge IP | HTTP 200 |
| Disposable Nginx on a newly created `internal: true` bridge, same publish | `HostConfig.PortBindings` recorded the request, but effective `NetworkSettings.Ports` was empty and `docker port` returned no mapping; container had an internal-network IP | No HTTP response; Docker backend logged “no suitable container IP found” |

The distinct outcomes reproduce the forwarding failure specifically on an internal network in this Docker Desktop environment. They do not establish that the Compose isolation setting is incorrect or that changing it would be safe. The documented internal network was therefore not weakened.

## Runtime acceptance and migration

The safety gate failed because the host endpoint for the explicitly named disposable database was not available. The following work was **not run**:

- Provisioning the Prompt 080 PostgreSQL container, volume, or network.
- Host/database identity comparison, database connection, or any SQL write.
- Migration status, migration 036 up/down/reapply, or schema/ledger assertions.
- PostgreSQL claim-fencing scenarios A–G.
- The opt-in PostgreSQL runtime test suite.

The local Windows PostgreSQL service and the old fallback database were not used. No PostgreSQL runtime results are claimed. Prompt 082's database-free test/build results are historical and were not rerun or presented as Prompt 083 PostgreSQL evidence.

## Cleanup and scope

- Removed the bridge probe container and verified it was absent.
- Removed the internal-network probe container and verified it was absent.
- Removed the probe-only internal network after verifying its exact task label and no attached containers; verified the network was absent afterward.
- Verified `127.0.0.1:55480` was no longer accepting connections.
- No Prompt 080 container, volume, or network was created. No pre-existing Docker resource, database, Windows service, or production configuration was changed.
- Updated only the Prompt 080 setup documentation to record the observed stop condition and require an active published mapping before connecting.
- No application behavior, partner integration, mapping, retry default, webhook behavior, or Orders lifecycle was changed. Phase A remains `PHASE_A_BLOCKED`.

## Recommended next action

Use Docker Desktop's supported **Troubleshoot > Get support > Run diagnostics** workflow and provide the resulting diagnostic information for review. Resume only after the task-specific internal-network container receives an active loopback port mapping and the host-side PostgreSQL identity matches the container-side identity. Do not remove the internal-network isolation or use the unverified Windows PostgreSQL service as a workaround.
