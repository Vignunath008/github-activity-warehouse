
    
    select
      count(*) as failures,
      count(*) != 0 as should_warn,
      count(*) != 0 as should_error
    from (
      
    
  
    
    

select
    actor_login as unique_field,
    count(*) as n_records

from "warehouse"."main"."dim_actors"
where actor_login is not null
group by actor_login
having count(*) > 1



  
  
      
    ) dbt_internal_test