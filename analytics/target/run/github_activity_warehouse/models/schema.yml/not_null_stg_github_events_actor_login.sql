
    
    select
      count(*) as failures,
      count(*) != 0 as should_warn,
      count(*) != 0 as should_error
    from (
      
    
  
    
    



select actor_login
from "warehouse"."main"."stg_github_events"
where actor_login is null



  
  
      
    ) dbt_internal_test