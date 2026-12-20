"""Load exported CSV into Snowflake RAW table. Credentials from environment only."""
import os
from pathlib import Path
import snowflake.connector

root = Path(__file__).resolve().parents[1]
csv_path = root / "data" / "raw_github_events.csv"
conn = snowflake.connector.connect(
    account=os.environ["SNOWFLAKE_ACCOUNT"],
    user=os.environ["SNOWFLAKE_USER"],
    password=os.environ["SNOWFLAKE_PASSWORD"],
    warehouse=os.environ.get("SNOWFLAKE_WAREHOUSE", "COMPUTE_WH"),
    database="GITHUB_WAREHOUSE", schema="RAW",
)
cur = conn.cursor()
cur.execute("TRUNCATE TABLE IF EXISTS RAW_GITHUB_EVENTS")
cur.execute("PUT file://%s @%s AUTO_COMPRESS=TRUE OVERWRITE=TRUE" % (csv_path, "%RAW_GITHUB_EVENTS"))
cur.execute("""
COPY INTO RAW_GITHUB_EVENTS FROM @%RAW_GITHUB_EVENTS
FILE_FORMAT=(TYPE=CSV SKIP_HEADER=1 FIELD_OPTIONALLY_ENCLOSED_BY='"')
ON_ERROR='CONTINUE'
""")
print(cur.fetchall())
cur.execute("SELECT COUNT(*) FROM RAW_GITHUB_EVENTS")
print("raw rows in Snowflake:", cur.fetchone()[0])
cur.close(); conn.close()
