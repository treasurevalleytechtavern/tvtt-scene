import { projectUrl, publishableKey } from './config.mjs';
import { escapeHtml, validSlug } from './profile-template.mjs';

export const articleTypes = Object.freeze({
  'field-guide': 'Field Guide',
  'artist-spotlight': 'Artist Spotlight',
  'interview': 'Interview',
  'release-note': 'Release Note',
  'show-recap': 'Show Recap',
  'scene-culture': 'Scene Culture',
  'music-discovery': 'Music Discovery',
  'artist-resources': 'Artist Resources'
});

export const relationshipTypes = Object.freeze({ artist: 'Artist', venue: 'Venue', event: 'Event', genre: 'Genre' });
export const topicKey = tag => tag.toLowerCase();
export const articleAudioBucket = 'scene-zine-audio';

const feedFields = 'slug,kind,title,summary,byline,published_at';
const articleMetadata = ',topic_tags,relationships';
export const articleHref = article => '/zine/?' + new URLSearchParams({ article: article.slug });

async function feed(query) {
  const response = await fetch(`${projectUrl}/rest/v1/published_scene_articles?${new URLSearchParams(query)}`, {
    cache: query.slug ? 'no-store' : 'default',
    headers: { apikey: publishableKey, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    if (error?.code === '42703' && query.select.endsWith(',audio_path')) {
      return feed({ ...query, select: query.select.slice(0, -',audio_path'.length) });
    }
    if (error?.code === '42501' && query.select.endsWith(',relationships') &&
        error.message?.includes('permission denied for function')) {
      return feed({ ...query, select: query.select.slice(0, -',relationships'.length) });
    }
    const legacyFields = query.select.replace(/,topic_tags(?:,relationships)?$/, '');
    if (error?.code === '42703' && legacyFields !== query.select) {
      return feed({ ...query, select: legacyFields });
    }
    throw new Error('The Zine feed is unavailable.');
  }
  return response.json();
}

export async function readArticles() {
  const articles = [];
  const limit = 100;
  for (let offset = 0; ; offset += limit) {
    const page = await feed({ select: feedFields + ',topic_tags', order: 'published_at.desc,slug.asc', limit, offset });
    articles.push(...page);
    if (page.length < limit) return articles;
  }
}

export async function readArticle(slug) {
  if (!validSlug(slug)) return null;
  const [article] = await feed({ select: feedFields + ',body,images' + articleMetadata + ',audio_path', slug: 'eq.' + slug, limit: 1 });
  return article ?? null;
}

export async function readArticleImage(path, accessToken = publishableKey) {
  const object = path.split('/').map(encodeURIComponent).join('/');
  const response = await fetch(`${projectUrl}/storage/v1/object/authenticated/scene-zine/${object}`, {
    cache: 'no-store',
    headers: { apikey: publishableKey, Authorization: 'Bearer ' + accessToken },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Image unavailable.');
  return response.blob();
}

export async function articleAudioUrl(path, accessToken = publishableKey) {
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(mp3|m4a)$/.test(path)) throw new Error('Invalid audio file.');
  const object = articleAudioBucket + '/' + path;
  const response = await fetch(`${projectUrl}/storage/v1/object/sign/${object}`, {
    method: 'POST',
    cache: 'no-store',
    headers: { apikey: publishableKey, Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 3600 }),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('Audio is unavailable.');
  const { signedURL } = await response.json();
  const url = new URL(signedURL?.startsWith('/object/') ? '/storage/v1' + signedURL : signedURL, projectUrl);
  if (url.origin !== projectUrl || url.pathname !== '/storage/v1/object/sign/' + object || !url.searchParams.get('token')) {
    throw new Error('Audio is unavailable.');
  }
  return url.href;
}

export function articleTeaser(article, heading = 'h3') {
  const href = escapeHtml(articleHref(article));
  return `<article class="zine-teaser">
    <div class="zine-tag">${escapeHtml(articleTypes[article.kind])}</div>
    <${heading}><a href="${href}">${escapeHtml(article.title)}</a></${heading}>
    <p>${escapeHtml(article.summary)}</p>
  </article>`;
}
