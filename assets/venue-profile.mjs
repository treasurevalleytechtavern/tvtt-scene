import { isTreefort, localFestivalDetails } from './treefort.mjs';
import { readDirectory } from './api.mjs';
import { localArtistSet } from './show-list.mjs';
import { mountProfileCommunity } from './community-links.mjs';
import { readPublishedVenues, readShowExtras, readVenueShows } from './home-data.mjs';
import { venueSources } from './listing-sources.mjs';
import { escapeHtml, publicUrl } from './profile-template.mjs';
import { localTime, showTicketMarkup } from './show-card.mjs';
import { endDate, showDate } from './presentation.mjs';
import { readVenueDirectory } from './venue-data.mjs';

const main = document.getElementById('main');
const profile = document.getElementById('venue-profile');
const shows = document.getElementById('venue-shows');
const status = shows.querySelector('[role="status"]');
const list = document.getElementById('venue-show-list');
const allShows = document.getElementById('venue-all-shows');
const jumpToShows = document.getElementById('venue-jump-shows');
const { venueId, venueSlug } = main.dataset;
const community = mountProfileCommunity(main, 'venue', venueId);
const dateFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'short', month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC'
});

function addVenuePhoto(venue) {
  const intro = profile.querySelector('.venue-intro');
  if (!intro || intro.querySelector('.venue-photo')) return;
  const source = venueSources.get(venueId);
  const candidates = [publicUrl(venue?.profile_image_url), source?.photo].filter(Boolean);
  const figure = document.createElement('figure');
  figure.className = 'venue-photo';
  const image = document.createElement('img');
  image.alt = profile.querySelector('h1').textContent;
  image.referrerPolicy = 'no-referrer';
  figure.append(image);

  function loadPhoto() {
    const url = candidates.shift();
    if (!url) return;
    image.onerror = loadPhoto;
    image.onload = () => {
      image.onerror = image.onload = null;
      if (url === source?.photo) {
        const caption = document.createElement('figcaption');
        const link = document.createElement('a');
        link.href = source.source;
        link.textContent = source.credit;
        caption.append('Photo via ', link);
        figure.append(caption);
      }
      intro.classList.add('venue-intro-with-image');
      intro.append(figure);
    };
    image.src = url;
  }

  loadPhoto();
}

function loadVenuePhotos(venue) {
  addVenuePhoto(venue);
  for (const image of profile.querySelectorAll('.venue-photo img')) {
    const removePhoto = () => {
      const intro = image.closest('.venue-intro');
      image.closest('.venue-photo').remove();
      if (intro) {
        intro.classList.remove('venue-intro-with-image');
        addVenuePhoto(venue);
      }
    };
    if (image.complete && !image.naturalWidth) removePhoto();
    else image.addEventListener('error', removePhoto, { once: true });
  }
}

async function upcomingAtVenue(confirmed) {
  let events;
  try {
    events = await readVenueShows(venueId);
  } catch (error) {
    if (confirmed.length) return confirmed.map(event => isTreefort(event) ? { ...event, artists: [] } : event);
    throw error;
  }
  const [{ extras }, artists] = await Promise.all([
    readShowExtras(events), events.some(isTreefort) ? readDirectory().catch(() => []) : []
  ]);
  const local = localArtistSet(artists);
  return events.map(event => {
    const { artists, artwork, source, attachment, ticket } = localFestivalDetails(event, extras.get(event.publication_id), local) ?? {};
    const registered = confirmed.find(show => show.event_date === event.event_date && show.name === event.event_name);
    return { ...event, name: event.event_name, info_url: source || registered?.info_url || attachment, ticket_url: ticket || registered?.ticket_url,
      artists, flyer_url: artwork?.find(image => image.type === 'flyer')?.url };
  });
}

function venueShowCard(event) {
  const date = new Date(event.event_date + 'T12:00:00Z');
  const { month, day, weekday, year } = Object.fromEntries(dateFormat.formatToParts(date).map(({ type, value }) => [type, value]));
  const lineup = event.artists?.join(' · ');
  const age = event.age_restriction?.replaceAll('_', ' ');
  const details = [
    !isTreefort(event) && event.doors_time && `Doors ${localTime(event.doors_time)}`,
    !isTreefort(event) && event.show_time && `Show ${localTime(event.show_time)}`,
    age && (/^all ages$/i.test(age) ? 'All ages' : age)
  ].filter(Boolean).join(' · ');
  const flyer = publicUrl(event.flyer_url);
  const { status, actions } = showTicketMarkup(event);
  return `<li class="show">
    <time class="venue-show-date" datetime="${escapeHtml(event.event_date)}">
      <span class="sr-only">${showDate(event)}</span>
      <span aria-hidden="true">${month}</span><strong aria-hidden="true">${day}</strong>
      <span aria-hidden="true">${weekday} · ${year}</span>
    </time>
    <div class="venue-show-copy">
      <h3>${escapeHtml(event.name)}</h3>
      ${endDate(event) !== event.event_date ? `<p aria-hidden="true">${showDate(event)}</p>` : ""}
      ${lineup ? `<p>${escapeHtml(lineup)}</p>` : ''}
      ${details ? `<p>${escapeHtml(details)}</p>` : ''}
      ${flyer ? `<a href="${escapeHtml(flyer)}">View flyer<span class="sr-only"> for ${escapeHtml(event.name)}</span></a>` : ''}
      ${status}
    </div>${actions}</li>`;
}

try {
  const [directory, registry] = await Promise.allSettled([readVenueDirectory(venueId), readPublishedVenues()]);
  const venue = directory.value;
  const publicVenue = registry.value?.find(record => record.venue_id === venueId);
  if ((venue && venue.slug !== venueSlug) || (!venue && registry.status === 'fulfilled' && !publicVenue)) {
    const heading = document.createElement('h1');
    heading.textContent = 'Venue page unavailable';
    community?.remove();
    profile.replaceChildren(heading);
    shows.remove();
  } else {
    loadVenuePhotos(publicVenue);
    const upcoming = await upcomingAtVenue(venue?.upcoming ?? []);
    if (upcoming.length) {
      list.innerHTML = `<ul class="shows venue-show-list">${upcoming.map(venueShowCard).join('')}</ul>`;
      status.remove();
      allShows.hidden = false;
      if (jumpToShows) jumpToShows.hidden = false;
    } else shows.remove();
  }
} catch {
  status.textContent = 'Live event listings are temporarily unavailable.';
}
