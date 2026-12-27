-- The app signs in as this role. It owns expert_hub and has no rights on the tables in "public".
-- Replace [PASSWORD] before running, and never commit the real one.
create role expert_hub_app login password '[PASSWORD]' nosuperuser nocreatedb nocreaterole nobypassrls connection limit 40;
grant expert_hub_app to postgres;
grant create on schema expert_hub to expert_hub_app;
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'expert_hub' loop
    execute format('alter table expert_hub.%I owner to expert_hub_app', t);
  end loop;
end $$;
alter schema expert_hub owner to expert_hub_app;
