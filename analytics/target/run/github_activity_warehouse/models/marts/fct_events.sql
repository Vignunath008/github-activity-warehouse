
    

    create  table
      "warehouse"."main"."fct_events__dbt_tmp"
  
    
    as (
      select
    event_id,
    event_type,
    repo_name,
    actor_login,
    event_at,
    event_date
from "warehouse"."main"."stg_github_events"
    );
    
  