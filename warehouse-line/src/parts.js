/* ================= helpers ================= */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const store={get(k,d){try{const v=localStorage.getItem('wl.'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('wl.'+k,JSON.stringify(v))}catch(e){}}};
const TASKC={ingest_events:'var(--acc)',dbt_run:'var(--blue)',dbt_snapshot:'var(--plum)',dbt_test:'var(--amber)',airflow:'var(--track)',dashboard:'var(--g4)',analysis:'var(--c5)',snowflake:'var(--c3)',ci:'var(--ink2)'};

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
 {t:'Read-only and schema-agnostic',p:'It connects with <code>read_only=True</code> and finds each mart with <code>information_schema</code>, wherever dbt put it.',e:'Look, don’t touch.',f:'dashboard.py',hl:[27,60]},
 {t:'One small cube of data',p:'A single query groups <code>fct_events</code> by event type, day, actor and repo with a count. That “cube”, plus <code>dim_repos</code> and the snapshot history, is embedded in the page as JSON (with <code>&lt;/</code> escaped).',e:'Pack the numbers once, then let the browser do the slicing.',f:'dashboard.py',hl:[61,93]},
 {t:'Filters, tooltips and a sortable table',p:'In the browser, the event-type chips filter everything: the animated KPI counters, events by type and by day (hover for a tooltip), and the top-actors table, which you can search and sort by clicking its headers. A button switches light and dark.',e:'Click a chip and every number on the page re-computes.',f:'dashboard.py',hl:[401,483]}],
 q:[{q:'fct_events stores “pullrequestreviewevent”, but the dashboard shows “Pull Request Review”. Why?',o:['GitHub sends both','stg_github_events lower-cases event_type; the page maps it to a friendly label','dashboard.py renames it in SQL'],a:1,w:'Staging applies lower(event_type); the dashboard’s JavaScript only changes the label it displays.'}]},
{id:'analyse',n:'Analyse',tool:'Python · pandas',task:'analysis',
 title:'Profile the marts with pandas',
 why:'analysis/pandas_report.py reads fct_events from DuckDB into a pandas DataFrame and writes a short Markdown report: counts, duplicates, nulls, top event types and top actors.',
 steps:[
 {t:'Read the mart into pandas',p:'<code>load_events</code> opens the warehouse read-only, selects six columns from <code>fct_events</code> into a DataFrame and converts the timestamps.',e:'Pull the finished table into a spreadsheet-like object you can slice in Python.',f:'analysis/pandas_report.py',hl:[9,22]},
 {t:'Profile the data',p:'<code>build_report</code> counts total events, distinct actors and repos, <b>duplicate event_ids</b> and <b>rows with any null</b>, then adds events by type, the top 10 actors, events by day and nulls per column.',e:'A health check: how many rows, any repeats, anything missing?',f:'analysis/pandas_report.py',hl:[30,54]},
 {t:'Defect #7: an empty warehouse',p:'Issue #7 asked for a clear message instead of a failure when <code>fct_events</code> is empty. The fix is a guard at the top of <code>build_report</code>, locked in by a regression test. The guard covers an empty table: if dbt has not built <code>fct_events</code> at all, DuckDB still raises <code>Catalog Error: Table with name fct_events does not exist!</code>',e:'An empty table gets a friendly message; a missing table is still an error.',f:'analysis/pandas_report.py',hl:[30,32]},
 {t:'The report file',p:'<code>main()</code> writes <code>reports/pandas_report.md</code> and prints a one-line summary. On the real run: <b>304</b> events, <b>36</b> actors, <b>1</b> repo, <b>0</b> duplicate event_ids and <b>0</b> rows with nulls. The top actor, <code>heartsavior</code>, has 57 events.',e:'One page you can read, diff and commit.',f:'analysis/pandas_report.py',hl:[56,61]}],
 q:[{q:'Two events: one by “a”, one with a NULL actor_login. What does the report say?',o:['Distinct actors: 2, Rows with any null: 0','Distinct actors: 1, Rows with any null: 1','The report crashes'],a:1,w:'nunique() skips NULL, and isna().any(axis=1) counts the row that has one. (Checked by running the script.)'},
    {q:'You run pandas_report.py on a fresh warehouse before dbt run. What happens?',o:['A “No events found” message','DuckDB Catalog Error: fct_events does not exist','An empty report file'],a:1,w:'The empty-table guard only helps when fct_events exists but has no rows. (Checked by running the script.)'}]},
{id:'snowflake',n:'Snowflake',tool:'Cloud warehouse',task:'snowflake',
 title:'Copy the warehouse to the cloud',
 why:'Three small files move the raw events from DuckDB into Snowflake and rebuild the same marts there in SQL. Credentials come only from environment variables.',
 steps:[
 {t:'Export from DuckDB',p:'<code>export_events.py</code> runs one <code>COPY (SELECT …) TO … (HEADER)</code>, writes <code>data/raw_github_events.csv</code> ordered by <code>created_at</code>, and prints how many rows it exported.',e:'Dump the raw table to a CSV file, the universal hand-off format.',f:'snowflake/export_events.py',hl:[8,14]},
 {t:'Create the Snowflake tables',p:'<code>setup.sql</code> creates the <code>GITHUB_WAREHOUSE</code> database, the <code>RAW</code> and <code>ANALYTICS</code> schemas and <code>RAW_GITHUB_EVENTS</code>. <code>EVENT_ID</code> is declared a PRIMARY KEY, but Snowflake records that without enforcing it, so unlike DuckDB it will not reject a duplicate for you.',e:'The same table in the cloud, minus the bouncer at the door.',f:'snowflake/setup.sql',hl:[1,13]},
 {t:'PUT, then COPY INTO',p:'<code>load_to_snowflake.py</code> connects with <code>SNOWFLAKE_ACCOUNT</code>, <code>SNOWFLAKE_USER</code> and <code>SNOWFLAKE_PASSWORD</code> from the environment, <code>PUT</code>s the CSV into the table’s stage and runs <code>COPY INTO</code> with <code>ON_ERROR=\'CONTINUE\'</code>. It prints the copy result and the row count.',e:'Upload the file, then tell Snowflake to read it into the table.',f:'snowflake/load_to_snowflake.py',hl:[8,25]},
 {t:'Defect #5: the duplicate load',p:'Issue #5 pointed out that <code>COPY INTO</code> only appends, so loading twice would duplicate the 304 events. The fix is one line, <code>TRUNCATE TABLE IF EXISTS RAW_GITHUB_EVENTS</code>, before the load: the table is emptied and refilled, so RAW always equals the latest export.',e:'Empty the shelf before restocking it, so a second delivery can’t double everything.',f:'snowflake/load_to_snowflake.py',hl:[16,16]},
 {t:'Rebuild the marts in SQL',p:'The rest of <code>setup.sql</code> recreates the staging view and <code>FCT_EVENTS</code>, <code>DIM_ACTORS</code> and <code>DIM_REPOS</code> with <code>CREATE OR REPLACE</code>, using the same logic as the dbt models. In the real run <code>FCT_EVENTS</code> had <b>304</b> rows, <b>304</b> distinct event ids and <b>0</b> duplicates, and the top actor matched the pandas report (heartsavior, 57).',e:'The cloud copy answers the same questions as the local one.',f:'snowflake/setup.sql',hl:[14,32]}],
 q:[{q:'With the fix in place, you run load_to_snowflake.py twice in a row. How many rows are in RAW_GITHUB_EVENTS?',o:['Double: 608','The same 304 as after one run','0'],a:1,w:'TRUNCATE empties the table at the start of every run, so the table always equals the latest export.'},
    {q:'DuckDB rejects a duplicate event_id. Why might Snowflake accept one?',o:['Snowflake tables have no ids','Snowflake records PRIMARY KEY constraints but does not enforce them','The CSV has no header row'],a:1,w:'In Snowflake a PRIMARY KEY is informational, so the pipeline itself has to prevent duplicates.'}]},
{id:'protect',n:'Protect',tool:'GitHub Actions · Issues',task:'ci',
 title:'Catch regressions before they merge',
 why:'A GitHub Actions workflow re-runs the tests and the dbt project on every pull request and every push to main. Real defects were logged as issues and fixed through pull requests.',
 steps:[
 {t:'When CI runs',p:'<code>ci.yml</code> is named “CI Regression Tests” and triggers on <code>pull_request</code> and on <code>push</code> to <code>main</code>.',e:'Every change is checked, before and after it lands.',f:'.github/workflows/ci.yml',hl:[1,5]},
 {t:'The checks, in order',p:'On <code>ubuntu-latest</code> with Python 3.12: install <code>pandas duckdb pytest dbt-duckdb</code>, run <code>python -m pytest -q</code>, seed a warehouse, <code>dbt run</code>, then <code>dbt test</code>. If a step fails, the job stops there. Re-running these steps on the current code gives: 2 tests passed, 3 rows seeded, 4 models built, PASS=12.',e:'Test the Python, build the models, test the data: a mini version of the pipeline.',f:'.github/workflows/ci.yml',hl:[10,25]},
 {t:'Why seed a tiny warehouse?',p:'<code>data/</code> is git-ignored, so a fresh CI machine has no warehouse. <code>seed_ci_db.py</code> creates <code>raw_github_events</code> with 3 events so dbt has something to build and test.',e:'CI starts from nothing, so it brings its own tiny sample data.',f:'scripts/seed_ci_db.py',hl:[1,20]},
 {t:'Defects: issue, fix, pull request',p:'Three real defects were logged as GitHub Issues: <b>#5</b> the Snowflake load duplicates rows on re-run, <b>#6</b> generated files show up in git status, <b>#7</b> the pandas report on an empty warehouse. They were fixed in pull requests <b>#8</b> (<code>.gitignore</code>, closes #6) and <b>#9</b> (closes #5 and #7), with CI checks before merge. The Actions page shows 7 green runs.',e:'Write the bug down, fix it in a branch, let CI vouch for the fix.',f:'.gitignore',hl:[9,14]},
 {t:'A regression test locks the fix',p:'<code>test_report_handles_empty_warehouse</code> builds an empty DataFrame and asserts the report says “No events found”. If someone removes the guard, this test fails in CI and the pull request shows a red ✕.',e:'The fix comes with an alarm that rings if the bug ever returns.',f:'tests/test_pandas_report.py',hl:[17,19]}],
 q:[{q:'Which of these does the CI workflow NOT run?',o:['pytest','dbt run on a seeded warehouse','dbt snapshot and the Airflow DAG','dbt test'],a:2,w:'ci.yml runs pytest, the seed script, dbt run and dbt test. Snapshots and the Airflow DAG are not part of it.'},
    {q:'Why does CI need scripts/seed_ci_db.py?',o:['To download real GitHub events','data/ is git-ignored, so a fresh CI machine has no warehouse for dbt to build on','To start Airflow'],a:1,w:'The warehouse file is never committed, so CI creates a 3-row one.'}]}
];

const NOTES=[
 ['High','var(--red)','The checkpoint is saved before the load',`In <code>main()</code>, <code>save_state(state)</code> runs on line 130, before <code>load_events</code> on line 133. If the DuckDB load fails, <code>state.json</code> already holds the new ETag and <code>last_event_id</code>, so the next run gets a 304 or skips those IDs and the events are never loaded. The README says “if a run fails, the checkpoint doesn't move”, which is not what the code does.`,'Call <code>save_state(state)</code> only after <code>load_events</code> succeeds (after <code>con.close()</code>).','ingest_events.py',[122,138]],
 ['Low','var(--amber)','The README mentions accepted-values tests that do not exist',`The README lists “unique, not_null, accepted values, relationships”, but <code>schema.yml</code> has 4 unique, 6 not_null and 2 relationships tests, and no accepted_values.`,'Update the README, or add an <code>accepted_values</code> test on <code>event_type</code>.','analytics/models/schema.yml',[1,34]],
 ['Low','var(--amber)','Event types are lower-cased in the warehouse',`<code>stg_github_events</code> applies <code>lower(event_type)</code>, so the warehouse stores <code>pullrequestreviewevent</code> while the README tables use GitHub’s <code>PullRequestReviewEvent</code>. The new dashboard shows friendly labels, but anyone querying the marts sees lower case.`,'Keep the original case in staging, or document that event types are lower-cased.','analytics/models/staging/stg_github_events.sql',[1,10]],
 ['Low','var(--amber)','load_events says it returns int but returns two values',`The signature is <code>-&gt; int</code>, but it returns <code>after - before, after</code>, which <code>main()</code> unpacks as <code>inserted, total</code>.`,'Change the annotation to <code>-&gt; tuple[int, int]</code>.','ingest_events.py',[83,111]],
 ['Low','var(--amber)','The pandas report still crashes if dbt has not run',`The empty-warehouse guard (issue #7) only covers a <code>fct_events</code> table that exists but has no rows. If dbt has not created it, <code>load_events</code> raises <code>Catalog Error: Table with name fct_events does not exist!</code>, even though the friendly message says “Run ingestion and dbt first”. Checked by running the script.`,'Catch the DuckDB error in <code>load_events</code> (or check <code>information_schema</code>) and return an empty DataFrame, so the same friendly message appears.','analysis/pandas_report.py',[9,22]],
 ['Low','var(--amber)','COPY INTO with ON_ERROR=\'CONTINUE\' can skip rows quietly',`<code>load_to_snowflake.py</code> prints the COPY result and the final row count but never compares it with the number of exported rows, so a skipped row would only be noticed by eye.`,'Pass the exported count along (or re-count the CSV) and fail if the Snowflake count differs.','snowflake/load_to_snowflake.py',[18,25]],
 ['Low','var(--amber)','The marts exist twice: in dbt and in setup.sql',`<code>setup.sql</code> re-implements the staging view and the three marts in Snowflake SQL, and the dbt tests do not run against that copy. A change to one can drift from the other. The TRUNCATE fix is also a full reload, which is fine at 304 rows; the issue’s other option, a MERGE on <code>EVENT_ID</code>, scales better.`,'Add a <code>dbt-snowflake</code> target so the same models and tests run there, or add a check that compares row counts.','snowflake/setup.sql',[14,30]],
 ['Low','var(--amber)','CI does not run dbt snapshot, ingestion or the DAG',`<code>ci.yml</code> runs pytest, the seeded <code>dbt run</code> and <code>dbt test</code>. The snapshot, <code>ingest_events.py</code> and the Airflow DAG are not exercised, and the 3-row seed means the tests never see real data.`,'Add <code>dbt snapshot</code> to the workflow and a small pytest for <code>load_events</code> that inserts the same events twice and expects no new rows.','.github/workflows/ci.yml',[14,25]],
 ['Tidy','var(--mute)','Ignored files that are still tracked',`<code>.gitignore</code> now lists <code>__pycache__/</code> and <code>*.pyc</code>, but <code>dags/__pycache__/github_warehouse_dag.cpython-312.pyc</code> was committed earlier, and ignoring a file does not untrack it. <code>analytics/.user.yml</code> (dbt’s anonymous user id) is tracked too.`,'Run <code>git rm --cached</code> on both and add <code>analytics/.user.yml</code> to <code>.gitignore</code>.',null,null],
 ['Tidy','var(--mute)','The install line misses two packages',`The README’s <code>pip install requests pandas duckdb dbt-duckdb python-dotenv</code> has neither <code>pytest</code> (the tests and CI need it) nor <code>snowflake-connector-python</code> (<code>load_to_snowflake.py</code> fails with <code>ModuleNotFoundError</code> without it).`,'Add both to the install line, or add a <code>requirements.txt</code>.',null,null]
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
 S={feed:makeFeed(),state:{},raw:new Map(),rawV:0,martV:-1,marts:null,snap:[],tests:null,dag:null,clock:Date.UTC(2026,11,18,14,20),log:[],lastIns:null,added:0,bad:false,busy:false,pd:null,sf:{rows:[],loads:0,marts:null,setup:false},ci:null,def5:false,def7:false};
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
/* ---------- beyond the DAG: pandas report, Snowflake copy, CI ---------- */
function pandasReport(){
 tick(1);log('c','$ python analysis/pandas_report.py');
 if(!S.marts){S.pd={ok:false,err:true};log('e','_duckdb.CatalogException: Catalog Error: Table with name fct_events does not exist!');log('d','# The “No events found” message only covers an empty fct_events table. Run ingest and dbt first.');return false}
 const f=S.marts.fct,ids=new Set(f.map(r=>r.event_id));
 const nulls=f.filter(r=>[r.event_id,r.event_type,r.repo_name,r.actor_login,r.event_at,r.event_date].some(v=>v==null)).length;
 const cnt=new Map();f.forEach(r=>{if(r.actor_login!=null)cnt.set(r.actor_login,(cnt.get(r.actor_login)||0)+1)});
 const top=[...cnt].sort((a,b)=>b[1]-a[1]).slice(0,6);
 const actors=cnt.size,repos=new Set(f.map(r=>r.repo_name)).size;
 S.pd={ok:true,total:f.length,actors,repos,dupes:f.length-ids.size,nulls,top};
 log('',`events=${f.length} actors=${actors} repos=${repos}`);log('','wrote reports/pandas_report.md');
 if(nulls)log('w',`# Rows with any null: ${nulls}. The NULL actor is not counted in Distinct actors.`);
 return true;
}
function sfMarts(rows){
 const ids=new Set(rows.map(r=>r.id)),cnt=new Map();
 rows.forEach(r=>cnt.set(r.actor,(cnt.get(r.actor)||0)+1));
 const top=[...cnt].filter(x=>x[0]!=null).sort((a,b)=>b[1]-a[1])[0]||['–',0];
 return{fct:rows.length,distinct:ids.size,dupes:rows.length-ids.size,actors:cnt.size,top};
}
function snowflakeCopy(){
 tick(1);log('c','$ python snowflake/export_events.py');
 if(!S.raw.size){log('e','_duckdb.CatalogException: Catalog Error: Table with name raw_github_events does not exist!');return false}
 const rows=[...S.raw.values()].sort((a,b)=>a.at-b.at),sf=S.sf;
 log('',`exported ${rows.length} rows to data/raw_github_events.csv`);
 if(!sf.setup){log('d','-- first time only: snowflake/setup.sql creates GITHUB_WAREHOUSE, the RAW and ANALYTICS schemas and RAW_GITHUB_EVENTS');sf.setup=true}
 log('c','$ python snowflake/load_to_snowflake.py');
 if(S.def5)log('w','# defect #5 replay: the TRUNCATE line is missing, so COPY INTO appends to the rows already there');
 else{log('d','TRUNCATE TABLE IF EXISTS RAW_GITHUB_EVENTS');sf.rows=[]}
 log('d','PUT file://data/raw_github_events.csv @%RAW_GITHUB_EVENTS AUTO_COMPRESS=TRUE OVERWRITE=TRUE');
 sf.rows=sf.rows.concat(rows.map(r=>({id:r.id,actor:r.actor==null?null:r.actor.toLowerCase()})));sf.loads++;
 log('',`[('raw_github_events.csv.gz', 'LOADED', ${rows.length}, ${rows.length}, 1, 0, ...)]`);
 log('',`raw rows in Snowflake: ${sf.rows.length}`);
 log('c','-- snowflake/setup.sql: CREATE OR REPLACE the staging view, FCT_EVENTS, DIM_ACTORS and DIM_REPOS');
 const m=sf.marts=sfMarts(sf.rows);
 log('',`FCT_EVENTS: ${m.fct} rows, ${m.distinct} distinct event ids, ${m.dupes} duplicates`);
 if(m.dupes)log('e','# Duplicates. Snowflake records the PRIMARY KEY but does not enforce it, so nothing stopped them.');
 log('',`DIM_ACTORS top actor: ${m.top[0]} (${m.top[1]} events)`);
 return true;
}
function ciRun(){
 tick(2);const bad=S.def7,n=(S.ci?S.ci.n:0)+1;
 log('c','# Pull request opened → GitHub Actions: CI Regression Tests');
 log('d','actions/checkout@v4 · actions/setup-python@v5 (3.12) · pip install pandas duckdb pytest dbt-duckdb');
 if(bad)log('w','# defect #7 replay: this pull request removes the empty-DataFrame guard from build_report');
 const steps=['pass','pass','pass','pass'];
 log('c','$ python -m pytest -q');
 if(bad){steps[0]='fail';log('e','.F                                                                       [100%]');log('e','FAILED tests/test_pandas_report.py::test_report_handles_empty_warehouse');log('e','1 failed, 1 passed');steps[1]=steps[2]=steps[3]='skipped'}
 else{log('','..                                                                       [100%]');log('','2 passed')}
 const rest=[['python scripts/seed_ci_db.py','seeded 3 rows'],['dbt run --profiles-dir .','Done. PASS=4 WARN=0 ERROR=0 SKIP=0 TOTAL=4'],['dbt test --profiles-dir .','Done. PASS=12 WARN=0 ERROR=0 SKIP=0 TOTAL=12']];
 rest.forEach(([c,o],i)=>{if(steps[i+1]==='skipped')log('d',`- ${c}   (skipped: an earlier step failed)`);else{log('c','$ '+c);log('',o)}});
 const ok=!bad;S.ci={ok,steps,n};
 log(ok?'c':'e',ok?'✓ All checks passed: safe to merge.':'✕ CI failed: fix it before merging.');
 return ok;
}
function toggleDef(k){
 if(k==='def5'){S.def5=!S.def5;log('d',S.def5?'# Defect #5 replay ON: the next Snowflake load will skip the TRUNCATE.':'# Defect #5 replay OFF: the load starts with TRUNCATE again.')}
 else{S.def7=!S.def7;log('d',S.def7?'# Defect #7 replay ON: the next pull request will break the empty-warehouse guard.':'# Defect #7 replay OFF: the guard is back in place.')}
}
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
