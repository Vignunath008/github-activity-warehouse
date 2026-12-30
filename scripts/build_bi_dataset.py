"""Export a BI-ready star schema (CSV + Excel) from the DuckDB warehouse.

Reads data/warehouse.duckdb (built by ingest_events.py + dbt) and writes
bi/data/*.csv and bi/data/github_activity_bi.xlsx for Power BI or Tableau.

Usage:
    python scripts/build_bi_dataset.py
"""
from __future__ import annotations

import json
from pathlib import Path

import duckdb
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "data" / "warehouse.duckdb"
OUT_DIR = ROOT / "bi" / "data"

# Friendly names and groups for GitHub event types (dbt lower-cases them).
EVENT_NAMES = {
    "pullrequestreviewevent": ("PR review", "Code review"),
    "pullrequestreviewcommentevent": ("PR review comment", "Code review"),
    "pullrequestevent": ("Pull request", "Pull requests"),
    "issuecommentevent": ("Issue / PR comment", "Discussion"),
    "pushevent": ("Push", "Code changes"),
    "watchevent": ("Star", "Community interest"),
    "forkevent": ("Fork", "Community interest"),
}


def _payload_fields(event_type: str, payload: str | dict | None) -> dict:
    """Pull the few payload fields a dashboard needs."""
    p = json.loads(payload) if isinstance(payload, str) else (payload or {})
    pr = p.get("pull_request") or {}
    issue = p.get("issue") or {}
    review = p.get("review") or {}
    comment = p.get("comment") or {}
    label = p.get("label") or {}

    path = comment.get("path") if event_type == "PullRequestReviewCommentEvent" else None
    return {
        "action": p.get("action"),
        "pr_or_issue_number": p.get("number") or pr.get("number") or issue.get("number"),
        "review_state": review.get("state"),
        "label_name": label.get("name"),
        "file_path": path,
        # e.g. "sql/core/src/..." -> "sql/core"
        "code_area": "/".join(path.split("/")[:2]) if path else None,
    }


def build(con: duckdb.DuckDBPyConnection) -> dict[str, pd.DataFrame]:
    fct = con.execute(
        """
        SELECT f.event_id, f.event_type, f.repo_name, f.actor_login,
               f.event_at, f.event_date, r.event_type AS raw_event_type, r.payload
        FROM fct_events f
        JOIN raw_github_events r USING (event_id)
        """
    ).df()

    extra = pd.DataFrame(
        [_payload_fields(t, p) for t, p in zip(fct.raw_event_type, fct.payload)]
    )
    fct = pd.concat([fct.drop(columns=["payload"]), extra], axis=1)

    names = fct.event_type.map(lambda t: EVENT_NAMES.get(t, (t, "Other")))
    fct["event_name"] = names.map(lambda x: x[0])
    fct["event_category"] = names.map(lambda x: x[1])
    fct["event_at"] = pd.to_datetime(fct.event_at)
    fct["event_date"] = pd.to_datetime(fct.event_date)
    fct["event_hour"] = fct.event_at.dt.hour
    fct["is_bot"] = fct.actor_login.str.endswith("[bot]")

    fact_events = fct[[
        "event_id", "event_date", "event_at", "event_hour", "repo_name",
        "actor_login", "event_name", "event_category", "action",
        "pr_or_issue_number", "review_state", "label_name", "code_area", "file_path",
    ]].sort_values("event_at")

    dim_actors = con.execute(
        "SELECT actor_login, total_events, distinct_repos, first_event_at, last_event_at "
        "FROM dim_actors ORDER BY total_events DESC"
    ).df()
    dim_actors["actor_type"] = dim_actors.actor_login.map(
        lambda a: "Bot" if a.endswith("[bot]") else "Human"
    )

    dim_repos = con.execute(
        "SELECT repo_name, total_events, distinct_actors, first_event_at, last_event_at FROM dim_repos"
    ).df()

    dates = pd.date_range(fct.event_at.min().normalize(), fct.event_at.max().normalize(), freq="D")
    dim_date = pd.DataFrame({
        "date": dates,
        "year": dates.year,
        "month": dates.month,
        "month_name": dates.strftime("%b"),
        "day": dates.day,
        "weekday": dates.strftime("%a"),
        "weekday_num": dates.weekday + 1,
    })

    return {
        "fact_events": fact_events,
        "dim_actors": dim_actors,
        "dim_repos": dim_repos,
        "dim_date": dim_date,
    }


def main() -> None:
    con = duckdb.connect(str(DB_PATH), read_only=True)
    tables = build(con)
    con.close()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for name, df in tables.items():
        df.to_csv(OUT_DIR / f"{name}.csv", index=False, date_format="%Y-%m-%d %H:%M:%S")
    with pd.ExcelWriter(
        OUT_DIR / "github_activity_bi.xlsx",
        date_format="yyyy-mm-dd",
        datetime_format="yyyy-mm-dd hh:mm:ss",
    ) as xl:
        for name, df in tables.items():
            df.to_excel(xl, sheet_name=name, index=False)

    for name, df in tables.items():
        print(f"{name}: {len(df)} rows")


if __name__ == "__main__":
    main()
