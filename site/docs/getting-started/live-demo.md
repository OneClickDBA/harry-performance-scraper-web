---
title: "Live Demo: Grafana for Oracle Database"
sidebar_label: Live Demo
sidebar_position: 0
description: "Try Harry's live demo for Oracle Database performance history. Explore SQL, waits, sessions, and blocking in Grafana with PostgreSQL storage. No account required."
---

# Harry live demo for Oracle Database

Explore performance history for Oracle Database in Harry's public Grafana
demo. A running Harry deployment collects database activity, SQL statistics,
sessions, waits, and blocking information into PostgreSQL. Grafana dashboards
let you inspect that history and follow an investigation from database
activity to an individual SQL statement.

No account or local installation is required. Use the demo to evaluate Harry's
dashboards before deploying Oracle Database, PostgreSQL, Harry, and Grafana
in your own environment.

<div className="live-demo-cta">
  <a
    className="button button--primary button--lg live-demo-cta__button"
    href="https://demo.harryperformance.com"
    target="_blank"
    rel="noopener noreferrer">
    <span>Open the Harry live demo</span>
  </a>
</div>

## Explore the performance dashboards

The demo includes Harry's principal operational and troubleshooting views:

- Oracle Database Activity History (DAH)
- Oracle SQL Top Consumers
- Oracle Current Sessions and Blocking
- Oracle Operational Overview
- Oracle Alerting Overview
- Harry PostgreSQL Repository Health

Use Grafana's time-range controls, database selectors, SQL drill-downs, and
dashboard links to follow an investigation across the collected data.

The demo is a shared public environment. Its data, time ranges, database names,
and availability can change, and its observed workload must not be treated as a
production sizing baseline.

For dashboard descriptions, required PostgreSQL tables, and installation
instructions, continue with [Grafana Dashboards](./grafana-dashboards.md).

## Try an investigation

### Follow a workload change to SQL

Start with Database Activity History and choose a database and time range.
Look for a change in active sessions or wait classes, then use SQL Top
Consumers to examine the statements active during that period. Inspect the
available SQL statistics, SQL text, and captured execution plans.

The [From Spike to SQL](/use-cases/from-spike-to-sql) use case walks through
this investigation with screenshots. The demo workload varies, so the same
spike or statement may not be present when you visit.

### Explore session-sampled activity history

Use the activity dashboard to compare SQL and wait activity over time.
Harry's default activity collector samples `GV$SESSION`; Oracle's optional
ASH collector is a separate configuration choice with licensing requirements.
Read [Workload visibility without ASH](/use-cases/workload-visibility-without-ash)
for the collection approach and dashboard examples.

### Check collection health

Open the Oracle Alerting Overview and Harry PostgreSQL Repository Health
dashboards to inspect collection status and the repository. The
[stale ingestion use case](/use-cases/harry-monitoring-and-alerting) explains
how collection failures can be identified through Harry's monitoring data.
The public environment may be healthy when you visit; failures are not
guaranteed demonstration events.

## Demo limitations

The demo runs on a resource-constrained virtual machine. Each Oracle Database
instance is limited to one virtual CPU core, and the remaining components have
even smaller CPU allocations. As a result, the environment may occasionally
respond slowly, especially when several people are using it at the same time.

The demo is intended for exploring Harry's features and workflows, not for
performance testing or benchmarking. Thank you for your understanding.

## Deploy Harry in your environment

Follow the [quickstart guide](./basics.md) to deploy Harry, or review the
[collection model](./collection-model.md) for data sources, collection
intervals, and PostgreSQL retention. Use the
[dashboard guide](./grafana-dashboards.md) to configure Grafana against your
own repository.
