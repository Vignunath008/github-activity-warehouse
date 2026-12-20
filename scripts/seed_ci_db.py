"""Create a tiny DuckDB warehouse for CI dbt regression tests."""
from pathlib import Path
import duckdb

root = Path(__file__).resolve().parents[1]
db = root / "data" / "warehouse.duckdb"
db.parent.mkdir(parents=True, exist_ok=True)
con = duckdb.connect(str(db))
con.execute("""
CREATE OR REPLACE TABLE raw_github_events (
  event_id VARCHAR PRIMARY KEY, event_type VARCHAR, repo_name VARCHAR,
  actor_login VARCHAR, created_at TIMESTAMP, payload JSON, ingested_at TIMESTAMP)
""")
con.executemany("INSERT INTO raw_github_events VALUES (?, ?, ?, ?, ?, ?, ?)", [
 ("1001", "PushEvent", "apache/spark", "demo-user", "2026-12-18 10:00:00", "{}", "2026-12-18 10:01:00"),
 ("1002", "PullRequestEvent", "apache/spark", "demo-user", "2026-12-18 11:00:00", "{}", "2026-12-18 11:01:00"),
 ("1003", "IssuesEvent", "apache/spark", "another-user", "2026-12-18 12:00:00", "{}", "2026-12-18 12:01:00"),
])
print("seeded", con.execute("SELECT COUNT(*) FROM raw_github_events").fetchone()[0], "rows")
con.close()
