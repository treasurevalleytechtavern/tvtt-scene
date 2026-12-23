import { isTreefort, scheduleText, localFestivalDetails } from './treefort.mjs';
import { communityHref } from './community-links.mjs';
import { escapeHtml } from './profile-template.mjs';
import { endDate, showDate } from './presentation.mjs';
import { localTime, showTicketDetails, showTicketMarkup } from './show-card.mjs';

const shortMonth = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const shortDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
const get = id => document.getElementById(id);
export const showLink = event => '/shows/#show-' + event.event_id;

function formatShowDescription(copy) {
  // Escape feed text first. Only the site's own strong tags become HTML.
  return escapeHtml(copy).replace(
    /(?<![\\*])\*\*(?![\s*])((?:[^\r\n*]|\*(?!\*))+?)(?<![\s\\*])\*\*(?!\*)/g,
    '<strong>$1</strong>'
  );
}

export function showMarkup(event, extras, localArtistIds) {
  const festival = isTreefort(event);
  const { artists = [], artistIds, ticket = '', source = '', attachment = '' } = localFestivalDetails(event, extras.get(event.publication_id), localArtistIds) ?? {};
  const date = new Date(event.event_date + 'T12:00:00Z');
  const end = endDate(event);
  const multiDay = end !== event.event_date;
  const badge = multiDay
    ? `<span>${shortMonth.format(date)}</span>${event.event_date.slice(-2)}<span>to</span><span>${shortMonth.format(new Date(end + 'T12:00:00Z'))}</span>${end.slice(-2)}`
    : `<span>${shortDay.format(date)}</span>${event.event_date.slice(-2)}<span>${shortMonth.format(date)}</span>`;
  const { artwork = [], genres = [] } = extras.get(event.publication_id) ?? {};
  const meta = [festival && scheduleText, event.venue_name, artists.join(', '), genres.join(', ')].filter(Boolean).join(' · ');
  const lineup = artists.map(name => {
    const label = escapeHtml(name);
    return localArtistIds.has(artistIds?.get(name)) ? `<strong>${label}</strong>` : label;
  }).join(', ');
  const metaMarkup = [escapeHtml(event.venue_name || ''), festival && lineup ? 'Local artists · ' + lineup : lineup, escapeHtml(genres.join(', '))].filter(Boolean).join(' · ');
  const location = [event.venue_city, event.venue_region].filter(Boolean).join(', ');
  const times = [event.doors_time && 'Doors ' + localTime(event.doors_time), event.show_time && 'Show ' + localTime(event.show_time)].filter(Boolean).join(' · ');
  const copy = festival ? null : event.description || event.short_description;
  const tickets = showTicketMarkup({ ...event, name: event.event_name, ticket_url: ticket, info_url: source || attachment });
  return `<li><details class="home-show" id="show-${event.event_id}">
    <summary aria-label="${escapeHtml([showDate(event), event.event_name, meta].filter(Boolean).join(' · '))}">
      <time datetime="${event.event_date}" aria-hidden="true">${badge}</time>
      <span><strong>${escapeHtml(event.event_name)}</strong>${multiDay ? `<span class="home-show-range">${showDate(event)}</span>` : ""}${festival ? `<span class="home-show-meta">${scheduleText}</span>` : ""}${metaMarkup ? `<span class="home-show-meta">${metaMarkup}</span>` : ''}</span>
    </summary>
    <div class="home-show-copy">
      ${!festival && times ? `<p>${escapeHtml(times)} MT</p>` : ''}
      ${location ? `<p>${escapeHtml(location)}</p>` : ''}
      ${copy ? `<p>${formatShowDescription(copy)}</p>` : ''}
      ${event.age_restriction ? `<p>${escapeHtml(event.age_restriction.replaceAll('_', ' '))}</p>` : ''}
      ${tickets.status}${tickets.actions}
      <a class="show-art-link" href="${escapeHtml(communityHref('correction', 'event', event.event_id, event.event_name))}">Report a change</a>
      ${artwork[0] ? `<a class="show-art-link" href="${escapeHtml(artwork[0].url)}">View show artwork</a>` : ''}
    </div>
  </details></li>`;
}


export function localArtistSet(artists) {
  return new Set(artists.filter(artist => artist.id && artist.classification === 'local').map(artist => artist.id));
}

export function hasLocalArtist(details, localIds) {
  return [...(details?.artistIds.values() ?? [])].some(id => localIds.has(id));
}

export function homeShowSelection(events, extras, localIds, count = 3) {
  const local = events.filter(event => hasLocalArtist(extras.get(event.publication_id), localIds));
  const featured = new Set(local.slice(0, count));
  for (const event of events) {
    if (featured.size >= count) break;
    featured.add(event);
  }
  return events.filter(event => featured.has(event));
}

export function openShowFromLink() {
  if (!location.hash.startsWith('#show-')) return;
  const show = get(location.hash.slice(1));
  if (!show) return;
  show.open = true;
  show.scrollIntoView({ block: 'start' });
  show.querySelector('summary').focus({ preventScroll: true });
}

export function showWallQueue(events, extras) {
  return events.flatMap(event => {
    const { artwork = [], ticket, attachment, source } = extras.get(event.publication_id) ?? {};
    const { url } = showTicketDetails({ ...event, ticket_url: ticket });
    if (!artwork.length && !url && !attachment && !source) return [];
    const flyers = artwork.filter(art => art.type === 'flyer');
    const otherImages = artwork.filter(art => art.type !== 'flyer');
    return [{ event, artwork: [...flyers, ...otherImages], ticket: url, attachment, source }];
  });
}

function firstWallPosition(queue) {
  const featured = queue.findIndex(({ event }) => event.is_featured);
  if (featured !== -1) return featured;
  const ticketed = queue.findIndex(({ ticket, artwork }) => ticket && artwork.length);
  return ticketed === -1 ? 0 : ticketed;
}

export function startWall(queue) {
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
    link.href = details.href = '#show-' + event.event_id;
    if (item.ticket) tickets.href = item.ticket;
    else tickets.removeAttribute('href');
    if (art) {
      image.alt = art.alt || `${art.type === 'flyer' ? 'Flyer' : 'Show image'} for ${event.event_name}`;
      image.src = art.url;
    }
    if (item.attachment || item.source) {
      source.href = item.attachment || item.source;
      source.textContent = item.attachment ? 'View attachment' : art?.credit ? `Source: ${art.credit}` : 'Event website';
    }
    caption.textContent = `${event.event_name} · ${showDate(event)}${isTreefort(event) ? " · " + scheduleText : ""}`;
    if (art?.credit?.trim()) {
      const credit = document.createElement('span');
      credit.className = 'image-credit';
      credit.textContent = art.credit.trim();
      caption.append(document.createElement('br'), credit);
    }
    if (announce) announcement.textContent = `Show ${position + 1} of ${queue.length}. ${caption.textContent}`;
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
  return nextQueue => {
    queue = nextQueue;
    position = firstWallPosition(queue);
    displayed = false;
    wall.hidden = !queue.length;
    render();
  };
}
