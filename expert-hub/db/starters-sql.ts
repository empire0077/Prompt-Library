/** Prints SQL that adds the starter content to the database: npx tsx db/starters-sql.ts */
import { STARTERS } from '../shared/starters';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const arr = (xs: readonly string[]) => (xs.length ? `array[${xs.map(q).join(', ')}]` : `'{}'::text[]`);
const EMAIL = 'starter@ai-expert-hub.invalid';

const out = [`insert into expert_hub.users (email, name) values (${q(EMAIL)}, 'AI Expert Hub') on conflict (email) do nothing;`];
for (const s of STARTERS) {
  out.push(`with owner as (select id from expert_hub.users where email = ${q(EMAIL)}),
added as (
  insert into expert_hub.items (type, title, summary, category, platforms, tags, visibility, verified, sample, owner_id)
  select ${q(s.type)}, ${q(s.title)}, ${q(s.summary)}, ${q(s.category)}, ${arr(s.platforms)}, ${arr(s.tags)}, 'public', false, ${q(s.sample)}, id
  from owner where not exists (select 1 from expert_hub.items i where i.owner_id = owner.id and i.title = ${q(s.title)})
  returning id, owner_id
)
insert into expert_hub.item_versions (item_id, version, content, note, created_by)
select id, 1, ${q(JSON.stringify(s.content))}::jsonb, ${q(s.note)}, owner_id from added;`);
}
console.log(out.join('\n\n'));
