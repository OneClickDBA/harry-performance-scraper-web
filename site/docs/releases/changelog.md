---
title: Changelog
sidebar_position: 2
---

# Release Notes

List of upcoming and historic changes to the scraper.

### Unreleased

### 0.6.0, 2026-12-22

- Publish signed build provenance for every release artifact. The release
  workflow now attests the binary archives, the `SHA256SUMS` file and each
  container image digest through GitHub's native attestations, signed with the
  workflow's OIDC identity. Consumers can verify an artifact came from this
  pipeline with `gh attestation verify`, and image attestations are pushed to
  the registry alongside the image.
- Update `golang.org/x/net` to v0.64.0, which resolves six vulnerabilities
  reachable from Harry's own code: excessive CPU consumption in IDNA
  processing, an HTTP/2 HPACK encoder race, a double flow-control refund,
  excessive CPU consumption from repeated window changes, acceptance of
  malformed framing headers, and HTTP/2 memory exhaustion through Trailer
  headers.
- Run `govulncheck` in CI. It reports only vulnerabilities whose affected
  symbols are reachable from this code, covering the Go dependency graph that
  the Macaron scan does not analyse.
- Replace the single predefined Macaron policy with a repository policy
  covering every supply chain property the project currently satisfies. The
  previous policy verified one check out of eighteen, so it reported a pass
  while eight unrelated checks failed. Macaron now also resolves direct
  dependencies, scans on release tags, and publishes its Verification Summary
  Attestation.

- Tell the operator when HARM evidence has expired. Raw diagnostic events are
  dropped by partition retention while the incident survives, so an incident
  older than the retention horizon showed an empty Immutable Diagnostic
  Evidence panel that was indistinguishable from one that never recorded any.
  The panel now shows a summary row built from the counters the incident kept,
  including its occurrence count, the window it spanned, and the last recorded
  message.
- Add optional `harm.resolvedRetention` to delete resolved incidents once
  their raw evidence has already expired. It defaults to zero, which never
  deletes: an incident records who resolved it and when, which is audit
  evidence in its own right. An incident is removed only when it is resolved,
  older than the configured duration, and no evidence row still references it,
  so the dashboards can never be left pointing at a deleted incident.

- Fix the Oracle Current Sessions and Blocking dashboard showing stale or
  empty session panels after the session census moved to its own interval.
  Every session panel anchored its rows to the timestamp of the newest
  scheduled scrape, which was only valid while the census ran on every pass.
  A pass without a census left the lower half of the dashboard empty until a
  manual refresh happened to land on one, and Current Blocking Impact silently
  reported a longest blocked wait of zero instead of the real value. Session
  rows now follow the newest census that exists, while blocking rows keep
  following the scrape tick.

- Format Oracle SQL for reading in the Top Consumers dashboard. `GV$SQLSTATS`
  returns a statement as one long line, which the Selected SQL Full Text panel
  showed verbatim. A new `harry_format_sql` repository function breaks the
  statement before major clauses and indents its connectives. Formatting is
  presentation only and never alters the statement: string literals are
  protected by rewriting only the fragments outside them, so a literal
  containing `and` or `order by` is left intact, and a statement containing a
  line comment is returned exactly as Oracle stored it. The unmodified text
  remains in `oracle_sql_texts.sql_fulltext`. The function is pure and carries
  no elevated privileges; if it cannot be created the scraper logs a warning
  and keeps collecting.

- Let the HARM incident workflow continue after an acknowledgement. Available
  actions were offered only while the dashboard was in its initial view step,
  so acknowledging an incident emptied both action panels and resolving it
  meant returning to the incident list and re-entering. Resolve is now offered
  directly after an acknowledgement, while acknowledge is not offered again
  and a resolved incident offers nothing.

- Grant the Grafana datasource role its privileges from Harry, through the new
  `output.postgresql.grafanaRole` setting, instead of relying on a one-time
  manual step. The HARM schema revokes `EXECUTE` on the acknowledge and resolve
  functions from `PUBLIC`, and nothing granted it back, so a datasource that
  was no longer the schema owner could read incidents but failed to action
  them. Grants are reapplied on every migration, which also covers tables
  added by a later release. Only the two action functions are granted, by
  signature, and tables are granted `SELECT` only. The role must already
  exist; Harry refuses to start if it does not.

- Batch HARM evidence writes. The collection window deliberately overlaps the
  previous one, so most events in a pass are already stored, and discovering
  that one statement at a time cost a round trip per duplicate. During an
  alert-log storm that meant thousands of serialized round trips inside a
  single transaction. Inserts and incident links now use `pgx.Batch`, and the
  incident bookkeeping runs only for rows that actually inserted.
- Report HARM collector runtime telemetry, which was the only scheduler
  emitting none. Each cycle now records scheduling lag, duration, missed
  intervals, databases attempted and succeeded, events stored and errors, so
  HARM appears alongside the other collectors on the runtime dashboards. The
  cycle is also rescheduled from completion rather than on a fixed ticker, so
  a fleet-wide pass that outruns the configured interval can no longer queue a
  catch-up burst across every database.
- Add a HARM Diagnostic Collection section to the Harry PostgreSQL Repository
  Health dashboard, between the Dead Connection Detection and Latest Collector
  State sections. It shows per-database collector state with scan lag against
  the durable checkpoint, plus the duration of the most recent HARM cycle.

- Open one HARM incident per Oracle error reported in a diagnostic message
  instead of only the first. Oracle routinely logs a cascade in a single
  alert-log entry, such as an `ORA-00604` wrapper around the `ORA-01653` that
  actually caused it, and the previous behaviour filed the entry under the
  generic wrapper and discarded the error an operator needed to act on.
  Evidence now links to incidents many-to-many through the new partitioned
  `harm_incident_events` table, while the event row remains a faithful copy of
  what Oracle wrote. `oracle_diagnostic_alert_events.incident_id` still names
  the first incident of the message, so existing queries keep working and no
  historical data has to be migrated. Arguments are attributed to the code
  they follow, so an inner `ORA-00600` argument list is no longer credited to
  the error that wraps it. At most ten faults are taken from one message.

- Collect Oracle error codes that are not five digits long. The HARM alert
  filter required exactly five, so `ORA-600`, `ORA-7445` and every other short
  form Oracle writes were silently dropped before collection rather than
  arriving without a code. Codes are now recorded exactly as Oracle wrote
  them: an alert log containing both `ORA-600` and `ORA-00600` produces two
  incidents, because the two spellings are not assumed to be one fault.
- Separate faults that share an ORA code when Oracle leaves `PROBLEM_KEY`
  null, using a fault signature derived from the first non-empty bracketed
  argument in the message. `ORA-600 fuck you` and
  `ORA-600 fuck you [sigsev] [stack]` are now distinct incidents, while a
  storm of one fault still groups into a single incident until a human
  resolves it. Only the first argument is used, so volatile addresses and
  program counters in later arguments do not open an incident per line.
  `problem_key` keeps Oracle's own value unmodified; the derived value is
  stored separately in `fault_signature`.

- Give the Docker Compose stack a dedicated least-privilege PostgreSQL role
  for Grafana instead of reusing the Harry schema owner. **Existing
  repositories need one manual step:** PostgreSQL entrypoint scripts only run
  on an empty data directory, so run
  `docker compose exec -T postgres bash
  /docker-entrypoint-initdb.d/10-harry-grafana-role.sh` once, or the HARM
  dashboards fail with `role "harry_grafana" does not exist`. The script is
  idempotent and grants existing tables and functions directly. The owner account is
  a superuser in that stack, so a dashboard could previously change incident
  state directly and the `SECURITY DEFINER` design of the HARM action
  functions had no effect, because the definer and the caller were the same
  role. Configure the new role with `GRAFANA_DB_USER` and
  `GRAFANA_DB_PASSWORD`.
- Include the Oracle problem key in HARM active incident identity.
  `ORA 600 [kdsgrp1]` and `ORA 600 [ktspgfblk3]` are unrelated defects that
  share an error number; they previously merged into a single incident that
  one acknowledgement closed. Error numbers without a problem key group as
  before. The superseded identity index is dropped and replaced during
  migration.
- Retry a HARM occurrence whose active incident was resolved by an operator
  mid-collection, instead of failing the whole write. The batch previously
  rolled back, so the diagnostic events were not stored and the scan
  checkpoint did not advance until the next cycle.

- Collect the full `GV$SESSION` census on its own
  `performance.sessions.interval`, which defaults to one minute instead of
  running on every scrape. The census is demographic data: waiting sessions are
  already sampled every two seconds by `performance.activity`, and
  per-instance session counts come from the operational collector. Databases
  with large connection pools previously wrote millions of idle-session rows
  per day. Blocking sessions are unaffected and are still collected on every
  pass. Set `performance.sessions.enabled: false` to disable the census.
- Fix a read lock and Oracle cursor that leaked when a query returned
  successfully in the same instant its deadline expired. The metric, SQL,
  session, blocking-session and SQL execution plan scrapes returned without
  releasing the lock, which permanently prevented Dead Connection Detection
  from rebuilding that database's connection pool.
- Shut down cleanly before honoring `RESTART_INTERVAL`. The periodic restart
  replaced the process image from a goroutine, severing in-flight PostgreSQL
  writes and skipping both the buffered telemetry flush and the release of
  PostgreSQL HA leadership. It now follows the same path as SIGTERM, and
  reports a failure to resolve the executable instead of panicking.
- Bound Oracle ASH catch-up to one window per pass. After a long PostgreSQL
  outage the activity sampler read every ASH row since its last watermark in a
  single unbounded query. It now replays history in bounded windows using the
  same scan-window rule as the HARM collector, and advances its watermark only
  after reading a window completely.
- Match the zero-result scrape error by sentinel so `ignoreZeroResult` keeps
  matching once the error has been wrapped or joined. Current behavior is
  unchanged.

- Remove the misleading TOTAL footer from HARM Incident Action's immutable
  diagnostic evidence table.
- Tint HARM ORA-event rows by the incident's current state (open,
  acknowledged, or resolved) and leave the Action cell blank for resolved
  incidents.
- Give the HARM alert-log collector health table half of the dashboard's top
  row, with the three incident counters sharing the other half.
- Compact columns in the HARM incident and ORA-event tables so the Action links
  are easier to reach, and rename the incident panel to "ONGOING Diagnostic
  incidents".
- Label PostgreSQL scrape-batch write logs with the scheduler, or with the
  collector and database for per-database HARM writes. Clarify that the logged
  duration measures collection time, not PostgreSQL write time.
- Remove misleading numeric TOTAL footers and `con_id` columns from the HARM
  incident and ORA-event tables. Add a prominent rightmost Action link for
  incident investigation, with resolved incidents labeled as history views.
- Shorten PostgreSQL write-summary logs by omitting zero-valued sample and
  error counters; retain duration and show nonzero errors even without samples.
- Hide HARM Incident Action acknowledge, resolve, and confirmation links when
  the selected incident does not exist or is no longer in an actionable state.
- Add optional HARM (Harry Alert Resolution Manager) diagnostic incident
  management. Collect bounded incremental ORA events from
  `V$DIAG_ALERT_EXT` every two minutes, preserve immutable partitioned evidence,
  group repeated events into persistent incidents, retain audited lifecycle
  transitions, and expose deliberate idempotent acknowledge/resolve functions.
  Provision two isolated HARM dashboards plus one Grafana alert instance per
  unresolved incident; no performance or operational dashboard is changed.
  Require testing or explicitly granting `SELECT` on
  `SYS.V_$DIAG_ALERT_EXT`; make the container grant script stop on SQL*Plus
  errors instead of silently continuing. Use an explicit dashboard query value
  for "All databases" so empty unresolved-incident views remain compatible
  across Grafana versions.
- Provision Harry and HARM dashboards into their corresponding Grafana folders
  instead of leaving them in the General dashboard folder.

- Remove the inherited Oracle alert-log JSON file exporter and its ambiguous
  `log.destination`, `log.interval`, `log.disable`, and `log.perDatabaseFiles`
  settings. The `log` section now controls only Harry process log level and
  format.
- Expand the Harry PostgreSQL Repository Health dashboard with separate
  `pg_stat_statements` rankings for worst individual execution, worst
  repeatable average, and highest cumulative read workload. Add per-call row,
  physical-read, and temporary-write indicators; compact current lock waits;
  and remove low-value connection-state, database-workload, and largest-index
  panels.
- Make repository table health useful on both PostgreSQL primaries and Patroni
  replicas. Use partition-leaf catalog estimates and physical allocation,
  identify the queried repository role, and label dead-row and maintenance
  timestamps as node-local statistics that are not replayed to replicas.

### 0.5.0, 2026-10-26

- Fix the DAH `Top SQL_ID Activity Over Time` drilldown so it passes the
  selected SQL ID to Top Consumers instead of Grafana's query-frame name.

- Add independent Dead Connection Detection. Quarantine unavailable Oracle
  targets in a deduplicated in-memory queue, remove all reconnect work from
  normal collectors, and retry queued databases strictly one at a time on a
  fixed five-minute interval. Persist current connection state, probe history,
  recovery timing, and DCD scheduler pressure for the Operational Overview and
  Repository Health dashboards. This also allows configured physical standby
  services without Active Data Guard to join collection automatically after a
  switchover or failover makes them usable.

- Separate current DCD connection state, current activity health, and selected-
  window reliability in Repository Health. Databases that are currently active
  after an earlier failure now show `RECOVERED` instead of the ambiguous
  `DEGRADED`, while startup and suspended cycles remain visible in the failure
  totals.

- Add automatic Data Guard monitoring to the one-minute operational collector.
  Detect configured Data Guard membership without per-database configuration,
  retain destination health, standby lag/freshness, and managed recovery state
  in dedicated partitioned datasets, and expose the information in a
  collapsible Operational Overview section. Standalone databases only perform
  the discovery query; standby-side telemetry requires a configured, reachable
  standby service.

- Add origin machine to the Current Sessions and Blocking session inventory,
  grouping session counts by user, module, program, and machine so imbalanced
  application-server connection distribution is visible.
- Enlarge session nodes and reduce unused vertical space in the Current
  Blocking Chains graph, keeping complex chains navigable with Grafana's zoom
  controls.
- Add a sampled blocker-to-waiter State timeline to Current Sessions and
  Blocking. Reconstruct contiguous incidents from scheduled collections,
  preserve collection gaps, classify regions by wait class, and cap the panel
  at the 20 most-observed relationships without adding Oracle collection or
  PostgreSQL storage. Empty windows distinguish successful lock-free
  collections from windows with no successful collection data. Fixed
  wait-class colors and eight-row pagination keep lock chains visually stable
  and readable.
- Add Oracle SQL Top Consumers drilldowns to every SQL-ID surface in the DAH
  dashboard. Links preserve the selected source database and dashboard time
  range, including SQL-ID links from the activity time series.
- Consolidate the Oracle SQL Performance overview into Oracle SQL Top
  Consumers. Add a compact `Rank SQL by` selector for elapsed time, CPU time,
  User I/O wait, executions, buffer gets, disk reads, and elapsed time per
  execution; apply the selected ranking before the Top 20 limit; retain SQL
  efficiency indicators in the existing table; and retire the duplicate
  provisioned dashboard without increasing dashboard height.
- Reorganize Oracle Operational Overview so database identity, instance state,
  and memory allocation share a compact top row. Move collector status,
  collector duration, and activity timeout pressure into a dedicated
  collapsible collection-information section at the bottom of the dashboard.
- Add a current blocking-impact summary and RAC-aware blocker-to-waiter Node
  Graph to Current Sessions and Blocking. Replace the wait-event table with a
  visual gauge, clarify that wait duration is not SQL execution time, and
  anchor every current-state panel to the latest scheduled collection so an
  empty snapshot cannot display stale retained sessions or blockers.

### 0.4.0, 2026-10-16

- Add stable database identity and product/version metadata, Data Guard
  protection state, observed SGA/PGA allocation, current tablespace allocation,
  and instance-level `DB CPU`, `DB time`, IOPS, and I/O byte counters. Collect
  the four enrichment domains independently so a missing grant or unsupported
  source leaves existing operational telemetry available, and persist the new
  fields in nullable, retention-managed PostgreSQL columns.
- Use the new telemetry in the Operational Overview, DAH, and Alerting Overview
  dashboards. Separate SQL, transaction, block, redo, IOPS, and throughput
  rates by unit; expose database CPU and DB-time demand, stable identity, Data
  Guard protection, current instance memory, and allocated versus maximum
  tablespace pressure. Keep the new fleet CPU/PGA indicators informational
  until representative alert thresholds have been validated.
- Make the Docker Compose scrapers monitor each Oracle test CDB through its
  root service using a dedicated common monitoring user with
  `CONTAINER_DATA=ALL`. This exposes instance-level `CON_ID = 0` CPU and I/O
  counters while preserving visibility of workloads running in `FREEPDB1`.
- Add a fleet-wide activity reliability table to the Repository Health
  dashboard. Rank databases by current state, failures, timeouts, duration,
  sample volume, and latest error over the selected range, with a six-hour
  safety bound for the high-frequency scrape-status table.
- Isolate unavailable Oracle targets with a per-database connection circuit
  breaker. Treat every failed connectivity probe as a backoff condition,
  suspend high-frequency activity queries until connectivity recovers, retain
  fresh failed collector state for dashboards and alerts, and continue
  collecting healthy databases without requiring operators to remove stopped
  databases from configuration.
- Correct SQL consumer ranking for CDB-root collection. Aggregate
  `GV$SQLSTATS` contributions into one sample per instance, SQL ID, and plan;
  make Top Consumers and SQL Performance collapse retained duplicate
  container rows before calculating deltas; and treat decreasing cumulative
  counters as a new baseline instead of re-adding the complete value. This
  removes false Oracle-internal top consumers while retaining genuine Oracle
  and application workload in the same ranking.
- Make the Repository Health daily dataset-volume panel unstacked and
  logarithmic. It now exposes relative collector volume and independent
  changes instead of visually duplicating the stacked source-database total.
- Show the active Harry scraper and the PostgreSQL endpoint queried by Grafana
  at the top of the Repository Health dashboard. Include HA scope, heartbeat
  freshness, primary/replica role, and replica replay delay so a stale Patroni
  read endpoint is immediately visible.
- Change the Database Activity History dashboard default time range from 30
  minutes to three hours. Other dashboards retain their existing defaults.
- Reorder the Database Activity History dashboard to follow the OEM ASH
  Analytics visual flow: database CPU and DB time, average active sessions by
  wait class, SQL activity over time, and then the Top SQL and Top Sessions
  rankings. All lower panels retain their existing order.

### 0.3.1, 2026-10-09

- Add child-cursor, parsing-schema, and module context to the Top Consumers
  selected-SQL plan summary using the existing bounded `GV$SQL` detail pass.
  Store the context once per cursor/plan identity in
  `oracle_sql_cursor_metadata`, avoid unchanged updates more than once per UTC
  day, and remove expired metadata in small indexed batches. Broad SQL
  Performance rankings continue to query `oracle_sql_samples` directly so
  contextual enrichment is performed only after a SQL ID is selected.
- Make the latest tablespace, resource-limit, and ASM diskgroup views resolve
  the exact current operational collection through `oracle_latest_scrape_status`
  with a 24-hour freshness bound. This prevents Operational Overview panels and
  alerts from scanning retained history and reduces hot-standby recovery
  conflicts when Grafana reads from a PostgreSQL replica.

### 0.3.0, 2026-09-25

- Include the single-database and multi-database sample configuration files in
  every GitHub Release binary archive.
- Make all Scraper Runtime Pressure TimeSeries panels honor the complete
  Grafana dashboard time range instead of imposing an additional 24-hour cap.
- Add partitioned Harry runtime telemetry and current state for activity and
  scheduled cycles. Record scheduler lag, Oracle collection duration,
  PostgreSQL repository duration, configured limits, missed intervals,
  database completion, sample counts, and errors without additional Oracle
  queries or automatic throttling. Add Operational Overview and Repository
  Health panels plus Grafana early-warning alerts for query-timeout, cycle,
  repository-write, and scheduler pressure.
- Add detailed PostgreSQL startup diagnostics around repository connectivity,
  schema migration, latest scrape-status conversion and backfill, and retention
  cleanup. Identify repository and HA sessions through distinct default
  PostgreSQL application names to simplify lock and wait investigation.

### 0.2.2, 2026-08-31

- Make Oracle troubleshooting tables easier to scan with consistent display
  labels and compact widths across DAH, SQL Performance, Top Consumers, and
  Sessions and Blocking. Move SQL plan availability beside the Top Consumers
  ranking columns and highlight whether plans are available. Standardize the
  shared Database and instance labels in operational and repository views.
- Add a Grafana-only Harry PostgreSQL Repository Health dashboard covering
  partition-aware storage, collector freshness, PostgreSQL workload and
  maintenance, sessions, locks, current Grafana activity, and optional
  `pg_stat_statements` query history. Keep the high-churn latest-collector
  panels in a collapsed bottom section and document PostgreSQL hot-standby
  recovery conflicts and operator-controlled mitigation tradeoffs.
- Add partitioned native repository-ingestion accounting with exact daily
  per-source and per-dataset write counters, five-minute buffered updates, and
  forced graceful-shutdown flushing. Use it for storage attribution, ingestion
  continuity, seven-day change detection, and 30-day storage projection panels.
  Provision alerts for stale accounting, sharp SQL-ingestion drops, and sharp
  repository-ingestion growth.
- Consolidate identical ASM diskgroup capacity observations across databases
  in the global Alerting Overview dashboard and provisioned Grafana alert, so
  databases sharing ASM do not produce duplicate rows or duplicate alerts.

### 0.2.1, 2026-08-13

- Replace the unbounded `oracle_latest_scrape_status` view with a small
  transactionally maintained current-state table keyed by database and
  collector. Backfill it during upgrades and use it for Grafana dashboards,
  alert evaluation, and SQL Exporter reads without scanning retained history.
- Stop the DAH Average Active Sessions panel from drawing lines across periods
  with no activity samples, so idle or unavailable intervals remain visible as
  gaps instead of misleading interpolation.
- Serialize and pace godror physical OCI connection creation across all Oracle
  pools. This prevents synchronized pool expiration or reconnect attempts from
  entering `dpiConn_create` concurrently and aborting the process with native
  heap-corruption errors; established connections and queries remain
  concurrent.
- Add default-enabled active/standby operation using PostgreSQL advisory-lock
  leader election with human-readable scopes, writable-primary validation,
  multi-host connection support, and distinct `/healthz` and `/readyz`
  endpoints. Standbys avoid Oracle and write-pool initialization; leaders exit
  non-zero on leadership loss for clean service-manager restart. Document that
  PostgreSQL quorum and fencing remain mandatory to prevent split brain.
- Run two Harry instances in the Docker Compose test stack, expose their
  liveness/readiness endpoints on ports `9161` and `9162`, and document a
  repeatable kill, takeover, and standby-rejoin test.
- Assign ownership of Harry and its original components to Jorge Holgado, with
  commercial support provided under the OneClickDBA brand.
- Add signed-tag GitHub Releases with checksummed `go-ora` and `godror`
  binaries, plus multi-architecture Oracle Linux 8/9 images published to GitHub
  Container Registry. Derive release versions from tags and identify untagged
  builds as `0.0.0-dev`.
- Rename the project to **Harry - Performance Scraper for Oracle Database**,
  including the `harry-scraper` executable and service, GitHub repositories,
  container images, Go module, Kubernetes objects, configuration paths, Oracle
  client identifier, Grafana alert labels, and release archives.
- Rename the default PostgreSQL database and role to `harry_monitoring`.
- Replace the unavailable Oracle attribution-helper process with a reproducible
  `go-licenses` pipeline that generates notices for every released driver and
  operating-system variant and verifies the committed inventory in CI.
- Promote standard Oracle operational measurements from the optional generic
  definition pack into default-enabled native collectors and typed,
  daily-partitioned PostgreSQL tables for database state, instance load,
  resource limits, tablespaces, ASM, system counters, wait classes, and system
  metrics.
- Add reset-aware interval deltas and stable PostgreSQL rate/latest-state views
  for efficient Grafana dashboards and alert evaluation.
- Persist per-database connectivity and collector success, duration, sample
  count, and errors in `oracle_scrape_status`, including failed scrapes that
  produce no Oracle measurements.
- Add an Oracle Operational Overview dashboard and provisioned Grafana alerts
  for stale collection, connectivity, tablespace, resource-limit, and ASM
  pressure without requiring Prometheus.
- Add a global Oracle Alerting Overview dashboard with authoritative Grafana
  alert lists, cross-database collector health, stale-collector detection,
  capacity risks, database state, and direct investigation links. Link
  provisioned alert rules to their relevant context panels.
- Use the cross-version `postgres` datasource type in provisioned alert
  queries. It is native in Grafana 9 and retained as a PostgreSQL alias in
  Grafana 12 and 13, preventing evaluation-error alerts with missing query
  labels.
- Use portable Reduce and Math alert expressions instead of the newer Threshold
  command, preserving labeled alert instances across Grafana 9, 12, and 13.
- Document the critical requirement for an independent external availability
  check of the scraper, PostgreSQL, Grafana, and notification path, because a
  failed monitoring stack cannot alert on its own failure.
- Remove the superseded `oracle-operational-metrics.toml` and YAML files from
  images and release archives; `oracle_metric_samples` remains available only
  for user-defined additional metrics.
- Rank bounded SQL text and plan candidates by elapsed-time deltas accumulated
  from frequent `GV$SQLSTATS` samples instead of cumulative cursor lifetime,
  combining RAC instances and plan hashes by SQL ID.
- Split SQL troubleshooting into a four-category Oracle SQL Performance
  overview and a linked Oracle SQL Top Consumers dashboard with top-20 ranking,
  detailed time, workload and I/O graphs with fixed series colors, smooth
  DAH-style area rendering, and one-minute rate averaging that removes
  counter-update sawteeth without changing the stored samples. Include full SQL
  text and cached plans in the same drilldown.
- Add deterministic access, join, and sort colors to the Top Consumers
  execution-plan table, plus review signals for full scans, Cartesian joins,
  temporary-space estimates, and unusually large optimizer estimates.
- Serialize additional metric queries per database to prevent simultaneous OCI
  connection creation when pooled connections reach their maximum lifetime.
- Calculate the `GV$SQLSTATS.LAST_ACTIVE_TIME` lookback from each monitored
  database's `SYSDATE`, avoiding cross-time-zone SQL collection gaps, and remove
  the unsafe process-wide `ORA_SDTZ` recommendation for multi-database setups.
- Remove redundant source-database columns from Grafana table panels while
  retaining the dashboard-level database filters and internal query joins.
- Make Oracle ASH collection explicitly opt-in and default activity analytics
  to independent two-second `GV$SESSION` sampling. Persist the activity source
  and represented duration, use duration-weighted AAS calculations, and warn
  operators that enabling ASH requires them to verify Diagnostics Pack
  licensing.
- Move frequent SQL counter collection to recently active `GV$SQLSTATS` rows so
  short, high-frequency statements remain diagnosable without appearing in a
  session sample. Fetch `SQL_FULLTEXT` and child-plan identities only through
  the bounded, slower SQL detail pass.
- Add bounded, interval-controlled `GV$SQL_PLAN` collection for top SQL cursors,
  deduplicate plan operations in `oracle_sql_plans`, retain plans while they are
  referenced by SQL samples, and expose selected execution plans in the Oracle
  SQL Performance dashboard.
- Replace `metrics.default` and `metrics.custom` with one optional ordered
  `metrics.definitions` list. Native SQL, session, blocking, and DAH collection
  now runs without any generic metric definition file.
- Rename the supplied metric pack from `default-metrics.*` to
  `oracle-operational-metrics.*`, stop embedding it as a fallback, and remove
  its duplicated high-cardinality `top_sql` definition.
- Document the boundary between native typed performance collectors and
  additional SQL-derived metrics stored in `oracle_metric_samples`, including
  PostgreSQL cardinality and retention considerations.
- Normalize Oracle SQL text into `oracle_sql_texts`, collect complete
  `SQL_FULLTEXT` once per source database and SQL ID, and expire unreferenced
  text with the global PostgreSQL retention policy. The SQL Performance
  dashboard keeps short previews and adds a full-width selected-SQL text panel.
- Rename the project runtime to scraper terminology, including Go types, the default binary name, Docker targets, sample manifests, and active documentation.
- Replace the Prometheus scrape endpoint runtime with scheduled Oracle metric collection that writes neutral metric samples to PostgreSQL using batched `COPY` inserts.
- Add PostgreSQL output configuration, schema auto-migration for scrape summaries and metric samples, and example configuration entries.
- Remove Prometheus collector, logging, web toolkit, and client dependencies from the scraper code.
- Add PostgreSQL to the Docker Compose test stack and configure the scraper examples to write to it.
- Build the Docker Compose scraper service from the local fork image instead of Oracle's published Prometheus endpoint image.
- Add direct Oracle performance scraping for `GV$SQL`, `GV$SESSION`, and blocking sessions, with dedicated PostgreSQL tables and a starter Grafana dashboard backed by PostgreSQL.
- Add PostgreSQL Grafana dashboard filters and live `SQL_ID` panels for currently active Oracle sessions.
- Preserve available Oracle performance samples when one of the SQL, session, or blocking-session queries fails.
- Document the Oracle PDB scope of monitoring users and the additional `GV_$SQL` permission required for SQL performance samples.
- Pass explicit Go build arguments through the local Compose image build for compatibility with Podman builds.
- Add PostgreSQL activity-history storage and a dedicated DAH Grafana dashboard.
- Split Docker builds into a reusable `build-deps` stage and wire the local compose build to reuse that dependency image cache.
- Include collected Database Activity History samples in the aggregated PostgreSQL write payload.
- Replace the scrape-summary parent table with daily range-partitioned PostgreSQL sample tables and create partitions on demand before writing samples.
- Add a single PostgreSQL sample retention setting that drops expired daily partitions across all sample tables.
- Add per-database `connMaxIdleTime` for Oracle connections so idle pooled sessions can be recycled before database profile `IDLE_TIME` kills them.
- Remove the duplicated raw JSON payload from `oracle_metric_samples` to reduce PostgreSQL storage usage.
- Remove DAH-overlapping activity history panels from the Oracle DB Performance Grafana dashboard.
- Add DAH Grafana drilldowns for top wait events and module/program activity.
- Change the DAH SQL_ID activity panel to a stacked top-SQL timeline using interval buckets and total/max legend values.
- Add a PostgreSQL-backed Oracle SQL Performance Grafana dashboard for high-cardinality SQL diagnostics.
- Refactor the Oracle DB Performance Grafana dashboard into a current sessions and blocking dashboard.
