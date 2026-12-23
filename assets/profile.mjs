import { addShowRanges } from './home-data.mjs';
import { isTreefort, treefortBadges } from './treefort.mjs';
import { mountProfileCommunity } from './community-links.mjs';
import { readDirectory } from './api.mjs';
import { profileContent } from './profile-template.mjs';
import { usePhotoFallback } from './presentation.mjs';
import { showListings } from './show-card.mjs';

const main = document.querySelector('#main');
const profile = document.querySelector('#artist-profile');
const community = mountProfileCommunity(main, 'artist', main.dataset.artistId);
const shows = document.querySelector('#artist-shows') || document.createElement('section');
shows.id = 'artist-shows';
shows.classList.add('profile-section');
// Keep the live show container outside the subtree during profile refresh.
if (shows.parentElement !== main) main.append(shows);
const heading = '<h2>Shows</h2><p>Shows listed by Treasure Valley Tech Tavern.</p>';
const playerSection = ':is(.spotify-section, .youtube-section)';
if (!shows.firstElementChild) shows.innerHTML = heading + '<p role="status">Checking for upcoming shows…</p>';

function arrangeProfile() {
  // The generated profile template remains unchanged. Group its bio and the
  // separate show container only after the live profile has been refreshed.
  const bio = Array.from(profile.children).find(node =>
    node.matches(`.profile-section:not(${playerSection})`));
  const player = profile.querySelector(`:scope > ${playerSection}`);
  const column = document.createElement('div');
  column.className = 'profile-left';
  if (bio) {
    bio.before(column);
    column.append(bio);
  } else if (player) {
    player.before(column);
  } else {
    profile.append(column);
  }
  column.append(shows);
}

usePhotoFallback(profile);
try {
  const artist = await readDirectory(main.dataset.artistId);
  if (artist?.slug === main.dataset.artistSlug) {
    const updated = profileContent(artist);
    const template = document.createElement('template');
    template.innerHTML = updated;
    if (!Array.from(template.content.children).every((node, i) => node.isEqualNode(profile.children[i])) ||
        template.content.childElementCount !== profile.childElementCount) {
      const player = profile.lastElementChild;
      const refreshedPlayer = template.content.lastElementChild;
      if (player?.matches(playerSection) && player.isEqualNode(refreshedPlayer)) {
        // Leave the iframe in place when only the artist details have changed.
        refreshedPlayer.remove();
        while (profile.firstChild !== player) profile.firstChild.remove();
        profile.insertBefore(template.content, player);
      } else {
        profile.replaceChildren(template.content);
      }
    }
    const visible = event => artist.classification === 'local' || !isTreefort(event);
    profile.querySelector('.profile-heading h1')?.insertAdjacentHTML('afterend', treefortBadges(artist, artist.upcoming));
    await addShowRanges([...artist.upcoming, ...artist.past]).catch(() => {});
    const listings = showListings(artist.upcoming.filter(visible), artist.past.filter(visible));
    if (listings) shows.innerHTML = listings;
    else shows.remove();
  } else {
    community?.remove();
    profile.innerHTML = '<h1>Artist page unavailable</h1><p>Browse the Artist Directory to discover other artists.</p>';
    shows.remove();
  }
} catch {
  shows.innerHTML = heading + '<p role="status">Live show listings are temporarily unavailable.</p>';
}

// Also arrange the static fallback when the network request fails.
if (shows.isConnected) arrangeProfile();
