begin;

-- The article view runs function calls with the reader's permissions. Resolve
-- through a narrowly scoped helper so the public directory's private helpers
-- stay private.
create function tvtt_private.scene_zine_public_relationships(refs jsonb)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'kind', c.kind, 'id', c.id, 'label', c.label, 'detail', c.detail, 'href', c.href
  )) order by r.position), '[]'::jsonb)
  from jsonb_array_elements(coalesce(refs, '[]'::jsonb)) with ordinality as r(value, position)
  join tvtt_private.scene_zine_relationship_catalog c
    on c.kind = r.value ->> 'kind' and c.id::text = r.value ->> 'id';
$$;

revoke all on function tvtt_private.scene_zine_public_relationships(jsonb) from public, anon, authenticated;
grant execute on function tvtt_private.scene_zine_public_relationships(jsonb) to anon, authenticated;

create or replace view public.published_scene_articles as
select a.slug, a.published ->> 'kind' as kind, a.published ->> 'title' as title,
  a.published ->> 'summary' as summary, a.published ->> 'byline' as byline,
  a.published ->> 'body' as body, a.published -> 'images' as images, a.published_at,
  coalesce(a.published -> 'topic_tags', '[]'::jsonb) as topic_tags,
  tvtt_private.scene_zine_public_relationships(a.published -> 'relationships') as relationships
from tvtt_private.scene_articles a
where a.published is not null;

create function tvtt_private.create_scene_community_task(request tvtt_private.scene_community_requests)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  tvtt_organization uuid;
  request_label text := case request.kind
    when 'artist' then 'Artist listing'
    when 'venue' then 'Venue listing'
    when 'update' then 'Profile update'
    when 'show' then 'Upcoming show'
    when 'correction' then 'Correction'
    when 'removal' then 'Removal request'
    when 'contribute' then 'Community contribution'
  end;
begin
  select w.organization_id into tvtt_organization
  from public.websites w where w.slug = 'treasure-valley-tech-tavern';

  if tvtt_organization is null then
    raise exception 'The Treasure Valley Tech Tavern website needs an organization.' using errcode = '55000';
  end if;

  insert into public.tasks (id, organization_id, title, description, task_type, status, priority, visibility, created_at, completed_at)
  values (
    request.id, tvtt_organization, left('Scene · ' || request_label || ' · ' || request.subject, 160),
    concat_ws(E'\n\n',
      'From: ' || request.email,
      case when request.related_label is not null then concat('Related ', request.related_kind, ': ', request.related_label, ' (', request.related_id, ')') end,
      request.details,
      case when request.source_url is not null then 'Reference: ' || request.source_url end
    ),
    'general', case request.state when 'handled' then 'completed' when 'closed' then 'cancelled' else 'open' end,
    'normal', 'tvtt_only', request.submitted_at,
    case when request.state = 'handled' then request.reviewed_at end
  )
  on conflict (id) do nothing;
end;
$$;

revoke all on function tvtt_private.create_scene_community_task(tvtt_private.scene_community_requests) from public, anon, authenticated;

create function tvtt_private.on_scene_community_request()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform tvtt_private.create_scene_community_task(new);
  return new;
end;
$$;

revoke all on function tvtt_private.on_scene_community_request() from public, anon, authenticated;

create trigger scene_community_request_task
after insert on tvtt_private.scene_community_requests
for each row execute function tvtt_private.on_scene_community_request();

-- Move any existing requests into the same Tasks workflow. Task IDs match
-- request IDs so retries and the backfill cannot create duplicate tasks.
select tvtt_private.create_scene_community_task(r)
from tvtt_private.scene_community_requests r;

notify pgrst, 'reload schema';
commit;
