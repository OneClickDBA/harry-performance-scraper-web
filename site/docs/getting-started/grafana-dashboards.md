---
title: Grafana Dashboards
sidebar_position: 4
description: "Explore Harry's Grafana dashboards for Oracle Database performance history, including SQL, sessions, waits, and blocking, backed by PostgreSQL."
---

# Grafana Dashboards

Grafana reads the PostgreSQL storage database directly. Configure a PostgreSQL
datasource that points at the same database used by the scraper.

:::tip Explore the dashboards
See [Harry's live demo for Oracle Database](./live-demo.md) for the available
dashboards and suggested investigations, then open the interactive Grafana
environment. No account is required.
:::

The Docker Compose test stack provisions the datasource automatically from:

```text
docker-compose/grafana/datasources/datasources.yaml
```

Dashboard JSON files are grouped by Grafana folder in:

```text
docker-compose/grafana/dashboards/harry/
docker-compose/grafana/dashboards/harm/
```

## Included Dashboards

### HARM - Oracle Diagnostic Incidents

Files:

```text
docker-compose/grafana/dashboards/harm/harm-oracle-diagnostic-incidents.json
docker-compose/grafana/dashboards/harm/harm-incident-action.json
```

Purpose:

- Persistent OPEN, ACKNOWLEDGED, and RESOLVED Oracle diagnostic incidents.
- Immutable ORA evidence collected from `V$DIAG_ALERT_EXT`.
- Fleet-wide recent errors by database and Oracle instance.
- Alert-log collector health, including query failures and stale collection.
- Deliberate two-step acknowledge and resolve operations with transition
  history.

HARM is intentionally isolated from DAH, SQL Top Consumers, Current Sessions
and Blocking, and Operational Overview. The incident console is read-oriented;
its drilldown opens a separate action dashboard with auto-refresh disabled.
See [HARM Diagnostic Incidents](../configuration/harm.md) for security,
permissions, RAC coverage, and lifecycle behavior.

### Oracle Alerting Overview

File:

```text
docker-compose/grafana/dashboards/harry/oracle-alerting-overview.json
```

Purpose:

- Current firing, pending, no-data, and error states from Grafana Alerting.
- Latest collector health across every configured Oracle database.
- Failed or stale collectors requiring investigation.
- Allocated and maximum tablespace pressure, finite resource-limit pressure,
  and ASM capacity risks.
- Latest database identity, product version, Data Guard protection, and
  instance state.
- Current database CPU demand and PGA pressure across the monitored fleet.
- Normal Oracle alert instances that confirm rule evaluation.

This is a global operations dashboard. It intentionally has no
`source_database` variable: alert responders must see problems from every
monitored database without selecting one first. Database values in PostgreSQL
tables link to the corresponding database in Oracle Operational Overview.

The Alert list panels query Grafana's actual alert-rule state and are
authoritative for firing and pending status. PostgreSQL panels provide the
current investigation context; they do not independently reproduce Grafana's
pending durations, no-data handling, or silences. CPU and PGA pressure are
informational dashboard signals until representative alert thresholds have
been validated; Harry does not provision default alert rules for them.

[![Oracle Alerting Overview dashboard showing alert states, collector health, and Oracle capacity risks](/img/screenshots/alerting_overview.png)](/img/screenshots/alerting_overview.png)

_Oracle Alerting Overview dashboard with anonymized sample data. Select the
image to open it at full resolution._

### Oracle Operational Overview

File:

```text
docker-compose/grafana/dashboards/harry/oracle-operational-overview.json
```

Purpose:

- Collector success, freshness, duration, and errors.
- Per-database collector-duration trends and activity query timeout utilization.
- Current active/quarantined connection state and serialized DCD recovery-cycle
  duration and outcomes for the selected database.
- Stable database identity, Oracle product/version, database role, Data Guard
  protection, and instance state.
- Session and process utilization.
- Current SGA/PGA allocation and configured memory capacity.
- Tablespace used, allocated, and maximum capacity plus ASM capacity.
- Oracle resource-limit pressure.
- Reset-aware CPU and database-time demand, SQL and transaction rates, block
  activity, IOPS, I/O throughput, redo generation, and wait-class rates.
- Automatically detected Data Guard destination health, transport/apply lag,
  telemetry freshness, and managed recovery process state in a collapsible
  section. Standby-side panels require a configured and reachable standby
  database service.

Primary tables:

```text
oracle_database_status_samples
oracle_instance_samples
oracle_resource_limit_samples
oracle_tablespace_samples
oracle_asm_diskgroup_samples
oracle_system_counter_samples
oracle_wait_class_samples
oracle_dataguard_destination_samples
oracle_dataguard_lag_samples
oracle_dataguard_process_samples
harry_database_connection_state
harry_runtime_samples
oracle_scrape_status
oracle_latest_scrape_status
harry_latest_runtime_status
```

The dashboard uses native typed operational data. It does not query
`oracle_metric_samples`.

[![Oracle Operational Overview dashboard showing collector health, database state, capacity, and activity rates](/img/screenshots/operational_overview.png)](/img/screenshots/operational_overview.png)

_Oracle Operational Overview dashboard with anonymized sample data. Select the
image to open it at full resolution._

### Database Activity History (DAH)

File:

```text
docker-compose/grafana/dashboards/harry/database-activity-history.json
```

Purpose:

- Average active sessions by wait class.
- Database-level CPU-core and DB-time demand as a time-model reference.
- Top SQL by active samples.
- Top sessions by active samples.
- Activity by `SQL_ID`.
- Recent activity samples.
- Top wait events.
- Module/program activity.
- SQL-ID drilldowns to Oracle SQL Top Consumers for detailed workload, SQL
  text, and execution-plan analysis.

Primary tables:

```text
oracle_database_activity_samples
oracle_system_counter_samples
```

This dashboard is the AAS-style historical activity view. It intentionally uses
high-cardinality fields that should not be Prometheus labels. The database
time-model panel complements sampled activity but cannot attribute its CPU or
DB-time values to individual SQL statements, sessions, or wait classes.

[![Database Activity History dashboard showing average active sessions, top SQL, top sessions, and recent activity](/img/screenshots/dah.png)](/img/screenshots/dah.png)

_Database Activity History dashboard with anonymized sample data. Select the
image to open it at full resolution._

The `Activity Source` variable keeps `SESSION`, `ASH`, and migrated `LEGACY`
rows separate. `SESSION` is the default collector. `ASH` appears only when the
scraper was explicitly configured to use Oracle ASH and the operator accepted
responsibility for verifying Diagnostics Pack licensing.

### Oracle SQL Top Consumers

File:

```text
docker-compose/grafana/dashboards/harry/oracle-sql-top-consumers.json
```

Purpose:

- Top 20 SQL consumers for the selected time range, ranked by elapsed time,
  CPU time, User I/O wait, executions, buffer gets, disk reads, or elapsed time
  per execution.
- One-minute average database-time contribution for elapsed, CPU, User I/O,
  application, concurrency, and cluster time.
- One-minute average execution, row-processing, and parse-call rates.
- One-minute average buffer-get, disk-read, and direct-write rates.
- Category ranks, SQL efficiency indicators, and the dominant measured
  pressure for every top consumer.
- Available plan hashes, child cursors, parsing schemas, application modules,
  and cached execution-plan operations for the selected SQL ID.
- Complete `SQL_FULLTEXT` for the selected `SQL_ID`.

The top table is the entry point for statement-level troubleshooting. Use
`Rank SQL by` to change which SQL statements enter the Top 20; this changes the
PostgreSQL ranking before the limit rather than sorting a fixed result set in
the browser. `Elapsed Time` is the default. `Elapsed / Execution` preserves the
efficiency-outlier workflow and is supported by rows processed, buffer gets per
row, and disk reads per execution columns.

Each SQL ID occupies one Top 20 position. Harry calculates counter deltas
independently for each Oracle instance and plan, then combines them by SQL ID
to rank the statement's total database impact. Select a `SQL_ID` to populate
the detailed graphs, full SQL text, and plans below it. Select
`PLAN_HASH_VALUE` when a statement has multiple collected plans. The Selected
SQL Plan Hashes table reads child-cursor, schema, and module context from
`oracle_sql_cursor_metadata` only after a SQL ID is selected. The plan panel
displays the cached `GV$SQL_PLAN` operation tree, objects, optimizer estimates,
partition bounds, and predicates; it does not contain runtime `ALLSTATS`
values.

Plan-operation colors identify access and join methods for visual scanning;
they do not classify an operation as universally good or bad. Full application
table scans and Cartesian joins are red, index access is green, hash joins are
yellow, nested loops are blue, merge joins are orange, and sorts are purple.
Oracle fixed-table scans are not treated as application-table full scans.

The `review_signal` column highlights an initial investigation point:

- `CARTESIAN`: the operation or options contain `CARTESIAN`.
- `FULL SCAN`: a `TABLE ACCESS` operation has a `FULL` option.
- `TEMP`: the optimizer estimates non-zero temporary space.
- `HIGH ESTIMATE`: estimated cardinality is at least 100,000 rows, estimated
  bytes are at least 100 MiB, or optimizer cost is at least 10,000.

These are heuristics. Object size, selectivity, actual row counts, and workload
frequency still determine whether an operation is a performance problem.

The top table totals counter deltas over the selected dashboard range. Detail
graphs first divide each delta by the actual interval between PostgreSQL
samples, then average those rates into one-minute buckets. This avoids a
misleading sawtooth when a cumulative Oracle counter changes less frequently
than the scraper interval. A zero remains meaningful: no corresponding work
completed during that observation interval.

SQL text and plan details are collected on the bounded `performance.sqlPlans`
schedule. A top consumer can therefore appear before its detail is collected,
or after its Oracle cursor has aged out. The dashboard reports that state as
`Not collected or aged out` instead of hiding the SQL statistics.

[![Oracle SQL Top Consumers dashboard showing statement rankings, resource rates, SQL text, and execution plans](/img/screenshots/top_consumers.png)](/img/screenshots/top_consumers.png)

_Oracle SQL Top Consumers dashboard with anonymized sample data. Select the
image to open it at full resolution._

### Current Sessions and Blocking

File:

```text
docker-compose/grafana/dashboards/harry/oracle-sessions-and-blocking.json
```

Purpose:

- Current blocking impact summary and RAC-aware blocking-chain graph.
- Historical blocker-to-waiter timeline for the selected Grafana time range.
- Root, intermediate, and blocked-session identification with wait-event and
  application context.
- Current blocking-session details anchored to the latest scheduled
  collection.
- Current active SQL sessions.
- Visual grouping of current non-idle waiters by event.
- Active sessions ordered by current wait duration.
- Session inventory by user, module, and program.

Primary tables:

```text
oracle_session_samples
oracle_blocking_session_samples
oracle_scrape_status
```

This dashboard is the current-state triage view. Red graph nodes are root
blockers, orange nodes are blocked sessions that also block other sessions,
and yellow nodes are blocked leaf sessions. Node identity includes Oracle
instance and SID so RAC relationships remain unambiguous. The graph uses
enlarged nodes in a compact panel; use its zoom controls when a blocking chain
contains many sessions.

The blocking timeline reconstructs contiguous incidents from Harry's sampled
`GV$SESSION` blocking observations and shows the 20 most-observed RAC-aware
blocker-to-waiter and wait-event relationships. Colors identify Application,
Concurrency, Cluster, Configuration/Administrative, and other wait classes.
A green `No Locks detected` band means the selected window contains
successful scheduled collections but no blocking rows. A grey `No successful
collection data` band distinguishes missing collection evidence from a
confirmed lock-free window. The panel displays eight relationships per page
so labels and state text remain readable when many lock chains are present.

:::warning Sampled blocking history

This timeline is not an exact Oracle lock audit. Locks shorter than
`metrics.scrapeInterval` can be missed, incident boundaries are approximate to
the scheduled collection interval, and failed or missing collections appear as
gaps. Harry records `GV$SESSION` blocking relationships; it does not collect
the complete `GV$LOCK` inventory. Use Oracle diagnostic queries when exact
lock acquisition and release details are required.

:::

The current-state panels are anchored to the exact timestamp of the latest
scheduled collection inside the selected Grafana range. When blocking or user
sessions disappear, Harry displays the latest snapshot as empty instead of
falling back to older retained rows. `Wait s` is the duration of the session's
current wait, not SQL execution elapsed time. Historical active-session graphs
live in the DAH dashboard instead. The session inventory groups by status,
user, module, program, and origin machine so application-server session
distribution can be compared directly.

[![Current Sessions and Blocking dashboard showing active sessions, waiters, blockers, and session inventory](/img/screenshots/sessions_and_blocking.png)](/img/screenshots/sessions_and_blocking.png)

_Current Sessions and Blocking dashboard with anonymized sample data. Select
the image to open it at full resolution._

### Harry PostgreSQL Repository Health

File:

```text
docker-compose/grafana/dashboards/harry/harry-postgresql-repository-health.json
```

Purpose:

- Total repository size, estimated Harry row count, retained partitions, and
  oldest retained partition.
- Partition-aware storage by Harry dataset and day.
- Exact daily ingest counts by source Oracle database and dataset, plus
  estimated physical storage attribution by source database.
- Ingestion continuity, change against a seven-day baseline, and projected
  30-day repository storage.
- Current collector freshness, result counts, and collection errors.
- Scheduler lag, Oracle collection duration, PostgreSQL repository duration,
  total cycle pressure, missed intervals, and database completion counts.
- Per-database current connection state, current activity health, and selected-
  window attempts, failures, timeouts, duration, sample volume, and last
  failure so an unhealthy or recently recovered database can be isolated from
  aggregate activity-cycle pressure.
- Fleet-wide Dead Connection Detection queue size, per-target quarantine and
  recovery state, probe attempts, duration, and latest failure.
- PostgreSQL cache efficiency, partition-leaf catalog estimates, local table
  maintenance context, active long-running queries, and compact lock-wait
  visibility. Maintenance counters are explicitly identified as node-local
  because primary write and autovacuum statistics are not replayed to a
  Patroni replica.
- Current Grafana repository sessions and optional `pg_stat_statements`
  analysis of Harry repository reads. Separate rankings expose the slowest
  individual execution, the slowest repeatable average, and the highest
  cumulative workload, including rows, physical reads, and temporary writes
  per call.

Harry records successful PostgreSQL writes in the partitioned
`harry_repository_daily_ingest` table. It keeps one row per UTC day and source
database, with separate counters for each native dataset. These counters make
the per-database and per-dataset row panels exact without scanning retained
sample partitions or depending on PostgreSQL planner statistics.

Accounting is buffered and normally flushed every five minutes. A graceful
shutdown or HA leadership loss forces a final flush; an abrupt process or host
failure can lose up to five minutes of accounting, but does not lose the sample
rows already committed. Accounting begins after the version containing this
feature is deployed and is not backfilled for older retained data.

The **Scraper Runtime Pressure** section reads `harry_runtime_samples` and
`harry_latest_runtime_status`. It separates Oracle collection time from the
PostgreSQL repository phase and compares total cycle duration with the actual
configured interval. These panels expose increasing Oracle, network, host, or
PostgreSQL pressure before collectors time out or data becomes stale. Harry
does not use the measurements to throttle collection. Runtime trend panels use
the Grafana dashboard time range and adapt their PostgreSQL aggregation bucket
to Grafana's calculated interval.

The **Dead Connection Detection** section reads the small
`harry_database_connection_state` table. It shows every configured target's
current state and keeps unavailable databases visible while DCD retries them
serially. Probe-cycle duration and outcomes are also available as the
`dead_connection_detection` scheduler in runtime telemetry.

The **Activity Collection Reliability by Database (Selected Window)** table
uses the selected source databases and dashboard end time, but bounds history
to the latest six hours. `connection_state` is the current canonical DCD state,
while `activity_state` distinguishes current failure or suspension from a
`RECOVERED` database whose latest collection succeeded after failures in the
selected window. Attempts, failure percentage, and `last_failure_error` remain
window statistics. Startup and connection-suspension cycles remain included
because they represent missed activity collection. This diagnostic bound
prevents an accidental 30-day repository scan while retaining enough history
to identify intermittent and persistent offenders.

`sql_text_writes`, `sql_cursor_metadata_writes`, and
`sql_plan_operation_writes` count successful write candidates against their
deduplicated dictionaries. They are not the number of currently distinct
dictionary rows or necessarily physical updates: unchanged cursor metadata is
not rewritten more than once per UTC day. Physical storage by source database
remains an estimate: Harry distributes each partition's measured heap and
index bytes according to its exact per-database row shares, but PostgreSQL
pages and indexes are shared within that partition.

When Grafana uses a role that was granted access before newer Harry objects
existed, grant access after Harry creates them:

```sql
GRANT SELECT ON harry_repository_daily_ingest TO grafana;
GRANT SELECT ON harry_runtime_samples TO grafana;
GRANT SELECT ON harry_latest_runtime_status TO grafana;
GRANT SELECT ON oracle_sql_cursor_metadata TO grafana;
GRANT SELECT ON oracle_dataguard_destination_samples TO grafana;
GRANT SELECT ON oracle_dataguard_lag_samples TO grafana;
GRANT SELECT ON oracle_dataguard_process_samples TO grafana;
GRANT SELECT ON oracle_latest_dataguard_destination_samples TO grafana;
GRANT SELECT ON oracle_latest_dataguard_lag_samples TO grafana;
GRANT SELECT ON oracle_latest_dataguard_process_samples TO grafana;
```

For future Harry tables, a database owner can instead configure suitable
default privileges for the role that runs schema migration.

Historical query rankings require `pg_stat_statements` to be installed and
listed in `shared_preload_libraries`. The rest of the dashboard works without
the extension, and the **Query History** panel reports whether it is available.
`pg_stat_statements` does not retain `application_name`; use a dedicated Grafana
PostgreSQL role when historical Grafana-only attribution is required. Current
Grafana sessions are identified from `pg_stat_activity`.

The three historical rankings are cumulative since `pg_stat_statements` was
last reset and are local to the PostgreSQL server queried by Grafana; they do
not follow the dashboard time range and are not replayed between Patroni
members. **Slowest Individual Repository Reads** ranks each normalized query's
worst completed execution. **Slowest Repeatable Repository Reads** ranks mean
execution time after at least three calls. **Highest Total Repository Read
Workload** identifies sustained cumulative pressure. Queries cancelled by a
Grafana timeout are not guaranteed to enter completed-statement statistics;
use **Current Long-Running Repository Queries** while they are active and
PostgreSQL logs when investigating cancelled executions.

PostgreSQL core statistics do not expose host CPU consumption. Use the
platform's host-monitoring integration when CPU, memory, filesystem latency, or
other operating-system measurements are required.

#### Hot-standby recovery conflicts

The **Harry Collector Freshness and Results** and **Latest Samples by
Collector** panels read `oracle_latest_scrape_status`. Harry continuously
upserts this small current-state table. On a PostgreSQL hot standby, WAL replay
of updates and cleanup from the primary can conflict with a standby query and
cancel it with:

```text
ERROR: canceling statement due to conflict with recovery (SQLSTATE 40001)
```

This is normal PostgreSQL hot-standby conflict handling, not an invalid
dashboard query. The two panels are therefore placed in the collapsed **Latest
Collector State** section at the bottom of the dashboard. Grafana does not run
their queries until the section is expanded.

Harry does not change PostgreSQL recovery settings automatically. The correct
tradeoff is deployment-specific: preventing cleanup conflicts can increase
dead-row retention and primary bloat, while allowing queries to delay recovery
can increase standby replay lag. A monitoring product should not silently
choose either behavior for the PostgreSQL cluster.

Inspect the affected standby before changing its configuration:

```sql
SELECT
    pg_is_in_recovery(),
    pg_last_xact_replay_timestamp(),
    now() - pg_last_xact_replay_timestamp() AS replay_delay;

SELECT *
FROM pg_stat_database_conflicts
WHERE datname = current_database();

SHOW hot_standby_feedback;
SHOW max_standby_streaming_delay;
SHOW max_standby_archive_delay;
SHOW log_recovery_conflict_waits;
```

Possible operator-controlled solutions are:

- Leave the section collapsed and expand it only when current collector detail
  is required.
- Connect Grafana to the writable PostgreSQL primary, or use a separate primary
  datasource for dashboards that require mutable current-state tables.
- Enable standby feedback in the standby's `postgresql.conf` to prevent vacuum
  cleanup conflicts. Monitor dead tuples and table bloat on the primary.
- Increase the applicable standby delay in the standby's `postgresql.conf` so
  conflicting reads have longer to finish. Monitor replay lag and do not use an
  unlimited delay for an HA standby without accepting that consequence.

Example native PostgreSQL settings for a read-oriented standby are:

```conf
# On the standby only. Values are examples, not Harry requirements.
hot_standby_feedback = on
max_standby_streaming_delay = '60s'
max_standby_archive_delay = '60s'
log_recovery_conflict_waits = on
```

`max_standby_streaming_delay` applies to streaming WAL; the archive setting
applies while replaying archived WAL. Reload or restart PostgreSQL as required
by the setting and the local configuration-management system. See PostgreSQL's
[hot-standby conflict handling](https://www.postgresql.org/docs/current/hot-standby.html#HOT-STANDBY-CONFLICT)
and [replication settings](https://www.postgresql.org/docs/current/runtime-config-replication.html#RUNTIME-CONFIG-REPLICATION-STANDBY).

## Importing Manually

If you are not using the Compose provisioning files:

1. Create a Grafana PostgreSQL datasource.
2. Set its UID to `PostgreSQL`, or edit the dashboard JSON files to match your
   datasource UID.
3. Import the JSON dashboards from both directories under
   `docker-compose/grafana/dashboards/`.

## Required Data

The dashboards assume the scraper is writing these tables:

- `oracle_database_activity_samples`
- `oracle_sql_samples`
- `oracle_sql_cursor_metadata`
- `oracle_sql_texts`
- `oracle_sql_plans`
- `oracle_session_samples`
- `oracle_blocking_session_samples`
- `oracle_database_status_samples`
- `oracle_instance_samples`
- `oracle_resource_limit_samples`
- `oracle_tablespace_samples`
- `oracle_asm_diskgroup_samples`
- `oracle_system_counter_samples`
- `oracle_wait_class_samples`
- `oracle_scrape_status`
- `oracle_latest_scrape_status`
- `harry_repository_daily_ingest`
- `harry_runtime_samples`
- `harry_latest_runtime_status`

If a dashboard is empty, verify:

- `metrics.scrapeInterval` is configured.
- PostgreSQL `output.postgresql.url` is correct.
- the Oracle monitoring user can query the relevant `GV$` views.
- Grafana time range includes recently collected rows.

## Grafana Alerting

The Docker Compose stack also provisions PostgreSQL-backed starter alert rules
for collection freshness, Oracle connectivity, tablespaces, resource limits,
ASM, and collection and runtime pressure. See
[Grafana Alerting](/docs/configuration/grafana-alerting) for rule
deployment, contact points, and the required independent monitoring of the
scraper, PostgreSQL, and Grafana themselves.
