import { localFestivalDetails } from './treefort.mjs';
import { readDirectory } from './api.mjs';
import { localNow, readLocalShows, readShowExtras } from './home-data.mjs';
import { hasLocalArtist, localArtistSet, openShowFromLink, showMarkup, showWallQueue, startWall } from './show-list.mjs';
import { matchesSearch, searchWords, showSearchKey } from './search.mjs';
import { endDate, occursOn, showDate } from './presentation.mjs';

const get = id => document.getElementById(id);
const status = get('shows-status');
const wallStatus = get('wall-status');
const list = get('shows-list');
const search = get('show-search');
const touring = get('include-touring');
const days = get('show-days');
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const isoDate = date => date.toISOString().slice(0, 10);
const showCount = n => n === 1 ? '1 show' : n + ' shows';

function drawCalendar(month, events, today, selected) {
  const date = new Date(month + '-01T00:00Z');
  const title = monthFormat.format(date);
  get('month-title').textContent = title;
  get('month-prev').disabled = month === today.slice(0, 7);
  const cells = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => `<strong>${day}</strong>`);
  for (let i = 0; i < date.getUTCDay(); i++) cells.push('<span></span>');
  while (isoDate(date).startsWith(month)) {
    const key = isoDate(date);
    const n = key < today ? 0 : events.filter(event => occursOn(event, key)).length;
    const day = date.getUTCDate();
    const current = key === today ? 'aria-current="date"' : '';
    cells.push(n ? `<button data-day="${key}" ${current} aria-pressed="${selected === key}"
      aria-label="${title.split(' ')[0]} ${day}, ${date.getUTCFullYear()}, ${showCount(n)}">
      ${day}<small>${n}</small></button>` : `<span ${current}>${day}</span>`);
    date.setUTCDate(day + 1);
  }
  days.innerHTML = cells.join('');
}

function setupShows(events, extras, artists, today) {
  const local = localArtistSet(artists);
  list.innerHTML = events.map(event => showMarkup(event, extras, local)).join('');
  const rows = events.map((event, i) => {
    const details = localFestivalDetails(event, extras.get(event.publication_id), local);
    return {
      event, item: list.children[i], key: showSearchKey(event, details, showDate(event)),
      hasLocal: hasLocalArtist(details, local)
    };
  });
  const wall = showWallQueue(events, extras);
  let updateWall;
  const currentMonth = today.slice(0, 7);
  const saturday = new Date(today + 'T00:00Z');
  saturday.setUTCDate(saturday.getUTCDate() + 6 - saturday.getUTCDay());
  const weekEnd = isoDate(saturday);
  let view = 'list';
  let range = 'all';
  let month = currentMonth;
  let selected = '';

  function render() {
    const calendar = view === 'calendar';
    get('show-range').hidden = calendar;
    get('show-calendar').hidden = !calendar;
    for (const button of document.querySelectorAll('[data-view], [data-range]')) {
      button.setAttribute('aria-pressed', button.dataset.view === view || button.dataset.range === range);
    }
    const words = searchWords(search.value);
    const matches = [];
    const visible = new Set();
    for (const { event, item, key, hasLocal } of rows) {
      const date = event.event_date;
      const inRange = calendar ? date.slice(0, 7) <= month && endDate(event).slice(0, 7) >= month :
        range === 'all' || (range === 'week' ? date <= weekEnd : date.slice(0, 7) <= currentMonth);
      const matchesRange = (touring.checked || hasLocal) && inRange && matchesSearch(key, words);
      if (matchesRange) matches.push(event);
      item.hidden = !matchesRange || (calendar && !!selected && !occursOn(event, selected));
      if (!item.hidden) visible.add(event);
    }
    if (calendar) drawCalendar(month, matches, today, selected);
    list.hidden = !visible.size;
    const period = calendar ? ' in ' + get('month-title').textContent :
      range === 'all' ? '' : ' this ' + range;
    get('show-count').textContent = visible.size ? showCount(visible.size) +
      (calendar && selected ? ' on ' + showDate({ event_date: selected }) : period) :
      'No ' + (words.length ? 'matching ' : '') + 'shows' + (touring.checked ? '' : ' with local artists') + period + '.';
    get('show-reset').hidden = !touring.checked && !search.value && (calendar ? !selected && month === currentMonth : range === 'all');
    if (wall.length) {
      const queue = wall.filter(item => visible.has(item.event));
      if (updateWall) updateWall(queue);
      else {
        wallStatus.closest('.home-wall').hidden = !queue.length;
        if (queue.length) updateWall = startWall(queue);
      }
    }
  }

  function resetFilters(includeTouring = false) {
    touring.checked = includeTouring;
    search.value = '';
    month = currentMonth;
    range = 'all';
    selected = '';
    render();
  }

  function refreshMatches() {
    selected = '';
    render();
  }
  search.addEventListener('input', refreshMatches);
  touring.addEventListener('change', refreshMatches);
  get('show-tools').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { day, view: nextView, range: nextRange } = button.dataset;
    selected = day && selected !== day ? day : '';
    if (nextView) view = nextView;
    if (nextRange) range = nextRange;
    if (button.id === 'month-prev' || button.id === 'month-next') {
      const date = new Date(month + '-01T00:00Z');
      date.setUTCMonth(date.getUTCMonth() + (button.id === 'month-next' ? 1 : -1));
      month = isoDate(date).slice(0, 7);
    }
    if (button.id === 'show-reset') {
      resetFilters();
      search.focus();
      return;
    }
    render();
    if (day) days.querySelector(`[data-day="${day}"]`).focus({ preventScroll: true });
  });

  function followShow() {
    if (!location.hash.startsWith('#show-')) return;
    const target = rows.find(row => row.event.event_id === location.hash.slice(6));
    if (target?.item.hidden) {
      view = 'list';
      resetFilters(!target.hasLocal);
    }
    openShowFromLink();
  }
  window.addEventListener('hashchange', followShow);
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#show-"]');
    if (link?.hash === location.hash) followShow();
  });
  get('show-tools').hidden = false;
  render();
  followShow();
}

async function load() {
  try {
    const now = new Date();
    const schedule = readLocalShows(now);
    const [events, { extras, failures }, artists] = await Promise.all([
      schedule, schedule.then(readShowExtras), readDirectory().catch(() => null)
    ]);
    status.hidden = Boolean(events.length && artists?.length) && !failures.has('lineups') && !failures.has('genres');
    status.textContent = !events.length ? 'No upcoming shows are listed.' :
      !artists?.length || failures.has('lineups') ? 'Some local artists could not be verified. Check “Include touring acts” to see all shows.' :
      'Some genres are temporarily unavailable.';
    wallStatus.textContent = failures.has('artwork')
      ? 'Show images are temporarily unavailable.' : 'No images are available for upcoming shows.';
    if (events.length) setupShows(events, extras, artists ?? [], localNow(now).date);
  } catch {
    status.hidden = false;
    status.textContent = 'Upcoming shows are temporarily unavailable.';
    wallStatus.textContent = 'Show images are temporarily unavailable.';
  }
}

void load();
