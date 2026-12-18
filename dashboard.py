"""GitHub Activity Warehouse — small analytics dashboard (final stage).

Reads the dbt marts in data/warehouse.duckdb (read-only) and writes a
single self-contained dashboard.html next to this script. No extra
packages: only duckdb, which the pipeline already uses.

Run from the repo root:
    python dashboard.py
    open dashboard.html        # macOS
"""

import html
from datetime import datetime
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "data" / "warehouse.duckdb"
OUT_PATH = ROOT / "dashboard.html"


def find_table(con, name):
    """Return a quoted schema.table for `name`, wherever dbt put it."""
    row = con.execute(
        "select table_schema from information_schema.tables "
        "where lower(table_name) = ? order by table_schema limit 1",
        [name.lower()],
    ).fetchone()
    if row is None:
        return None
    return f'"{row[0]}"."{name}"'


def fetch(con, sql):
    return con.execute(sql).fetchall()


def bars(rows, label_idx=0, value_idx=1):
    """Render (label, value) rows as simple HTML bar rows."""
    if not rows:
        return "<p class='empty'>No data yet.</p>"
    peak = max(float(r[value_idx]) for r in rows) or 1.0
    out = []
    for r in rows:
        label = html.escape(str(r[label_idx]))
        value = r[value_idx]
        width = max(2.0, float(value) / peak * 100)
        out.append(
            f"<div class='row'><span class='label'>{label}</span>"
            f"<span class='bar' style='width:{width:.1f}%'></span>"
            f"<span class='value'>{value}</span></div>"
        )
    return "\n".join(out)


def table(headers, rows):
    if not rows:
        return "<p class='empty'>No data yet.</p>"
    head = "".join(f"<th>{html.escape(h)}</th>" for h in headers)
    body = []
    for r in rows:
        cells = "".join(
            f"<td>{html.escape('' if c is None else str(c))}</td>" for c in r
        )
        body.append(f"<tr>{cells}</tr>")
    return f"<table><tr>{head}</tr>{''.join(body)}</table>"


def main():
    if not DB_PATH.exists():
        raise SystemExit(
            f"Not found: {DB_PATH}\nRun ingest + dbt first, from the repo root."
        )
    con = duckdb.connect(str(DB_PATH), read_only=True)

    fct = find_table(con, "fct_events")
    dim_repos = find_table(con, "dim_repos")
    dim_actors = find_table(con, "dim_actors")
    snapshot = find_table(con, "repos_snapshot")
    if not (fct and dim_repos and dim_actors):
        raise SystemExit(
            "Marts not found. Run: cd analytics && dbt run --profiles-dir ."
        )

    total_events, distinct_actors, distinct_repos, first_at, last_at = fetch(
        con,
        f"select count(*), count(distinct actor_login), "
        f"count(distinct repo_name), min(event_at), max(event_at) from {fct}",
    )[0]

    by_type = fetch(
        con,
        f"select event_type, count(*) as events from {fct} "
        "group by 1 order by 2 desc limit 10",
    )
    by_day = fetch(
        con,
        f"select cast(event_date as varchar), count(*) as events from {fct} "
        "group by 1 order by 1",
    )
    top_actors = fetch(
        con,
        f"select actor_login, total_events, distinct_repos from {dim_actors} "
        "order by total_events desc limit 10",
    )
    repos = fetch(
        con,
        f"select repo_name, total_events, distinct_actors, "
        f"cast(last_event_at as varchar) from {dim_repos} "
        "order by total_events desc limit 10",
    )

    snapshot_html = ""
    if snapshot:
        history = fetch(
            con,
            f"select repo_name, total_events, distinct_actors, "
            f"cast(dbt_valid_from as varchar), "
            f"coalesce(cast(dbt_valid_to as varchar), 'current') "
            f"from {snapshot} order by repo_name, dbt_valid_from",
        )
        snapshot_html = (
            "<section><h2>SCD Type 2 history (dbt snapshot)</h2>"
            + table(
                ["Repo", "Events", "Actors", "Valid from", "Valid to"], history
            )
            + "</section>"
        )

    generated = datetime.now().strftime("%d %b %Y, %I:%M %p")
    page = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>GitHub Activity Warehouse</title>
<style>
 body {{ font-family: -apple-system, system-ui, sans-serif; margin: 2rem auto;
        max-width: 880px; padding: 0 1rem; color: #1a1a2e; background: #f7f7fa; }}
 h1 {{ margin-bottom: .2rem; }} .sub {{ color: #666; margin-top: 0; }}
 .kpis {{ display: flex; gap: 1rem; flex-wrap: wrap; margin: 1.5rem 0; }}
 .kpi {{ background: #fff; border-radius: 12px; padding: 1rem 1.4rem;
        box-shadow: 0 1px 4px rgba(0,0,0,.08); }}
 .kpi b {{ font-size: 1.8rem; display: block; }}
 section {{ background: #fff; border-radius: 12px; padding: 1rem 1.4rem;
           margin: 1rem 0; box-shadow: 0 1px 4px rgba(0,0,0,.08); }}
 .row {{ display: flex; align-items: center; gap: .6rem; margin: .35rem 0; }}
 .label {{ width: 220px; overflow: hidden; text-overflow: ellipsis;
          white-space: nowrap; font-size: .9rem; }}
 .bar {{ background: #4f6df5; height: 16px; border-radius: 4px;
        display: inline-block; min-width: 4px; }}
 .value {{ font-weight: 600; font-size: .9rem; }}
 table {{ border-collapse: collapse; width: 100%; font-size: .9rem; }}
 th, td {{ text-align: left; padding: .4rem .6rem;
          border-bottom: 1px solid #eee; }}
 .empty {{ color: #888; }}
</style></head><body>
<h1>GitHub Activity Warehouse</h1>
<p class="sub">Incremental ingestion &rarr; dbt staging/marts &rarr; SCD Type 2
snapshot &rarr; Airflow &rarr; this dashboard. Generated {generated}.</p>

<div class="kpis">
 <div class="kpi"><b>{total_events}</b>Total events</div>
 <div class="kpi"><b>{distinct_actors}</b>Distinct actors</div>
 <div class="kpi"><b>{distinct_repos}</b>Repos tracked</div>
 <div class="kpi"><b>{html.escape(str(last_at)[:16])}</b>Latest event</div>
</div>

<section><h2>Events by type</h2>{bars(by_type)}</section>
<section><h2>Events by day</h2>{bars(by_day)}</section>
<section><h2>Top actors</h2>
{table(["Actor", "Events", "Repos"], top_actors)}</section>
<section><h2>Repos</h2>
{table(["Repo", "Events", "Actors", "Last event"], repos)}</section>
{snapshot_html}
<p class="sub">Source: dbt marts in data/warehouse.duckdb
(fct_events, dim_repos, dim_actors). Window: {html.escape(str(first_at)[:16])}
to {html.escape(str(last_at)[:16])}.</p>
</body></html>
"""
    OUT_PATH.write_text(page, encoding="utf-8")
    print(f"Dashboard written: {OUT_PATH}")
    print(f"Events: {total_events} | Actors: {distinct_actors} | "
          f"Repos: {distinct_repos}")
    print("Open it with: open dashboard.html")


if __name__ == "__main__":
    main()
