select
    event_id,
    event_type,
    repo_name,
    actor_login,
    event_at,
    event_date
from {{ ref('stg_github_events') }}
