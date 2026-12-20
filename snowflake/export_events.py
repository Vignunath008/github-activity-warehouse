"""Export raw GitHub events from DuckDB to CSV for Snowflake loading."""
from pathlib import Path
import duckdb

root = Path(__file__).resolve().parents[1]
out = root / "data" / "raw_github_events.csv"
con = duckdb.connect(str(root / "data" / "warehouse.duckdb"), read_only=True)
con.execute(f"""
COPY (SELECT event_id, event_type, repo_name, actor_login, created_at,
             CAST(payload AS VARCHAR) AS payload, ingested_at
      FROM raw_github_events ORDER BY created_at)
TO '{out}' (HEADER, DELIMITER ',')
""")
print("exported", con.execute("SELECT COUNT(*) FROM raw_github_events").fetchone()[0], "rows to", out)
con.close()
