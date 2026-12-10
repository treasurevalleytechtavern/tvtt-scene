import { readDirectory } from './api.mjs';
import { publicUrl } from './profile-template.mjs';

const weekLength = 7 * 24 * 60 * 60 * 1000;
const firstWeek = Date.UTC(2026, 11, 7);
const boiseDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Boise', year: 'numeric', month: '2-digit', day: '2-digit'
});
const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

// Artist slugs in playback order, one per genre for each edition.
const editions = [
  ['bittermint', 'karate-riot', 'ana-lete', 'street-fever', 'emily-braden'],
  ['youth-lagoon', 'black-tooth-grin', 'hillfolk-noir', 'dedicated-servers', 'afrosonics'],
  ['plum-vision', 'ingrown', 'tree-city-travelers', 'magic-sword', 'mckenna-esteb'],
  ['built-to-spill', 'ealdor-bealu', 'ryan-curtis', 'curtis-stigers', 'bet-on-red'],
  ['braided-waves', 'the-dilfs', 'eilen-jewell', 'kai-wachi', 'beyond-the-burren']
];

export function weeklyEdition(now = new Date()) {
  const date = Object.fromEntries(boiseDate.formatToParts(now).map(part => [part.type, part.value]));
  const day = Date.UTC(+date.year, +date.month - 1, +date.day);
  const week = Math.floor((day - firstWeek) / weekLength);
  const index = ((week % editions.length) + editions.length) % editions.length;
  const weekStart = firstWeek + week * weekLength;
  return { slugs: editions[index], label: dateLabel.format(weekStart), weekStart };
}

export function spotifyTrackId(value) {
  const url = publicUrl(value);
  if (!url) return '';
  const track = new URL(url);
  return track.origin === 'https://open.spotify.com'
    ? track.pathname.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?track\/([a-zA-Z0-9]{22})\/?$/)?.[1] ?? ''
    : '';
}

export async function renderMixtape(localArtists, edition) {
  const status = document.getElementById('listening-status');
  const frame = document.getElementById('mixtape-player');
  const picks = document.getElementById('listening-list');
  const artists = new Map(localArtists.map(artist => [artist.slug, artist]));
  const tracks = (await Promise.all(edition.slugs.map(async slug => {
    const artist = artists.get(slug);
    if (!artist?.id) return null;
    const detail = await readDirectory(artist.id).catch(() => null);
    const id = spotifyTrackId(detail?.spotify_track_url);
    return id ? { artist, id } : null;
  }))).filter(Boolean);

  status.hidden = tracks.length > 0;
  status.textContent = 'Tracks for this week’s mixtape are temporarily unavailable.';
  if (!tracks.length) return;

  const date = document.getElementById('mixtape-week');
  date.textContent = 'Week of ' + edition.label;
  date.hidden = false;

  const buttons = tracks.map(({ artist }, index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mixtape-track';
    const name = document.createElement('strong');
    name.textContent = artist.name;
    const genre = document.createElement('span');
    genre.textContent = artist.genres?.[0] ?? '';
    button.append(name, genre);
    button.addEventListener('click', () => select(index));
    item.append(button);
    picks.append(item);
    return button;
  });

  let current = -1;
  function select(index) {
    if (index === current) return;
    current = index;
    const { artist, id } = tracks[index];
    frame.title = 'Spotify track by ' + artist.name;
    frame.src = 'https://open.spotify.com/embed/track/' + id + '?theme=0';
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  }

  select(0);
  frame.hidden = false;
}
