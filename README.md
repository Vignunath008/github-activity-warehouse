# GitHub Activity Warehouse

An end-to-end data engineering pipeline that incrementally ingests GitHub repository events, models them into a warehouse with dbt, tracks history with SCD Type 2, orchestrates everything with Airflow, and serves a small analytics dashboard — built and verified with real data from `apache/spark`.

**Flow:** Ingest → Load → Stage → Mart → Snapshot → Test → Orchestrate → Visualise

```
GitHub REST API
      │  ETag conditional requests + last-event-id checkpoint (incremental)
      ▼
ingest_events.py ──► DuckDB raw table (event_id PRIMARY KEY, INSERT OR IGNORE = idempotent)
      │
      ▼
dbt staging      stg_github_events          (cleaned view)
      │
      ▼
dbt marts        dim_repos · dim_actors · fct_events
      │
      ├──► dbt snapshot   repos_snapshot    (SCD Type 2 history)
      ├──► dbt tests      12 data quality tests
      │
Airflow DAG (daily, Docker Compose)
      ingest_events >> dbt_run >> dbt_snapshot >> dbt_test
      │
      ▼
dashboard.py ──► dashboard.html  (KPIs, events by type/day, top actors, SCD history)
```

## Features by stage

| # | Stage | What it does | How |
|---|-------|--------------|-----|
| 1 | **Incremental API ingestion** | Each run fetches only new GitHub events, not everything again | ETag conditional requests (`If-None-Match`) + a last-event-id checkpoint per repo in `data/state.json` |
| 2 | **Idempotent data loading** | Re-running the pipeline never creates duplicates | `event_id` is the PRIMARY KEY; inserts use `INSERT OR IGNORE` |
| 3 | **dbt staging** | Cleans raw events into a consistent shape | `stg_github_events` view |
| 4 | **dbt marts** | Analytics-ready tables | `dim_repos`, `dim_actors`, `fct_events` |
| 5 | **SCD Type 2** | Preserves repo history instead of overwriting it | dbt snapshot `repos_snapshot` (check strategy on `total_events`, `distinct_actors`) with `dbt_valid_from` / `dbt_valid_to` |
| 6 | **Data quality tests** | Fails loudly if data breaks | 12 dbt tests (unique, not_null, accepted values, relationships) |
| 7 | **Airflow orchestration** | Runs the whole pipeline on a schedule | Daily DAG `github_activity_warehouse` in Docker Compose: `ingest_events >> dbt_run >> dbt_snapshot >> dbt_test` |
| 8 | **Analytics dashboard** | Shows the results | `dashboard.py` reads the DuckDB marts read-only and generates a self-contained `dashboard.html` |

## Tech stack

- **Python** — ingestion (`requests`, `python-dotenv`) and dashboard
- **DuckDB** — local analytical warehouse (`data/warehouse.duckdb`)
- **dbt (dbt-duckdb)** — staging, marts, snapshots, tests
- **Apache Airflow 2.10.5** — orchestration (standalone, via Docker Compose)
- **Docker Compose** — reproducible local Airflow

## How to run

### 1. Clone and set up

```bash
git clone https://github.com/Vignunath008/github-activity-warehouse.git
cd github-activity-warehouse
python3 -m venv .venv
source .venv/bin/activate
pip install requests pandas duckdb dbt-duckdb python-dotenv
```

Create a `.env` file in the repo root (never commit it — it is in `.gitignore`):

```bash
GITHUB_TOKEN=<your GitHub personal access token, public_repo scope>
GITHUB_REPOS=apache/spark
```

### 2. Ingest (run twice — that's the point)

```bash
python ingest_events.py
python ingest_events.py
```

First run inserts the fetched events; the second run inserts **0** new rows, proving the load is idempotent. A no-network demo mode is also available: `python ingest_events.py --demo`.

### 3. Build models, snapshot, and tests with dbt

```bash
cd analytics
dbt run --profiles-dir .
dbt snapshot --profiles-dir .
dbt test --profiles-dir .
cd ..
```

### 4. Orchestrate with Airflow (Docker Compose)

```bash
docker compose up
```

Open http://localhost:8080, sign in as `admin` (password: `docker compose logs airflow | grep -i password`), unpause the `github_activity_warehouse` DAG, and trigger it. The token is passed from your local `.env` by Compose interpolation — it is never written into the compose file or image.

### 5. Dashboard

```bash
python dashboard.py
open dashboard.html        # macOS
```

## Real output (18 Dec 2026, `apache/spark`)

These are the actual numbers from the first end-to-end run, not sample data.

### Ingestion — idempotency proof

| Run | Events fetched | New rows inserted |
|-----|----------------|-------------------|
| First run | 300 | **300** |
| Second run | — | **0** |

### Warehouse after the Airflow run

| Metric | Value |
|--------|-------|
| Total events | **304** |
| Distinct actors | **36** |
| Repos tracked | 1 (`apache/spark`) |
| Latest event | 2026-12-18 14:19 |
| dbt data quality tests | **PASS=12** WARN=0 ERROR=0 |
| Airflow DAG run | All 4 tasks green in **25 seconds** |

### Events by type

| Event type | Count |
|------------|-------|
| PullRequestReviewEvent | 100 |
| PullRequestReviewCommentEvent | 84 |
| IssueCommentEvent | 53 |
| PullRequestEvent | 53 |
| PushEvent | 10 |
| ForkEvent | 2 |
| WatchEvent | 2 |

### Events by day

| Day | Events |
|-----|--------|
| 2026-12-17 | 22 |
| 2026-12-18 | 282 |

Top actor: **heartsavior** with 57 events.

### SCD Type 2 history (dbt snapshot)

| Repo | Events | Actors | Status |
|------|--------|--------|--------|
| apache/spark | 300 | 35 | closed (`dbt_valid_to` filled) |
| apache/spark | 304 | 36 | **current** (`dbt_valid_to` is NULL) |

When new events arrived, the snapshot kept the old row and added a new current row instead of overwriting — full history preserved.

## Screenshots / Proof

Real screenshots from the 18 Dec 2026 run on my Mac.

### Airflow DAG — all 4 tasks green (Total success, 25 seconds)

![Airflow DAG github_activity_warehouse with ingest_events, dbt_run, dbt_snapshot and dbt_test all successful](images/airflow-dag-success.png)

### Airflow DAGs list — `github_activity_warehouse`, `@daily` schedule

![Airflow DAGs list showing the github_activity_warehouse DAG](images/airflow-dags-list.png)

### Dashboard — 304 events, 36 actors, events by type and day

![Dashboard overview with KPIs, events by type and events by day](images/dashboard-overview.png)

### Dashboard — top actors, repos and SCD Type 2 history (300/35 closed → 304/36 current)

![Dashboard showing top actors, apache/spark repo and SCD Type 2 history](images/dashboard-scd-history.png)

### Dashboard — interactive: filter by event type (light theme, tooltip on hover)

![Dashboard filtered to Pull Request Review events in the light theme, with a hover tooltip](images/dashboard-interactive.png)

## Project structure

```
github-activity-warehouse/
├── ingest_events.py          # incremental + idempotent ingestion
├── dashboard.py              # dashboard generator (reads marts read-only)
├── docker-compose.yaml       # Airflow standalone (apache/airflow:2.10.5)
├── dags/
│   └── github_warehouse_dag.py
├── analytics/                # dbt project
│   ├── dbt_project.yml
│   ├── profiles.yml
│   ├── models/
│   │   ├── staging/
│   │   │   ├── sources.yml
│   │   │   └── stg_github_events.sql
│   │   ├── marts/
│   │   │   ├── dim_repos.sql
│   │   │   ├── dim_actors.sql
│   │   │   └── fct_events.sql
│   │   └── schema.yml        # 12 data quality tests
│   └── snapshots/
│       └── repos_snapshot.sql
├── images/                   # screenshots / proof from the real run
├── data/                     # warehouse.duckdb + state.json (git-ignored)
├── .env                      # GITHUB_TOKEN (git-ignored, never committed)
└── .gitignore
```

## What I learned / interview highlights

- **Incremental ingestion:** ETags let the API answer "nothing new" cheaply, and a last-event-id checkpoint means each run only pulls events newer than the last successful load. If a run fails, the checkpoint doesn't move, so the next run retries safely.
- **Idempotency is a design choice, not luck:** a natural primary key (`event_id`) plus `INSERT OR IGNORE` makes the whole pipeline safe to re-run — proven by 300 inserted, then 0.
- **Raw first, clean in dbt:** events land as-is; staging cleans, marts model. That separation makes debugging and reprocessing easy.
- **SCD Type 2 with dbt snapshots:** check strategy on changing attributes, with `dbt_valid_from`/`dbt_valid_to` giving a full audit history (300 events/35 actors → 304/36).
- **Tests as a pipeline gate:** 12 dbt tests run as the last Airflow task, so bad data fails the DAG instead of silently reaching the dashboard.
- **Orchestration with dependencies:** the Airflow DAG chains ingest → dbt run → snapshot → test, so a failure stops downstream steps; Docker Compose makes the setup reproducible on any machine.
- **Secrets hygiene:** the GitHub token lives only in a git-ignored `.env` and reaches the Airflow container via Compose interpolation.

## Author

Vignu Natha Reddy Siripireddy — B.Tech Computer Science Engineering (Data Science), Vidya Jyothi Institute of Technology, Hyderabad.
GitHub: https://github.com/Vignunath008

## Snowflake, pandas, CI and defect logging

- **pandas analysis:** `analysis/pandas_report.py` profiles the warehouse with pandas and writes `reports/pandas_report.md` — 304 events, 36 actors, 1 repo, 0 duplicate event_ids and 0 rows with nulls in the verified run.
- **Snowflake:** `snowflake/export_events.py` exports raw events from DuckDB; 304 rows were loaded into Snowflake `GITHUB_WAREHOUSE.RAW.RAW_GITHUB_EVENTS`, and `snowflake/setup.sql` builds `ANALYTICS.FCT_EVENTS`, `DIM_ACTORS` and `DIM_REPOS`. Top actor in Snowflake matched the pandas report: heartsavior, 57 events.
- **Regression testing in CI:** `.github/workflows/ci.yml` runs on every pull request and push to `main`: pytest, a seeded CI warehouse, `dbt run`, and `dbt test`.
- **Defect logging:** real defects were logged as GitHub Issues #5 (Snowflake duplicate load on re-run), #6 (generated files in git status) and #7 (pandas report on empty warehouse), then fixed through pull requests #8 and #9 with CI checks before merge.

### CI and defect logging proof

![GitHub Actions CI — all runs green](images/github-actions-ci-green.png)

![GitHub Issues #5 #6 #7 closed](images/github-issues-closed.png)

![Pull requests merged](images/github-pull-requests-merged.png)

### Snowflake proof

![Snowflake raw row count — 304](images/snowflake-raw-row-count-304.png)

![Snowflake FCT_EVENTS — 304 rows, 0 duplicates](images/snowflake-fct-events-duplicates-0.png)

![Snowflake top actors](images/snowflake-top-actors.png)

![Snowflake analytics tables](images/snowflake-analytics-tables.png)

![Snowflake query history — success](images/snowflake-query-history-success.png)
