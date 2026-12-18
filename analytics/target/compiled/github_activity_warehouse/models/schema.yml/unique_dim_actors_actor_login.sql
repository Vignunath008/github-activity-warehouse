
    
    

select
    actor_login as unique_field,
    count(*) as n_records

from "warehouse"."main"."dim_actors"
where actor_login is not null
group by actor_login
having count(*) > 1


