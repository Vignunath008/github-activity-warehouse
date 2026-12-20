"""Build index.html: embeds the repository files the lessons quote."""
import json, pathlib, sys
HERE = pathlib.Path(__file__).resolve().parent
R = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent
F = ['ingest_events.py', 'analytics/models/staging/sources.yml', 'analytics/models/staging/stg_github_events.sql',
     'analytics/models/marts/dim_repos.sql', 'analytics/models/marts/dim_actors.sql', 'analytics/models/marts/fct_events.sql',
     'analytics/snapshots/repos_snapshot.sql', 'analytics/models/schema.yml', 'analytics/dbt_project.yml', 'analytics/profiles.yml',
     'dags/github_warehouse_dag.py', 'docker-compose.yaml', 'dashboard.py',
     'analysis/pandas_report.py', 'snowflake/export_events.py', 'snowflake/load_to_snowflake.py', 'snowflake/setup.sql',
     '.github/workflows/ci.yml', 'scripts/seed_ci_db.py', 'tests/test_pandas_report.py', '.gitignore']
files = {p: (R / p).read_text().rstrip('\n') for p in F}
js = json.dumps(files, ensure_ascii=False).replace('</', '<\\/')
src = (HERE / 'src' / 'app.html').read_text()
app = (HERE / 'src' / 'parts.js').read_text() + '\n' + (HERE / 'src' / 'ui.js').read_text()
out = src.replace('/*__FILES__*/{}', js).replace('/*__APP__*/', app)
(HERE / 'index.html').write_text(out)
print('built', len(out), 'bytes')
