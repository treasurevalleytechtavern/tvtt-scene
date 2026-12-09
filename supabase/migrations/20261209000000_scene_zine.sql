begin;

create table tvtt_private.scene_articles (
  id uuid primary key,
  slug text not null unique check (
    length(slug) <= 100 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and slug not in ('assets', 'scripts', 'tests', 'docs')
  ),
  draft jsonb not null,
  published jsonb,
  published_at timestamptz,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check ((published is null) = (published_at is null))
);

alter table tvtt_private.scene_articles enable row level security;
revoke all on tvtt_private.scene_articles from public, anon, authenticated;
create index scene_articles_published on tvtt_private.scene_articles (published_at desc, slug) where published is not null;

create view public.published_scene_articles as
select slug, published ->> 'kind' as kind, published ->> 'title' as title,
  published ->> 'summary' as summary, published ->> 'byline' as byline,
  published ->> 'body' as body, published -> 'images' as images, published_at
from tvtt_private.scene_articles
where published is not null;

revoke all on public.published_scene_articles from public, anon, authenticated;
grant select on public.published_scene_articles to anon, authenticated;

create function public.read_scene_zine_editor(target uuid default null, page_offset integer default 0)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(tvtt_private.is_platform_admin(), false) then
    raise exception 'Platform administrator access required.' using errcode = '42501';
  end if;

  if target is not null then
    return (
      select jsonb_build_object('id', a.id, 'slug', a.slug, 'draft', a.draft, 'version', a.version,
        'published_at', a.published_at, 'pending_changes', a.published is distinct from a.draft)
      from tvtt_private.scene_articles a where a.id = target
    );
  end if;

  return coalesce((
    select jsonb_agg(to_jsonb(page) order by page.title, page.id)
    from (
      select a.id, a.slug, a.draft ->> 'title' as title, a.published_at,
        a.published is distinct from a.draft as pending_changes
      from tvtt_private.scene_articles a
      order by title, a.id
      limit 100 offset greatest(page_offset, 0)
    ) page
  ), '[]'::jsonb);
end;
$$;

create function public.save_scene_zine_article(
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
    or coalesce(fields ->> 'kind', '') not in ('field-guide', 'artist-spotlight', 'interview', 'release-note', 'show-recap', 'scene-culture')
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

revoke all on function public.read_scene_zine_editor(uuid, integer) from public, anon, authenticated;
revoke all on function public.save_scene_zine_article(uuid, text, jsonb, integer, text) from public, anon, authenticated;
grant execute on function public.read_scene_zine_editor(uuid, integer) to authenticated;
grant execute on function public.save_scene_zine_article(uuid, text, jsonb, integer, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scene-zine', 'scene-zine', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

create function tvtt_private.scene_zine_image_is_published(object_path text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from tvtt_private.scene_articles a
    where a.id::text = split_part(object_path, '/', 1) and a.published is not null
      and a.published -> 'images' @> jsonb_build_array(jsonb_build_object('path', object_path))
  );
$$;

revoke all on function tvtt_private.scene_zine_image_is_published(text) from public, anon, authenticated;
grant execute on function tvtt_private.scene_zine_image_is_published(text) to anon, authenticated;

create policy scene_zine_editor_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'scene-zine' and (select tvtt_private.is_platform_admin())
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|avif)$');

create policy scene_zine_editor_read on storage.objects for select to authenticated
  using (bucket_id = 'scene-zine' and (select tvtt_private.is_platform_admin()));

create policy scene_zine_published_image_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'scene-zine' and tvtt_private.scene_zine_image_is_published(name));

-- A text-only first issue. Editors can revise or unpublish either story.
with first_issue(slug, kind, title, summary, body) as (
  values
    (
      'show-up-for-the-openers', 'scene-culture', 'Show up for the openers.',
      'A good night at a local show can start with the name you came in knowing least.',
      $story$When a lineup catches your eye, pick one name on the bill that you haven’t heard. Listen to a song on the way over. You’ll have something to listen for when they take the stage, and you might leave with a new band to follow.

## Leave time for the first set

Check the posted doors and show times before you head out. If the venue is new to you, give yourself a few extra minutes to find the entrance and get settled. Once the set starts, give it a few songs. The first one might be the soundcheck surprise. The third might be the one you look up tomorrow.

## Take one thing home

That can be a record from the merch table, a follow on the artist’s preferred platform, or the name of another band someone recommends between sets. Tell a friend what you heard. The next time that opener comes through, you’ll know whose name to look for.

Find a bill in [Shows](/shows/) or start with the [Artist Directory](/artists/).$story$
    ),
    (
      'going-to-a-show-alone', 'field-guide', 'Going to a show alone?',
      'A few practical ways to make your first solo show feel easier.',
      $story$Pick a show you’d enjoy even if you spent the evening listening quietly. Give yourself permission to stay for one set. You can always stay longer if the room feels right.

## Before you leave

- Check the venue’s address and the show’s age restriction, door time, and ticket details.
- Bring earplugs and make a plan for getting home.
- If the venue is new to you, look at its listing for directions and any accessibility information.

## Once you’re there

Try a spot near the side or toward the back while you get a feel for the room. Between sets, the merch table is a natural place to ask about the record you just heard or find out who’s playing next. Listening and heading home is a complete night out, too.

Start with [upcoming shows](/shows/) and look up the room in the [Venue Directory](/venues/).$story$
    )
), records as (
  select slug, jsonb_build_object('kind', kind, 'title', title, 'summary', summary, 'body', body,
    'byline', 'Scene Treasure Valley', 'images', '[]'::jsonb) as fields
  from first_issue
)
insert into tvtt_private.scene_articles (id, slug, draft, published, published_at)
select gen_random_uuid(), slug, fields, fields, now() from records;

notify pgrst, 'reload schema';
commit;
