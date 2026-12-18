
    

    create  table
      "warehouse"."main"."dim_actors__dbt_tmp"
  
    
    as (
      select
    actor_login,
    count(*) as total_events,
    count(distinct repo_name) as distinct_repos,
    min(event_at) as first_event_at,
    max(event_at) as last_event_at
from "warehouse"."main"."stg_github_events"
group by 1
    );
    
  