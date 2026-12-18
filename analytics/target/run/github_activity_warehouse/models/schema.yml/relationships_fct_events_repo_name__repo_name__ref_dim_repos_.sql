
    
    select
      count(*) as failures,
      count(*) != 0 as should_warn,
      count(*) != 0 as should_error
    from (
      
    
  
    
    

with child as (
    select repo_name as from_field
    from "warehouse"."main"."fct_events"
    where repo_name is not null
),

parent as (
    select repo_name as to_field
    from "warehouse"."main"."dim_repos"
)

select
    from_field

from child
left join parent
    on child.from_field = parent.to_field

where parent.to_field is null



  
  
      
    ) dbt_internal_test