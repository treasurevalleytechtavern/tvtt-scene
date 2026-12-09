import { readDirectory } from './api.mjs';
import { readLocalShows, readShowExtras } from './home-data.mjs';
import { localArtistSet, openShowFromLink, showMarkup, showWallQueue, startWall } from './show-list.mjs';

const status = document.getElementById('shows-status');
const wallStatus = document.getElementById('wall-status');
const list = document.getElementById('shows-list');

window.addEventListener('hashchange', openShowFromLink);
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#show-"]');
  if (link?.hash === location.hash) openShowFromLink();
});

async function load() {
  try {
    const schedule = readLocalShows();
    const [events, { extras, failures }, artists] = await Promise.all([
      schedule, schedule.then(readShowExtras), readDirectory().catch(() => [])
    ]);
    const local = localArtistSet(artists);
    list.innerHTML = events.map(event => showMarkup(event, extras, local)).join('');
    list.hidden = !events.length;
    status.hidden = Boolean(events.length) && !failures.has('lineups');
    status.textContent = events.length ? 'Some lineups are temporarily unavailable.' : 'No upcoming local shows are listed.';
    openShowFromLink();
    const wall = showWallQueue(events, extras);
    if (wall.length) startWall(wall);
    else wallStatus.textContent = failures.has('artwork')
      ? 'Show images are temporarily unavailable.' : 'No images are available for upcoming shows.';
  } catch {
    status.textContent = 'Upcoming shows are temporarily unavailable.';
    wallStatus.textContent = 'Show images are temporarily unavailable.';
  }
}

void load();
