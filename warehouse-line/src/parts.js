/* ================= helpers ================= */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const store={get(k,d){try{const v=localStorage.getItem('wl.'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('wl.'+k,JSON.stringify(v))}catch(e){}}};
const TASKC={ingest_events:'var(--acc)',dbt_run:'var(--blue)',dbt_snapshot:'var(--plum)',dbt_test:'var(--amber)',airflow:'var(--track)',dashboard:'var(--g4)'};

const ST=[
{id:'ingest',n:'Ingest',tool:'Python · requests',task:'ingest_events',
 title:'Ask GitHub only for what is new',
 why:'ingest_events.py calls the GitHub REST API for each repo in GITHUB_REPOS and keeps just the events it has not seen before.',
 steps:[
 {t:'Calling the events API',p:'For each repo, the script requests <code>/repos/{repo}/events</code> with <code>per_page=100</code>, for up to 3 pages, because GitHub keeps only about the 300 most recent events. A token from <code>.env</code> is sent as a Bearer header if present.',e:'Ask GitHub: “what happened in apache/spark lately?”, one page of 100 at a time.',f:'ingest_events.py',hl:[30,49]},
 {t:'ETag: “has anything changed?”',p:'GitHub returns an <code>ETag</code> header that fingerprints page 1. The script stores it and sends it back next time as <code>If-None-Match</code>. If nothing changed, GitHub answers <b>304 Not Modified</b> with no body and the run stops early.',e:'Like asking “same as last time?” and getting a quick “yes” instead of the whole list again.',f:'ingest_events.py',hl:[37,55]},
 {t:'The last-event-id checkpoint',p:'Events have increasing numeric IDs. The script keeps only events with <code>id &gt; last_event_id</code>, and stops paging as soon as a page contains events it already has.',e:'A bookmark: read only the pages after it.',f:'ingest_events.py',hl:[40,61]},
 {t:'Saving the bookmark',p:'After fetching, <code>last_event_id</code> becomes the highest ID received, and the ETag and checkpoint per repo are written to <code>data/state.json</code>. Note: <code>main()</code> saves this file <b>before</b> loading into DuckDB, which matters if the load fails (see Review notes).',e:'Write down where you stopped reading, for next time.',f:'ingest_events.py',hl:[114,130]}],
 q:[{q:'GitHub replies 304 Not Modified. What does the script do?',o:['Fetches all 3 pages anyway','Returns no events and stops','Deletes state.json'],a:1,w:'A 304 means page 1 is unchanged, so fetch_new_events returns an empty list (line 50–52).'},
    {q:'Why only up to 3 pages?',o:['GitHub keeps about 300 recent events per repo','The token allows 3 requests','DuckDB limits inserts'],a:0,w:'The events API exposes roughly the last 300 events, 100 per page.'}]},
{id:'load',n:'Load',tool:'DuckDB',task:'ingest_events',
 title:'Land raw events, never twice',
 why:'The same script loads what it fetched into raw_github_events in data/warehouse.duckdb. The table design makes re-runs harmless.',
 steps:[
 {t:'A raw table with a primary key',p:'<code>raw_github_events</code> keeps the event as it came: id, type, repo, actor, time, the payload as JSON, and <code>ingested_at</code>. <code>event_id</code> is the <b>PRIMARY KEY</b>.',e:'Each GitHub event has one unique ID, and the table refuses a second copy of it.',f:'ingest_events.py',hl:[83,94]},
 {t:'INSERT OR IGNORE',p:'Every event is inserted with <code>INSERT OR IGNORE</code>: if the ID already exists, DuckDB silently skips the row instead of failing or duplicating it.',e:'Already filed? Then nothing happens.',f:'ingest_events.py',hl:[95,111]},
 {t:'Proving idempotency',p:'The script counts rows before and after and prints <code>new rows inserted</code>. In the real run on <code>apache/spark</code>, the first run inserted <b>300</b> and the second run <b>0</b>.',e:'Run it twice, get the same table. That property is called idempotent.',f:'ingest_events.py',hl:[132,140]},
 {t:'Demo mode, no network',p:'<code>python ingest_events.py --demo</code> loads 3 built-in events instead of calling GitHub, so you can test the rest of the pipeline offline.',e:'Practice data for when you have no internet or token.',f:'ingest_events.py',hl:[68,80]}],
 q:[{q:'The checkpoint is lost and all 300 events are fetched again. What happens in DuckDB?',o:['300 duplicate rows appear','0 new rows: the primary key and INSERT OR IGNORE skip them','The load crashes'],a:1,w:'Idempotency comes from the table design, not from the checkpoint.'},
    {q:'Which column makes the load idempotent?',o:['ingested_at','event_id','payload'],a:1,w:'event_id is the PRIMARY KEY.'}]},
{id:'stage',n:'Stage',tool:'dbt view',task:'dbt_run',
 title:'Clean the raw events into one consistent shape',
 why:'dbt reads the raw table as a source and builds stg_github_events, a view that tidies names and types.',
 steps:[
 {t:'Declare the source',p:'<code>sources.yml</code> tells dbt that <code>raw.raw_github_events</code> lives in the <code>main</code> schema of the DuckDB file. Models then reference it with <code>{{ source(\'raw\', \'raw_github_events\') }}</code>.',e:'Tell dbt where the raw data sits.',f:'analytics/models/staging/sources.yml',hl:[1,7]},
 {t:'Lower-case and type the columns',p:'The staging model lower-cases <code>event_type</code>, <code>repo_name</code> and <code>actor_login</code>, turns <code>created_at</code> into <code>event_at</code> (timestamp) and <code>event_date</code> (date), and drops rows without an <code>event_id</code>.',e:'Same spelling and real dates everywhere, so counting and grouping work.',f:'analytics/models/staging/stg_github_events.sql',hl:[1,10]},
 {t:'A view, not a table',p:'In <code>dbt_project.yml</code>, everything in <code>staging/</code> is materialized as a <b>view</b>, so it always reflects the raw table at query time.',e:'A saved query, not a copy of the data.',f:'analytics/dbt_project.yml',hl:[6,11]}],
 q:[{q:'A new raw row arrives after dbt run. Does stg_github_events see it?',o:['Yes, it is a view','No, only after dbt run'],a:0,w:'Views are re-evaluated when queried. The mart tables, however, only change on the next dbt run.'}]},
{id:'mart',n:'Mart',tool:'dbt tables',task:'dbt_run',
 title:'Build analytics-ready tables',
 why:'Three mart models turn the cleaned events into a fact table and two dimensions that the dashboard reads.',
 steps:[
 {t:'fct_events',p:'One row per event: id, type, repo, actor, <code>event_at</code>, <code>event_date</code>. This is what you count and slice.',e:'The list of everything that happened.',f:'analytics/models/marts/fct_events.sql',hl:[1,8]},
 {t:'dim_repos',p:'One row per repo with <code>total_events</code>, <code>distinct_actors</code>, and first and last event time. The snapshot watches this table.',e:'A summary card per repository.',f:'analytics/models/marts/dim_repos.sql',hl:[1,8]},
 {t:'dim_actors',p:'One row per user with their event count, how many repos they touched, and when they were first and last seen.',e:'A summary card per person.',f:'analytics/models/marts/dim_actors.sql',hl:[1,8]},
 {t:'Tables, rebuilt each run',p:'Marts are <b>tables</b>: <code>dbt run</code> rebuilds them from staging every time. In the real run they held 304 events, 36 actors and 1 repo.',e:'Fresh copies built for fast reading.',f:'analytics/dbt_project.yml',hl:[10,11]}],
 q:[{q:'Where would you look up a user’s first event?',o:['fct_events','dim_actors','dim_repos'],a:1,w:'dim_actors.first_event_at.'}]},
{id:'snapshot',n:'Snapshot',tool:'dbt snapshot',task:'dbt_snapshot',
 title:'Keep history instead of overwriting it',
 why:'dim_repos is rebuilt every day, so yesterday’s numbers would vanish. The snapshot keeps every version: Slowly Changing Dimension Type 2.',
 steps:[
 {t:'What SCD Type 2 means',p:'When a tracked value changes, the old row is <b>closed</b> (its <code>dbt_valid_to</code> is filled) and a new <b>current</b> row is added with <code>dbt_valid_to</code> = NULL. Nothing is overwritten.',e:'A logbook: each change adds a line, old lines stay.',f:'analytics/snapshots/repos_snapshot.sql',hl:[1,17]},
 {t:'The check strategy',p:'<code>strategy=\'check\'</code> with <code>check_cols=[\'total_events\', \'distinct_actors\']</code>: dbt compares those two columns for each <code>repo_name</code> and records a new version only if one changed. It is stored in the <code>snapshots</code> schema.',e:'Only write a new line when the numbers actually moved.',f:'analytics/snapshots/repos_snapshot.sql',hl:[2,9]},
 {t:'The real history',p:'In the real run, <code>apache/spark</code> went from <b>300 events / 35 actors</b> (closed) to <b>304 / 36</b> (current). Re-checked here: a new event turned 3/2 into a closed row and 4/3 into the current one.',e:'You can see what the repo looked like at any point in time.'}],
 q:[{q:'A day passes with no new events. What does the snapshot do?',o:['Adds an identical row','Nothing: the check columns did not change','Deletes the current row'],a:1,w:'The check strategy only records changes.'},
    {q:'How do you find the current version of a repo?',o:['dbt_valid_to IS NULL','dbt_valid_from IS NULL','The highest total_events'],a:0,w:'The open row has no end date.'}]},
{id:'test',n:'Test',tool:'dbt test',task:'dbt_test',
 title:'Stop bad data before it reaches the dashboard',
 why:'schema.yml declares 12 tests. dbt test runs them as the last Airflow task, so a failure turns the day red.',
 steps:[
 {t:'unique and not_null',p:'<code>event_id</code> must be unique and present in staging and in <code>fct_events</code>; <code>repo_name</code> and <code>actor_login</code> must be present in staging; each dimension key must be unique and present.',e:'No duplicates, no blanks where it matters.',f:'analytics/models/schema.yml',hl:[1,22]},
 {t:'relationships',p:'Every <code>repo_name</code> in <code>fct_events</code> must exist in <code>dim_repos</code>, and every <code>actor_login</code> in <code>dim_actors</code>. No orphan facts.',e:'Every event points at a repo and a person we know.',f:'analytics/models/schema.yml',hl:[23,34]},
 {t:'12 tests, 12 passes',p:'That is 4 <code>unique</code>, 6 <code>not_null</code> and 2 <code>relationships</code> tests. The real run reported <b>PASS=12 WARN=0 ERROR=0</b>, and so did a fresh run here.',e:'A green light for the day’s data.'}],
 q:[{q:'An event arrives with no actor login. Which tests fail?',o:['None','not_null on stg actor_login and on dim_actors','Only unique_fct_events_event_id'],a:1,w:'Both columns get a NULL. The relationships test ignores NULLs, so it still passes. Try it in the Control room.'}]},
{id:'orchestrate',n:'Orchestrate',tool:'Airflow · Docker',task:'airflow',
 title:'Run it every day, in order',
 why:'An Airflow DAG chains the four commands; Docker Compose runs Airflow on your laptop with the repo mounted inside.',
 steps:[
 {t:'Four BashOperators',p:'<code>ingest_events &gt;&gt; dbt_run &gt;&gt; dbt_snapshot &gt;&gt; dbt_test</code>. Each runs a shell command with its working directory set, so relative paths like <code>data/</code> and <code>../data/warehouse.duckdb</code> work.',e:'A checklist that runs itself, step after step.',f:'dags/github_warehouse_dag.py',hl:[41,65]},
 {t:'Schedule and retries',p:'<code>schedule="@daily"</code>, <code>catchup=False</code> (no back-filling of missed days), and each task retries <b>once</b> after 5 minutes. If a task still fails, everything after it is skipped.',e:'Once a day; one second chance; a failure stops the line.',f:'dags/github_warehouse_dag.py',hl:[26,40]},
 {t:'Docker Compose',p:'One <code>apache/airflow:2.10.5</code> container runs <code>standalone</code>, installs duckdb, dbt-duckdb, requests and python-dotenv on start, mounts the repo at <code>/opt/airflow/project</code>, and receives <code>GITHUB_TOKEN</code> from your <code>.env</code> by interpolation.',e:'Airflow in a box, sharing your project folder.',f:'docker-compose.yaml',hl:[5,25]},
 {t:'The real run',p:'All 4 tasks went green in <b>25 seconds</b>.',e:'Start to finish in under half a minute.'}],
 q:[{q:'dbt_snapshot fails twice. What happens to dbt_test?',o:['It runs anyway','It is skipped (upstream failed)','It retries the snapshot'],a:1,w:'Downstream tasks only run when upstream tasks succeed.'}]},
{id:'visualise',n:'Visualise',tool:'Python · HTML',task:'dashboard',
 title:'Turn the marts into a page',
 why:'dashboard.py opens the warehouse read-only and writes one self-contained, interactive dashboard.html.',
 steps:[
 {t:'Read-only and schema-agnostic',p:'It connects with <code>read_only=True</code>, finds each mart with <code>information_schema</code> wherever dbt put it, and also reads dbt’s own <code>analytics/target/run_results.json</code> to show the latest test results.',e:'Look, don’t touch.',f:'dashboard.py',hl:[27,61]},
 {t:'The data it embeds',p:'Up to 20,000 of the newest rows of <code>fct_events</code>, every <code>dim_repos</code> row and the full <code>repos_snapshot</code> history go into the page as JSON, safely escaped.',e:'One query per table, packed into the HTML.',f:'dashboard.py',hl:[63,120]},
 {t:'An interactive page, no server',p:'The single <code>dashboard.html</code> has KPI cards, events per hour with hover tooltips, events by type and top actors (click to filter), time-range and search filters, the SCD history, a paged event feed, the test results, and links to the GitHub API endpoint each repo is ingested from.',e:'Open it in any browser, offline; everything is clickable.',f:'dashboard.py',hl:[265,330]}],
 q:[{q:'fct_events stores “pullrequestreviewevent”, but the dashboard shows “PR review”. Why?',o:['GitHub sends both','stg_github_events lower-cases event_type; the page maps it to a friendly label','dashboard.py renames it in SQL'],a:1,w:'Staging applies lower(event_type); the dashboard’s JavaScript only changes the label it displays.'}]}
];

const NOTES=[
 ['High','var(--red)','The checkpoint is saved before the load',`In <code>main()</code>, <code>save_state(state)</code> runs on line 130, before <code>load_events</code> on line 133. If the DuckDB load fails, <code>state.json</code> already holds the new ETag and <code>last_event_id</code>, so the next run gets a 304 or skips those IDs and the events are never loaded. The README says “if a run fails, the checkpoint doesn't move”, which is not what the code does.`,'Call <code>save_state(state)</code> only after <code>load_events</code> succeeds (after <code>con.close()</code>).','ingest_events.py',[122,138]],
 ['Low','var(--amber)','The README mentions accepted-values tests that do not exist',`The README lists “unique, not_null, accepted values, relationships”, but <code>schema.yml</code> has 4 unique, 6 not_null and 2 relationships tests, and no accepted_values.`,'Update the README, or add an <code>accepted_values</code> test on <code>event_type</code>.','analytics/models/schema.yml',[1,34]],
 ['Low','var(--amber)','Event types are lower-cased in the warehouse',`<code>stg_github_events</code> applies <code>lower(event_type)</code>, so the warehouse stores <code>pullrequestreviewevent</code> while the README tables use GitHub’s <code>PullRequestReviewEvent</code>. The new dashboard shows friendly labels, but anyone querying the marts sees lower case.`,'Keep the original case in staging, or document that event types are lower-cased.','analytics/models/staging/stg_github_events.sql',[1,10]],
 ['Low','var(--amber)','load_events says it returns int but returns two values',`The signature is <code>-&gt; int</code>, but it returns <code>after - before, after</code>, which <code>main()</code> unpacks as <code>inserted, total</code>.`,'Change the annotation to <code>-&gt; tuple[int, int]</code>.','ingest_events.py',[83,111]],
 ['Tidy','var(--mute)','A compiled .pyc file is committed',`<code>dags/__pycache__/github_warehouse_dag.cpython-312.pyc</code> is in git, and <code>.gitignore</code> does not cover <code>__pycache__/</code>. <code>analytics/.user.yml</code> (dbt’s anonymous user id) is committed too.`,'Add <code>__pycache__/</code> and <code>analytics/.user.yml</code> to <code>.gitignore</code> and remove them from git.',null,null]
];
let R=Math.floor(1337);const rnd=()=>{R=(R*1103515245+12345)%2147483648;return R/2147483648};
const TYPES=[['PullRequestReviewEvent',100],['PullRequestReviewCommentEvent',84],['IssueCommentEvent',52],['PullRequestEvent',52],['PushEvent',9],['ForkEvent',2],['WatchEvent',1]];
function makeFeed(){
 R=1337;const types=[];TYPES.forEach(([t,n])=>{for(let i=0;i<n;i++)types.push(t)});
 for(let i=types.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[types[i],types[j]]=[types[j],types[i]]}
 const actors=[];for(let i=0;i<57;i++)actors.push('actor-01');
 const w=[31,24,19,16,14,12,10,9,8,7,6,6,5,5,4,4,4,3,3,3,3,2,2,2,2,2,2,1,1,1,1,1,1,1];
 w.forEach((n,k)=>{for(let i=0;i<n;i++)actors.push('actor-'+String(k+2).padStart(2,'0'))});
 while(actors.length<300)actors.push('actor-02');actors.length=300;
 for(let i=actors.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[actors[i],actors[j]]=[actors[j],actors[i]]}
 const base=Date.UTC(2026,11,17,20,0,0);
 return types.map((t,i)=>({id:50100000000+i*37,type:t,repo:'apache/spark',actor:actors[i],at:new Date(i<22?base+i*600e3:Date.UTC(2026,11,18,0,30)+(i-22)*170e3)}));
}
let S;
function resetSim(){
 S={feed:makeFeed(),state:{},raw:new Map(),rawV:0,martV:-1,marts:null,snap:[],tests:null,dag:null,clock:Date.UTC(2026,11,18,14,20),log:[],lastIns:null,added:0,bad:false,busy:false};
 log('d','# Sample feed: 300 events on apache/spark, shaped like the real 18 Dec run. Nothing has run yet.');
}
const fmt=t=>new Date(t).toISOString().slice(0,16).replace('T',' ');
function etag(){const top=S.feed[S.feed.length-1];return`W/"${(top.id*2654435761%4294967296).toString(16)}"`}
function log(k,t){S.log.push([k,t]);if(S.log.length>400)S.log.shift()}
function tick(m){S.clock+=m*60e3}
function ingest(){
 tick(1);log('c','$ python ingest_events.py');S.last={op:'ingest',hit304:false,fetched:0,inserted:0,lost:!S.state['apache/spark']&&S.raw.size>0};
 const st=S.state['apache/spark']||{},feed=[...S.feed].reverse().slice(0,300);let events=[];
 if(st.etag&&st.etag===etag()){S.last.hit304=true;log('','apache/spark: no changes since last run (ETag match)')}
 else{const last=st.last_event_id||0;
  for(let p=0;p<3;p++){const batch=feed.slice(p*100,p*100+100);if(p===0)(S.state['apache/spark']=S.state['apache/spark']||{}).etag=etag();const fresh=batch.filter(e=>e.id>last);events.push(...fresh);if(fresh.length<batch.length||!batch.length)break}
  if(events.length)S.state['apache/spark'].last_event_id=Math.max(...events.map(e=>e.id));}
 log('','apache/spark: fetched '+events.length+' new events');
 let ins=0;events.forEach(e=>{if(!S.raw.has(e.id)){S.raw.set(e.id,{...e,ing:S.clock});ins++}});
 if(ins)S.rawV++;S.lastIns=ins;S.last.fetched=events.length;S.last.inserted=ins;S.last.types=events.slice(0,40).map(e=>e.actor==null?'bad':e.type);
 log('','events received: '+events.length);log('','new rows inserted: '+ins);log('','total rows in raw_github_events: '+S.raw.size);
 if(!ins)log('w','Idempotent: re-running added no duplicates.');
 return true;
}
function stgRows(){return[...S.raw.values()].filter(r=>r.id!=null).map(r=>({event_id:r.id,event_type:r.type.toLowerCase(),repo_name:r.repo.toLowerCase(),actor_login:r.actor==null?null:r.actor.toLowerCase(),event_at:r.at,event_date:fmt(r.at).slice(0,10)}))}
function agg(rows,key,other){const m=new Map();rows.forEach(r=>{const k=r[key];if(!m.has(k))m.set(k,{n:0,set:new Set(),first:r.event_at,last:r.event_at});const g=m.get(k);g.n++;g.set.add(r[other]);if(r.event_at<g.first)g.first=r.event_at;if(r.event_at>g.last)g.last=r.event_at});return[...m].map(([k,g])=>({key:k,total:g.n,distinct:[...g.set].filter(x=>x!=null).length,first:g.first,last:g.last}))}
function dbtRun(){
 tick(1);log('c','$ dbt run --profiles-dir .');
 if(!S.raw.size){log('e','Runtime Error: Catalog Error: Table with name raw_github_events does not exist! (run ingest first)');return false}
 const stg=stgRows();S.marts={fct:stg,repos:agg(stg,'repo_name','actor_login'),actors:agg(stg,'actor_login','repo_name')};S.martV=S.rawV;
 log('','1 of 4 OK created sql view model main.stg_github_events ....... [OK]');
 log('','2 of 4 OK created sql table model main.dim_actors ............. [OK '+S.marts.actors.length+']');
 log('','3 of 4 OK created sql table model main.dim_repos .............. [OK '+S.marts.repos.length+']');
 log('','4 of 4 OK created sql table model main.fct_events ............. [OK '+S.marts.fct.length+']');
 log('c','Done. PASS=4 WARN=0 ERROR=0 SKIP=0 TOTAL=4');return true;
}
function dbtSnapshot(){
 tick(1);log('c','$ dbt snapshot --profiles-dir .');
 if(!S.marts){log('e','Compilation Error: dim_repos was not found (run dbt run first)');return false}
 S.marts.repos.forEach(r=>{const curRow=S.snap.find(x=>x.repo===r.key&&x.to==null);
  if(!curRow)S.snap.push({repo:r.key,total:r.total,actors:r.distinct,from:S.clock,to:null});
  else if(curRow.total!==r.total||curRow.actors!==r.distinct){curRow.to=S.clock;S.snap.push({repo:r.key,total:r.total,actors:r.distinct,from:S.clock,to:null})}});
 log('','1 of 1 OK snapshotted snapshots.repos_snapshot ............... [OK]');log('c','Done. PASS=1 WARN=0 ERROR=0 SKIP=0 TOTAL=1');
 if(S.martV<S.rawV)log('w','Note: dim_repos was built before the latest ingest, so the snapshot saw the older numbers.');
 return true;
}
const TESTS=['not_null_dim_actors_actor_login','not_null_dim_repos_repo_name','not_null_fct_events_event_id','not_null_stg_github_events_actor_login','not_null_stg_github_events_event_id','not_null_stg_github_events_repo_name','relationships_fct_events_actor_login__actor_login__ref_dim_actors_','relationships_fct_events_repo_name__repo_name__ref_dim_repos_','unique_dim_actors_actor_login','unique_dim_repos_repo_name','unique_fct_events_event_id','unique_stg_github_events_event_id'];
function dbtTest(){
 tick(1);log('c','$ dbt test --profiles-dir .');
 if(!S.marts){log('e','Runtime Error: models not built (run dbt run first)');return false}
 const stg=stgRows(),M=S.marts,uniq=a=>{const v=a.filter(x=>x!=null);return new Set(v).size===v.length},nn=a=>a.every(x=>x!=null);
 const repos=new Set(M.repos.map(r=>r.key)),acts=new Set(M.actors.map(r=>r.key));
 const res=[nn(M.actors.map(r=>r.key)),nn(M.repos.map(r=>r.key)),nn(M.fct.map(r=>r.event_id)),nn(stg.map(r=>r.actor_login)),nn(stg.map(r=>r.event_id)),nn(stg.map(r=>r.repo_name)),
  M.fct.every(r=>r.actor_login==null||acts.has(r.actor_login)),M.fct.every(r=>r.repo_name==null||repos.has(r.repo_name)),uniq(M.actors.map(r=>r.key)),uniq(M.repos.map(r=>r.key)),uniq(M.fct.map(r=>r.event_id)),uniq(stg.map(r=>r.event_id))];
 S.tests=res;res.forEach((ok,i)=>log(ok?'':'e',`${i+1} of 12 ${ok?'PASS':'FAIL 1'} ${TESTS[i]}`));
 const f=res.filter(x=>!x).length;log(f?'e':'c',`Done. PASS=${12-f} WARN=0 ERROR=${f} SKIP=0 TOTAL=12`);
 return!f;
}
function newActivity(){
 tick(240);const top=S.feed[S.feed.length-1];
 const add=S.added===0?[['PullRequestEvent','actor-05'],['IssueCommentEvent','actor-03'],['PushEvent','actor-02'],['WatchEvent','actor-36']]:Array.from({length:2+Math.floor(rnd()*3)},()=>[TYPES[Math.floor(rnd()*4)][0],'actor-'+String(1+Math.floor(rnd()*36)).padStart(2,'0')]);
 add.forEach(([t,a],i)=>S.feed.push({id:top.id+37*(i+1),type:t,repo:'apache/spark',actor:a,at:new Date(S.clock-((add.length-i)*60e3))}));
 while(S.feed.length>300)S.feed.shift();
 S.added++;log('d',`# ${add.length} new events happened on GitHub (newest id ${S.feed[S.feed.length-1].id}). GitHub still keeps only the newest 300.`);
}
function badEvent(){
 tick(30);const top=S.feed[S.feed.length-1];S.feed.push({id:top.id+37,type:'IssuesEvent',repo:'apache/spark',actor:null,at:new Date(S.clock)});while(S.feed.length>300)S.feed.shift();S.bad=true;
 log('w','# An event with no actor login appeared on GitHub. ingest_events.py will store NULL in actor_login.');
}
function lostState(){S.state={};log('w','$ rm data/state.json   # the checkpoint and ETag are gone; the next run fetches all 300 again')}
async function runDag(){
 if(S.busy)return;S.busy=true;const tasks=['ingest_events','dbt_run','dbt_snapshot','dbt_test'],fn=[ingest,dbtRun,dbtSnapshot,dbtTest];
 S.dag=tasks.map(t=>({t,s:'queued'}));log('c',`# Airflow: DAG github_activity_warehouse, run for ${fmt(S.clock).slice(0,10)}`);draw();
 let failed=false;
 for(let i=0;i<4;i++){
  if(failed){S.dag[i].s='upstream_failed';continue}
  S.dag[i].s='running';draw();await wait(300);
  let ok=fn[i]();S.lastOp=['ingest','run','snap','test'][i];await animate(S.lastOp,ok);
  if(!ok){S.dag[i].s='up_for_retry';log('w',`# ${tasks[i]} failed: up_for_retry, retrying after retry_delay (5 minutes)`);draw();await wait(900);tick(5);ok=fn[i]();await animate(['ingest','run','snap','test'][i],ok);}
  S.dag[i].s=ok?'success':'failed';if(!ok){failed=true;log('e',`# ${tasks[i]} failed after 1 retry. Downstream tasks: upstream_failed. DAG run failed.`)}
  draw();
 }
 if(!failed)log('c','# DAG run success: all 4 tasks green.');
 S.busy=false;draw();
}
const wait=ms=>new Promise(r=>setTimeout(r,RM?0:ms));
function act(f){if(S.busy)return;f();draw()}
