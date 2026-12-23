import { isTreefort, scheduleText, localFestivalDetails } from './treefort.mjs';
import { readDirectory } from './api.mjs';
import { readLocalShows, readShowExtras } from './home-data.mjs?v=homepage-load';
import { readVenueListings, venueHref } from './venue-data.mjs';
import { compareArtistNames } from './artist-sort-v1.mjs';
import { artistActivityLabel, escapeHtml, validSlug } from './profile-template.mjs';
import { showDate } from './presentation.mjs';
import { homeShowSelection, localArtistSet, showLink, showMarkup } from './show-list.mjs';
import { startDiscovery, discoveryUnavailable } from './discovery.mjs?v=homepage-load';
import { articleHref, articleTeaser, articleTypes, readArticles } from './zine-data.mjs';
import { searchKey, artistSearchKey, matchesSearch, searchWords, showSearchKey, venueSearchKeys } from './search.mjs';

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
const nextShows = get('home-shows');
const homeShowCount = 6;
let startVenueSearch;
const sources = { Artist: 'loading', Venue: 'loading', Show: 'loading', Article: 'loading' };
const index = { Artist: [], Venue: [], Show: [], Article: [] };

function renderSearch() {
  const words = searchWords(query.value);
  const kinds = type.value ? [type.value] : Object.keys(index);
  const active = words.length > 0 || Boolean(type.value);
  searchStatus.hidden = !active;
  results.hidden = true;
  if (!active) return;
  if (kinds.includes('Venue')) startVenueSearch();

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

async function loadArtists(artistDirectory) {
  try {
    const profiles = (await artistDirectory).filter(artist => validSlug(artist.slug));
    startDiscovery(profiles);
    index.Artist = profiles
      .sort((a, b) => compareArtistNames(a.name, b.name))
      .map(artist => result('Artist', artist.name, `/artists/${artist.slug}/`,
        [artistActivityLabel(artist), artist.city].filter(Boolean).join(' · '),
        artistSearchKey(artist, artistActivityLabel(artist))));
    sources.Artist = 'ready';
  } catch {
    sources.Artist = 'error';
    discoveryUnavailable();
  }
  renderSearch();
}

async function loadVenues(schedule, showExtras) {
  try {
    const events = await schedule.catch(() => []);
    const venues = await readVenueListings(events);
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
  try {
    const [events, { extras, failures }, artists] = await Promise.all([schedule, showExtras, artistDirectory.catch(() => [])]);
    const localIds = localArtistSet(artists);
    index.Show = events.map(event => {
      const date = showDate(event);
      return result('Show', event.event_name, showLink(event),
        [date, event.venue_name, isTreefort(event) && scheduleText].filter(Boolean).join(' · '),
        showSearchKey(event, localFestivalDetails(event, extras.get(event.publication_id), localIds), date));
    });
    sources.Show = 'ready';
    renderSearch();

    const featured = homeShowSelection(events, extras, localIds, homeShowCount);
    const { extras: media } = await readShowExtras(featured, { includeLineup: false });
    for (const [id, metadata] of media) {
      const { artwork, attachment, source, ticket } = metadata;
      Object.assign(extras.get(id), { artwork, attachment, source, ticket });
    }
    nextShows.innerHTML = featured.map(event => showMarkup(event, extras, localIds)).join('');
    nextShows.hidden = !featured.length;
    showsStatus.hidden = Boolean(featured.length) && !failures.has('lineups');
    showsStatus.textContent = featured.length ? 'Some lineups are temporarily unavailable.' : 'No upcoming local shows are listed.';
  } catch {
    sources.Show = 'error';
    showsStatus.textContent = 'Upcoming shows are temporarily unavailable.';
  }
  renderSearch();
}

async function loadArticles() {
  const status = get('zine-status');
  try {
    const articles = await readArticles();
    index.Article = articles.map(article => result('Article', article.title, articleHref(article),
      articleTypes[article.kind], searchKey(article.title, article.summary, article.byline,
        articleTypes[article.kind], article.topic_tags)));
    get('zine-notes').innerHTML = articles.slice(0, 2).map(article => articleTeaser(article)).join('');
    status.hidden = Boolean(articles.length);
    status.textContent = 'No stories have been published yet.';
    sources.Article = 'ready';
  } catch {
    status.textContent = 'Zine stories are temporarily unavailable.';
    sources.Article = 'error';
  }
  renderSearch();
}

if (location.hash.startsWith('#show-')) {
  location.replace('/shows/' + location.hash);
} else {
  const artistDirectory = readDirectory();
  const schedule = readLocalShows();
  const showExtras = schedule.then(events => readShowExtras(events, { includeMedia: false }));
  let venueSearch;
  startVenueSearch = () => { venueSearch ??= loadVenues(schedule, showExtras); };

  form.hidden = false;
  const initialType = new URLSearchParams(location.search).get('type');
  const kind = Object.keys(index).find(value => value.toLowerCase() === initialType?.toLowerCase());
  if (kind) {
    type.value = kind;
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
    if (event.target.closest('a') && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) searchDialog.close();
  });
  void loadArtists(artistDirectory);
  void loadShows(schedule, showExtras, artistDirectory);
  void loadArticles();
}
