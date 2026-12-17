import { projectUrl, publishableKey } from './config.mjs';
import { publishedArtistImage } from './artist-images.mjs';

export function publicMediaUrl(storagePath) {
  const path = storagePath?.split('/');
  if (!path?.every(part => part && part !== '..' && part !== '.')) return '';
  return projectUrl + '/storage/v1/object/public/public-media/' + path.map(encodeURIComponent).join('/');
}

function resolveProfileImage(artist) {
  const url = publicMediaUrl(artist?.profile_image_path);
  return url ? { ...artist, profile_image_url: url } : publishedArtistImage(artist);
}

export async function readDirectory(targetArtist = null) {
  const options = {
    headers: { apikey: publishableKey, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  };
  const params = targetArtist ? '?' + new URLSearchParams({ target_artist: targetArtist }) : '';
  const response = await fetch(projectUrl + '/rest/v1/rpc/read_tvtt_artist_directory' + params, options);
  if (!response.ok) throw new Error('Directory request failed');
  const data = await response.json();
  return targetArtist ? resolveProfileImage(data) : data.map(resolveProfileImage);
}
