"""Incremental + idempotent GitHub events ingestion into DuckDB.

Deliverables covered:
  1. Incremental API ingestion  - ETag conditional requests + a
     last-event-id checkpoint per repo, so each run only pulls new events.
  2. Idempotent data loading    - event_id is the PRIMARY KEY and inserts
     use INSERT OR IGNORE, so re-running never creates duplicates.

Run:
    python ingest_events.py            # real GitHub API
    python ingest_events.py --demo     # 3 sample events, no network/token

Run it twice. The second run should print "new rows inserted: 0".
That is your idempotency proof for interviews.
"""

import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path

import duckdb
import requests
from dotenv import load_dotenv

load_dotenv()

DATA_DIR = Path("data")
DB_PATH = DATA_DIR / "warehouse.duckdb"
STATE_PATH = DATA_DIR / "state.json"
REPOS = [r.strip() for r in os.getenv("GITHUB_REPOS", "apache/spark").split(",") if r.strip()]


def load_state() -> dict:
    if STATE_PATH.exists():
        return json.loads(STATE_PATH.read_text())
    return {}


def save_state(state: dict) -> None:
    DATA_DIR.mkdir(exist_ok=True)
    STATE_PATH.write_text(json.dumps(state, indent=2))


def fetch_new_events(repo: str, state: dict) -> list[dict]:
    """Fetch only events newer than the checkpoint for this repo."""
    headers = {"Accept": "application/vnd.github+json"}
    token = os.getenv("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"

    repo_state = state.get(repo, {})
    if repo_state.get("etag"):
        headers["If-None-Match"] = repo_state["etag"]
    last_id = int(repo_state.get("last_event_id", 0))

    events: list[dict] = []
    for page in range(1, 4):  # GitHub keeps ~300 recent events per repo
        resp = requests.get(
            f"https://api.github.com/repos/{repo}/events",
            headers=headers,
            params={"per_page": 100, "page": page},
            timeout=30,
        )
        if resp.status_code == 304:
            print(f"{repo}: no changes since last run (ETag match)")
            return []
        resp.raise_for_status()
        if page == 1 and resp.headers.get("ETag"):
            state.setdefault(repo, {})["etag"] = resp.headers["ETag"]

        batch = resp.json()
        fresh = [e for e in batch if int(e["id"]) > last_id]
        events.extend(fresh)
        if len(fresh) < len(batch) or not batch:
            break  # reached events we already have

    if events:
        state.setdefault(repo, {})["last_event_id"] = max(int(e["id"]) for e in events)
    return events


def demo_events() -> list[dict]:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return [
        {"id": "1001", "type": "PushEvent", "created_at": now,
         "repo": {"name": "apache/spark"}, "actor": {"login": "demo-user"},
         "payload": {"commits": [{"sha": "abc123"}]}},
        {"id": "1002", "type": "PullRequestEvent", "created_at": now,
         "repo": {"name": "apache/spark"}, "actor": {"login": "demo-user"},
         "payload": {"action": "opened"}},
        {"id": "1003", "type": "IssuesEvent", "created_at": now,
         "repo": {"name": "apache/spark"}, "actor": {"login": "another-user"},
         "payload": {"action": "opened"}},
    ]


def load_events(con: duckdb.DuckDBPyConnection, events: list[dict]) -> int:
    con.execute("""
        CREATE TABLE IF NOT EXISTS raw_github_events (
            event_id    VARCHAR PRIMARY KEY,
            event_type  VARCHAR,
            repo_name   VARCHAR,
            actor_login VARCHAR,
            created_at  TIMESTAMP,
            payload     JSON,
            ingested_at TIMESTAMP
        )
    """)
    before = con.execute("SELECT COUNT(*) FROM raw_github_events").fetchone()[0]
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    for e in events:
        con.execute(
            "INSERT OR IGNORE INTO raw_github_events VALUES (?, ?, ?, ?, ?, ?, ?)",
            [
                e["id"],
                e["type"],
                e["repo"]["name"],
                e["actor"]["login"],
                e["created_at"].replace("Z", ""),
                json.dumps(e.get("payload", {})),
                now,
            ],
        )
    after = con.execute("SELECT COUNT(*) FROM raw_github_events").fetchone()[0]
    return after - before, after


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--demo", action="store_true", help="use sample events, no network")
    args = parser.parse_args()

    DATA_DIR.mkdir(exist_ok=True)
    state = load_state()

    if args.demo:
        events = demo_events()
    else:
        events = []
        for repo in REPOS:
            fetched = fetch_new_events(repo, state)
            print(f"{repo}: fetched {len(fetched)} new events")
            events.extend(fetched)
        save_state(state)

    con = duckdb.connect(str(DB_PATH))
    inserted, total = load_events(con, events)
    con.close()

    print(f"events received: {len(events)}")
    print(f"new rows inserted: {inserted}")
    print(f"total rows in raw_github_events: {total}")
    if inserted == 0:
        print("Idempotent: re-running added no duplicates.")


if __name__ == "__main__":
    main()
