---
title: Preconfigured Operational Alerts
sidebar_position: 2
---

# Preconfigured Operational Alerts

The scraper repository supplies Grafana-managed alert rules in:

```text
docker-compose/grafana/alerting/oracle-operational-alerts.yaml
```

The rules evaluate PostgreSQL tables and views created by the scraper. Oracle
state rules run once per minute in the `Oracle operational alerts` group.
Repository-ingestion rules run every five minutes in the
`Harry repository ingestion alerts` group. Runtime-pressure rules run every
minute in the `Harry runtime pressure alerts` group. Data Guard rules run every
minute in the `Oracle Data Guard alerts` group. HARM unresolved incidents run
every minute in their own `HARM persistent Oracle diagnostic incidents` group.
A rule creates one alert
instance
for each returned Oracle database, tablespace, resource, or ASM diskgroup.

The supplied thresholds and pending periods are starting values. Review them
against local capacity policy, collection intervals, maintenance procedures,
and notification requirements before treating them as production policy.

## Alert Summary

| Alert | Condition | Pending | Severity |
| --- | --- | --- | --- |
| Oracle scraper data is stale | Latest connectivity result is older than 180 seconds | 1 minute | Critical |
| Oracle database connectivity failed | Latest connectivity collection failed | 2 minutes | Critical |
| Oracle tablespace usage is high | Tablespace usage is greater than 90% | 5 minutes | Warning |
| Oracle resource limit usage is high | A finite Oracle resource limit is greater than 85% utilized | 5 minutes | Warning |
| Oracle ASM diskgroup usage is high | ASM diskgroup usage is greater than 90% | 5 minutes | Warning |
| Oracle Data Guard destination is unhealthy | Destination reports an error or archive gap | 2 minutes | Critical |
| Oracle Data Guard lag or telemetry age is high | Transport lag, apply lag, or datum age exceeds 15 minutes | 5 minutes | Warning |
| Oracle Data Guard managed recovery is stopped | No MRP process is visible on a monitored physical standby | 2 minutes | Critical |
| Oracle activity collection is approaching its timeout | Latest activity query uses more than 80% of its configured timeout | 5 minutes | Warning |
| Harry scheduler cycle is approaching its interval | Total cycle duration uses more than 80% of its configured interval | 5 minutes | Warning |
| Harry PostgreSQL write is consuming too much of the scrape interval | Repository phase uses more than 50% of its configured interval | 5 minutes | Warning |
| Harry scheduler is delayed or missing intervals | Start lag exceeds 50% of the interval, or ticker intervals were missed | 2 minutes | Warning |
| Harry repository ingestion accounting is stale | No accounting flush for more than 15 minutes | 5 minutes | Critical |
| Harry SQL sample ingestion dropped sharply | Previous complete UTC day is below 20% of the prior seven-day average | 15 minutes | Warning |
| Harry repository ingestion increased sharply | Previous complete UTC day exceeds three times the prior seven-day average | 15 minutes | Warning |
| HARM unresolved Oracle diagnostic incident | A persistent HARM incident is OPEN or ACKNOWLEDGED | Immediate | Critical |

Grafana evaluates thresholds with a strict `greater than` comparison. A value
equal to the threshold is not yet firing.

The provisioned rules implement each condition with a `reduce(last)` expression
followed by a boolean Math expression. This form works across Grafana 9, 12,
and 13 while retaining the labels for each database, tablespace, resource, or
ASM diskgroup. Do not replace these expressions with the newer `threshold`
command when Grafana 9 must remain supported.

## Oracle Scraper Data Is Stale

This alert reads the latest `connectivity` row from the current-state table
`oracle_latest_scrape_status` and measures its age. It detects a scraper that
has stopped writing even when the last recorded collection was successful.
Complete absence of connectivity rows and PostgreSQL query errors are also
treated as alerting conditions.

Start with:

```sql
select
    source_database,
    collected_at,
    success,
    extract(epoch from (now() - collected_at)) as age_seconds,
    error_message
from oracle_latest_scrape_status
where collector = 'connectivity'
order by collected_at;
```

Confirm that the scraper process is alive, scheduled scrapes are still running,
and PostgreSQL accepts writes. Check scraper and PostgreSQL logs before
restarting either service. If `metrics.scrapeInterval` is intentionally close
to or greater than three minutes, increase the stale threshold accordingly.

## Oracle Database Connectivity Failed

This alert fires when the latest `connectivity` status has `success = false`.
It is separate from the stale alert: a failing scraper can continue recording
fresh connection failures.

Inspect `error_message` in `oracle_latest_scrape_status` and the scraper log.
Test the same connect descriptor and monitoring account outside the scraper.
Typical causes include DNS or routing failures, listener/service registration,
expired or locked credentials, wallet problems, database maintenance, and
connection-profile limits.

Resolve the underlying Oracle or network problem and verify that a newer
successful `connectivity` row replaces the failed result.

## Oracle Tablespace Usage Is High

This alert reads `oracle_latest_tablespace_samples` and creates one instance per
database and tablespace above 90%. It covers permanent and temporary
tablespaces.

Use the Oracle Operational Overview to distinguish sustained growth from a
temporary spike. Verify datafile autoextend, `MAXSIZE`, filesystem or ASM
capacity, and expected growth before adding space. For temporary tablespaces,
identify active work areas and abnormal spill activity before resizing.

The PostgreSQL source can be checked directly:

```sql
select *
from oracle_latest_tablespace_samples
where used_percent > 90
order by used_percent desc;
```

## Oracle Resource Limit Usage Is High

This alert reads `oracle_latest_resource_limit_samples`. It evaluates only
resources with a finite positive `LIMIT_VALUE`; Oracle resources reported as
`UNLIMITED` are excluded.

The alert commonly identifies pressure on `processes`, `sessions`, transaction
resources, or other instance limits exposed by `GV$RESOURCE_LIMIT`. Check the
affected `inst_id`, compare current and maximum utilization, and determine
whether the cause is expected concurrency, connection leakage, or an
undersized Oracle parameter before increasing the limit.

```sql
select *
from oracle_latest_resource_limit_samples
where not limit_unlimited
  and limit_value > 0
  and used_percent > 85
order by used_percent desc;
```

## Oracle ASM Diskgroup Usage Is High

This alert reads `oracle_latest_asm_diskgroup_samples` and fires above 90% used
capacity.

Check `usable_bytes` as well as total and free bytes. ASM redundancy, offline
disks, rebalance operations, and required mirror space can make usable capacity
more important than the simple used percentage. Confirm expected database
growth and recovery headroom before adding disks, moving files, or dropping
content.

```sql
select *
from oracle_latest_asm_diskgroup_samples
where used_percent > 90
order by used_percent desc;
```

## Oracle Data Guard Alerts

Data Guard alerts are created only when automatic discovery produces Data
Guard rows. Their `NoData` state is `OK`, so standalone databases do not create
false alerts.

**Oracle Data Guard destination is unhealthy** reports archive destination
errors and archive gaps from the latest destination sample. Inspect
`status`, `error_message`, `gap_status`, transport mode, and the remote database
name in **Data Guard Destinations and Configuration**. Validate listener and
service reachability, archive destination parameters, password files, redo
transport authentication, and missing archive logs.

**Oracle Data Guard lag or telemetry age is high** uses the greatest of
transport lag, apply lag, and source datum age. The default threshold is 900
seconds. Datum age is included because an unchanged old datum can otherwise
make a stale lag value appear healthy. Review redo generation, transport
throughput, archive gaps, standby I/O, and managed recovery.

**Oracle Data Guard managed recovery is stopped** reports a reachable physical
standby where no MRP process is visible. Confirm that apply was not stopped for
planned maintenance before starting managed recovery. A standby that rejects
Harry's configured connection, including one returning `ORA-01033`, is covered
by the existing connectivity alert rather than this rule.

Inspect the current repository state with:

```sql
select * from oracle_latest_dataguard_destination_samples;
select * from oracle_latest_dataguard_lag_samples;
select * from oracle_latest_dataguard_process_samples;
```

## HARM Unresolved Oracle Diagnostic Incident

This rule is provisioned in a separate HARM Grafana folder and returns one
alert instance per incident whose state is `OPEN` or `ACKNOWLEDGED`. It has no
time-window expiry and no pending delay. The incident ID, source database,
instance, container ID, and normalized ORA code are stable labels; occurrence
count, timestamps, state, and raw message text are intentionally not labels.

```sql
select
    incident_id,
    source_database,
    inst_id,
    con_id,
    ora_code,
    state,
    first_seen_at,
    last_seen_at,
    occurrence_count
from harm_incidents
where state in ('OPEN', 'ACKNOWLEDGED')
order by last_seen_at desc;
```

Open the **HARM - Oracle Diagnostic Incidents** dashboard, review every raw
event associated with the incident, correlate it with Oracle and host logs,
and correct the underlying fault. Acknowledge records that a trusted operator
has seen the incident but deliberately does not clear the alert. Resolve it
only after investigation; the separate action dashboard requires an explicit
confirmation and preserves transition history.

If the rule reports a datasource error, do not interpret that as resolution.
Check PostgreSQL, Grafana, and the HARM collector status in
`oracle_latest_scrape_status`. Complete Oracle outages can prevent the SQL
collector from reading new diagnostic events until connectivity returns.

## Runtime Pressure Alerts

The four runtime rules are early-warning signals. They use the configured
activity timeout and scheduler intervals stored by Harry, so changing
`performance.activity.queryTimeout`, `performance.activity.interval`, or
`metrics.scrapeInterval` does not require rewriting fixed alert thresholds.

**Oracle activity collection is approaching its timeout** compares each
database's latest successful `activity` duration with the configured activity
query timeout. Check the Oracle Operational Overview for the affected database.
Increasing duration can indicate Oracle CPU or concurrency pressure, network
latency, connection-pool delay, or a host scheduling problem. Investigate the
cause before increasing the timeout, because a larger timeout can hide pressure
while allowing the sampler to fall behind.

**Harry scheduler cycle is approaching its interval** compares scheduling lag,
Oracle collection, and repository work with the complete configured interval.
Use **Cycle Duration vs Configured Interval** and **Scheduler Phase Duration**
to identify which phase is growing.

**Harry PostgreSQL write is consuming too much of the scrape interval** isolates
the repository phase. Review PostgreSQL storage latency, pool saturation,
blocking locks, checkpoints, WAL pressure, partition creation, and retention
cleanup. The measurement covers all PostgreSQL work performed before the
scheduler can continue, not only the sample `INSERT` or `COPY` statement.

**Harry scheduler is delayed or missing intervals** reports scheduler start lag
above half an interval or a dropped ticker interval. Review the other runtime
signals together with process CPU scheduling, memory pressure, hypervisor or
container limits, long garbage-collection pauses, and scraper logs.

Inspect the latest state directly:

```sql
select *
from harry_latest_runtime_status
order by ha_scope, scheduler;
```

Use `harry_runtime_samples` with a bounded `observed_at` range for historical
analysis. The activity scheduler normally produces one row every two seconds,
so always include a time predicate. Harry intentionally does not throttle or
change intervals in response to these measurements; reducing diagnostic detail
during an incident would remove the evidence these alerts are intended to
protect.

## Harry Repository Ingestion Accounting Is Stale

Harry buffers native ingest counters and normally flushes them to
`harry_repository_daily_ingest` every five minutes. This alert fires when a
configured database has no successful accounting flush for more than 15
minutes. A database with no accounting row is also considered stale.

Start with:

```sql
select
    source_database,
    max(last_flushed_at) as last_flushed_at,
    now() - max(last_flushed_at) as accounting_age
from harry_repository_daily_ingest
group by source_database
order by last_flushed_at;
```

Confirm which Harry instance owns the HA advisory lock, then inspect its logs,
PostgreSQL connectivity, transaction failures, and the
**Repository Ingestion Continuity** panel. This alert complements collector
status: samples can be committed while a separate accounting flush is being
retried. An abrupt failure can lose up to five minutes of buffered accounting;
a persistent age beyond 15 minutes is not normal.

## Harry SQL Sample Ingestion Dropped Sharply

This rule compares the previous complete UTC day's `sql_sample_rows` with the
average of the preceding seven complete days. It fires below 20% of that
baseline, and only after at least four baseline days exist with an average of
at least 1,000 SQL rows per day.

Review the **Ingestion Change vs 7-Day Baseline** panel, SQL collector errors,
Oracle privileges, connectivity, configured intervals, and whether the source
database was deliberately idle or unavailable. Weekends, maintenance windows,
batch schedules, and workload migrations can cause legitimate changes. Tune or
disable this starter rule where the workload is not comparable by weekday.

## Harry Repository Ingestion Increased Sharply

This rule compares all recorded repository writes for the previous complete
UTC day with the preceding seven-day average. It fires above three times the
baseline, and only after at least four baseline days exist with an average of
at least 10,000 rows per day.

Use **Daily Recorded Rows by Dataset** to identify the dataset responsible,
then review scrape intervals, newly enabled collectors, added databases, and
actual Oracle workload changes. Check **Projected 30-Day Ingest Storage** and
retention capacity before accepting sustained growth. Like the SQL drop rule,
this is a trend signal rather than proof of a scraper fault.

The two baseline alerts use complete UTC days. They do not compare partial
current-day data with complete historical days. Accounting is not backfilled
when upgrading, so these rules remain quiet until enough post-upgrade history
has accumulated.

## Evaluation Errors And No Data

All supplied rules use `execErrState: Alerting`. A firing rule can therefore
represent an unavailable PostgreSQL datasource or invalid query rather than an
Oracle threshold breach. Inspect the alert instance reason and Grafana server
logs when the displayed value is absent.

Verify:

- the Grafana PostgreSQL datasource UID is `PostgreSQL`;
- alert query models use `type: postgres`; this is the native Grafana 9 plugin
  ID and a supported PostgreSQL plugin alias in Grafana 12 and 13;
- the datasource account can select the scraper tables and views;
- the datasource account can select `harry_repository_daily_ingest`;
- the datasource account can select `harry_runtime_samples` and
  `harry_latest_runtime_status`;
- PostgreSQL and Grafana can reach each other;
- schema auto-migration created the required latest-state views;
- the alerting provisioning file loaded without errors.

When an alert shows `Alerting (Error)` and annotation variables such as
`source_database` render as `<no value>`, Grafana did not receive a successful
query result. The instance contains only the rule's static labels, so this is
not evidence that the displayed Oracle threshold was breached. If every
supplied rule fails together, check the datasource UID, datasource plugin type,
PostgreSQL connectivity, and Grafana server log before investigating Oracle.
An `invalid command type ... 'threshold'` message means an older alert rule is
still loaded; deploy the current rules, which use `reduce` and `math`, then
restart Grafana or reload alert provisioning.

Availability rules treat no data as alerting because silence may mean that the
scraper never wrote connectivity state. Capacity rules treat no data as normal
because a database may legitimately have no ASM rows or no finite resource
limits. Collector failures remain visible through `oracle_scrape_status`.

## Changing The Rules

File-provisioned rules are managed from YAML and cannot be permanently edited
in the Grafana UI. Change thresholds, pending periods, labels, or no-data
behavior in `oracle-operational-alerts.yaml`, then restart Grafana or reload
alert provisioning through the Grafana Admin API.

Keep the rule queries and the Current Capacity Risks panel in Oracle Alerting
Overview aligned when thresholds change. The native Alert list remains the
authoritative source for firing, pending, no-data, and error state.

See [Grafana Alerting](../configuration/grafana-alerting.md) for provisioning,
notification, and independent monitoring requirements.
