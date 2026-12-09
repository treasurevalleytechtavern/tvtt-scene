import { escapeHtml, publicUrl } from './profile-template.mjs';
import { articleAudioUrl, articleHref, articleTeaser, articleTypes, readArticle, readArticleImage, readArticles, relationshipTypes, topicKey } from './zine-data.mjs?v=article-audio';
import { renderMarkdown } from './zine-markdown.mjs';

const get = id => document.getElementById(id);
const status = get('zine-status');
const filter = get('zine-filter');
const topic = get('zine-topic');
const params = new URLSearchParams(location.search);

function articleTags(tags) {
  if (!tags?.length) return '';
  return `<ul class="zine-topics" aria-label="Topics">${tags.map(tag => `<li><a href="/zine/?${new URLSearchParams({ topic: tag })}">${escapeHtml(tag)}</a></li>`).join('')}</ul>`;
}

function relatedRecords(records) {
  if (!records?.length) return '';
  return `<section class="zine-related" aria-labelledby="related-title">
    <h2 id="related-title">Related to this story</h2>
    <ul>${records.map(record => {
      const url = record.kind === 'genre' ? '/artists/?' + new URLSearchParams({ genre: record.label })
        : (/^\/(?:artists|venues)\/[a-z0-9-]+\/$/.test(record.href) ? record.href : publicUrl(record.href));
      const name = escapeHtml(record.label);
      return `<li><span class="zine-tag">${escapeHtml(relationshipTypes[record.kind])}</span>
        ${url ? `<a href="${escapeHtml(url)}">${name}</a>` : name}
        ${record.detail ? `<small>${escapeHtml(record.detail)}</small>` : ''}</li>`;
    }).join('')}</ul>
  </section>`;
}

function showArticle(article) {
  const detail = get('zine-article');
  const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'America/Boise' })
    .format(new Date(article.published_at));
  get('zine-index').hidden = true;
  detail.innerHTML = `<a class="home-text-link" href="/zine/">← The Zine</a>
    <header>
      <div class="zine-tag">${escapeHtml(articleTypes[article.kind])}</div>
      <h1>${escapeHtml(article.title)}</h1>
      <p class="zine-summary">${escapeHtml(article.summary)}</p>
      <p class="zine-byline">${article.byline ? escapeHtml(article.byline) + ' · ' : ''}
        <time datetime="${escapeHtml(article.published_at)}">${date}</time></p>
      ${articleTags(article.topic_tags)}
    </header>
    <div class="zine-copy">${renderMarkdown(article.body)}</div>
    ${relatedRecords(article.relationships)}`;
  detail.hidden = false;
  document.title = article.title + ' | Scene Treasure Valley';
  document.querySelector('link[rel="canonical"]').href = new URL(articleHref(article), document.querySelector('link[rel="canonical"]').href);

  if (article.images?.length) void renderArticleImages(detail, article.images);
  if (article.audio_path) void renderArticleAudio(detail, article.audio_path);
}

async function renderArticleAudio(detail, path) {
  const section = document.createElement('section');
  section.className = 'zine-audio';
  section.setAttribute('aria-labelledby', 'zine-listen-title');
  section.innerHTML = `<h2 id="zine-listen-title">Listen to this article</h2>
    <audio controls preload="none" aria-labelledby="zine-listen-title" hidden></audio>
    <p role="status">Loading audio…</p>`;
  detail.insertBefore(section, detail.querySelector('.zine-lead, .zine-copy'));
  const player = section.querySelector('audio');
  const message = section.querySelector('[role="status"]');
  function unavailable() {
    player.hidden = true;
    message.textContent = 'Audio is temporarily unavailable.';
    message.hidden = false;
  }
  player.addEventListener('error', unavailable);
  try {
    player.src = await articleAudioUrl(path);
    player.hidden = false;
    message.hidden = true;
  } catch {
    unavailable();
  }
}

async function articleFigure(item) {
  const url = URL.createObjectURL(await readArticleImage(item.path));
  const img = new Image();
  img.alt = item.alt;
  img.decoding = 'async';
  img.src = url;
  try {
    await img.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  const figure = document.createElement('figure');
  figure.append(img);
  if (item.credit) {
    const caption = document.createElement('figcaption');
    caption.textContent = item.credit;
    figure.append(caption);
  }
  return figure;
}

async function renderArticleImages(detail, images) {
  const figures = images.map(item => articleFigure(item).catch(() => null));
  let lead;
  let gallery;
  for (const pending of figures) {
    const figure = await pending;
    if (!figure) continue;
    if (!lead) {
      lead = document.createElement('div');
      lead.className = 'zine-gallery zine-lead';
      lead.append(figure);
      detail.insertBefore(lead, detail.querySelector('.zine-copy'));
    } else {
      if (!gallery) {
        gallery = document.createElement('div');
        gallery.className = 'zine-gallery';
        detail.insertBefore(gallery, detail.querySelector('.zine-related'));
      }
      gallery.append(figure);
    }
  }
}

async function load() {
  try {
    const slug = params.get('article');
    if (slug !== null) {
      const article = await readArticle(slug);
      if (article) showArticle(article);
      else status.textContent = 'This story is unavailable. Browse the published stories in The Zine.';
      if (!article) {
        const back = document.createElement('a');
        back.href = '/zine/';
        back.textContent = 'Browse all stories';
        status.after(back);
      }
      return;
    }
    const articles = await readArticles();
    const types = new Set(articles.map(article => article.kind));
    filter.append(...Object.entries(articleTypes).filter(([kind]) => types.has(kind))
      .map(([kind, label]) => new Option(label, kind)));
    get('zine-filter-label').hidden = filter.options.length < 2;
    const topics = new Map();
    for (const article of articles) {
      for (const tag of article.topic_tags ?? []) {
        if (!topics.has(topicKey(tag))) topics.set(topicKey(tag), tag);
      }
    }
    topic.append(...[...topics].sort((a, b) => a[1].localeCompare(b[1])).map(([key, label]) => new Option(label, key)));
    get('zine-topic-label').hidden = !topics.size;
    const selectedTopic = topicKey(params.get('topic') ?? '');
    if (topics.has(selectedTopic)) topic.value = selectedTopic;
    const render = () => {
      const matches = articles.filter(article => (!filter.value || filter.value === article.kind)
        && (!topic.value || article.topic_tags?.some(tag => topicKey(tag) === topic.value)));
      get('zine-list').innerHTML = matches.map(article => articleTeaser(article, 'h2')).join('');
      status.hidden = Boolean(matches.length);
      status.textContent = articles.length ? 'No stories match these filters.' : 'No stories have been published yet.';
    };
    filter.addEventListener('change', render);
    topic.addEventListener('change', render);
    render();
  } catch {
    status.textContent = 'The Zine is temporarily unavailable.';
  }
}

void load();
