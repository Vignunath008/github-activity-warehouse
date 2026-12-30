# GitHub Activity Dashboard (Power BI)

A BI dashboard built on top of the warehouse produced by this pipeline
(GitHub REST API → DuckDB → dbt). It answers four questions about
apache/spark activity: how much happened, who did it, what kind of work
it was, and which parts of the code got the most review attention.

## 1. Build the dataset

```bash
python scripts/build_bi_dataset.py
```

This reads `data/warehouse.duckdb` and writes a star schema to `bi/data/`:

| File | Rows | What it holds |
|---|---|---|
| `fact_events.csv` | 304 | One row per event: date, hour, contributor, event name and category, PR action, review state, label, code area |
| `dim_actors.csv` | 36 | One row per contributor: total events, first/last seen, Human or Bot |
| `dim_repos.csv` | 1 | One row per repository |
| `dim_date.csv` | 2 | Calendar table for the date range |
| `github_activity_bi.xlsx` | — | The same four tables as sheets in one Excel file |

The extra columns (`action`, `review_state`, `label_name`, `code_area`) are
parsed from the raw JSON payloads, so the dashboard can show more than the
dbt models alone.

## 2. Where to build it

Power BI Desktop runs on **Windows only**. On a Mac, pick one:

- **Power BI on Windows**: a college lab PC, or a Windows virtual machine.
  Use the steps below as written.
- **Power BI in the browser** (app.powerbi.com): sign in with a college
  (work/school) Microsoft account, then *Create → Excel* and upload
  `github_activity_bi.xlsx`. Personal Gmail/Outlook accounts can't sign up.
- **Tableau Public** (free, runs on Mac): *Connect → Microsoft Excel* →
  `github_activity_bi.xlsx`, then build the same four visuals.

## 3. Load and model (Power BI Desktop)

1. *Home → Get data → Text/CSV*, load the four CSVs (or *Excel* and tick all four sheets).
2. *Model view*, create relationships (many-to-one, single direction):
   - `fact_events[actor_login]` → `dim_actors[actor_login]`
   - `fact_events[repo_name]` → `dim_repos[repo_name]`
   - `fact_events[event_date]` → `dim_date[date]`
3. Mark `dim_date` as the date table (*Table tools → Mark as date table → date*).
4. Add the measures in `bi/measures.dax` (*Modeling → New measure*).

## 4. Visuals (one page)

| Visual | Fields |
|---|---|
| 4 KPI cards | `Total Events`, `Active Contributors`, `PRs Touched`, `Approval Rate %` |
| Bar chart: top contributors | Axis `dim_actors[actor_login]`, Values `Total Events`, Top N = 10 |
| Donut: work mix | Legend `fact_events[event_category]`, Values `Total Events` |
| Column chart: activity by hour (UTC) | Axis `fact_events[event_hour]`, Values `Total Events` |
| Bar chart: code areas under review | Axis `fact_events[code_area]`, Values `Total Events` (filter out blank) |
| Slicers | `dim_actors[actor_type]`, `fact_events[event_category]` |

Title it *apache/spark activity — 17–18 Dec 2026*.

## 5. Check the numbers

With no filters, the cards should show:

| Measure | Expected |
|---|---|
| Total Events | 304 |
| Active Contributors | 36 |
| PRs Touched | 66 |
| Reviews | 100 |
| Approvals | 9 |
| Approval Rate % | 9.0% |
| Code Review Share % | 60.5% |
| Bot Events | 28 |
| Events per Contributor | 8.4 |

If a number differs, check the relationships in step 3.

## 6. Finish

Save the report, take a screenshot of the page, and add it to
`images/powerbi-dashboard.png` and the main README.

## Result

Built in the Power BI service (web), with the workbook linked from this branch.
All nine measures were checked in DAX query view and match the table above.

![Power BI dashboard](../images/powerbi-dashboard.png)

Note: `PRs Touched` uses `DISTINCTCOUNTNOBLANK`. Plain `DISTINCTCOUNT` counts
the blank value from events with no PR or issue and returns 67.
