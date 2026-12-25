-- Copies the published prompts of the original Prompt Library into expert_hub.
-- It only reads from "public". Running it again adds new prompts and skips copied ones.

insert into expert_hub.users (email, name, avatar)
select distinct on (lower(u.email)) lower(u.email), u.display_name, u.avatar_url
from public.users u
where exists (select 1 from public.prompts p where p.owner_user_id = u.id)
on conflict (email) do nothing;

with source as (
  select p.*, lower(u.email) as owner_email, c.slug as category_slug,
    (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(b.name, ''), 'text', b.content)
              order by b.sort_order, b.id), '[]')
       from public.prompt_blocks b where b.prompt_version_id = p.current_version_id) as blocks,
    (select coalesce(jsonb_agg(jsonb_build_object('name', v.name, 'label', coalesce(v.label, ''),
              'help', coalesce(v.description, ''), 'placeholder', coalesce(v.placeholder, ''),
              'value', coalesce(v.default_value, '')) order by v.sort_order, v.id), '[]')
       from public.prompt_variables v where v.prompt_version_id = p.current_version_id) as variables,
    exists (select 1 from public.prompt_blocks b
       where b.prompt_version_id = p.current_version_id and b.block_type = 'skill') as is_skill
  from public.prompts p
  join public.users u on u.id = p.owner_user_id
  left join public.prompt_categories c on c.id = p.category_id
  where p.visibility = 'public' and p.status = 'published' and p.archived_at is null
),
added as (
  insert into expert_hub.items
    (legacy_prompt_id, type, title, summary, category, platforms, tags, visibility, owner_id, uses, created_at, updated_at)
  select s.id, case when s.is_skill then 'skill' else 'prompt' end, s.title, coalesce(s.description, ''),
    coalesce(s.category_slug, 'management'),
    array(select t.slug from unnest(string_to_array(coalesce(s.tool_ids, s.primary_tool_id::text), ','))
            with ordinality as x(id, n) join public.tools t on t.id::text = trim(x.id) order by x.n),
    array(select trim(t) from unnest(string_to_array(s.tags_csv, ',')) t where trim(t) <> ''),
    'public', h.id, coalesce(s.usage_count, 0), s.created_at, s.updated_at
  from source s join expert_hub.users h on h.email = s.owner_email
  where jsonb_array_length(s.blocks) > 0
  on conflict (legacy_prompt_id) do nothing
  returning id, legacy_prompt_id, owner_id, created_at
)
insert into expert_hub.item_versions (item_id, version, content, note, created_by, created_at)
select a.id, 1, jsonb_build_object('blocks', s.blocks, 'variables', s.variables, 'steps', '[]'::jsonb, 'roles', '[]'::jsonb),
  'นำเข้าจาก Your Prompt Library', a.owner_id, a.created_at
from added a join source s on s.id = a.legacy_prompt_id;
