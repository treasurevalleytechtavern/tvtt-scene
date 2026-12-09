import { artistActivityLabel, artistLinks, escapeHtml, publicUrl } from './profile-template.mjs';
import { usePhotoFallback } from './presentation.mjs';

const get = id => document.getElementById(id);
const musicPlatforms = new Set(['bandcamp', 'spotify', 'apple', 'soundcloud', 'youtube']);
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
    ${image && credit ? `<small class="crate-credit">Photo by ${escapeHtml(credit)}</small>` : ''}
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

function musicLinks(artist) {
  const links = artistLinks(artist).filter(link => musicPlatforms.has(link.icon));
  const video = publicUrl(artist.youtube_video_url);
  if (video && ['youtube.com', 'www.youtube.com', 'youtu.be', 'm.youtube.com'].includes(new URL(video).hostname) &&
      !links.some(link => link.icon === 'youtube')) links.push({ url: video, label: 'YouTube' });
  return links;
}

function listeningRow(artist, links) {
  return `<li><div><a class="listening-artist" href="${artistHref(artist)}">${escapeHtml(artist.name)}</a>
    ${artist.genres?.length ? `<span class="listening-genre">${escapeHtml(artist.genres[0])}</span>` : ''}</div>
    <ul class="listening-links">${links.map(({ url, label }) => `<li><a href="${escapeHtml(url)}" aria-label="Listen to ${escapeHtml(artist.name)} on ${label}">${label} <span aria-hidden="true">↗</span></a></li>`).join('')}</ul></li>`;
}

export function startDiscovery(artists) {
  const local = artists.filter(artist => artist.classification === 'local' && !artistActivityLabel(artist));
  const genres = Array.from(new Set(local.flatMap(artist => artist.genres ?? []))).sort((a, b) => a.localeCompare(b));
  const cards = get('crate-cards');
  const genre = get('crate-genre');
  const shuffle = get('crate-shuffle');
  const status = get('crate-status');
  const listening = local.map(artist => ({ artist, links: musicLinks(artist) })).filter(item => item.links.length);
  const listeningStatus = get('listening-status');
  genre.append(...genres.map(name => new Option(name, name)));
  get('crate-controls').hidden = !local.length;
  usePhotoFallback(cards);
  let selection = [];
  let featured = [];

  function render(announce = false) {
    const pool = genre.value ? local.filter(artist => artist.genres?.includes(genre.value)) : local;
    const musicPool = genre.value ? listening.filter(({ artist }) => artist.genres?.includes(genre.value)) : listening;
    if (announce) selection = sample(pool, 3, selection);
    else {
      const pictured = pool.filter(artist => publicUrl(artist.profile_image_url));
      selection = sample(pictured, 3);
      if (selection.length < 3) {
        selection.push(...sample(pool.filter(artist => !pictured.includes(artist)), 3 - selection.length));
      }
    }
    shuffle.disabled = pool.length < 2;
    cards.innerHTML = selection.map(artistCard).join('');
    status.classList.toggle('sr-only', Boolean(selection.length));
    status.textContent = selection.length
      ? (announce ? 'In the crates: ' + selection.map(artist => artist.name).join(', ') : '')
      : 'No active local artist profiles are available.';
    const params = new URLSearchParams({ category: 'local' });
    if (genre.value) params.set('genre', genre.value);
    get('crate-browse').href = '/artists/?' + params;
    const withMusic = new Map(musicPool.map(item => [item.artist.slug, item]));
    const crateTracks = selection.map(artist => withMusic.get(artist.slug)).filter(Boolean);
    const usedIds = new Set(crateTracks.map(item => item.artist.slug));
    featured = [...crateTracks, ...sample(musicPool.filter(item => !usedIds.has(item.artist.slug)).map(item => item.artist),
      3 - crateTracks.length, featured).map(artist => withMusic.get(artist.slug))].map(item => item.artist);
    get('listening-list').innerHTML = featured.map(artist => listeningRow(artist, withMusic.get(artist.slug).links)).join('');
    listeningStatus.hidden = Boolean(featured.length);
    listeningStatus.textContent = genre.value ? 'No listening links are listed for this genre.' : 'No local listening links are listed yet.';
  }

  genre.addEventListener('change', () => render(true));
  shuffle.addEventListener('click', () => render(true));
  render();
}

export function discoveryUnavailable() {
  get('crate-status').textContent = 'The artist directory is temporarily unavailable.';
  get('listening-status').textContent = 'Local listening links are temporarily unavailable.';
}
