begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scene-zine-audio', 'scene-zine-audio', false, 52428800, array['audio/mpeg', 'audio/mp4']);

create function tvtt_private.scene_zine_audio_is_published(object_path text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from tvtt_private.scene_articles a
    where a.published ->> 'audio_path' = object_path
  );
$$;

revoke all on function tvtt_private.scene_zine_audio_is_published(text) from public, anon, authenticated;
grant execute on function tvtt_private.scene_zine_audio_is_published(text) to anon, authenticated;

create index scene_zine_published_audio on tvtt_private.scene_articles ((published ->> 'audio_path'))
  where published ->> 'audio_path' is not null;

create policy scene_zine_editor_audio_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'scene-zine-audio' and (select tvtt_private.is_platform_admin())
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(mp3|m4a)$');

create policy scene_zine_editor_audio_read on storage.objects for select to authenticated
  using (bucket_id = 'scene-zine-audio' and (select tvtt_private.is_platform_admin()));

create policy scene_zine_published_audio_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'scene-zine-audio' and tvtt_private.scene_zine_audio_is_published(name));

create or replace view public.published_scene_articles as
select a.slug, a.published ->> 'kind' as kind, a.published ->> 'title' as title,
  a.published ->> 'summary' as summary, a.published ->> 'byline' as byline,
  a.published ->> 'body' as body, a.published -> 'images' as images, a.published_at,
  coalesce(a.published -> 'topic_tags', '[]'::jsonb) as topic_tags,
  tvtt_private.scene_zine_public_relationships(a.published -> 'relationships') as relationships,
  a.published ->> 'audio_path' as audio_path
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
  audio_path text;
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
  if not (fields ? 'audio_path') and current_article.draft ? 'audio_path' then
    fields := fields || jsonb_build_object('audio_path', current_article.draft -> 'audio_path');
  end if;
  audio_path := fields ->> 'audio_path';
  if (fields ? 'audio_path' and jsonb_typeof(fields -> 'audio_path') not in ('string', 'null'))
    or (audio_path is not null and (
      audio_path !~ ('^' || target::text || '/[0-9a-f-]{36}\.(mp3|m4a)$')
      or not exists (select 1 from storage.objects o where o.bucket_id = 'scene-zine-audio' and o.name = audio_path)
    ))
  then raise exception 'Choose an uploaded audio file for this article.' using errcode = '22023';
  end if;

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
