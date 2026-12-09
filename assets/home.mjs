import { readDirectory } from './api.mjs';
import { readLocalShows, readShowExtras } from './home-data.mjs';
import { readVenueListings, venueHref } from './venue-data.mjs';
import { compareArtistNames } from './artist-sort-v1.mjs';
import { artistActivityLabel, escapeHtml, publicUrl, validSlug } from './profile-template.mjs';
import { showDate } from './presentation.mjs';
import { showTicketDetails, showTicketMarkup } from './show-card.mjs';
import { artistSearchKey, matchesSearch, searchWords, showSearchKey, venueSearchKeys } from './search.mjs';

const get = id => document.getElementById(id);
const form = get('search-form');
const query = get('search-query');
const type = get('search-type');
const results = get('search-results');
const searchStatus = get('search-status');
const searchDialog = get('search-dialog');
const dialogTitle = get('search-dialog-title');
const dialogStatus = get('search-dialog-status');
const dialogResults = get('search-dialog-results');
const showLink = event => '#show-' + event.event_id;
const nextShows = get('home-shows');
const moreShows = get('more-shows');
const previews = 10;
const shortMonth = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const sources = { Artist: 'loading', Venue: 'loading', Show: 'loading' };
const index = { Artist: [], Venue: [], Show: [] };

function renderSearch() {
  const words = searchWords(query.value);
  const kinds = type.value ? [type.value] : Object.keys(index);
  const active = words.length > 0 || Boolean(type.value);
  searchStatus.hidden = !active;
  results.hidden = true;
  if (!active) return;

  const matches = kinds.flatMap(kind =>
    index[kind].filter(item => matchesSearch(item.key, words)));
  const notes = [];
  if (kinds.some(kind => sources[kind] === 'loading')) notes.push('Searching published listings…');
  const unavailable = kinds.filter(kind => sources[kind] === 'error').map(kind => kind.toLowerCase() + 's');
  if (unavailable.length) notes.push(`Could not load ${unavailable.join(' and ')}.`);
  const message = [
    matches.length ? `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`
      : notes.length ? '' : 'No matches.',
    ...notes
  ].filter(Boolean).join(' ');
  const markup = matches.map(item => `<li><b>${item.type}</b>
    <a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>
    ${item.meta ? `<span>${escapeHtml(item.meta)}</span>` : ''}</li>`).join('');
  searchStatus.textContent = message;
  results.innerHTML = markup;
  results.hidden = matches.length === 0;
  if (searchDialog.open) {
    const focusedHref = dialogResults.contains(document.activeElement) && document.activeElement.href;
    dialogStatus.textContent = message;
    dialogResults.innerHTML = markup;
    dialogResults.hidden = matches.length === 0;
    if (focusedHref) {
      Array.from(dialogResults.querySelectorAll('a')).find(link => link.href === focusedHref)?.focus({ preventScroll: true });
    }
  }
}

function result(type, label, href, meta, key) {
  return { type, label, href, meta, key };
}

function openShowFromLink() {
  const hash = location.hash;
  if (!hash.startsWith('#show-')) return;
  const show = get(hash.slice(1));
  if (!show) return;
  if (moreShows.contains(show)) moreShows.open = true;
  show.open = true;
  show.scrollIntoView({ block: 'start' });
  show.querySelector('summary').focus({ preventScroll: true });
}

function formatShowDescription(copy) {
  // Escape feed text first. Only the site's own strong tags become HTML.
  return escapeHtml(copy).replace(
    /(?<![\\*])\*\*(?![\s*])((?:[^\r\n*]|\*(?!\*))+?)(?<![\s\\*])\*\*(?!\*)/g,
    '<strong>$1</strong>'
  );
}

function showMarkup(event, extras, localArtistIds) {
  const { artists = [], artistIds, ticket = '', source = '', attachment = '' } = extras.get(event.publication_id) ?? {};
  const date = new Date(event.event_date + 'T12:00:00Z');
  const meta = [event.venue_name, artists.join(', ')].filter(Boolean).join(' · ');
  const lineup = artists.map(name => {
    const label = escapeHtml(name);
    return localArtistIds.has(artistIds?.get(name)) ? `<strong>${label}</strong>` : label;
  }).join(', ');
  const metaMarkup = [escapeHtml(event.venue_name || ''), lineup].filter(Boolean).join(' · ');
  const location = [event.venue_city, event.venue_region].filter(Boolean).join(', ');
  const copy = event.description || event.short_description;
  const tickets = showTicketMarkup({ ...event, name: event.event_name, ticket_url: ticket, info_url: source || attachment });
  return `<li><details class="home-show" id="show-${event.event_id}">
    <summary aria-label="${escapeHtml([showDate(event), event.event_name, meta].filter(Boolean).join(' · '))}">
      <time datetime="${event.event_date}" aria-hidden="true"><span>${shortMonth.format(date)}</span>${event.event_date.slice(-2)}</time>
      <span><strong>${escapeHtml(event.event_name)}</strong>${metaMarkup ? `<span class="home-show-meta">${metaMarkup}</span>` : ''}</span>
    </summary>
    <div class="home-show-copy">
      ${location ? `<p>${escapeHtml(location)}</p>` : ''}
      ${copy ? `<p>${formatShowDescription(copy)}</p>` : ''}
      ${tickets.status}${tickets.actions}
    </div>
  </details></li>`;
}

function fillRandomPhoto(selector, candidates, fallbackCandidates = []) {
  const slot = document.querySelector(selector);
  if (slot.querySelector('img')) return;
  const caption = slot.closest('.home-polaroid').querySelector('.home-polaroid-caption');
  const seen = new Set();
  function photoPool(entries) {
    const pool = [];
    for (const { url, name } of entries) {
      const src = publicUrl(url);
      if (!src || seen.has(src)) continue;
      seen.add(src);
      pool.push({ src, name });
    }
    return pool;
  }
  const photos = photoPool(candidates);
  const fallbacks = photoPool(fallbackCandidates);

  function loadNext() {
    const pool = photos.length ? photos : fallbacks;
    if (!pool.length) return;
    const index = Math.floor(Math.random() * pool.length);
    const [{ src, name }] = pool.splice(index, 1);
    const image = new Image();
    image.alt = '';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    if (pool === fallbacks) image.classList.add('home-photo-flyer');
    image.addEventListener('load', () => {
      slot.replaceChildren(image);
      caption.textContent = name;
      caption.hidden = !name;
    }, { once: true });
    image.addEventListener('error', loadNext, { once: true });
    image.src = src;
  }

  loadNext();
}

function firstWallPosition(queue) {
  const featured = queue.findIndex(({ event }) => event.is_featured);
  if (featured !== -1) return featured;
  const ticketed = queue.findIndex(({ ticket, artwork }) => ticket && artwork.length);
  return ticketed === -1 ? 0 : ticketed;
}

function startWall(queue) {
  const status = get('wall-status');
  const image = get('flyer-image');
  const link = get('flyer-link');
  const details = get('flyer-details');
  const tickets = get('flyer-tickets');
  const source = get('flyer-source');
  const artFrame = status.parentElement;
  const caption = get('flyer-caption');
  const controls = get('flyer-controls');
  const pause = get('flyer-pause');
  const announcement = get('flyer-announcement');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduce.matches;
  let position = firstWallPosition(queue);
  let displayed = false;
  let visible = false;
  let timer;
  const wall = status.closest('.home-wall');

  function schedule() {
    clearTimeout(timer);
    if (paused || !visible || document.hidden || queue.length < 2 ||
        wall.matches(':hover, :focus-within')) return;
    timer = setTimeout(() => move(1), 8000);
  }

  function render(announce = false) {
    const item = queue[position];
    const art = item?.artwork[0];
    for (const element of [details, caption]) element.hidden = !item;
    link.hidden = !art;
    artFrame.hidden = Boolean(item) && !art;
    tickets.hidden = !item?.ticket;
    source.hidden = !(item?.attachment || item?.source);
    controls.hidden = queue.length < 2;
    status.hidden = Boolean(item);
    if (!item) {
      status.textContent = 'No images are available for upcoming shows.';
      clearTimeout(timer);
      return;
    }
    const { event } = item;
    link.href = details.href = showLink(event);
    if (item.ticket) tickets.href = item.ticket;
    else tickets.removeAttribute('href');
    if (art) {
      image.alt = art.alt || `${art.type === 'flyer' ? 'Flyer' : 'Show image'} for ${event.event_name}`;
      image.src = art.url;
    }
    if (item.attachment || item.source) {
      source.href = item.attachment || item.source;
      source.textContent = item.attachment ? 'View attachment' : 'Event website';
    }
    const title = `${event.event_name} · ${showDate(event)}`;
    caption.textContent = title;
    if (art?.credit?.trim()) {
      const credit = document.createElement('span');
      credit.className = 'image-credit';
      credit.textContent = art.credit.trim();
      caption.append(document.createElement('br'), credit);
    }
    if (announce) announcement.textContent = `Show ${position + 1} of ${queue.length}. ${title}`;
    pause.textContent = paused ? 'Play' : 'Pause';
    schedule();
  }

  function move(step, announce = false) {
    if (queue.length < 2) return;
    position = (position + step + queue.length) % queue.length;
    render(announce);
  }

  image.addEventListener('load', () => { displayed = true; });
  image.addEventListener('error', () => {
    if (!queue[position]?.artwork.length) return;
    const current = queue[position];
    const failedUrl = current.artwork[0].url;
    current.artwork = current.artwork.filter(art => art.url !== failedUrl);
    if (current.artwork.length || current.attachment || current.source || current.ticket) {
      render();
      return;
    }
    queue.splice(position, 1);
    position = displayed ? position % (queue.length || 1) : firstWallPosition(queue);
    const restoreFocus = queue.length < 2 && controls.contains(document.activeElement);
    render();
    if (restoreFocus && queue.length) details.focus();
  });
  get('flyer-prev').addEventListener('click', () => move(-1, true));
  get('flyer-next').addEventListener('click', () => move(1, true));
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.textContent = paused ? 'Play' : 'Pause';
    schedule();
  });
  reduce.addEventListener('change', event => {
    if (event.matches) {
      paused = true;
      pause.textContent = 'Play';
      schedule();
    }
  });
  wall.addEventListener('pointerenter', schedule);
  wall.addEventListener('pointerleave', schedule);
  wall.addEventListener('focusin', schedule);
  wall.addEventListener('focusout', () => setTimeout(schedule, 0));
  document.addEventListener('visibilitychange', schedule);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(wall);
  render();
}

async function loadArtists(artistDirectory) {
  try {
    const artists = await artistDirectory;
    const profiles = artists.filter(artist => validSlug(artist.slug));
    fillRandomPhoto('.home-photo--artists', profiles.map(artist => ({ url: artist.profile_image_url, name: artist.name })));
    index.Artist = profiles
      .sort((a, b) => compareArtistNames(a.name, b.name))
      .map(artist => result('Artist', artist.name, `/artists/${artist.slug}/`,
        [artistActivityLabel(artist), artist.city].filter(Boolean).join(' · '),
        artistSearchKey(artist, artistActivityLabel(artist))));
    sources.Artist = 'ready';
  } catch {
    sources.Artist = 'error';
  }
  renderSearch();
}

async function loadVenues(schedule, showExtras) {
  try {
    const events = await schedule.catch(() => []);
    const venues = await readVenueListings(events);
    fillRandomPhoto('.home-photo--venues', venues.map(venue => ({ url: venue.profile_image_url, name: venue.name })));
    const { extras } = await showExtras.catch(() => ({ extras: new Map() }));
    const keys = venueSearchKeys(venues, events, extras);
    index.Venue = venues.map(venue => result('Venue', venue.name, venueHref(venue),
      [venue.city, venue.region].filter(Boolean).join(', '), keys.get(venue.venue_id)));
    sources.Venue = 'ready';
  } catch {
    sources.Venue = 'error';
  }
  renderSearch();
}

async function loadShows(schedule, showExtras, artistDirectory) {
  const showsStatus = get('shows-status');
  const wallStatus = get('wall-status');
  try {
    const [events, { extras, failures }, artists] = await Promise.all([schedule, showExtras, artistDirectory.catch(() => [])]);
    const localArtistIds = new Set(artists.filter(artist => artist.id && artist.classification === 'local').map(artist => artist.id));
    nextShows.innerHTML = events.slice(0, previews).map(event => showMarkup(event, extras, localArtistIds)).join('');
    get('remaining-shows').innerHTML = events.slice(previews).map(event => showMarkup(event, extras, localArtistIds)).join('');
    nextShows.hidden = !events.length;
    moreShows.hidden = events.length <= previews;
    showsStatus.hidden = Boolean(events.length) && !failures.has('lineups');
    showsStatus.textContent = events.length ? 'Some lineups are temporarily unavailable.' : 'No upcoming local shows are listed.';

    index.Show = events.map(event => {
      const date = showDate(event);
      return result('Show', event.event_name, showLink(event),
        [date, event.venue_name].filter(Boolean).join(' · '),
        showSearchKey(event, extras.get(event.publication_id), date));
    });
    sources.Show = 'ready';
    openShowFromLink();

    const wall = events.flatMap(event => {
      const { artwork = [], ticket, attachment, source } = extras.get(event.publication_id) ?? {};
      const { url } = showTicketDetails({ ...event, ticket_url: ticket });
      if (!artwork.length && !url && !attachment && !source) return [];
      const flyers = artwork.filter(art => art.type === 'flyer');
      const otherImages = artwork.filter(art => art.type !== 'flyer');
      return [{ event, artwork: [...flyers, ...otherImages], ticket: url, attachment, source }];
    });
    const showImages = wall.flatMap(({ event, artwork }) =>
      artwork.map(art => ({ url: art.url, type: art.type, name: event.event_name })));
    fillRandomPhoto('.home-photo--shows', showImages.filter(image => image.type === 'photo'), showImages);
    if (wall.length) startWall(wall);
    else wallStatus.textContent = failures.has('artwork')
      ? 'Show images are temporarily unavailable.'
      : 'No images are available for upcoming shows.';
  } catch {
    sources.Show = 'error';
    showsStatus.textContent = 'Upcoming shows are temporarily unavailable.';
    wallStatus.textContent = 'Show images are temporarily unavailable.';
  }
  renderSearch();
}

form.hidden = false;
if (new URLSearchParams(location.search).get('type') === 'venue') {
  type.value = 'Venue';
  renderSearch();
}
form.addEventListener('input', renderSearch);
form.addEventListener('submit', event => {
  event.preventDefault();
  if (!searchWords(query.value).length && !type.value) {
    query.focus();
    return;
  }
  const term = query.value.trim();
  dialogTitle.textContent = term ? `Search results for “${term}”` : 'Search results';
  searchDialog.showModal();
  dialogResults.parentElement.scrollTop = 0;
  renderSearch();
});
dialogResults.addEventListener('click', event => {
  if (event.target.closest('a') && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    searchDialog.close();
  }
});
window.addEventListener('hashchange', openShowFromLink);
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#show-"]');
  if (link?.hash === location.hash) openShowFromLink();
});
const artistDirectory = readDirectory();
void loadArtists(artistDirectory);
const schedule = readLocalShows();
const showExtras = schedule.then(readShowExtras);
void loadShows(schedule, showExtras, artistDirectory);
void loadVenues(schedule, showExtras);
