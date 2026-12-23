import { isTreefort, scheduleLink } from './treefort.mjs';
import { escapeHtml, publicUrl } from './profile-template.mjs';
import { showDate } from './presentation.mjs';

const ticketLabels = {
  sold_out: 'Sold out',
  door_only: 'Tickets at the door',
  not_required: 'No ticket required',
  coming_soon: 'Tickets coming soon',
  sales_ended: 'Ticket sales ended',
};

const showAttribution = '<p>Shows listed by Treasure Valley Tech Tavern.</p>';

export function showListings(upcoming, past) {
  if (!upcoming.length && !past.length) return '';

  const upcomingMarkup = upcoming.length
    ? `<ul class="shows">${upcoming.map(event => showCard(event)).join('')}</ul>` : '';
  const pastMarkup = past.length
    ? `<details class="past-shows"><summary>Past shows (${past.length})</summary>
        <ul class="shows">${past.map(event => showCard(event, { past: true })).join('')}</ul></details>` : '';

  return `<h2>${upcoming.length ? 'Upcoming shows' : 'Show history'}</h2>${showAttribution}${upcomingMarkup}${pastMarkup}`;
}

export function showTicketDetails(event, { past = false } = {}) {
  if (past || (event.status && event.status !== 'active')) return { url: '', labels: [] };

  const status = event.ticket_status;
  // Public feeds can already authorize a presale while general sales are forthcoming.
  const url = ['sold_out', 'sales_ended', 'door_only', 'not_required'].includes(status)
    ? '' : publicUrl(event.ticket_url);
  const labels = [];
  if (event.admission_type === 'free') labels.push('Free admission');
  if (!url && Object.hasOwn(ticketLabels, status) && !(status === 'not_required' && event.admission_type === 'free')) {
    labels.push(ticketLabels[status]);
  }
  return { url, labels };
}

export function showTicketMarkup(event, { past = false, includeInfo = true } = {}) {
  const { url: tickets, labels } = showTicketDetails(event, { past });
  const ticketUrl = publicUrl(event.ticket_url);
  const info = includeInfo ? [event.info_url, event.show_url].map(publicUrl).find(url => url && url !== ticketUrl) : '';
  return {
    status: (isTreefort(event) ? scheduleLink : "") + (labels.length ? `<ul class="show-ticket-status">${labels.map(label => `<li>${label}</li>`).join('')}</ul>` : ''),
    actions: info || tickets ? `<div class="show-links">
      ${tickets ? `<a class="show-tickets" href="${escapeHtml(tickets)}" target="_blank" rel="noopener noreferrer">Get Tickets<span class="sr-only"> for ${escapeHtml(event.name)} (opens in a new tab)</span></a>` : ''}
      ${info ? `<a href="${escapeHtml(info)}">View Show<span class="sr-only">: ${escapeHtml(event.name)}</span></a>` : ''}</div>` : '',
  };
}

export function localTime(time) {
  if (!time) return '';
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

export function showCard(event, options) {
  const venue = [event.venue_name, [event.venue_city, event.venue_region].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  const times = [event.doors_time && `Doors ${localTime(event.doors_time)}`,
    event.show_time && `Show ${localTime(event.show_time)}`].filter(Boolean).join(' · ');
  const { status, actions } = showTicketMarkup(event, options);
  const timezone = event.timezone ? ` <span class="show-tz">(${escapeHtml(event.timezone)})</span>` : '';
  return `<li class="show"><time datetime="${escapeHtml(event.event_date)}">${showDate(event)}</time>
    <div><h3>${escapeHtml(event.name)}</h3>
    ${venue ? `<p>${escapeHtml(venue)}</p>` : ''}
    ${times && !isTreefort(event) ? `<p>${times}${timezone}</p>` : ''}
    ${status}</div>${actions}</li>`;
}
