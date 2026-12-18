"""GitHub Activity Warehouse — interactive analytics dashboard (final stage).

Reads the dbt marts in data/warehouse.duckdb (read-only), plus dbt's
analytics/target/run_results.json when it exists, and writes one
self-contained dashboard.html next to this script. No extra packages:
only duckdb, which the pipeline already uses. The page needs no server
and no internet connection.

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
RUN_RESULTS = ROOT / "analytics" / "target" / "run_results.json"
OUT_PATH = ROOT / "dashboard.html"
MAX_EVENTS = 20000  # newest events embedded for filtering and the feed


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


def iso(value):
    return None if value is None else str(value)[:19].replace(" ", "T")


def load_tests():
    """Latest dbt test results, if `dbt test` has written run_results.json."""
    if not RUN_RESULTS.exists():
        return None
    try:
        data = json.loads(RUN_RESULTS.read_text())
    except (OSError, ValueError):
        return None
    results = [
        {"name": r["unique_id"].split(".")[2], "status": r["status"],
         "failures": r.get("failures")}
        for r in data.get("results", [])
        if r.get("unique_id", "").startswith("test.")
    ]
    if not results:
        return None
    return {"generated_at": data.get("metadata", {}).get("generated_at"),
            "results": sorted(results, key=lambda r: r["name"])}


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

    total = con.execute(f"select count(*) from {fct}").fetchone()[0]
    events = [
        {"id": str(r[0]), "type": r[1], "repo": r[2], "actor": r[3], "at": iso(r[4])}
        for r in con.execute(
            f"select event_id, event_type, repo_name, actor_login, event_at "
            f"from {fct} order by event_at desc, event_id desc limit {MAX_EVENTS}"
        ).fetchall()
    ]
    repos = [
        {"repo": r[0], "events": r[1], "actors": r[2], "first": iso(r[3]), "last": iso(r[4])}
        for r in con.execute(
            f"select repo_name, total_events, distinct_actors, first_event_at, "
            f"last_event_at from {dim_repos} order by total_events desc"
        ).fetchall()
    ]
    history = []
    if snapshot:
        history = [
            {"repo": r[0], "events": r[1], "actors": r[2], "from": iso(r[3]), "to": iso(r[4])}
            for r in con.execute(
                f"select repo_name, total_events, distinct_actors, dbt_valid_from, "
                f"dbt_valid_to from {snapshot} order by repo_name, dbt_valid_from"
            ).fetchall()
        ]
    con.close()

    data = {
        "generated": datetime.now().strftime("%d %b %Y, %H:%M"),
        "total": total,
        "events": events,
        "truncated": total > len(events),
        "repos": repos,
        "history": history,
        "tests": load_tests(),
    }
    payload = json.dumps(data, separators=(",", ":")).replace("</", "<\\/")
    OUT_PATH.write_text(PAGE.replace("__DATA__", payload), encoding="utf-8")

    actors = len({e["actor"] for e in events if e["actor"]})
    print(f"Dashboard written: {OUT_PATH}")
    print(f"Events: {total} | Actors: {actors} | Repos: {len(repos)}")
    print("Open it with: open dashboard.html")


PAGE = r"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GitHub Activity Warehouse</title>
<style>
:root{color-scheme:light;--bg:#f6f6f4;--card:#ffffff;--ink:#191919;--ink2:#444;--mute:#6b6b6b;--line:#e7e7e3;--soft:#f0f0ec;
 --accent:#257de0;--accent-soft:#e6f0fc;--good:#0aac23;--crit:#dc3c3d;--warn:#b77d00;--r:16px}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#111111;--card:#191919;--ink:#efefef;--ink2:#cfcfcf;--mute:#9c9c9c;--line:#2c2c2c;--soft:#222;
 --accent:#338ced;--accent-soft:#1a2a3d;--warn:#fbb315}}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",system-ui,sans-serif}
a{color:inherit;text-decoration-color:var(--line);text-underline-offset:3px}
a:hover{text-decoration-color:var(--accent)}
button,input,select{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px}
.wrap{max-width:1240px;margin:0 auto;padding:28px max(16px,3vw) 48px}
header{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:flex-end;margin-bottom:20px}
h1{font-size:clamp(26px,3vw,34px);letter-spacing:-.02em;margin:0;line-height:1.1}
.sub{color:var(--mute);font-size:13.5px;margin-top:6px}
.chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--card);border-radius:999px;padding:5px 11px;font-size:13px;color:var(--ink2);white-space:nowrap}
.chip code{font:12px ui-monospace,SFMono-Regular,Menlo,monospace}
.filters{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 0;margin-bottom:12px;border-bottom:1px solid var(--line)}
.seg{display:inline-flex;background:var(--soft);border-radius:10px;padding:3px}
.seg button{border:0;background:none;padding:6px 12px;border-radius:8px;min-height:36px;cursor:pointer;color:var(--mute);font-weight:500}
.seg button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08)}
input[type=search],select{min-height:40px;border:1px solid var(--line);background:var(--card);border-radius:10px;padding:0 12px;font-size:15px}
input[type=search]{flex:1 1 200px;max-width:320px}
.active{display:flex;gap:6px;flex-wrap:wrap}
.tag{display:inline-flex;align-items:center;gap:6px;background:var(--accent-soft);color:var(--ink);border-radius:999px;padding:4px 6px 4px 11px;font-size:13px}
.tag button{border:0;background:none;cursor:pointer;width:22px;height:22px;border-radius:50%;color:var(--mute)}
.tag button:hover{background:var(--card)}
.clear{border:0;background:none;color:var(--accent);cursor:pointer;font-size:13.5px;min-height:36px}
.kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:12px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:16px 18px}
.kpi span{display:block;color:var(--mute);font-size:13px}
.kpi b{display:block;font-size:30px;letter-spacing:-.02em;line-height:1.15;margin-top:4px;font-variant-numeric:tabular-nums}
.kpi small{color:var(--mute);font-size:12.5px}
.grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:12px;margin-bottom:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:18px}
.card h2{font-size:15px;margin:0 0 2px;font-weight:600}
.card .hint{color:var(--mute);font-size:12.5px;margin:0 0 12px}
.chart{position:relative}
.chart svg{display:block;width:100%;overflow:visible}
.tip{position:absolute;left:50%;top:0;pointer-events:none;background:var(--ink);color:var(--card);font-size:12.5px;padding:6px 9px;border-radius:8px;white-space:nowrap;transform:translate(-50%,-110%);opacity:0;transition:opacity .1s}
.hbar{display:grid;grid-template-columns:minmax(0,1fr) 46px;gap:10px;align-items:center;width:100%;border:0;background:none;padding:6px 6px;border-radius:10px;cursor:pointer;text-align:left}
.hbar:hover{background:var(--soft)}
.hbar.dim{opacity:.4}
.hbar .lab{font-size:13.5px;display:flex;justify-content:space-between;gap:8px;margin-bottom:5px}
.hbar .lab span:last-child{color:var(--mute);font-size:12.5px}
.hbar .track{display:block;height:8px;border-radius:4px;background:var(--soft);overflow:hidden}
.hbar .fill{height:100%;border-radius:4px;background:var(--accent);transition:width .35s}
.hbar .val{text-align:right;font-variant-numeric:tabular-nums;font-weight:600}
.av{width:26px;height:26px;border-radius:50%;background:var(--accent-soft);color:var(--accent);display:inline-grid;place-items:center;font-size:11.5px;font-weight:700;flex:none}
.timeline{display:grid;gap:8px}
.ver{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:12px}
.ver.old{opacity:.6}
.badge{font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;border:1px solid var(--line);white-space:nowrap}
.badge.cur{background:var(--accent);border-color:var(--accent);color:#fff}
.badge.ok{color:var(--good);border-color:var(--good)}
.badge.bad{color:var(--crit);border-color:var(--crit)}
.tests{display:grid;gap:4px;max-height:300px;overflow:auto}
.test .badge{flex:none}
.test{display:flex;gap:8px;align-items:center;font:12.5px ui-monospace,SFMono-Regular,Menlo,monospace;padding:4px 0;border-bottom:1px solid var(--line)}
.test span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
table{border-collapse:collapse;width:100%;font-size:14px}
th,td{text-align:left;padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
th{color:var(--mute);font-weight:500;font-size:12.5px}
td.num{font-variant-numeric:tabular-nums}
.scroll{overflow-x:auto}
.pager{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;color:var(--mute);font-size:13px}
.pager button{min-height:36px;border:1px solid var(--line);background:var(--card);border-radius:8px;padding:0 12px;cursor:pointer}
.pager button[disabled]{opacity:.4;cursor:default}
.empty{color:var(--mute);font-size:14px;padding:12px 0}
footer{color:var(--mute);font-size:12.5px;margin-top:18px}
@media (max-width:980px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.grid{grid-template-columns:minmax(0,1fr)}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head><body>
<div class="wrap">
 <header>
  <div><h1>GitHub Activity Warehouse</h1><div class="sub" id="sub"></div></div>
  <div class="chips" id="sources"></div>
 </header>
 <div class="filters" role="toolbar" aria-label="Filters">
  <div class="seg" id="range" role="group" aria-label="Time range"></div>
  <select id="repo" aria-label="Repository"></select>
  <input type="search" id="q" placeholder="Search actor, type or event id" aria-label="Search events">
  <div class="active" id="active"></div>
  <button class="clear" id="clear" hidden>Clear filters</button>
 </div>
 <section class="kpis" id="kpis"></section>
 <section class="grid">
  <div class="card"><h2>Activity over time</h2><p class="hint" id="tHint">Events per hour (UTC). Hover for counts, click a bar to filter to that hour.</p><div class="chart" id="timeChart"><svg id="tsvg" role="img" aria-label="Events per hour"></svg><div class="tip" id="tip"></div></div></div>
  <div class="card"><h2>Events by type</h2><p class="hint">Click a type to filter.</p><div id="types"></div></div>
 </section>
 <section class="grid">
  <div class="card"><h2>Top actors</h2><p class="hint">Click an actor to filter; the name links to their GitHub profile.</p><div id="actors"></div></div>
  <div class="card"><h2>Repo history</h2><p class="hint">dbt snapshot (SCD Type 2): each change adds a version, old ones close.</p><div class="timeline" id="history"></div></div>
 </section>
 <section class="grid">
  <div class="card"><h2>Event feed</h2><p class="hint" id="feedHint"></p><div class="scroll"><table><thead><tr><th>Time (UTC)</th><th>Type</th><th>Actor</th><th>Repo</th><th>Event id</th></tr></thead><tbody id="feed"></tbody></table></div><div class="pager"><button id="prev">Newer</button><span id="page"></span><button id="next">Older</button></div></div>
  <div class="card"><h2>Data quality</h2><p class="hint" id="testHint"></p><div id="tests"></div><h2 style="margin-top:18px">Repos</h2><div id="repos"></div></div>
 </section>
 <footer id="foot"></footer>
</div>
<script id="data" type="application/json">__DATA__</script>
<script>
{
const D=JSON.parse(document.getElementById('data').textContent);
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NICE={pushevent:'Push',pullrequestevent:'Pull request',pullrequestreviewevent:'PR review',pullrequestreviewcommentevent:'PR review comment',issuecommentevent:'Issue comment',issuesevent:'Issue',watchevent:'Star',forkevent:'Fork',createevent:'Create',deleteevent:'Delete',releaseevent:'Release',commitcommentevent:'Commit comment',gollumevent:'Wiki',memberevent:'Member',publicevent:'Made public',discussionevent:'Discussion'};
const nice=t=>NICE[t]||t;
const ms=s=>Date.parse(s+'Z');
const fmt=s=>s?s.replace('T',' ').slice(0,16):'';
const ev=D.events.map(e=>({...e,t:ms(e.at)}));
const latest=ev.length?Math.max(...ev.map(e=>e.t)):Date.now();
const F={range:'all',repo:'',type:'',actor:'',hour:null,q:''};let page=0;const PER=25;

// header + sources, with the API each repo is ingested from
$('sub').textContent=`Generated ${D.generated} · ${D.total.toLocaleString()} events from the dbt marts`+(D.truncated?` (newest ${ev.length.toLocaleString()} shown)`:'');
$('sources').innerHTML=`<span class="chip">Source <code>data/warehouse.duckdb</code></span>`+D.repos.map(r=>`<a class="chip" href="https://api.github.com/repos/${esc(r.repo)}/events" title="The GitHub API endpoint ingest_events.py reads">API <code>GET /repos/${esc(r.repo)}/events</code> ↗</a><a class="chip" href="https://github.com/${esc(r.repo)}">${esc(r.repo)} ↗</a>`).join('');
$('range').innerHTML=[['all','All'],['7d','7 days'],['24h','24 hours']].map(([k,l])=>`<button data-r="${k}" class="${k==='all'?'on':''}">${l}</button>`).join('');
$('repo').innerHTML=`<option value="">All repos</option>`+D.repos.map(r=>`<option>${esc(r.repo)}</option>`).join('');
$('repo').hidden=D.repos.length<2;

function rows(skip){return ev.filter(e=>{
 if(F.range!=='all'&&e.t<latest-(F.range==='24h'?864e5:7*864e5))return false;
 if(F.repo&&e.repo!==F.repo)return false;
 if(skip!=='type'&&F.type&&e.type!==F.type)return false;
 if(skip!=='actor'&&F.actor&&e.actor!==F.actor)return false;
 if(skip!=='hour'&&F.hour!=null&&Math.floor(e.t/36e5)!==F.hour)return false;
 if(F.q){const q=F.q.toLowerCase();if(!(String(e.actor).includes(q)||e.type.includes(q)||nice(e.type).toLowerCase().includes(q)||e.id.includes(q)))return false}
 return true})}
function count(list,key){const m=new Map();list.forEach(e=>m.set(e[key],(m.get(e[key])||0)+1));return[...m].sort((a,b)=>b[1]-a[1])}

function kpis(R){
 const actors=new Set(R.map(e=>e.actor).filter(Boolean)).size,repos=new Set(R.map(e=>e.repo)).size;
 const hrs=count(R.map(e=>({h:Math.floor(e.t/36e5)})),'h');const peak=hrs[0];
 const span=R.length?Math.max(1,(Math.max(...R.map(e=>e.t))-Math.min(...R.map(e=>e.t)))/36e5):0;
 $('kpis').innerHTML=[['Events',R.length.toLocaleString(),F.range==='all'&&!active()?'all time':'matching filters'],['Distinct actors',actors,'people'],['Repos',repos,'tracked'],['Busiest hour',peak?peak[1]:0,peak?new Date(peak[0]*36e5).toISOString().slice(5,13).replace('T',' ')+':00 UTC':'–'],['Latest event',R.length?new Date(Math.max(...R.map(e=>e.t))).toISOString().slice(11,16):'–',R.length?new Date(Math.max(...R.map(e=>e.t))).toISOString().slice(0,10)+' UTC':'']].map(([l,v,s])=>`<div class="kpi"><span>${l}</span><b>${esc(v)}</b><small>${esc(s)}</small></div>`).join('');
}
function timeChart(){
 const svg=$("tsvg"),W=svg.clientWidth||600,H=300,pl=34,pb=24,pt=8;
 const R=rows('hour');if(!R.length){svg.setAttribute('height',H);svg.innerHTML=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="var(--mute)" font-size="13">No events match these filters</text>`;return}
 const h0=Math.floor(Math.min(...R.map(e=>e.t))/36e5),h1=Math.floor(Math.max(...R.map(e=>e.t))/36e5),n=h1-h0+1;
 const c=new Array(n).fill(0);R.forEach(e=>c[Math.floor(e.t/36e5)-h0]++);const max=Math.max(...c);
 const step=Math.ceil(max/4)||1,top=step*4,bw=(W-pl)/n,gap=Math.min(2,bw*.3);
 const y=v=>pt+(H-pt-pb)*(1-v/top);
 let g='';for(let v=0;v<=top;v+=step)g+=`<line x1="${pl}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${pl-6}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="var(--mute)">${v}</text>`;
 let lastDay='';for(let i=0;i<n;i++){const d=new Date((h0+i)*36e5).toISOString().slice(0,10);if(d!==lastDay&&(i===0||new Date((h0+i)*36e5).getUTCHours()===0)){g+=`<text x="${pl+i*bw+2}" y="${H-6}" font-size="11" fill="var(--mute)">${d.slice(5)}</text><line x1="${pl+i*bw}" x2="${pl+i*bw}" y1="${pt}" y2="${H-pb}" stroke="var(--line)" stroke-dasharray="2 3"/>`;lastDay=d}}
 const bars=c.map((v,i)=>{const x=pl+i*bw+gap/2,w=Math.max(1,bw-gap),hh=y(0)-y(v),sel=F.hour===h0+i;return v?`<rect x="${x}" y="${y(v)}" width="${w}" height="${hh}" rx="${Math.min(4,w/2)}" fill="var(--accent)" opacity="${F.hour==null||sel?1:.35}"/>`:''}).join('');
 const hits=c.map((v,i)=>`<rect class="hit" data-i="${i}" x="${pl+i*bw}" y="${pt}" width="${bw}" height="${H-pt-pb}" fill="transparent" style="cursor:${v?'pointer':'default'}"/>`).join('');
 svg.setAttribute('height',H);svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=g+bars+hits;
 const tip=$('tip');
 svg.querySelectorAll('.hit').forEach(r=>{const i=+r.dataset.i;
  r.onmouseenter=()=>{tip.textContent=`${new Date((h0+i)*36e5).toISOString().slice(0,13).replace('T',' ')}:00 · ${c[i]} event${c[i]===1?'':'s'}`;tip.style.left=Math.min(88,Math.max(12,(pl+(i+.5)*bw)/W*100))+'%';tip.style.top=y(c[i])+'px';tip.style.opacity=1};
  r.onmouseleave=()=>{tip.style.opacity=0;tip.style.left='50%'};
  r.onclick=()=>{if(!c[i])return;F.hour=F.hour===h0+i?null:h0+i;page=0;render()}});
}
function hbars(el,list,key,label,link){
 if(!list.length){$(el).innerHTML='<p class="empty">Nothing to show.</p>';return}
 const max=list[0][1],sel=F[key];
 $(el).innerHTML=list.map(([k,v])=>`<button class="hbar${sel&&sel!==k?' dim':''}" data-k="${esc(k)}" aria-pressed="${sel===k}"><span><span class="lab"><span style="display:flex;gap:8px;align-items:center">${label(k)}</span><span>${Math.round(v/list.reduce((a,b)=>a+b[1],0)*100)}%</span></span><span class="track"><span class="fill" style="width:${v/max*100}%;display:block"></span></span></span><span class="val">${v}</span></button>`).join('');
 $(el).querySelectorAll('.hbar').forEach(b=>b.onclick=e=>{if(e.target.closest('a'))return;F[key]=F[key]===b.dataset.k?'':b.dataset.k;page=0;render()});
}
function history(){
 const H=D.history.filter(h=>!F.repo||h.repo===F.repo);
 $('history').innerHTML=H.length?H.slice().reverse().map(h=>`<div class="ver${h.to?' old':''}"><span class="badge${h.to?'':' cur'}">${h.to?'closed':'current'}</span><span><b>${h.events}</b> events · <b>${h.actors}</b> actors<br><small style="color:var(--mute)">${esc(h.repo)} · ${fmt(h.from)} → ${h.to?fmt(h.to):'now (dbt_valid_to NULL)'}</small></span></div>`).join(''):'<p class="empty">No snapshot yet. Run: cd analytics && dbt snapshot --profiles-dir .</p>';
}
function tests(){
 const T=D.tests;if(!T){$('testHint').textContent='No dbt test results found.';$('tests').innerHTML='<p class="empty">Run: cd analytics && dbt test --profiles-dir .</p>';return}
 const bad=T.results.filter(r=>r.status!=='pass');
 $('testHint').innerHTML=`From analytics/target/run_results.json · ${esc(fmt((T.generated_at||'').slice(0,16)))} UTC`;
 $('tests').innerHTML=`<p style="margin:0 0 10px"><span class="badge ${bad.length?'bad':'ok'}">${bad.length?'✕ '+bad.length+' failing':'✓ all passing'}</span> <b>${T.results.length-bad.length} / ${T.results.length}</b> tests pass</p><div class="tests">${T.results.map(r=>`<div class="test"><span class="badge ${r.status==='pass'?'ok':'bad'}">${r.status==='pass'?'✓ pass':'✕ '+esc(r.status)}</span><span title="${esc(r.name)}">${esc(r.name)}</span></div>`).join('')}</div>`;
}
function repoTable(){
 $('repos').innerHTML=`<div class="scroll"><table><thead><tr><th>Repo</th><th>Events</th><th>Actors</th><th>Last event</th></tr></thead><tbody>${D.repos.map(r=>`<tr><td><a href="https://github.com/${esc(r.repo)}">${esc(r.repo)}</a></td><td class="num">${r.events}</td><td class="num">${r.actors}</td><td>${fmt(r.last)}</td></tr>`).join('')}</tbody></table></div>`;
}
function feed(R){
 const pages=Math.max(1,Math.ceil(R.length/PER));page=Math.min(page,pages-1);
 $('feedHint').textContent=`${R.length.toLocaleString()} event${R.length===1?'':'s'}, newest first.`;
 $('feed').innerHTML=R.slice(page*PER,page*PER+PER).map(e=>`<tr><td>${fmt(e.at)}</td><td>${esc(nice(e.type))}</td><td>${e.actor?`<a href="https://github.com/${esc(e.actor)}">${esc(e.actor)}</a>`:'<span style="color:var(--crit)">NULL</span>'}</td><td><a href="https://github.com/${esc(e.repo)}">${esc(e.repo)}</a></td><td class="num" style="color:var(--mute)">${esc(e.id)}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">No events match these filters.</td></tr>';
 $('page').textContent=`Page ${page+1} of ${pages}`;$('prev').disabled=page===0;$('next').disabled=page>=pages-1;
}
const active=()=>F.type||F.actor||F.hour!=null||F.q||F.repo||F.range!=='all';
function chips(){
 const t=[];if(F.type)t.push(['type','Type: '+nice(F.type)]);if(F.actor)t.push(['actor','Actor: '+F.actor]);if(F.hour!=null)t.push(['hour','Hour: '+new Date(F.hour*36e5).toISOString().slice(5,13).replace('T',' ')+':00']);
 $('active').innerHTML=t.map(([k,l])=>`<span class="tag">${esc(l)}<button data-k="${k}" aria-label="Remove ${esc(l)}">✕</button></span>`).join('');
 $('active').querySelectorAll('button').forEach(b=>b.onclick=()=>{F[b.dataset.k]=b.dataset.k==='hour'?null:'';render()});
 $('clear').hidden=!active();
}
function render(){
 const R=rows();kpis(R);timeChart();
 hbars('types',count(rows('type'),'type').slice(0,10),'type',k=>esc(nice(k)));
 hbars('actors',count(rows('actor').filter(e=>e.actor),'actor').slice(0,10),'actor',k=>`<span class="av">${esc(String(k).slice(0,2).toUpperCase())}</span><a href="https://github.com/${esc(k)}">${esc(k)}</a>`);
 history();feed(R);chips();
}
$('range').onclick=e=>{const b=e.target.closest('button');if(!b)return;F.range=b.dataset.r;$('range').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));page=0;render()};
$('repo').onchange=e=>{F.repo=e.target.value;page=0;render()};
$('q').oninput=e=>{F.q=e.target.value.trim();page=0;render()};
$('clear').onclick=()=>{Object.assign(F,{range:'all',repo:'',type:'',actor:'',hour:null,q:''});$('q').value='';$('repo').value='';$('range').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x.dataset.r==='all'));render()};
$('prev').onclick=()=>{page--;feed(rows())};$('next').onclick=()=>{page++;feed(rows())};
$('foot').textContent='Built by dashboard.py from fct_events, dim_repos and repos_snapshot (read-only). Event types are lower-cased by stg_github_events; labels here are friendly names.';
const ro=new ResizeObserver(()=>timeChart());ro.observe($('timeChart'));
tests();repoTable();render();
}
</script></body></html>
"""


if __name__ == "__main__":
    main()
