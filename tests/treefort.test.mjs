import test from 'node:test';
import assert from 'node:assert/strict';
import { isTreefort, treefortBadges, scheduleText } from '../assets/treefort.mjs';
import { showMarkup } from '../assets/show-list.mjs';
import { showCard } from '../assets/show-card.mjs';
import { readTreefortAppearances } from '../assets/home-data.mjs';

const festival = { event_name: 'Treefort Music Fest 2027', event_type: 'festival', event_date: '2027-03-31',
  publication_id: 'pub', event_id: 'fest', status: 'active', doors_time: '12:00', show_time: '13:00' };
const artist = { classification: 'local', next_show: { name: 'Another show' } };

test('only festival billing qualifies', () => {
  assert.ok(isTreefort(festival));
  assert.ok(isTreefort({ name: 'Treefort Music Festival' }));
  for (const name of ['Treefort Music Hall', 'Treefort Music Fest Afterparty', 'Treefort', 'An ordinary concert']) {
    assert.ok(!isTreefort({ name, venue_name: 'Treefort Music Hall', description: festival.event_name }));
  }
});

test('one badge per upcoming edition, local artists only', () => {
  const events = [festival, festival, { ...festival, event_date: '2028-03-24', event_name: 'Treefort Music Festival 2028' }];
  const markup = treefortBadges(artist, events);
  assert.equal(markup.match(/Playing at Treefort 2027/g).length, 1);
  assert.match(markup, /Playing at Treefort 2028/);
  assert.equal(treefortBadges({ classification: 'touring' }, events), '');
  assert.equal(treefortBadges(artist, [{ ...festival, status: 'cancelled' }]), '');
});

test('festival cards direct fans to the schedule and show only the local lineup', () => {
  const extras = new Map([['pub', { artists: ['Local', 'Touring'], artistIds: new Map([['Local', 'a'], ['Touring', 'b']]) }]]);
  const markup = showMarkup({ ...festival, description: 'Touring at 1 PM' }, extras, new Set(['a']));
  assert.match(markup, /<strong>Local<\/strong>/);
  assert.doesNotMatch(markup, /Touring/);
  for (const card of [markup, showCard({ ...festival, name: festival.event_name })]) {
    assert.ok(card.includes(scheduleText));
    assert.ok(card.includes('https://treefortmusicfest.com/schedule/'));
    assert.doesNotMatch(card, /Doors 12|Show 1/);
  }
  const concert = showCard({ name: 'Gig', venue_name: 'Treefort Music Hall', event_date: festival.event_date, show_time: '19:00' });
  assert.match(concert, /Show 7:00 PM/);
  assert.ok(!concert.includes(scheduleText));
});

test('directory finds festival artists even with another show first', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    const feed = new URL(url).pathname.split('/').pop();
    return Response.json({
      published_events: [{ ...festival, event_date: '2099-03-30' }],
      published_event_artists: [{ publication_id: 'pub', artist_id: 'local', artist_name: 'Local' }],
      published_event_genres: []
    }[feed]);
  });
  const appearances = await readTreefortAppearances();
  assert.match(treefortBadges(artist, appearances.get('local')), /Playing at Treefort 2099/);
});
