import { projectUrl, publishableKey } from './config.mjs';

const guidance = {
  artist: 'Include where the artist or band is based, links to music or a profile, and their connection to the Treasure Valley.',
  venue: 'Include the venue’s location, website or calendar, and the kinds of live music it hosts.',
  update: 'Tell us what should change and include the existing profile link if you have it.',
  show: 'Include the show date, venue, lineup, and a public event or ticket link if available.',
  correction: 'Include the listing and what changed. A link to the artist, venue, or promoter’s announcement helps.',
  removal: 'Include the listing link and explain your connection to the listing.',
  contribute: 'Share your idea or a link to the work. For photography, include the photographer’s credit and confirm you have permission to share it for publication.'
};

const form = document.getElementById('community-form');
const fields = form.elements;
const status = document.getElementById('community-status');
const contact = document.getElementById('community-contact');
const context = document.getElementById('submission-record');
const params = new URLSearchParams(location.search);
const requested = params.get('request');
const relatedKind = params.get('record');
const relatedId = params.get('id');
const relatedName = params.get('name')?.trim().slice(0, 160);
const associated = ['artist', 'venue', 'event'].includes(relatedKind) &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(relatedId ?? '');
let submissionId;
let previousPayload;

function describe() {
  document.getElementById('submission-guidance').textContent = guidance[fields.kind.value];
}

if (Object.hasOwn(guidance, requested)) fields.kind.value = requested;
if (associated && relatedName) {
  if (requested !== 'show') fields.subject.value = relatedName;
  context.textContent = 'Related ' + relatedKind + ': ' + relatedName;
  context.hidden = false;
}
describe();
form.hidden = false;
fields.kind.addEventListener('change', describe);

form.addEventListener('submit', async event => {
  event.preventDefault();
  const group = document.getElementById('community-fields');
  if (group.disabled) return;
  const payload = Object.fromEntries(new FormData(form));
  for (const name of ['subject', 'email', 'details', 'source']) payload[name] = payload[name].trim();
  if (!payload.subject || !payload.details) {
    status.textContent = 'Add a name or title and a few details.';
    return;
  }
  if (payload.source && !/^https?:\/\//i.test(payload.source)) {
    status.textContent = 'Use a reference link that starts with https:// or http://.';
    fields.source.focus();
    return;
  }
  group.disabled = true;
  status.textContent = 'Sending your submission…';
  contact.hidden = true;
  try {
    const submitted = JSON.stringify(payload);
    if (submitted !== previousPayload) {
      submissionId = crypto.randomUUID();
      previousPayload = submitted;
    }
    const response = await fetch(projectUrl + '/rest/v1/rpc/submit_scene_community_request', {
      method: 'POST',
      headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        request_id: submissionId, submission: payload,
        related_kind: associated ? relatedKind : null, related_id: associated ? relatedId : null
      }),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.code === 'PT429' ? 'You’ve sent several requests recently. Please try again in an hour.' :
        'The form couldn’t send your submission. Your details are still here. Please try again.');
    }
    form.hidden = true;
    status.textContent = 'Thanks for sending that in. We’ll take a look and email you if we need more info.';
    status.tabIndex = -1;
    status.focus();
  } catch (error) {
    status.textContent = error.name === 'TypeError' || error.name === 'TimeoutError'
      ? 'Couldn’t reach the submission form. Your details are still here. Please try again.' : error.message;
    contact.hidden = false;
  } finally {
    group.disabled = false;
  }
});
