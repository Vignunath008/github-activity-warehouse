
    

    create  table
      "warehouse"."main"."dim_repos__dbt_tmp"
  
    
    as (
      select
    repo_name,
    count(*) as total_events,
    count(distinct actor_login) as distinct_actors,
    min(event_at) as first_event_at,
    max(event_at) as last_event_at
from "warehouse"."main"."stg_github_events"
group by 1
    );
    
  