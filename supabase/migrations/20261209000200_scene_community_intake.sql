begin;

-- Community requests are reviewed alongside client submissions in Control Room.
-- Keep this payload separate from the client event writer: requests may describe any Scene listing.
create table tvtt_private.scene_community_requests (
  id uuid primary key,
  kind text not null check (kind in ('artist', 'venue', 'update', 'show', 'correction', 'removal', 'contribute')),
  email text not null,
  subject text not null,
  details text not null,
  source_url text,
  related_kind text,
  related_id uuid,
  related_label text,
  state text not null default 'submitted' check (state in ('submitted', 'handled', 'closed')),
  version integer not null default 1,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid
);

alter table tvtt_private.scene_community_requests enable row level security;
revoke all on tvtt_private.scene_community_requests from public, anon, authenticated;
create index scene_community_review on tvtt_private.scene_community_requests (state, submitted_at desc, id);
create index scene_community_sender on tvtt_private.scene_community_requests (email, submitted_at desc);

create function public.submit_scene_community_request(
  request_id uuid, submission jsonb, related_kind text default null, related_id uuid default null
)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  request_kind text := submission ->> 'kind';
  sender text := lower(btrim(submission ->> 'email'));
  title text := btrim(submission ->> 'subject');
  message text := btrim(submission ->> 'details');
  source text := nullif(btrim(submission ->> 'source'), '');
  target record;
begin
  if coalesce(submission ->> 'website', '') <> '' then return; end if;

  if request_id is null or jsonb_typeof(submission) is distinct from 'object'
    or coalesce(request_kind, '') not in ('artist', 'venue', 'update', 'show', 'correction', 'removal', 'contribute')
    or jsonb_typeof(submission -> 'email') is distinct from 'string'
    or coalesce(length(sender), 0) not between 3 and 254
    or sender !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or jsonb_typeof(submission -> 'subject') is distinct from 'string'
    or coalesce(length(title), 0) not between 1 and 160 or title !~ '[^[:space:]]'
    or jsonb_typeof(submission -> 'details') is distinct from 'string'
    or coalesce(length(message), 0) not between 1 and 6000 or message !~ '[^[:space:]]'
    or (source is not null and (length(source) > 1500 or source !~* '^https?://[^[:space:]]+$'
      or tvtt_private.directory_url(source) is null))
  then
    raise exception 'Check the request type, email, title, details and reference link.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('scene-community:' || sender, 0));
  if exists (select 1 from tvtt_private.scene_community_requests r where r.id = request_id) then return; end if;
  if (select count(*) from tvtt_private.scene_community_requests r
      where r.email = sender and r.submitted_at >= now() - interval '1 hour') >= 8 then
    raise exception 'Please try again in an hour.' using errcode = 'PT429';
  end if;

  select c.kind, c.id, c.label into target from tvtt_private.scene_zine_relationship_catalog c
    where related_kind in ('artist', 'venue', 'event') and c.kind = related_kind and c.id = related_id;

  insert into tvtt_private.scene_community_requests
    (id, kind, email, subject, details, source_url, related_kind, related_id, related_label)
  values (request_id, request_kind, sender, title, message, source, target.kind, target.id, target.label)
  on conflict (id) do nothing;
end;
$$;

create function public.read_scene_community_requests(review_state text default 'submitted', page_offset integer default 0)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(tvtt_private.is_platform_admin(), false) then
    raise exception 'Platform administrator access required.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(page) order by page.submitted_at desc, page.id)
    from (
      select r.id, r.kind, r.email, r.subject, r.details, r.source_url, r.related_kind, r.related_id,
        r.related_label, r.state, r.version, r.submitted_at
      from tvtt_private.scene_community_requests r
      where r.state = review_state
      order by r.submitted_at desc, r.id
      limit 21 offset greatest(page_offset, 0)
    ) page
  ), '[]'::jsonb);
end;
$$;

create function public.review_scene_community_request(target uuid, expected_version integer, review_state text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  reviewer uuid := auth.uid();
begin
  if reviewer is null or not coalesce(tvtt_private.is_platform_admin(), false) then
    raise exception 'Platform administrator access required.' using errcode = '42501';
  end if;
  if coalesce(review_state, '') not in ('handled', 'closed', 'submitted') then
    raise exception 'Choose a review status.' using errcode = '22023';
  end if;
  update tvtt_private.scene_community_requests
  set state = review_state, version = version + 1, reviewed_by = reviewer, reviewed_at = now()
  where id = target and version = expected_version and state is distinct from review_state;
  if not found then
    raise exception 'This request changed. Refresh the review queue.' using errcode = '40001';
  end if;
end;
$$;

revoke all on function public.submit_scene_community_request(uuid, jsonb, text, uuid) from public, anon, authenticated;
revoke all on function public.read_scene_community_requests(text, integer) from public, anon, authenticated;
revoke all on function public.review_scene_community_request(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.submit_scene_community_request(uuid, jsonb, text, uuid) to anon, authenticated;
grant execute on function public.read_scene_community_requests(text, integer) to authenticated;
grant execute on function public.review_scene_community_request(uuid, integer, text) to authenticated;

notify pgrst, 'reload schema';
commit;
