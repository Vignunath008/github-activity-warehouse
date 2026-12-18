"""GitHub Activity Warehouse pipeline, orchestrated by Airflow.

Daily DAG:
    ingest_events >> dbt_run >> dbt_snapshot >> dbt_test

- ingest_events : incremental (ETag/checkpoint) + idempotent DuckDB load
- dbt_run       : staging view + dim_repos / dim_actors / fct_events marts
- dbt_snapshot  : SCD Type 2 history for dim_repos
- dbt_test      : data-quality tests; failure here fails the DAG run,
                  so bad data is caught the same day it lands

Paths are container paths: the repo is mounted at /opt/airflow/project
(see docker-compose.yaml). ingest_events.py uses relative data/ paths and
analytics/profiles.yml uses ../data/warehouse.duckdb, so each task sets
its working directory (cwd) to match how you run it on your Mac.
"""

from datetime import datetime, timedelta, timezone

from airflow import DAG
from airflow.operators.bash import BashOperator

PROJECT_DIR = "/opt/airflow/project"
ANALYTICS_DIR = "/opt/airflow/project/analytics"

default_args = {
    "owner": "vignu",
    "retries": 1,
    "retry_delay": timedelta(minutes=5),
}

with DAG(
    dag_id="github_activity_warehouse",
    description="Incremental GitHub ingestion -> dbt marts -> SCD2 snapshot -> tests",
    start_date=datetime(2026, 12, 18, tzinfo=timezone.utc),
    schedule="@daily",
    catchup=False,
    default_args=default_args,
    tags=["github", "dbt", "duckdb", "data-engineering"],
) as dag:
    ingest_events = BashOperator(
        task_id="ingest_events",
        bash_command="python ingest_events.py",
        cwd=PROJECT_DIR,
    )

    dbt_run = BashOperator(
        task_id="dbt_run",
        bash_command="dbt run --profiles-dir .",
        cwd=ANALYTICS_DIR,
    )

    dbt_snapshot = BashOperator(
        task_id="dbt_snapshot",
        bash_command="dbt snapshot --profiles-dir .",
        cwd=ANALYTICS_DIR,
    )

    dbt_test = BashOperator(
        task_id="dbt_test",
        bash_command="dbt test --profiles-dir .",
        cwd=ANALYTICS_DIR,
    )

    ingest_events >> dbt_run >> dbt_snapshot >> dbt_test
