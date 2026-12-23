const schedule = 'https://treefortmusicfest.com/schedule/';
export const scheduleText = "Check Treefort’s website for each artist’s performance day and time.";
export const scheduleLink = `<a class="treefort-schedule" href="${schedule}">${scheduleText}</a>`;

// Use the billing only. Artist feeds omit event_type, and the Hall hosts unrelated concerts.
export function isTreefort(event) {
  const title = (event?.event_name || event?.name || '').trim()
    .replace(/\s*[-–—:|]\s*(?:local (?:artists|lineup|acts)|day \d+|20\d\d)$/i, '');
  return /^(?:20\d\d\s+)?treefort\s+(?:music\s+)?fest(?:ival)?(?:\s+20\d\d)?$/i.test(title)
    || (event?.event_type === 'festival' && /^treefort(?:\s+20\d\d)?$/i.test(title));
}

export function treefortYears(artist, events = []) {
  if (artist.classification !== 'local') return [];
  const years = new Set([...events, artist.next_show].filter(event => isTreefort(event)
    && (!event.status || event.status === 'active')).map(event => event.event_date?.slice(0, 4)));
  return [...years].filter(year => /^20\d\d$/.test(year)).sort();
}

export function treefortBadges(artist, events) {
  return treefortYears(artist, events).map(year =>
    `<a class="treefort-badge" href="${schedule}" title="${scheduleText}">Playing at Treefort ${year}</a>`).join('');
}

export function localFestivalDetails(event, details, localIds) {
  if (!isTreefort(event) || !details) return details;
  const artistIds = new Map([...details.artistIds].filter(([, id]) => localIds.has(id)));
  return { ...details, artistIds, artists: details.artists.filter(name => artistIds.has(name)) };
}
