import { isTreefort } from './treefort.mjs';

export function searchKey(...fields) {
  return fields.flat().join(' ').normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function searchWords(query) {
  return searchKey(query).split(' ').filter(Boolean);
}

export function matchesSearch(key, words) {
  return words.every(word => key.includes(word));
}

export function nameSearchScore(name, words) {
  const key = searchKey(name);
  const query = words.join(' ');
  if (key === query) return words.length + 2;
  if (key.startsWith(query + ' ')) return words.length + 1;
  return words.filter(word => key.includes(word)).length;
}

export function artistSearchKey(artist, activity) {
  const next = artist.next_show;
  return searchKey(artist.name, artist.genres, artist.city, artist.region, artist.country,
    artist.artist_type, artist.classification, activity, artist.short_description, artist.biography,
    next?.name, next?.venue_name, next?.event_date, next?.admission_type, next?.ticket_status);
}

export function showSearchKey(event, details, date) {
  return searchKey(event.event_name, event.event_type, event.venue_name, event.venue_city,
    event.venue_region, event.event_date, date,
    ...(isTreefort(event) ? [] : [event.short_description, event.description]),
    details?.artists, details?.genres);
}

export function venueSearchKeys(venues, events, extras) {
  const showsByVenue = new Map();
  for (const event of events) {
    if (!showsByVenue.has(event.venue_id)) showsByVenue.set(event.venue_id, []);
    showsByVenue.get(event.venue_id).push(showSearchKey(event, isTreefort(event) ? null : extras.get(event.publication_id)));
  }
  return new Map(venues.map(venue => [venue.venue_id, searchKey(venue.name, venue.city, venue.region,
    venue.country, venue.address_line_1, venue.address_line_2, venue.postal_code, venue.short_description,
    showsByVenue.get(venue.venue_id))]));
}
