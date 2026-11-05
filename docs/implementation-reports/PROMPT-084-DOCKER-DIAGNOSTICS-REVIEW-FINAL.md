# Prompt 084 — Docker Desktop Diagnostics Review & Safe Recovery Plan

**Final status:** `DIAGNOSTICS_INCONCLUSIVE`
**Organizational Phase A gate:** `PHASE_A_BLOCKED`

## Decision

Docker Desktop's host-port failure is reproduced and localized to the internal-network forwarding path in the available tests, but the underlying Docker Desktop cause and a supported repair are not established. The PostgreSQL target is **not safe to provision again yet**: its loopback host mapping must become active on the intentionally isolated network and pass the database identity comparison before any migration or fixture write.

## Evidence reviewed

- Inspected Git status before review. The worktree already contained extensive unrelated modified and untracked files. They were preserved.
- Read the Prompt 080 runtime setup guide, its Compose file, and the Prompt 082 and Prompt 083 final reports.
- The Prompt 080 Compose target uses container `restaurant_prompt080_postgres`, database `restaurant_prompt080_claim_fencing`, user `prompt080_runtime`, loopback host port `127.0.0.1:55480`, and the intentionally isolated `restaurant_prompt080_isolated` Docker network.
- Local Docker Desktop host logs are available under `%LOCALAPPDATA%\Docker\log\host`. No exported diagnostic archive or diagnostic ID was present in the worktree or supplied in response to the request for diagnostic evidence. This review therefore covers the local log excerpts and prior controlled-probe results only; it does not claim to have inspected a Docker Desktop diagnostic bundle.
- The prior environment check recorded Docker Desktop 4.93.0, Engine 29.8.1, selected context `desktop-linux`, and a responsive engine. These facts establish engine availability, not correct behavior of all network types.

## Relevant messages and interpretation

The Docker backend log for the Prompt 082 task container recorded an attempted proxy forward from `127.0.0.1:55480` to `127.0.0.1:0`, followed by removal of that attempted forward. The backend then emitted repeated warnings:

> skipping port binding: no suitable container IP found

> computing a port forward ... container has port bindings but no suitable container IP found

This confirms the backend did not select a usable container address for forwarding that container's configured host binding. It does not identify why the address was considered unsuitable, nor does it establish that the Compose internal network is misconfigured.

Prompt 083's controlled probes provide a useful comparison:

| Probe | Observed result |
|---|---|
| Disposable Nginx on Docker's default bridge, loopback published on port 55480 | Effective port mapping appeared, `docker port` reported the mapping, and the host returned HTTP 200. |
| Disposable Nginx on a disposable `internal: true` bridge, with the same loopback port mapping | The container had an internal-network address and the configured `HostConfig.PortBindings`, but `NetworkSettings.Ports` had no effective mapping, `docker port` returned no mapping, the host could not connect, and the backend logged the no-suitable-IP warning. |

The probes and their network were removed and their absence was verified. They used no PostgreSQL database or credentials.

### Confirmed findings

- Host publishing succeeded on the default bridge during the controlled comparison.
- Host publishing failed for the same port binding on the tested internal bridge.
- Docker Desktop skipped forwarding for the internal-network probe because it found no suitable container IP.
- The Prompt 080 network is intentionally internal. Weakening that isolation is not an accepted remedy.
- No PostgreSQL migrations or runtime scenarios A–G have run.

### Unconfirmed hypotheses

- A Docker Desktop backend/port-forwarding defect or limitation affecting internal bridge networks is plausible.
- The exact networking component, configuration, or version-specific condition responsible is unknown.
- No evidence identifies a host-port conflict: port 55480 was free for the Prompt 083 probes.
- No evidence justifies changing the Compose topology, Docker context, Windows services, firewall, or Docker Desktop configuration.

## Diagnostic evidence unavailable

The requested Docker Desktop diagnostic ID or exported diagnostic output was not provided. The local coding environment has selected Docker Desktop backend logs, but no diagnostic bundle suitable for a full component-level diagnosis. No diagnostic bundle was uploaded, transmitted externally, or represented as reviewed.

## Recommended action and verification

1. In Docker Desktop, use the supported **Troubleshoot > Get support > Run diagnostics** workflow. Preserve the resulting diagnostic ID and relevant exported networking/port-forwarding excerpts. Share those with Docker Desktop support and request guidance for the reproduced internal-network port-forwarding failure. Redact credentials and unrelated personal data; do not send diagnostics to this repository workflow.
2. Include these reproduction facts with the support request: Docker Desktop 4.93.0 / Engine 29.8.1; default-bridge Nginx published to `127.0.0.1:55480` and returned HTTP 200; same port binding on an `internal: true` bridge had no effective mapping and was unreachable; backend logged “skipping port binding: no suitable container IP found.” Ask support for the supported remediation and whether the behavior is expected for this network configuration.
3. Do not retry Prompt 080 provisioning until the reported cause has an approved, supported remedy and an isolated-network publishing check passes. After any support-directed recovery, first verify a disposable, non-PostgreSQL probe on an internal test network: `NetworkSettings.Ports` must contain the active loopback mapping, `docker port` must report it, and a host connection must succeed. Clean up only those explicitly task-created probe resources.
4. Only after that gate passes, provision the documented PostgreSQL container and verify its container label, named volume, internal network, active `127.0.0.1:55480` mapping, database name, user, and matching host/container PostgreSQL system identifier. Stop on any mismatch before migrations, tests, or fixture writes.

No alternative topology was implemented or approved. Any proposal to change the network topology requires a separate review demonstrating equivalent isolation and identity guarantees; do not use a shared or unverified database as a substitute.

## Worktree, changes, and runtime status

- No application code, Compose configuration, migration, provider capability, retry default, webhook behavior, or Orders lifecycle was changed.
- This report is the only file created for Prompt 084. Pre-existing worktree modifications and untracked files were left untouched.
- No Docker resources, databases, services, firewall rules, contexts, or system settings were changed in Prompt 084.
- PostgreSQL provisioning is **not safe to retry yet**. No PostgreSQL connection, migration, or runtime acceptance test was performed; runtime acceptance is not claimed.
- The organizational Phase A gate remains `PHASE_A_BLOCKED`.

## Next action required from the user

Run Docker Desktop **Troubleshoot > Get support > Run diagnostics** and provide the diagnostic ID or sanitized relevant diagnostic output so the forwarding failure can be reviewed with Docker Desktop support.
