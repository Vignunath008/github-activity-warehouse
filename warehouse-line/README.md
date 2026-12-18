# Warehouse Line

**Live:** https://warehouse-line.vercel.app

A playable, animated guide to this pipeline. GitHub events fly through an ingest machine into a
DuckDB tank, a dbt factory, a snapshot vault, 12 test bulbs and a dashboard, driven by buttons or
keyboard shortcuts.

- **Play:** run each step or a whole Airflow day, make new GitHub activity, lose the checkpoint,
  or break the data, and watch the tables, `state.json`, the SCD Type 2 history and the tests change.
- **Missions:** 9 goals that each teach one concept (ETag 304, idempotency, SCD Type 2, tests).
- **Follow an event:** see one event's JSON, raw row, staging row, marts, snapshot and test result.
- **Challenges:** order the DAG, predict which test fails, fix the checkpoint bug.
- **Real results, review notes and the source code.**

The simulator follows the code in this repository; its events are sample data shaped like the
real 18 Dec 2026 run on `apache/spark`.

## Build

It is one static page, `warehouse-line/index.html`, with no dependencies. The build embeds the
repository files the lessons quote, so rebuild after changing either:

```bash
python warehouse-line/build.py
```

- `src/app.html`: layout and styles
- `src/parts.js`: lesson content, review notes and the pipeline simulation
- `src/ui.js`: the animated scene, missions, inspector and challenges
