
  
  create view "warehouse"."main"."stg_github_events__dbt_tmp" as (
    select
    event_id,
    lower(event_type) as event_type,
    lower(repo_name) as repo_name,
    lower(actor_login) as actor_login,
    cast(created_at as timestamp) as event_at,
    cast(created_at as date) as event_date,
    ingested_at
from "warehouse"."main"."raw_github_events"
where event_id is not null
  );
