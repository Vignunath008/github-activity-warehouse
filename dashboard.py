"""GitHub Activity Warehouse — interactive analytics dashboard (final stage).

Reads the dbt marts in data/warehouse.duckdb (read-only) and writes a
single self-contained dashboard.html next to this script. No extra
packages: only duckdb, which the pipeline already uses.

The page has a dark/light toggle, event-type filter chips, animated KPI
counters, events by type and by day with hover tooltips, a sortable and
searchable top-actors table, the repos, and the SCD Type 2 history.

Run from the repo root:
    python dashboard.py
    open dashboard.html        # macOS
"""

import json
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


def records(con, sql, keys):
    return [dict(zip(keys, row)) for row in con.execute(sql).fetchall()]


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

    # One row per (type, day, actor, repo): small enough to embed, and every
    # chart, KPI and filter on the page is computed from it in the browser.
    cube = records(
        con,
        f"select event_type, cast(event_date as varchar), actor_login, repo_name, "
        f"count(*), cast(max(event_at) as varchar) from {fct} "
        "group by 1, 2, 3, 4 order by 2, 1, 3, 4",
        ["event_type", "day", "actor", "repo", "events", "last_at"],
    )
    repos = records(
        con,
        f"select repo_name, total_events, distinct_actors, "
        f"cast(last_event_at as varchar) from {dim_repos} "
        "order by total_events desc",
        ["repo", "events", "actors", "last_at"],
    )
    history = []
    if snapshot:
        history = records(
            con,
            f"select repo_name, total_events, distinct_actors, "
            f"cast(dbt_valid_from as varchar), "
            f"coalesce(cast(dbt_valid_to as varchar), 'current') "
            f"from {snapshot} order by repo_name, dbt_valid_from",
            ["repo", "events", "actors", "valid_from", "valid_to"],
        )
    first_at, last_at = con.execute(
        f"select cast(min(event_at) as varchar), cast(max(event_at) as varchar) "
        f"from {fct}"
    ).fetchone()
    con.close()

    data = {"cube": cube, "repos": repos, "history": history,
            "window": {"first_at": first_at, "last_at": last_at}}
    payload = json.dumps(data).replace("</", "<\\/")
    generated = datetime.now().strftime("%d %b %Y, %I:%M %p")
    page = PAGE.replace("__DATA__", payload).replace("__GENERATED__", generated)
    OUT_PATH.write_text(page, encoding="utf-8")

    total = sum(r["events"] for r in cube)
    actors = len({r["actor"] for r in cube})
    print(f"Dashboard written: {OUT_PATH}")
    print(f"Events: {total} | Actors: {actors} | Repos: {len(repos)}")
    print("Open it with: open dashboard.html")


PAGE = r"""<!DOCTYPE html>
<html lang="en" data-theme="dark"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GitHub Activity Warehouse</title>
<style>
:root{
 --bg:#070b16; --bg2:#0c1226; --card:rgba(255,255,255,.045);
 --card-border:rgba(255,255,255,.09); --text:#eef2ff; --muted:#94a3c7;
 --accent:#6d7cff; --accent2:#22d3ee; --accent3:#a855f7; --good:#34d399;
 --shadow:0 18px 50px rgba(0,0,0,.45); --bar-track:rgba(255,255,255,.07);
 --chip:rgba(255,255,255,.06); --row-hover:rgba(109,124,255,.10);
}
html[data-theme="light"]{
 --bg:#eef1fb; --bg2:#e2e8fb; --card:rgba(255,255,255,.85);
 --card-border:rgba(30,41,82,.10); --text:#141b36; --muted:#5b6a94;
 --shadow:0 18px 40px rgba(60,80,180,.16); --bar-track:rgba(30,41,82,.08);
 --chip:rgba(30,41,82,.06); --row-hover:rgba(109,124,255,.10);
}
*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display",
 "Segoe UI",system-ui,sans-serif;color:var(--text);
 background:
  radial-gradient(900px 500px at 15% -10%,rgba(109,124,255,.35),transparent 60%),
  radial-gradient(800px 480px at 90% 0%,rgba(34,211,238,.22),transparent 60%),
  radial-gradient(700px 600px at 50% 115%,rgba(168,85,247,.20),transparent 60%),
  linear-gradient(180deg,var(--bg),var(--bg2));
 min-height:100vh;transition:background .3s,color .3s}
.wrap{max-width:1080px;margin:0 auto;padding:2.4rem 1.2rem 3rem}
header{display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;flex-wrap:wrap}
h1{margin:0;font-size:clamp(1.9rem,4.5vw,2.9rem);letter-spacing:-.03em;line-height:1.05;
 background:linear-gradient(92deg,#fff 10%,#a5b4fc 45%,#22d3ee 80%);
 -webkit-background-clip:text;background-clip:text;color:transparent}
html[data-theme="light"] h1{background:linear-gradient(92deg,#141b36,#4f5fd5 55%,#0891b2);
 -webkit-background-clip:text;background-clip:text}
.sub{color:var(--muted);margin:.55rem 0 0;max-width:640px;line-height:1.55}
.theme-btn{border:1px solid var(--card-border);background:var(--chip);color:var(--text);
 padding:.55rem 1rem;border-radius:999px;cursor:pointer;font-size:.88rem;font-weight:600;
 backdrop-filter:blur(8px)}
.theme-btn:hover{border-color:var(--accent)}
.pipeline{display:flex;flex-wrap:wrap;gap:.45rem;align-items:center;margin:1.5rem 0 .4rem}
.step{padding:.42rem .8rem;border-radius:999px;font-size:.8rem;font-weight:650;
 background:var(--chip);border:1px solid var(--card-border);color:var(--muted)}
.step b{color:var(--text)}
.arrow{color:var(--accent2);font-weight:700}
.controls{margin:1.3rem 0 .2rem}
.controls .hint{font-size:.8rem;color:var(--muted);text-transform:uppercase;
 letter-spacing:.12em;font-weight:700;margin-bottom:.55rem}
.chips{display:flex;flex-wrap:wrap;gap:.5rem}
.chip{border:1px solid var(--card-border);background:var(--chip);color:var(--muted);
 padding:.5rem .95rem;border-radius:999px;cursor:pointer;font-size:.88rem;font-weight:600;
 transition:all .18s}
.chip:hover{color:var(--text);transform:translateY(-1px)}
.chip.active{color:#fff;border-color:transparent;
 background:linear-gradient(92deg,var(--accent),var(--accent3));
 box-shadow:0 8px 22px rgba(109,124,255,.45)}
.chip .n{opacity:.75;font-weight:500;margin-left:.35rem;font-size:.8rem}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));
 gap:1rem;margin:1.4rem 0}
.kpi{border-radius:20px;padding:1.25rem 1.35rem;color:#fff;position:relative;
 overflow:hidden;box-shadow:var(--shadow)}
.kpi::after{content:"";position:absolute;inset:0;
 background:radial-gradient(300px 140px at 85% -20%,rgba(255,255,255,.35),transparent 60%)}
.kpi:nth-child(1){background:linear-gradient(135deg,#4f46e5,#7c3aed)}
.kpi:nth-child(2){background:linear-gradient(135deg,#0891b2,#2563eb)}
.kpi:nth-child(3){background:linear-gradient(135deg,#db2777,#9333ea)}
.kpi:nth-child(4){background:linear-gradient(135deg,#059669,#0891b2)}
.kpi .num{font-size:2.35rem;font-weight:800;letter-spacing:-.03em;line-height:1;
 font-variant-numeric:tabular-nums;position:relative;z-index:1}
.kpi .num.small{font-size:1.45rem;padding-top:.45rem}
.kpi .lbl{opacity:.88;font-size:.86rem;font-weight:600;margin-top:.45rem;
 text-transform:uppercase;letter-spacing:.09em;position:relative;z-index:1}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:1rem}
@media(max-width:820px){.grid{grid-template-columns:1fr}}
section{background:var(--card);border:1px solid var(--card-border);
 border-radius:20px;padding:1.3rem 1.45rem;margin:0 0 1rem;
 box-shadow:var(--shadow);backdrop-filter:blur(12px)}
section h2{margin:0 0 1rem;font-size:1.08rem;letter-spacing:-.01em;
 display:flex;justify-content:space-between;align-items:center;gap:.6rem}
section h2 .tag{font-size:.72rem;color:var(--accent2);text-transform:uppercase;
 letter-spacing:.12em;font-weight:750}
.row{display:grid;grid-template-columns:minmax(120px,210px) 1fr 52px;gap:.7rem;
 align-items:center;margin:.5rem 0;font-size:.9rem}
.row .label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--muted);
 font-weight:550}
.track{background:var(--bar-track);border-radius:999px;height:15px;overflow:hidden}
.bar{height:100%;border-radius:999px;width:0;
 background:linear-gradient(92deg,var(--accent),var(--accent2));
 transition:width .9s cubic-bezier(.22,1,.36,1);cursor:pointer}
.bar:hover{filter:brightness(1.25)}
.row .value{font-weight:750;text-align:right;font-variant-numeric:tabular-nums}
.row .pct{color:var(--muted);font-weight:500;font-size:.8rem}
table{border-collapse:collapse;width:100%;font-size:.92rem}
th,td{text-align:left;padding:.55rem .6rem;border-bottom:1px solid var(--card-border)}
th{color:var(--muted);font-size:.76rem;text-transform:uppercase;letter-spacing:.1em;
 cursor:pointer;user-select:none;white-space:nowrap}
th:hover{color:var(--text)}
th .dir{color:var(--accent2)}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums}
tbody tr{transition:background .15s}
tbody tr:hover{background:var(--row-hover)}
.rank{display:inline-flex;width:24px;height:24px;border-radius:8px;align-items:center;
 justify-content:center;font-size:.78rem;font-weight:800;margin-right:.55rem;
 background:var(--chip);color:var(--muted)}
tr:nth-child(1) .rank{background:linear-gradient(135deg,#f59e0b,#f97316);color:#fff}
tr:nth-child(2) .rank{background:linear-gradient(135deg,#94a3b8,#cbd5e1);color:#fff}
tr:nth-child(3) .rank{background:linear-gradient(135deg,#b45309,#d97706);color:#fff}
.share{height:6px;border-radius:999px;background:var(--bar-track);margin-top:.35rem;overflow:hidden}
.share i{display:block;height:100%;border-radius:999px;
 background:linear-gradient(92deg,var(--accent3),var(--accent2));
 transition:width .9s cubic-bezier(.22,1,.36,1)}
.search{width:100%;padding:.65rem .95rem;border-radius:12px;margin-bottom:.8rem;
 border:1px solid var(--card-border);background:var(--chip);color:var(--text);
 font-size:.92rem;outline:none}
.search:focus{border-color:var(--accent)}
.pill{display:inline-block;padding:.18rem .6rem;border-radius:999px;font-size:.78rem;
 font-weight:700;background:rgba(52,211,153,.16);color:var(--good)}
.pill.closed{background:var(--chip);color:var(--muted)}
.empty{color:var(--muted)}
footer{color:var(--muted);font-size:.86rem;line-height:1.6;margin-top:1.4rem}
#tooltip{position:fixed;pointer-events:none;opacity:0;transition:opacity .15s;
 background:rgba(10,15,35,.94);color:#eef2ff;padding:.55rem .8rem;border-radius:10px;
 font-size:.84rem;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.5);z-index:50;
 border:1px solid rgba(255,255,255,.14);max-width:280px}
/* phones: let grid columns shrink and wide tables scroll inside their card */
.grid>*{min-width:0}
#actors,#repos,#history{overflow-x:auto}
section h2{flex-wrap:wrap}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head><body>
<div class="wrap">
<header>
 <div>
  <h1>GitHub Activity Warehouse</h1>
  <p class="sub">Incremental ingestion &rarr; dbt staging/marts &rarr; SCD Type 2
  snapshot &rarr; Airflow &rarr; this dashboard. Generated __GENERATED__.</p>
 </div>
 <button class="theme-btn" id="themeBtn" type="button">&#9789; Light</button>
</header>

<div class="pipeline">
 <span class="step"><b>1</b> Ingest</span><span class="arrow">&rarr;</span>
 <span class="step"><b>2</b> Load</span><span class="arrow">&rarr;</span>
 <span class="step"><b>3</b> Stage</span><span class="arrow">&rarr;</span>
 <span class="step"><b>4</b> Mart</span><span class="arrow">&rarr;</span>
 <span class="step"><b>5</b> Snapshot</span><span class="arrow">&rarr;</span>
 <span class="step"><b>6</b> Test</span><span class="arrow">&rarr;</span>
 <span class="step"><b>7</b> Orchestrate</span><span class="arrow">&rarr;</span>
 <span class="step"><b>8</b> Visualise</span>
</div>

<div class="controls">
 <div class="hint">Filter by event type</div>
 <div class="chips" id="chips"></div>
</div>

<div class="kpis">
 <div class="kpi"><div class="num" id="kEvents">0</div><div class="lbl">Total events</div></div>
 <div class="kpi"><div class="num" id="kActors">0</div><div class="lbl">Distinct actors</div></div>
 <div class="kpi"><div class="num" id="kRepos">0</div><div class="lbl">Repos tracked</div></div>
 <div class="kpi"><div class="num small" id="kLatest">—</div><div class="lbl">Latest event</div></div>
</div>

<div class="grid">
 <section><h2>Events by type <span class="tag">fct_events</span></h2>
  <div id="byType"></div></section>
 <section><h2>Events by day <span class="tag">fct_events</span></h2>
  <div id="byDay"></div></section>
</div>

<section><h2>Top actors <span class="tag">dim_actors · click headers to sort</span></h2>
 <input class="search" id="actorSearch" type="search"
  placeholder="Search actors… (e.g. heartsavior)">
 <div id="actors"></div>
</section>

<div class="grid">
 <section><h2>Repos <span class="tag">dim_repos</span></h2>
  <div id="repos"></div></section>
 <section><h2>SCD Type 2 history <span class="tag">dbt snapshot</span></h2>
  <div id="history"></div></section>
</div>

<footer id="foot"></footer>
</div>
<div id="tooltip"></div>

<script>
const DATA = __DATA__;
const PRETTY = {
 pullrequestreviewevent:"Pull Request Review",
 pullrequestreviewcommentevent:"PR Review Comment",
 pullrequestevent:"Pull Request",
 issuecommentevent:"Issue Comment",
 issuesevent:"Issues", pushevent:"Push", forkevent:"Fork",
 watchevent:"Watch / Star", createevent:"Create", deleteevent:"Delete",
 releaseevent:"Release", commitcommentevent:"Commit Comment",
 gollumevent:"Wiki", memberevent:"Member", publicevent:"Public",
 sponsorsevent:"Sponsorship"
};
const pretty = t => PRETTY[t] || t.replace(/event$/,"").replace(/^\w/,c=>c.toUpperCase());
const esc = s => String(s ?? "").replace(/[&<>"']/g,
 c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = n => Number(n).toLocaleString("en-IN");

let filter = "all";
let actorQuery = "";
let sortKey = "events", sortDir = -1;

const types = [...new Set(DATA.cube.map(r => r.event_type))];
const typeTotals = {};
DATA.cube.forEach(r => typeTotals[r.event_type] =
 (typeTotals[r.event_type] || 0) + r.events);
types.sort((a,b) => typeTotals[b] - typeTotals[a]);

function filtered(){
 return filter === "all" ? DATA.cube
  : DATA.cube.filter(r => r.event_type === filter);
}

function animateCount(el, target){
 const start = performance.now(), dur = 800;
 const from = Number(el.dataset.v || 0);
 function tick(now){
  const p = Math.min(1, (now - start) / dur);
  const eased = 1 - Math.pow(1 - p, 3);
  el.textContent = fmt(Math.round(from + (target - from) * eased));
  if (p < 1) requestAnimationFrame(tick);
  else el.dataset.v = target;
 }
 requestAnimationFrame(tick);
}

function barsHTML(rows, total){
 if (!rows.length) return '<p class="empty">No data for this filter.</p>';
 const peak = Math.max(...rows.map(r => r[1])) || 1;
 return rows.map(([label, value, tip]) => {
  const pct = total ? (value / total * 100) : 0;
  return `<div class="row"><span class="label" title="${esc(label)}">${esc(label)}</span>
   <span class="track"><span class="bar" data-w="${Math.max(2, value/peak*100)}"
    data-tip="${esc(tip)}" style="display:block"></span></span>
   <span class="value">${fmt(value)} <span class="pct">${pct.toFixed(0)}%</span></span></div>`;
 }).join("");
}

function groupSum(rows, key){
 const m = new Map();
 rows.forEach(r => m.set(r[key], (m.get(r[key]) || 0) + r.events));
 return m;
}

function renderChips(){
 const total = DATA.cube.reduce((s,r) => s + r.events, 0);
 const chip = (id, label, n) =>
  `<button type="button" class="chip ${filter===id?"active":""}" data-filter="${esc(id)}">
   ${esc(label)}<span class="n">${fmt(n)}</span></button>`;
 document.getElementById("chips").innerHTML =
  chip("all", "All events", total) +
  types.map(t => chip(t, pretty(t), typeTotals[t])).join("");
 document.querySelectorAll(".chip").forEach(c =>
  c.addEventListener("click", () => { filter = c.dataset.filter; render(); }));
}

function renderActors(rows, total){
 const byActor = new Map();
 rows.forEach(r => {
  const a = byActor.get(r.actor) || {actor:r.actor, events:0, repos:new Set()};
  a.events += r.events; a.repos.add(r.repo); byActor.set(r.actor, a);
 });
 let list = [...byActor.values()].map(a =>
  ({actor:a.actor, events:a.events, repos:a.repos.size}));
 if (actorQuery)
  list = list.filter(a => a.actor.toLowerCase().includes(actorQuery));
 list.sort((a,b) => {
  const x = a[sortKey], y = b[sortKey];
  return (typeof x === "string" ? x.localeCompare(y) : x - y) * sortDir;
 });
 list = list.slice(0, 10);
 const peak = Math.max(...list.map(a => a.events), 1);
 const dir = k => sortKey === k
  ? ` <span class="dir">${sortDir === -1 ? "▼" : "▲"}</span>` : "";
 if (!list.length)
  return '<p class="empty">No actors match your search.</p>';
 return `<table><thead><tr>
  <th data-sort="actor">Actor${dir("actor")}</th>
  <th class="num" data-sort="events">Events${dir("events")}</th>
  <th class="num" data-sort="repos">Repos${dir("repos")}</th>
  <th class="num">Share</th></tr></thead><tbody>` +
  list.map((a,i) => `<tr>
   <td><span class="rank">${i+1}</span>${esc(a.actor)}
    <div class="share"><i data-w="${a.events/peak*100}" style="width:0"></i></div></td>
   <td class="num"><b>${fmt(a.events)}</b></td>
   <td class="num">${a.repos}</td>
   <td class="num">${total ? (a.events/total*100).toFixed(1) : 0}%</td></tr>`).join("") +
  "</tbody></table>";
}

function render(){
 renderChips();
 const rows = filtered();
 const total = rows.reduce((s,r) => s + r.events, 0);
 const actors = new Set(rows.map(r => r.actor)).size;
 const repos = new Set(rows.map(r => r.repo)).size;
 const latest = rows.reduce((m,r) => r.last_at > m ? r.last_at : m, "");
 animateCount(document.getElementById("kEvents"), total);
 animateCount(document.getElementById("kActors"), actors);
 animateCount(document.getElementById("kRepos"), repos);
 document.getElementById("kLatest").textContent =
  latest ? latest.slice(0,16) : "—";

 const byType = [...groupSum(rows, "event_type")]
  .sort((a,b) => b[1] - a[1])
  .map(([t,v]) => [pretty(t), v,
   `${pretty(t)}: ${fmt(v)} events (${total ? (v/total*100).toFixed(1) : 0}% of shown)`]);
 document.getElementById("byType").innerHTML = barsHTML(byType, total);

 const byDay = [...groupSum(rows, "day")].sort((a,b) => a[0].localeCompare(b[0]))
  .map(([d,v]) => [d, v, `${d}: ${fmt(v)} events`]);
 document.getElementById("byDay").innerHTML = barsHTML(byDay, total);

 document.getElementById("actors").innerHTML = renderActors(rows, total);
 document.querySelectorAll("th[data-sort]").forEach(th =>
  th.addEventListener("click", () => {
   const k = th.dataset.sort;
   if (sortKey === k) sortDir *= -1;
   else { sortKey = k; sortDir = k === "actor" ? 1 : -1; }
   render();
  }));

 document.getElementById("repos").innerHTML = DATA.repos.length ?
  `<table><thead><tr><th>Repo</th><th class="num">Events</th>
   <th class="num">Actors</th><th>Last event</th></tr></thead><tbody>` +
  DATA.repos.map(r => `<tr><td><b>${esc(r.repo)}</b></td>
   <td class="num">${fmt(r.events)}</td><td class="num">${fmt(r.actors)}</td>
   <td>${esc(String(r.last_at).slice(0,16))}</td></tr>`).join("") +
  "</tbody></table>" : '<p class="empty">No repos yet.</p>';

 document.getElementById("history").innerHTML = DATA.history.length ?
  `<table><thead><tr><th>Repo</th><th class="num">Events</th>
   <th class="num">Actors</th><th>Valid from</th><th>Valid to</th></tr></thead><tbody>` +
  DATA.history.map(h => `<tr><td><b>${esc(h.repo)}</b></td>
   <td class="num">${fmt(h.events)}</td><td class="num">${fmt(h.actors)}</td>
   <td>${esc(String(h.valid_from).slice(0,16))}</td>
   <td>${h.valid_to === "current"
     ? '<span class="pill">● current</span>'
     : `<span class="pill closed">${esc(String(h.valid_to).slice(0,16))}</span>`}</td></tr>`).join("") +
  "</tbody></table>" :
  '<p class="empty">No snapshot yet — run dbt snapshot.</p>';

 document.getElementById("foot").textContent =
  `Source: dbt marts in data/warehouse.duckdb (fct_events, dim_repos, ` +
  `dim_actors, repos_snapshot). Window: ${String(DATA.window.first_at).slice(0,16)}` +
  ` to ${String(DATA.window.last_at).slice(0,16)}. ` +
  `Tip: click an event-type chip to filter everything; hover bars for detail.`;

 // Animate bars in (next frame so the CSS transition runs).
 requestAnimationFrame(() => requestAnimationFrame(() => {
  document.querySelectorAll("[data-w]").forEach(el =>
   el.style.width = el.dataset.w + "%");
 }));
 bindTooltips();
}

const tooltip = document.getElementById("tooltip");
function bindTooltips(){
 document.querySelectorAll(".bar[data-tip]").forEach(bar => {
  bar.addEventListener("mousemove", e => {
   tooltip.textContent = bar.dataset.tip;
   tooltip.style.opacity = 1;
   tooltip.style.left = Math.min(e.clientX + 14, innerWidth - 290) + "px";
   tooltip.style.top = (e.clientY + 16) + "px";
  });
  bar.addEventListener("mouseleave", () => tooltip.style.opacity = 0);
 });
}

document.getElementById("actorSearch").addEventListener("input", e => {
 actorQuery = e.target.value.trim().toLowerCase();
 render();
});

document.getElementById("themeBtn").addEventListener("click", e => {
 const root = document.documentElement;
 const next = root.dataset.theme === "dark" ? "light" : "dark";
 root.dataset.theme = next;
 e.target.innerHTML = next === "dark" ? "&#9789; Light" : "&#9788; Dark";
});

render();
</script>
</body></html>
"""


if __name__ == "__main__":
    main()
