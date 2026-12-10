import { artistActivityLabel, escapeHtml, publicUrl } from './profile-template.mjs';
import { usePhotoFallback } from './presentation.mjs';
import { genreFamilies, matchesGenreFamily } from './crate-genres.mjs';
import { renderMixtape, weeklyEdition } from './local-mixtape.mjs?v=homepage-load';

const get = id => document.getElementById(id);
const crateSize = 6;
const artistHref = artist => `/artists/${artist.slug}/`;

function artistCard(artist) {
  const image = publicUrl(artist.profile_image_url);
  const meta = [...(artist.genres ?? []).slice(0, 2), artist.city || 'Treasure Valley'].join(' · ');
  const credit = artist.profile_image_credit;
  return `<a class="home-polaroid" href="${artistHref(artist)}">
    <span class="home-tape" aria-hidden="true"></span>
    <span class="home-photo">${image ? `<img class="artist-image" src="${escapeHtml(image)}" alt="${escapeHtml(artist.profile_image_alt_text)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}
      <span aria-hidden="true">Photo unavailable</span></span>
    <span class="home-polaroid-label"><strong>${escapeHtml(artist.name)}</strong><span>${escapeHtml(meta)}</span></span>
    ${image && credit ? `<small class="crate-credit">${escapeHtml(credit)}</small>` : ''}
  </a>`;
}

function sample(artists, count, previous = []) {
  const seen = new Set(previous.map(artist => artist.slug));
  const fresh = artists.filter(artist => !seen.has(artist.slug));
  const repeats = artists.filter(artist => seen.has(artist.slug));
  for (const group of [fresh, repeats]) {
    for (let i = group.length - 1; i > 0; i--) {
      const other = Math.floor(Math.random() * (i + 1));
      [group[i], group[other]] = [group[other], group[i]];
    }
  }
  return [...fresh, ...repeats].slice(0, count);
}

function weeklyCrate(artists, weekStart) {
  const seed = String(weekStart) + ':';
  return artists.map(artist => {
    let rank = 2166136261;
    for (const character of seed + artist.slug) {
      rank = Math.imul(rank ^ character.charCodeAt(0), 16777619);
    }
    return { artist, rank: rank >>> 0, pictured: Boolean(publicUrl(artist.profile_image_url)) };
  }).sort((a, b) => Number(b.pictured) - Number(a.pictured) || a.rank - b.rank ||
    a.artist.slug.localeCompare(b.artist.slug))
    .slice(0, crateSize).map(({ artist }) => artist);
}

export function startDiscovery(artists) {
  const edition = weeklyEdition();
  const local = artists.filter(artist => artist.classification === 'local' && !artistActivityLabel(artist));
  const cards = get('crate-cards');
  const tiles = get('crate-genres');
  const shuffle = get('crate-shuffle');
  const status = get('crate-status');
  get('crate-controls').hidden = !local.length;
  usePhotoFallback(cards);
  let selection = [];
  let family = '';
  const families = [{ id: '', label: 'All genres' }, ...genreFamilies.filter(entry =>
    local.some(artist => matchesGenreFamily(artist, entry.id)))];

  const buttons = families.map(({ id, label }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-pressed', String(!id));
    button.addEventListener('click', () => {
      if (family === id) return;
      family = id;
      render(true);
    });
    tiles.append(button);
    return button;
  });

  function render(announce = false) {
    const pool = family ? local.filter(artist => matchesGenreFamily(artist, family)) : local;
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(families[index].id === family)));
    if (announce) selection = sample(pool, crateSize, selection);
    else selection = weeklyCrate(pool, edition.weekStart);
    shuffle.disabled = pool.length < 2;
    cards.innerHTML = selection.map(artistCard).join('');
    status.classList.toggle('sr-only', Boolean(selection.length));
    status.textContent = selection.length
      ? (announce ? 'In the crates: ' + selection.map(artist => artist.name).join(', ') : '')
      : 'No active local artist profiles are available.';
    const params = new URLSearchParams({ category: 'local' });
    if (family) params.set('family', family);
    get('crate-browse').href = '/artists/?' + params;
  }

  shuffle.addEventListener('click', () => render(true));
  render();
  const station = get('listening-title').closest('section');
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    void renderMixtape(local, edition);
  }, { rootMargin: '200px 0px' });
  observer.observe(station);
}

export function discoveryUnavailable() {
  get('crate-status').textContent = 'The artist directory is temporarily unavailable.';
  get('listening-status').textContent = 'The local mixtape is temporarily unavailable.';
}
