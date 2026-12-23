export function usePhotoFallback(container) {
  const hideFailedImage = img => { img.hidden = true; };
  container.addEventListener('error', event => {
    if (event.target.matches?.('.artist-image')) hideFailedImage(event.target);
  }, true);
  for (const img of container.querySelectorAll('.artist-image')) {
    if (img.complete && !img.naturalWidth) hideFailedImage(img);
  }
}

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

export function endDate({ event_date, end_date }) {
  return end_date > event_date && /^\d{4}-\d{2}-\d{2}$/.test(end_date) &&
    !Number.isNaN(Date.parse(end_date)) ? end_date : event_date;
}

export function occursOn(event, day) {
  return event.event_date <= day && day <= endDate(event);
}

export function showDate(event) {
  const start = new Date(event.event_date + 'T12:00:00Z');
  const end = endDate(event);
  return end === event.event_date ? dateFormat.format(start) :
    dateFormat.formatRange(start, new Date(end + 'T12:00:00Z'));
}
