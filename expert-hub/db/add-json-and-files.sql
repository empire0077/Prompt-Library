-- For a database made before JSON items, skill files and approval. Run it once, before the version that needs it goes live.
-- It only adds: the version that is live meanwhile does not notice.
begin;
alter table expert_hub.items drop constraint items_type_check,
  add constraint items_type_check check (type in ('prompt', 'skill', 'agent', 'workflow', 'team', 'json'));

alter table expert_hub.items
  add column approval text not null default 'ok' check (approval in ('ok', 'waiting', 'declined')),
  add column approval_note text not null default '';

create table expert_hub.files (
  item_id bigint not null references expert_hub.items(id) on delete cascade,
  hash text not null,
  data bytea not null,
  created_at timestamptz not null default now(),
  primary key (item_id, hash)
);
alter table expert_hub.files owner to expert_hub_app;
alter table expert_hub.files enable row level security;
commit;
