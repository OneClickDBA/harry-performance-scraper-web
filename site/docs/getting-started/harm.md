---
title: What Is HARM
sidebar_position: 5
---

# What Is HARM

HARM is the Harry Alert Resolution Manager. It turns Oracle `ORA-` errors into
**incidents that a human owns and closes**, instead of lines that scroll past
in a dashboard.

It exists because of a gap. Grafana is excellent at showing you that something
is happening. It has no idea whether anyone did anything about it.

## The problem

An Oracle alert log produces a stream of events. Some matter enormously, some
are noise, and the same fault often repeats hundreds of times in a minute.

Put that stream on a dashboard and you get a wall of red that answers the wrong
question. It tells you *what happened*. What a DBA on call actually needs to
know is:

- Is this the same problem as the forty lines above it, or a different one?
- Has anybody looked at this yet?
- Was it dealt with, or did it just stop scrolling?

Grafana cannot answer any of those, because a dashboard is a view over data. It
has no memory of who read it.

The usual answer is to bolt on another system: an alertmanager, a ticketing
integration, a plugin. That means another service to run, another thing to
authenticate, another dependency to patch — for what is, at heart, three
pieces of state: *seen*, *owned*, *closed*.

## What HARM does instead

HARM keeps that state in the database Harry already uses, and drives it from
Grafana panels you already have.

```
Oracle V$DIAG_ALERT_EXT  ──►  immutable evidence  ──►  incident  ──►  operator
   (what Oracle wrote)        (never modified)       (OPEN →        acknowledges
                                                   ACKNOWLEDGED     and resolves
                                                    → RESOLVED)      in Grafana
```

**Evidence** is a faithful copy of what Oracle wrote. It is never edited, and
it expires with Harry's normal retention like any other sample.

**An incident** groups repeated evidence of the same fault. It has a lifecycle,
it survives restarts, and it outlives the raw events it was built from.

**The operator** moves an incident through its states from a Grafana dashboard.
Every transition is recorded in an append-only history: who, when, from which
state to which.

No plugin. No extra service. No JavaScript. The dashboards are standard Grafana
panels running standard SQL against the same PostgreSQL datasource that Harry
already writes to.

## How a hundred errors become one incident

This is the part that makes HARM useful rather than merely different.

Oracle rarely reports a fault once. A single real problem can write hundreds of
alert-log lines. HARM groups them by what actually identifies the fault:

| Grouped by | Why |
| --- | --- |
| Database, instance, container | A fault on one instance is not a fault on another. |
| ORA code | Recorded exactly as Oracle wrote it. |
| Problem key | Oracle's own fault identity, when supplied. |
| First bracketed argument | Tells two faults apart when Oracle does not. |

That last row matters more than it looks. `ORA-00600` is not an error, it is a
*family* of errors. `ORA-00600 [kdsgrp1]` and `ORA-00600 [ktspgfblk3]` are
unrelated Oracle defects that happen to share a number. Grouping on the number
alone would merge them into one incident that a single click would close —
closing a problem nobody ever looked at.

HARM also reads cascades correctly. When Oracle writes:

```
ORA-00604: error occurred at recursive SQL level 1
ORA-01653: unable to extend table SCOTT.EMP in tablespace USERS
```

...the first line is a generic wrapper and the second is the actual problem.
HARM opens an incident for **each**, so the tablespace that just filled up is
not hidden behind a message that says nothing.

## The lifecycle

| State | Meaning |
| --- | --- |
| `OPEN` | Evidence requires attention. Nobody has looked yet. |
| `ACKNOWLEDGED` | An operator has seen it. It is not fixed. |
| `RESOLVED` | An operator explicitly closed it. Terminal. |

Resolution is deliberate, not accidental. Acting on an incident takes two
separate links: choose the action, then confirm it. Repeating or bookmarking
the final URL is harmless, because an already-applied transition reports that
it was already applied and records nothing new.

A fault that recurs **after** a resolution opens a fresh incident. Evidence
that merely arrives late, timestamped before the resolution, attaches to the
incident that was already closed rather than reopening it.

## What HARM is not

Being clear about this is part of the design.

- **It is not a replacement for alerting.** HARM provisions a Grafana alert
  rule that fires one instance per unresolved incident, but the notification
  path is still Grafana's.
- **It is not a security boundary.** The Grafana user recorded against an
  acknowledgement is supplied by Grafana, not proven to PostgreSQL. It is
  operational traceability, not an audit control. Grant the action functions
  only to trusted operators.
- **It is not file monitoring.** HARM reads `V$DIAG_ALERT_EXT` through SQL, so
  it needs Oracle to be up and answering. It cannot observe an instance that
  is completely down, and it is instance-local rather than cluster-wide.

## Enabling it

HARM is **disabled by default**, because `V$DIAG_ALERT_EXT` requires a grant
that a least-privilege monitoring user will not already have:

```yaml
harm:
  enabled: true
```

```sql
GRANT SELECT ON sys.v_$diag_alert_ext TO harry_monitoring;
```

The full reference — permissions, dashboards, RAC caveats, retention and
troubleshooting — is in
[HARM Diagnostic Incidents](/docs/configuration/harm).
