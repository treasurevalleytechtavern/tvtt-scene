import { isTreefort, scheduleLink } from './treefort.mjs';
import { readLocalShows, readShowExtras } from './home-data.mjs';
import { readVenueListings, venueDirections, venueHref } from './venue-data.mjs';
import { escapeHtml, photo, publicUrl } from './profile-template.mjs';
import { showDate, usePhotoFallback } from './presentation.mjs';
import { matchesSearch, searchWords, venueSearchKeys } from './search.mjs';

const form = document.getElementById('venue-filters');
const list = document.getElementById('venue-list');
const status = document.getElementById('venue-status');
const retry = document.getElementById('venue-retry');
const input = document.getElementById('venue-search');
let venues = [];
let searchKeys = new Map();

function card(venue) {
  const next = venue.nextShow;
  const place = [venue.city, venue.region].filter(Boolean).join(', ');
  const directions = venueDirections(venue);
  const website = publicUrl(venue.website_url);
  const name = escapeHtml(venue.name);
  const image = photo(venue);
  return `<article id="venue-${venue.slug}" class="artist-card">
    ${venue.profileSlug ? `<a class="photo-link" href="${venueHref(venue)}" aria-label="Venue profile for ${name}">${image}</a>` : image}
    <div class="card-body">
      <h2>${venue.profileSlug ? `<a href="${venueHref(venue)}">${name}</a>` : name}</h2>
      ${directions ? `<p class="artist-meta"><a href="${escapeHtml(directions.href)}">${escapeHtml(directions.address)}</a></p>`
        : place ? `<p class="artist-meta">${escapeHtml(place)}</p>` : ''}
      ${venue.short_description ? `<p>${escapeHtml(venue.short_description)}</p>` : ''}
      ${website ? `<a href="${escapeHtml(website)}">Official website</a>` : ''}
      ${venue.source ? `<small>Photo via <a href="${venue.source.source}">${venue.source.credit}</a></small>` : ''}
      ${next ? `<div class="next-show"><strong>Next show</strong>
        <a href="/#show-${next.event_id}">${escapeHtml(next.event_name)}</a>
        <time datetime="${next.event_date}">${showDate(next)}</time>${isTreefort(next) ? scheduleLink : ""}</div>` : ''}
    </div></article>`;
}

function render() {
  const words = searchWords(input.value);
  const matches = venues.filter(venue => matchesSearch(searchKeys.get(venue.venue_id), words));
  list.innerHTML = matches.map(card).join('');
  status.textContent = matches.length ? `${matches.length} ${matches.length === 1 ? 'venue' : 'venues'}`
    : venues.length ? 'No venues match this search.' : 'No venues have been published yet.';
}

async function load() {
  retry.hidden = true;
  status.textContent = 'Loading venues…';
  try {
    const events = await readLocalShows().catch(() => []);
    const [listings, { extras }] = await Promise.all([
      readVenueListings(events), readShowExtras(events, { includeMedia: false })
    ]);
    venues = listings;
    searchKeys = venueSearchKeys(venues, events, extras);
    form.hidden = false;
    render();
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' });
  } catch {
    status.textContent = 'The Venue Directory is temporarily unavailable.';
    retry.hidden = false;
  }
}

usePhotoFallback(list);
form.addEventListener('submit', event => event.preventDefault());
input.addEventListener('input', render);
retry.addEventListener('click', load);
void load();
