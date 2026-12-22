---
title: HARM Diagnostic Incidents
sidebar_position: 5
---

# HARM Diagnostic Incidents

HARM is the **Harry Alert Resolution Manager**:

> Automatic detection. Human-controlled resolution.

HARM turns Oracle `ORA-xxxxx` messages collected from `V$DIAG_ALERT_EXT` into
persistent incidents. An incident does not disappear because the event left a
time window or Oracle recovered. It remains OPEN or ACKNOWLEDGED until a
trusted operator explicitly resolves it.

HARM is optional, disabled by default, and isolated from Harry's performance
and operational dashboards.

## Enable Collection

```yaml
harm:
  enabled: true
  interval: 2m
  queryTimeout: 10s
  initialLookback: 15m
  overlap: 5m
```

Grant the Oracle monitoring account access when using least privilege:

```sql
GRANT SELECT ON sys.v_$diag_alert_ext TO monitoring_user;
```

The default two-minute collector runs independently and queries active
databases serially. The first successful pass reads only the configured bounded
lookback. Later passes start before the durable checkpoint by the configured
overlap; deterministic event identity prevents duplicate evidence and
occurrence counts. Checkpoint advancement, event writes, incident grouping,
and collector status commit atomically.

`initialLookback` also bounds one catch-up query after an outage. When a
database has fallen behind, each successful collection pass advances the
durable boundary by at most that duration until it reaches current time. This
avoids one large query over the complete outage while preserving retained
events after the previous checkpoint.

## Incident Lifecycle

| State | Meaning |
| --- | --- |
| `OPEN` | Diagnostic evidence requires human attention. |
| `ACKNOWLEDGED` | An operator has seen the incident; it remains unresolved and alerting. |
| `RESOLVED` | An operator explicitly closed the incident. This incident ID is terminal. |

Events are grouped by source database, Oracle instance, container scope,
normalized ORA code, and problem key. Repeated distinct events update
occurrence count and last seen time instead of opening hundreds of incidents.
A new event timestamped after resolution creates a new incident. Delayed
evidence timestamped at or before resolution is attached to the resolved
incident and does not reopen it.

ORA codes are recorded exactly as Oracle wrote them. An alert log that logs
both `ORA-600` and `ORA-00600` produces two incidents, because Harry does not
assume the two spellings describe the same fault.

Problem key is part of the identity because `ORA-00600` and `ORA-07445` are
families, not single faults: `ORA 600 [kdsgrp1]` and `ORA 600 [ktspgfblk3]` are
unrelated Oracle defects that happen to share an error number. Grouping on the
ORA code alone would merge them into one incident that a single acknowledgement
would close. Error numbers that carry no problem key, such as `ORA-01652`,
group exactly as before.

One alert-log entry often reports a cascade rather than a single error:

```
ORA-00604: error occurred at recursive SQL level 1
ORA-01653: unable to extend table SCOTT.EMP by 128 in tablespace USERS
```

Every code in the message becomes its own incident, because the first one is
usually a generic wrapper and the error an operator must act on is the one
behind it. Evidence therefore links to incidents many-to-many: the event row
stays a faithful copy of what Oracle wrote, and `harm_incident_events` records
which incidents it is evidence for. `oracle_diagnostic_alert_events.incident_id`
keeps naming the first incident of the message, so queries written against it
continue to work. At most ten faults are taken from one message.

Arguments are attributed to the code they follow, so the `[kdsgrp1]` of an
inner `ORA-00600` is never credited to the `ORA-00603` that wraps it.

ADR does not fill `PROBLEM_KEY` for every alert-log line, so Harry also derives
a fault signature from the first non-empty bracketed argument in the message.
`ORA-600 fuck you` and `ORA-600 fuck you [sigsev] [stack]` are therefore
separate incidents. Only the first argument is used, which is how Oracle builds
`PROBLEM_KEY` itself: later arguments carry volatile values such as addresses
and program counters that differ between occurrences of one defect, and
including them would open a new incident per line instead of grouping a storm.
The derived value is stored in `fault_signature`; `problem_key` always holds
Oracle's own value, unmodified.

### Retention

Two retention horizons apply, and they are deliberately different.

Raw diagnostic rows are immutable and use Harry's daily partition retention.
Incident state and append-only transition history are not removed when raw
partitions expire or when HARM is disabled: an incident records who
acknowledged and resolved it and when, which is audit evidence in its own
right, and the rows are small enough that keeping them indefinitely is not a
practical concern.

An incident therefore outlives its evidence. What survives is the ORA code,
problem key, fault signature, first and last seen timestamps, occurrence
count, the last recorded message, and the full lifecycle history — everything
except the individual events. The **Immutable Diagnostic Evidence** panel says
so explicitly, showing a summary row built from those counters rather than an
empty table, so an expired incident is never mistaken for one that recorded no
evidence.

To delete resolved incidents as well, set `harm.resolvedRetention`:

```yaml
harm:
  resolvedRetention: 2160h   # 90 days; zero, the default, never deletes
```

An incident is deleted only when it is `RESOLVED`, was resolved longer ago
than this duration, **and** no evidence row still references it. The last
condition makes the setting safe at any value: evidence is removed by
partition retention, so an incident becomes eligible only after its events
have already gone, and the dashboards can never be left joining to a deleted
incident. Transition history is removed with the incident.

Deployments subject to audit-log retention requirements should leave this
unset and prune manually when their policy allows:

```sql
BEGIN;
CREATE TEMP TABLE prunable ON COMMIT DROP AS
SELECT i.incident_id FROM harm_incidents i
WHERE i.state = 'RESOLVED'
  AND i.resolved_at < now() - INTERVAL '1 year'
  AND NOT EXISTS (
    SELECT 1 FROM harm_incident_events l WHERE l.incident_id = i.incident_id);
DELETE FROM harm_incident_history WHERE incident_id IN (SELECT incident_id FROM prunable);
DELETE FROM harm_incidents       WHERE incident_id IN (SELECT incident_id FROM prunable);
COMMIT;
```

## Dashboards And Actions

The **HARM - Oracle Diagnostic Incidents** dashboard shows unresolved and
historical incidents, recent immutable evidence, and collector health. Select
an **Action** link to open **HARM - Incident Action**.

The action dashboard has no auto-refresh and requires two deliberate links:

1. Select **Acknowledge incident** or **Resolve incident**.
2. Select the explicit confirmation link.

After an acknowledgement, **Available Actions** offers **Resolve incident**, so
`OPEN` to `ACKNOWLEDGED` to `RESOLVED` completes without returning to the
incident list. Acknowledge is not offered again, and a resolved incident offers
nothing, because that state is terminal.

Grafana then executes an ordinary PostgreSQL `SELECT` against one constrained
function. The function validates the exact confirmation token, locks the row,
changes state and appends history in one transaction. Repeating or refreshing
the final URL is safe: an already-applied transition returns an idempotent
result and does not create another history row.

## PostgreSQL Permissions

The Grafana datasource must not reuse the Harry owner account. That account
owns the schema and can change incident state directly, which would make the
`SECURITY DEFINER` design of the action functions meaningless: the definer and
the caller would be the same role.

The Docker Compose stack provisions a dedicated least-privilege role from
`docker-compose/postgres/10-harry-grafana-role.sh` and points the datasource at
it. Configure it with `GRAFANA_DB_USER` and `GRAFANA_DB_PASSWORD`; the script
refuses to run if either matches `POSTGRES_USER`.

:::warning Existing deployments need one manual step

PostgreSQL entrypoint scripts run only when the data directory is empty, so an
already-running repository never executes the provisioning script and its
dashboards fail with `role "harry_grafana" does not exist` after the datasource
is updated. The script is idempotent and grants existing tables and functions
directly, so run it once against the live database:

```bash
docker compose exec -T postgres \
  bash /docker-entrypoint-initdb.d/10-harry-grafana-role.sh
```

Against any other PostgreSQL, set the connection environment yourself:

```bash
PGHOST=repository.example.com PGPORT=5432 PGPASSWORD=... \
POSTGRES_USER=harry_monitoring POSTGRES_DB=harry_monitoring \
GRAFANA_DB_PASSWORD=... \
./docker-compose/postgres/10-harry-grafana-role.sh
```

Set `HARRY_SCHEMA` when Harry tables are not in `public`. Re-running is safe;
an existing role keeps its current password.

:::

Set `output.postgresql.grafanaRole` so that Harry reapplies the role's grants
on every migration:

```yaml
output:
  postgresql:
    grafanaRole: harry_grafana
```

This matters because the HARM schema revokes `EXECUTE` on the action functions
from `PUBLIC`. Something has to grant it back, and leaving that to a one-time
manual step is how a datasource ends up able to read incidents and unable to
acknowledge them. Reapplying on every migration also covers tables added by a
later release. The role must already exist; Harry refuses to start if it does
not, rather than running with dashboards that half work.

Only the two action functions are granted, by signature, and nothing beyond
`SELECT` is granted on tables.

For deployments that are not based on that stack, the Grafana datasource role
needs read access to HARM data. Trusted operators also need function
execution:

```sql
GRANT SELECT ON oracle_diagnostic_alert_events TO grafana;
GRANT SELECT ON harm_incidents TO grafana;
GRANT SELECT ON harm_incident_history TO grafana;

GRANT EXECUTE ON FUNCTION harm_acknowledge_incident(bigint, bigint, text, text) TO grafana;
GRANT EXECUTE ON FUNCTION harm_resolve_incident(bigint, bigint, text, text) TO grafana;
```

Harry revokes function execution from `PUBLIC`. The functions use a fixed safe
`search_path`, fully qualified tables, typed static SQL, server timestamps, and
idempotent state checks. Run schema migration with a trusted, non-superuser
Harry database owner.

:::danger Trusted operators only

`${__user.id}` and `${__user.login}` are client-supplied Grafana actor claims.
They provide useful operational traceability but are not cryptographically
verified by PostgreSQL. `session_user` records the shared datasource account.

Anyone allowed to query the action datasource may invoke its granted functions
outside the supplied dashboard. Grafana OSS folder permissions do not replace
datasource authorization. Do not grant action-function execution to anonymous
or public-demo datasource roles. HARM MVP does not claim tamper-proof identity,
per-user database authorization, security-grade auditing, or PCI-DSS
compliance.

:::

## Grafana Alerting

The provisioned HARM rule reads only `harm_incidents` and returns one stable
alert instance per OPEN or ACKNOWLEDGED incident. Occurrence count, timestamps,
state, and raw text are deliberately excluded from labels. Resolution removes
the incident from the query and Grafana returns that instance to Normal.

Query errors use `Alerting`; empty results use `OK`. A PostgreSQL or Grafana
failure is not equivalent to incident resolution. Independent monitoring of
Harry, PostgreSQL, Grafana, and the notification path remains mandatory.

## Oracle And RAC Limitations

`V$DIAG_ALERT_EXT` exposes the ADR alert data visible to the Oracle instance
serving the session. It is not a cluster-wide `GV$` source. A load-balanced RAC
service does not guarantee complete alert-log coverage from every instance.
Configure and validate instance-specific connectivity when complete RAC
coverage is required.

SQL collection also depends on Oracle being reachable and able to execute the
query. It cannot independently observe alert-log files during a complete
instance outage. Retained events after the durable scan boundary may be
recovered in bounded catch-up passes after reconnection, but HARM is not
failure-independent filesystem monitoring.

Container visibility follows the connected service and monitoring-account
permissions. Validate `CON_ID` and `CONTAINER_NAME` coverage for CDB/PDB
deployments.

## Troubleshooting

The **Harry PostgreSQL Repository Health** dashboard carries a HARM
Diagnostic Collection section with per-database collector state, scan lag
against the durable checkpoint, and the duration of the most recent cycle.
HARM also appears in the scheduler runtime panels alongside the scheduled,
activity and dead connection detection collectors.

Collector state is available without scanning retained history:

```sql
SELECT *
FROM oracle_latest_scrape_status
WHERE collector = 'harm.alert_log'
ORDER BY source_database;
```

Common failures are a missing `SYS.V_$DIAG_ALERT_EXT` grant, an unreachable or
quarantined database, query timeout, or PostgreSQL write failure. No-event
cycles are successful and advance the checkpoint with `sample_count = 0`.
