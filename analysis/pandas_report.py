"""pandas analysis report over the GitHub Activity Warehouse (DuckDB)."""
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "data" / "warehouse.duckdb"
OUT = ROOT / "reports" / "pandas_report.md"

def load_events(db_path=DB) -> pd.DataFrame:
    import duckdb
    con = duckdb.connect(str(db_path), read_only=True)
    try:
        df = con.execute("""
            SELECT event_id, event_type, repo_name, actor_login,
                   event_at, event_date
            FROM fct_events
        """).df()
    finally:
        con.close()
    df["event_at"] = pd.to_datetime(df["event_at"], errors="coerce")
    df["event_date"] = pd.to_datetime(df["event_date"], errors="coerce").dt.date
    return df

def md_table(df: pd.DataFrame) -> str:
    cols = list(df.columns)
    rows = ["| " + " | ".join(cols) + " |", "| " + " | ".join("---" for _ in cols) + " |"]
    rows += ["| " + " | ".join(str(v) for v in row) + " |" for row in df.itertuples(index=False)]
    return "\n".join(rows)

def build_report(df: pd.DataFrame) -> str:
    if df.empty:
        return "# GitHub Activity — pandas Analysis Report\n\nNo events found. Run ingestion and dbt first.\n"
    total = len(df)
    duplicates = int(df["event_id"].duplicated().sum())
    nulls = df.isna().sum()
    by_type = df["event_type"].value_counts().rename_axis("event_type").reset_index(name="events")
    top_actors = (df.groupby("actor_login").size().sort_values(ascending=False).head(10)
                    .rename_axis("actor_login").reset_index(name="events"))
    by_day = (df.groupby("event_date").size().rename_axis("event_date").reset_index(name="events")
                .sort_values("event_date"))
    lines = [
        "# GitHub Activity — pandas Analysis Report", "",
        f"- Total events: **{total}**",
        f"- Distinct actors: **{df['actor_login'].nunique()}**",
        f"- Distinct repos: **{df['repo_name'].nunique()}**",
        f"- Duplicate event_ids: **{duplicates}**",
        f"- Rows with any null: **{int(df.isna().any(axis=1).sum())}**", "",
        "## Events by type", "", md_table(by_type), "",
        "## Top actors", "", md_table(top_actors), "",
        "## Events by day", "", md_table(by_day), "",
        "## Nulls by column", "",
        md_table(nulls.rename_axis("column").reset_index(name="nulls")), "",
    ]
    return "\n".join(lines)

def main() -> None:
    df = load_events()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(build_report(df))
    print(f"events={len(df)} actors={df['actor_login'].nunique()} repos={df['repo_name'].nunique()}")
    print(f"wrote {OUT.relative_to(ROOT)}")

if __name__ == "__main__":
    main()
