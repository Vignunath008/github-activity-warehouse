{% snapshot repos_snapshot %}
{{
    config(
      target_schema='snapshots',
      unique_key='repo_name',
      strategy='check',
      check_cols=['total_events', 'distinct_actors']
    )
}}
select
    repo_name,
    total_events,
    distinct_actors,
    first_event_at,
    last_event_at
from {{ ref('dim_repos') }}
{% endsnapshot %}
