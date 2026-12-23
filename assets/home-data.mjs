import { projectUrl, publishableKey } from './config.mjs';
import { endDate } from './presentation.mjs';
import { isTreefort } from './treefort.mjs';
import { publicMediaUrl } from './api.mjs';
import { publicUrl, validSlug } from './profile-template.mjs';
import { showSources, venueSources } from './listing-sources.mjs';

const websiteSlug = 'treasure-valley-tech-tavern';
const pageSize = 500;
const boiseClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Boise', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});
const serviceArea = {
  id: new Set(['boise', 'garden city', 'meridian', 'eagle', 'kuna', 'star', 'nampa', 'caldwell',
    'middleton', 'melba', 'parma', 'notus', 'wilder', 'greenleaf', 'marsing', 'homedale',
    'emmett', 'fruitland', 'payette', 'new plymouth']),
  or: new Set(['ontario', 'nyssa', 'vale', 'adrian'])
};
const regionKeys = new Map([['id', 'id'], ['idaho', 'id'], ['or', 'or'], ['oregon', 'or']]);
const musicTypes = new Set(['concert', 'festival', 'karaoke', 'dj_night', 'open_mic', 'dance_night', 'release_party']);
const eventFields = [
  'event_id', 'publication_id', 'website_slug', 'event_name', 'event_slug', 'event_type', 'status', 'event_date', 'end_date', 'end_time',
  'doors_time', 'show_time',
  'venue_id', 'venue_name', 'venue_slug', 'venue_city', 'venue_region', 'venue_country', 'short_description', 'description',
  'admission_type', 'age_restriction', 'ticket_status',
  'is_featured'
].join(',');

function locationKey(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

export function localNow(now) {
  const parts = Object.fromEntries(boiseClock.formatToParts(now).map(({ type, value }) => [type, value]));
  return {
    date: [parts.year, parts.month, parts.day].join('-'),
    time: [parts.hour, parts.minute, parts.second].join(':')
  };
}

export function inTreasureValley(city, region, venueCountry) {
  const country = locationKey(venueCountry);
  if (country && !['us', 'usa', 'united states', 'united states of america'].includes(country)) return false;
  const area = locationKey(region);
  if (area === 'treasure valley') return true;
  return serviceArea[regionKeys.get(area)]?.has(locationKey(city)) ?? false;
}

function startTime(event) {
  return event.show_time || event.doors_time || '';
}

function eligible(event, today) {
  return validSlug(event.event_id) && event.status === 'active' && musicTypes.has(event.event_type) &&
    (isTreefort(event) || inTreasureValley(event.venue_city, event.venue_region, event.venue_country)) && /^\d{4}-\d{2}-\d{2}$/.test(event.event_date) &&
    (endDate(event) > today.date ||
      (endDate(event) === today.date && event.event_date < today.date && (!event.end_time || event.end_time >= today.time)) ||
      (event.event_date === today.date && (!startTime(event) || startTime(event) >= today.time)));
}

async function readPublished(view, filters, { websiteScoped = true } = {}) {
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const query = new URLSearchParams({
      ...(websiteScoped && { website_slug: 'eq.' + websiteSlug }),
      ...filters, limit: String(pageSize), offset: String(offset)
    });
    const response = await fetch(`${projectUrl}/rest/v1/${view}?${query}`, {
      headers: { apikey: publishableKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(`Public ${view} feed is unavailable`);
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error(`Unexpected ${view} response`);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

// Artist listings omit end dates and event IDs. Look up their ranges in one request.
export async function addShowRanges(shows) {
  const missing = shows.filter(show => show && !show.end_date);
  if (!missing.length) return;
  const dates = missing.map(show => show.event_date).sort();
  const rows = await readPublished('published_events', {
    select: 'event_date,end_date,event_name,venue_name',
    and: '(event_date.gte.' + dates[0] + ',event_date.lte.' + dates.at(-1) + ')',
    end_date: 'not.is.null', order: 'publication_id.asc'
  }, { websiteScoped: false });
  for (const show of missing) {
    const match = rows.find(row => row.event_date === show.event_date && row.event_name === show.name &&
      (row.venue_name || '') === (show.venue_name || ''));
    if (match) show.end_date = match.end_date;
  }
}

export function readPublishedVenues() {
  return readPublished('published_venues', {
    select: 'venue_id,name,slug,address_line_1,address_line_2,city,region,postal_code,country,short_description,website_url,profile_image_url',
    order: 'venue_id.asc'
  }, { websiteScoped: false });
}

async function readShows(now, filters = {}, options) {
  const today = localNow(now);
  const rows = await readPublished('published_events', {
    select: eventFields, status: 'eq.active', event_type: 'in.(' + [...musicTypes].join(',') + ')',
    and: '(or(event_date.gte.' + today.date + ',end_date.gte.' + today.date + '))', order: 'event_date.asc,publication_id.asc', ...filters
  }, options);
  const byEvent = new Map();
  for (const row of rows) {
    if (eligible(row, today) && (!byEvent.has(row.event_id) || row.website_slug === websiteSlug)) {
      byEvent.set(row.event_id, row);
    }
  }
  return [...byEvent.values()].sort((a, b) =>
    a.event_date.localeCompare(b.event_date) ||
    (startTime(a) || '24:00:00').localeCompare(startTime(b) || '24:00:00') ||
    a.event_name.localeCompare(b.event_name) || a.event_id.localeCompare(b.event_id));
}

export function readLocalShows(now = new Date(), filters = {}) {
  const publicationScopes = [`website_slug.eq.${websiteSlug}`];
  for (const [venueId, source] of venueSources) {
    if (source.websiteSlug) {
      publicationScopes.push(`and(venue_id.eq.${venueId},website_slug.eq.${source.websiteSlug})`);
    }
  }
  return readShows(now, { ...filters, or: `(${publicationScopes.join(',')})` }, { websiteScoped: false });
}

// The directory only includes the next show. Fetch festival appearances in bulk.
export async function readTreefortAppearances() {
  const events = (await readLocalShows(new Date(), { event_name: 'ilike.*treefort*' })).filter(isTreefort);
  const byArtist = new Map();
  if (!events.length) return byArtist;
  const { extras } = await readShowExtras(events, { includeMedia: false });
  for (const event of events) {
    for (const id of extras.get(event.publication_id)?.artistIds.values() ?? []) {
      if (!byArtist.has(id)) byArtist.set(id, []);
      byArtist.get(id).push(event);
    }
  }
  return byArtist;
}

export function readVenueShows(venueId, now = new Date()) {
  const venueWebsite = venueSources.get(venueId)?.websiteSlug;
  return readShows(now, {
    venue_id: 'eq.' + venueId,
    ...(venueWebsite && { website_slug: 'in.(' + websiteSlug + ',' + venueWebsite + ')' })
  });
}

function publishedAssetUrl(asset) {
  const external = publicUrl(asset.external_url);
  if (external) return external;
  return asset.storage_bucket === 'public-media' ? publicMediaUrl(asset.storage_path) : '';
}

export async function readShowExtras(events, { includeMedia = true, includeLineup = true } = {}) {
  const ids = events.map(event => event.publication_id).filter(validSlug);
  const extras = new Map(ids.map(id => [id, { artists: [], artistIds: new Map(), genres: [], artwork: [], attachment: '', source: '', ticket: '' }]));
  const failures = new Set();
  const feeds = includeLineup ? [
    ['lineups', 'published_event_artists', { select: 'publication_id,artist_id,artist_name,billing_order', order: 'publication_id.asc,billing_order.asc.nullslast,artist_id.asc' },
      (record, row) => {
        if (!row.artist_name || record.artistIds.has(row.artist_name)) return;
        record.artists.push(row.artist_name);
        record.artistIds.set(row.artist_name, row.artist_id);
      }],
    ['genres', 'published_event_genres', { select: 'publication_id,genre_name', order: 'publication_id.asc,genre_id.asc' },
      (record, row) => { if (row.genre_name) record.genres.push(row.genre_name); }]
  ] : [];
  if (includeMedia) feeds.push(
    ['artwork', 'published_event_assets', { order: 'publication_id.asc,is_website_override.desc,is_primary.desc,display_order.asc.nullslast,asset_id.asc' },
      (record, row) => {
        const url = publishedAssetUrl(row);
        if (!url) return;
        const mimeType = row.mime_type?.toLowerCase();
        const image = mimeType && mimeType !== 'application/octet-stream'
          ? mimeType.startsWith('image/')
          : /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i.test(new URL(url).pathname);
        if (image) record.artwork.push({ url, alt: row.alt_text, type: row.asset_type, credit: row.credit_text });
        else if (!mimeType && ['flyer', 'photo', 'social_graphic', 'logo', 'release_artwork'].includes(row.asset_type)) {
          record.artwork.push({ url, alt: row.alt_text, type: row.asset_type, credit: row.credit_text });
          record.attachment ||= publicUrl(row.external_url);
        } else record.attachment ||= url;
      }],
    ['tickets', 'published_ticket_links', { select: 'publication_id,ticket_link_id,ticket_url,is_primary,display_order', order: 'publication_id.asc,is_primary.desc,display_order.asc.nullslast,ticket_link_id.asc' },
      (record, row) => { record.ticket ||= publicUrl(row.ticket_url); }]
  );
  for (let i = 0; i < ids.length; i += 80) {
    const publication_id = 'in.(' + ids.slice(i, i + 80).join(',') + ')';
    await Promise.all(feeds.map(async ([key, view, filters, consume]) => {
      try {
        for (const row of await readPublished(view, { ...filters, publication_id }, { websiteScoped: false })) {
          const record = extras.get(row.publication_id);
          if (record) consume(record, row);
        }
      } catch {
        failures.add(key);
      }
    }));
  }
  if (!includeMedia) return { extras, failures };
  for (const event of events) {
    const record = extras.get(event.publication_id);
    const source = Object.hasOwn(showSources, event.event_slug) ? showSources[event.event_slug] : null;
    if (!record || source?.date !== event.event_date) continue;
    record.source = source.url;
    record.artwork.push({ url: source.image, type: 'organizer', credit: source.credit, source: source.url });
  }
  return { extras, failures };
}
