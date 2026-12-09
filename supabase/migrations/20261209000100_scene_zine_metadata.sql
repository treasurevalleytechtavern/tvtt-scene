begin;

-- Resolve references through the same publication boundaries as the Scene directories.
create view tvtt_private.scene_zine_relationship_catalog as
with venues as (
  select (v ->> 'id')::uuid as id, v ->> 'name' as label, '/venues/' || (v ->> 'slug') || '/' as href
  from jsonb_array_elements(public.read_tvtt_venue_directory()) as v
), events as (
  select p.event_id as id, p.event_name as label,
    concat_ws(' · ', p.event_date::text, p.venue_name) as detail,
    coalesce(tvtt_private.directory_url(e.info_url), tvtt_private.directory_url(e.facebook_event_url)) as href,
    case when p.website_slug = 'treasure-valley-tech-tavern' then 0 else 1 end as priority,
    p.publication_id as sort_id
  from public.published_events p
  join public.events e on e.id = p.event_id
  union all
  select s.event_id, s.item ->> 'name', concat_ws(' · ', s.item ->> 'event_date', s.item ->> 'venue_name'),
    s.item ->> 'info_url', 2, s.artist_id
  from tvtt_private.artist_directory_shows s
  join tvtt_private.artist_directory_profiles p on p.id = s.artist_id
  where not s.upcoming and p.included and p.published_at is not null
    and tvtt_private.artist_directory_eligible(p.activity_status)
), chosen_events as (
  select distinct on (id) id, label, detail, href
  from events where label is not null
  order by id, priority, sort_id
)
select 'artist'::text as kind, p.id, p.name as label, null::text as detail, '/artists/' || p.slug || '/' as href
from tvtt_private.artist_directory_profiles p
where p.included and p.published_at is not null and tvtt_private.artist_directory_eligible(p.activity_status)
union all
select 'venue', coalesce(v.id, p.venue_id), coalesce(v.label, p.name), p.city,
  coalesce(v.href, tvtt_private.directory_url(p.website_url))
from venues v full join public.published_venues p on p.venue_id = v.id
union all
select 'event', id, label, detail, href from chosen_events
union all
select 'genre', g.genre_id, g.name, null::text, null::text from public.published_genres g;

revoke all on tvtt_private.scene_zine_relationship_catalog from public, anon, authenticated;

create view tvtt_private.scene_zine_editor_catalog as
select 'artist'::text as kind, a.id, a.name as label, null::text as detail from public.artists a
union all
select 'venue', v.id, v.name, v.city from public.venues v
union all
select 'event', e.id, e.name, concat_ws(' · ', e.event_date::text, v.name)
from public.events e left join public.venues v on v.id = e.venue_id
union all
select 'genre', g.id, g.name, null::text from public.genres g;

revoke all on tvtt_private.scene_zine_editor_catalog from public, anon, authenticated;

create function public.find_scene_zine_relationships(
  target_kind text default null, search_text text default '', target_ids uuid[] default null
)
returns table (kind text, id uuid, label text, detail text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(tvtt_private.is_platform_admin(), false) then
    raise exception 'Platform administrator access required.' using errcode = '42501';
  end if;

  return query
    select r.kind, r.id, r.label, r.detail
    from tvtt_private.scene_zine_editor_catalog r
    where (target_kind is null or r.kind = target_kind)
      and (target_ids is null or r.id = any(target_ids))
      and strpos(lower(concat_ws(' ', r.label, r.detail)), lower(btrim(coalesce(search_text, '')))) > 0
    order by lower(r.label), r.detail, r.id
    limit case when target_ids is null then 15 else null end;
end;
$$;

revoke all on function public.find_scene_zine_relationships(text, text, uuid[]) from public, anon, authenticated;
grant execute on function public.find_scene_zine_relationships(text, text, uuid[]) to authenticated;

create function tvtt_private.scene_zine_metadata(fields jsonb, previous jsonb)
returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  tags jsonb := coalesce(fields -> 'topic_tags', previous -> 'topic_tags', '[]'::jsonb);
  refs jsonb := coalesce(fields -> 'relationships', previous -> 'relationships', '[]'::jsonb);
begin
  if jsonb_typeof(tags) <> 'array' or jsonb_typeof(refs) <> 'array' then
    raise exception 'Topic tags and related records must be lists.' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_array_elements(tags) as t
    where jsonb_typeof(t) <> 'string' or length(btrim(t #>> '{}')) not between 1 and 80
       or (t #>> '{}') ~ '[[:cntrl:],]'
  ) then
    raise exception 'Use a separate topic tag of up to 80 characters for each topic.' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_array_elements(refs) as r
    where jsonb_typeof(r) <> 'object' or coalesce(r ->> 'kind', '') not in ('artist', 'venue', 'event', 'genre')
       or coalesce(r ->> 'id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception 'Choose related records from the TVTT Core results.' using errcode = '22023';
  end if;

  -- Keep existing references when a record leaves its public directory. The public view hides it.
  if fields ? 'relationships' and exists (
    select 1 from jsonb_array_elements(refs) as r
    where not (coalesce(previous -> 'relationships', '[]'::jsonb) @>
      jsonb_build_array(jsonb_build_object('kind', r ->> 'kind', 'id', r ->> 'id')))
    and not exists (
      select 1 from tvtt_private.scene_zine_editor_catalog c
      where c.kind = r ->> 'kind' and c.id = (r ->> 'id')::uuid
    )
  ) then
    raise exception 'A selected record is unavailable. Refresh the relationship search.' using errcode = '22023';
  end if;

  tags := (
    select coalesce(jsonb_agg(tag order by position), '[]'::jsonb)
    from (
      select distinct on (lower(btrim(value))) btrim(value) as tag, position
      from jsonb_array_elements_text(tags) with ordinality as t(value, position)
      order by lower(btrim(value)), position
    ) unique_tags
  );

  refs := (
    select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'id', id) order by position), '[]'::jsonb)
    from (
      select value ->> 'kind' as kind, value ->> 'id' as id, min(position) as position
      from jsonb_array_elements(refs) with ordinality as r(value, position)
      group by 1, 2
    ) unique_refs
  );

  return fields || jsonb_build_object('topic_tags', tags, 'relationships', refs);
end;
$$;

revoke all on function tvtt_private.scene_zine_metadata(jsonb, jsonb) from public, anon, authenticated;

create or replace view public.published_scene_articles as
select a.slug, a.published ->> 'kind' as kind, a.published ->> 'title' as title,
  a.published ->> 'summary' as summary, a.published ->> 'byline' as byline,
  a.published ->> 'body' as body, a.published -> 'images' as images, a.published_at,
  coalesce(a.published -> 'topic_tags', '[]'::jsonb) as topic_tags,
  coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'kind', c.kind, 'id', c.id, 'label', c.label, 'detail', c.detail, 'href', c.href
    )) order by r.position)
    from jsonb_array_elements(coalesce(a.published -> 'relationships', '[]'::jsonb)) with ordinality as r(value, position)
    join tvtt_private.scene_zine_relationship_catalog c
      on c.kind = r.value ->> 'kind' and c.id::text = r.value ->> 'id'
  ), '[]'::jsonb) as relationships
from tvtt_private.scene_articles a
where a.published is not null;

create or replace function public.save_scene_zine_article(
  target uuid, article_slug text, fields jsonb, expected_version integer, operation text
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  current_article tvtt_private.scene_articles%rowtype;
  item jsonb;
  image_path text;
  paths text[] := '{}';
  max_images constant integer := 8;
begin
  if actor is null or not coalesce(tvtt_private.is_platform_admin(), false) then
    raise exception 'Platform administrator access required.' using errcode = '42501';
  end if;

  if target is null or expected_version is null or expected_version < 0
      or operation is null or operation not in ('draft', 'publish', 'unpublish') then
    raise exception 'Invalid article update.' using errcode = '22023';
  end if;

  select * into current_article from tvtt_private.scene_articles where id = target for update;
  if coalesce(current_article.version, 0) <> expected_version then
    raise exception 'This article changed. Reload it before saving.' using errcode = '40001';
  end if;

  if operation = 'unpublish' then
    if current_article.published_at is null then
      raise exception 'This article is already unpublished.' using errcode = '22023';
    end if;
    update tvtt_private.scene_articles
      set published = null, published_at = null, version = version + 1, updated_at = now(), updated_by = actor
      where id = target;
    return public.read_scene_zine_editor(target);
  end if;

  if article_slug is null or length(article_slug) > 100 or article_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      or article_slug in ('assets', 'scripts', 'tests', 'docs') then
    raise exception 'Use a URL slug with lowercase letters, numbers and hyphens.' using errcode = '22023';
  end if;
  if current_article.id is not null and current_article.slug <> article_slug then
    raise exception 'The saved article URL cannot be changed.' using errcode = '22023';
  end if;

  if jsonb_typeof(fields) is distinct from 'object'
    or coalesce(fields ->> 'kind', '') not in ('field-guide', 'artist-spotlight', 'interview', 'release-note', 'show-recap', 'scene-culture', 'music-discovery', 'artist-resources')
    or coalesce(length(btrim(fields ->> 'title')), 0) not between 1 and 140
    or coalesce(length(fields ->> 'summary'), 0) > 350
    or coalesce(length(fields ->> 'body'), 0) > 40000
    or coalesce(length(fields ->> 'byline'), 0) > 120
    or jsonb_typeof(fields -> 'images') is distinct from 'array'
  then raise exception 'Check the title, article type and field lengths.' using errcode = '22023';
  end if;

  if operation = 'publish' and (coalesce(fields ->> 'summary', '') !~ '[^[:space:]]'
      or coalesce(fields ->> 'body', '') !~ '[^[:space:]]') then
    raise exception 'Add a summary and article text before publishing.' using errcode = '22023';
  end if;

  if jsonb_array_length(fields -> 'images') > max_images then
    raise exception 'An article can have up to eight images.' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(fields -> 'images') loop
    image_path := item ->> 'path';
    if image_path is null or image_path !~ ('^' || target::text || '/[0-9a-f-]{36}\.(jpg|png|webp|avif)$')
      or image_path = any(paths)
      or coalesce(length(btrim(item ->> 'alt')), 0) not between 1 and 350
      or coalesce(length(item ->> 'credit'), 0) > 160
      or not exists (select 1 from storage.objects o where o.bucket_id = 'scene-zine' and o.name = image_path)
    then raise exception 'Each image needs a valid upload and alt text.' using errcode = '22023';
    end if;
    paths := array_append(paths, image_path);
  end loop;

  fields := tvtt_private.scene_zine_metadata(fields, current_article.draft);

  if current_article.id is null then
    insert into tvtt_private.scene_articles (id, slug, draft, published, published_at, updated_by)
      values (target, article_slug, fields,
        case when operation = 'publish' then fields end,
        case when operation = 'publish' then now() end, actor);
  else
    update tvtt_private.scene_articles a set
      draft = fields,
      published = case when operation = 'publish' then fields else a.published end,
      published_at = case when operation = 'publish' then coalesce(a.published_at, now()) else a.published_at end,
      version = version + 1, updated_at = now(), updated_by = actor
    where a.id = target;
  end if;

  return public.read_scene_zine_editor(target);
exception when unique_violation then
  raise exception 'That URL is already reserved. Choose a different slug or open the existing article.' using errcode = '23505';
end;
$$;

notify pgrst, 'reload schema';
commit;
