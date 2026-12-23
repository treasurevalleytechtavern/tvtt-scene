import { readDirectory } from './api.mjs';
import { addShowRanges, readTreefortAppearances } from './home-data.mjs';
import { isTreefort, treefortBadges, treefortYears } from './treefort.mjs';
import { artistActivityLabel, artistLinkMarkup, artistMeta, designation, escapeHtml, genres, photo, validSlug } from './profile-template.mjs';
import { showDate, usePhotoFallback } from './presentation.mjs';
import { showTicketMarkup } from './show-card.mjs';
import { compareArtistNames } from './artist-sort-v1.mjs';
import { artistSearchKey, matchesSearch, nameSearchScore, searchWords } from './search.mjs';
import { genreFamilies, matchesGenreFamily } from './crate-genres.mjs';

const form = document.querySelector('#filters');
const grid = document.querySelector('#artists');
const archive = document.querySelector('#inactive-bands');
const archiveSummary = document.querySelector('#inactive-bands-summary');
const archiveGrid = document.querySelector('#inactive-artists');
const status = document.querySelector('#result-status');
const retry = document.querySelector('#retry');
const nameOrder = new Intl.Collator('en-US', { sensitivity: 'base', numeric: true });
const compareName = (a, b) => compareArtistNames(a.name, b.name);
const classificationOrder = { local: 1, touring: 2, unclassified: 3 };
let artists = [];
let festivalShows = new Map();
let lastSearch = '';

export function matchingArtists(rows, { category, search, genre, upcoming, treefort, sort }) {
  const words = searchWords(search);
  const family = genre?.startsWith('family:') ? genre.slice('family:'.length) : '';
  const matches = rows.filter(artist =>
    (category === 'all' || (category === 'tavern' ? artist.part_of_the_tavern : artist.classification === category)) &&
    (!genre || (family ? matchesGenreFamily(artist, family) : artist.genres.includes(genre))) &&
    (!words.length || matchesSearch(artistSearchKey(artist, artistActivityLabel(artist)), words)) &&
    (!treefort || treefortYears(artist, festivalShows.get(artist.id)).length) &&
    (!upcoming || (!artistActivityLabel(artist) && artist.next_show)));
  const comparators = {
    recommended: (a, b) =>
      (words.length ? nameSearchScore(b.name, words) - nameSearchScore(a.name, words) : 0) ||
      (classificationOrder[a.classification] ?? classificationOrder.unclassified) -
      (classificationOrder[b.classification] ?? classificationOrder.unclassified) || compareName(a, b),
    az: compareName,
    za: (a, b) => compareName(b, a),
    next: (a, b) => (a.next_show ? Date.parse(a.next_show.sort_at) : Infinity) -
      (b.next_show ? Date.parse(b.next_show.sort_at) : Infinity) || compareName(a, b),
    recent: (a, b) => Date.parse(b.published_at) - Date.parse(a.published_at) || compareName(a, b),
  };
  return comparators[sort] ? matches.sort(comparators[sort]) : matches;
}

function card(artist, next) {
  const tickets = next ? showTicketMarkup({ ...next, name: next.name || artist.name }, { includeInfo: false }) : null;
  return `<article class="artist-card">
    <a class="photo-link" href="./${artist.slug}/" aria-label="Artist profile for ${escapeHtml(artist.name)}">${photo(artist)}</a>
    <div class="card-body">
      <h2><a href="./${artist.slug}/">${escapeHtml(artist.name)}</a></h2>
      ${treefortBadges(artist, festivalShows.get(artist.id))}
      ${artistMeta(artist)}${designation(artist)}${genres(artist)}${artistLinkMarkup(artist)}
      ${next ? `<div class="next-show"><strong>Next show</strong>
        <span><time datetime="${escapeHtml(next.event_date)}">${showDate(next)}</time>${next.venue_name ? ' · ' + escapeHtml(next.venue_name) : ''}</span>
        ${tickets.status}${tickets.actions}</div>` : ''}
    </div></article>`;
}

function render() {
  const controls = form.elements;
  const matches = matchingArtists(artists, {
    category: controls.category.value, search: controls.search.value, genre: controls.genre.value,
    upcoming: controls.upcoming.checked, treefort: controls.treefort.checked, sort: controls.sort.value,
  });
  const active = matches.filter(artist => !artistActivityLabel(artist));
  const inactive = matches.filter(artist => artistActivityLabel(artist));
  grid.innerHTML = active.map(artist => card(artist, artist.next_show)).join('');
  archiveGrid.innerHTML = inactive.map(artist => card(artist)).join('');
  const archiveWasHidden = archive.hidden;
  archive.hidden = !inactive.length;
  archiveSummary.textContent = `Inactive bands (${inactive.length})`;

  const search = searchWords(controls.search.value).join(' ');
  controls.sort.options[0].textContent = search ? 'Best match' : 'Local artists first';
  if (search) {
    if (search !== lastSearch || archiveWasHidden) archive.open = Boolean(inactive.length);
  } else if (lastSearch) {
    archive.open = false;
  }
  lastSearch = search;

  if (inactive.length) {
    status.textContent = `${active.length} active, ${inactive.length} inactive`;
  } else {
    status.textContent = active.length ? `${active.length} ${active.length === 1 ? 'artist' : 'artists'}`
      : artists.length ? 'No artists match these filters.' : 'No artist pages have been published yet.';
  }
}

async function load() {
  retry.hidden = true;
  status.textContent = 'Loading artists…';
  try {
    const appearances = readTreefortAppearances().catch(() => new Map());
    artists = (await readDirectory()).filter(artist => validSlug(artist.slug)).map(artist =>
      artist.classification !== 'local' && isTreefort(artist.next_show) ? { ...artist, next_show: null } : artist);
    const ranges = addShowRanges(artists.map(artist => artist.next_show)).catch(() => {});
    const options = Array.from(new Set(artists.flatMap(artist => artist.genres))).sort(nameOrder.compare);
    const broad = document.createElement('optgroup');
    broad.label = 'Browse by genre';
    broad.append(...genreFamilies.filter(family => artists.some(artist => matchesGenreFamily(artist, family.id)))
      .map(family => new Option(family.label, 'family:' + family.id)));
    const detailed = document.createElement('optgroup');
    detailed.label = 'Specific genres';
    detailed.append(...options.map(genre => new Option(genre)));
    form.elements.genre.replaceChildren(new Option('All genres', ''), broad, detailed);
    const params = new URLSearchParams(location.search);
    const selectedGenre = params.get('genre');
    const selectedFamily = 'family:' + params.get('family');
    if (options.includes(selectedGenre)) form.elements.genre.value = selectedGenre;
    else if ([...broad.children].some(option => option.value === selectedFamily)) form.elements.genre.value = selectedFamily;
    if (params.get('category') === 'local') form.elements.category.value = 'local';
    form.hidden = false;
    render();
    [festivalShows] = await Promise.all([appearances, ranges]);
    form.elements.treefort.disabled = false;
    render();
  } catch {
    status.textContent = 'The Artist Directory is temporarily unavailable.';
    retry.hidden = false;
  }
}

usePhotoFallback(grid);
usePhotoFallback(archiveGrid);
form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('input', render);
form.addEventListener('reset', () => setTimeout(render, 0));
retry.addEventListener('click', load);
void load();
