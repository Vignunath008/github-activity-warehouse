import pandas as pd
from analysis.pandas_report import build_report

def test_report_counts_events_and_duplicates():
    df = pd.DataFrame({
        "event_id": ["1", "1", "2"],
        "event_type": ["pushevent", "pushevent", "watchevent"],
        "repo_name": ["apache/spark"] * 3,
        "actor_login": ["a", "a", "b"],
        "event_at": pd.to_datetime(["2026-12-18", "2026-12-18", "2026-12-19"]),
        "event_date": pd.to_datetime(["2026-12-18", "2026-12-18", "2026-12-19"]).date,
    })
    report = build_report(df)
    assert "Total events: **3**" in report
    assert "Duplicate event_ids: **1**" in report

def test_report_handles_empty_warehouse():
    df = pd.DataFrame(columns=["event_id","event_type","repo_name","actor_login","event_at","event_date"])
    assert "No events found" in build_report(df)
