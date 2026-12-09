import { escapeHtml, publicUrl } from './profile-template.mjs';
import { articleHref, articleTeaser, articleTypes, readArticle, readArticleImage, readArticles, relationshipTypes, topicKey } from './zine-data.mjs';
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
      <p>${article.byline ? escapeHtml(article.byline) + ' · ' : ''}
        <time datetime="${escapeHtml(article.published_at)}">${date}</time></p>
      ${articleTags(article.topic_tags)}
    </header>
    <div class="zine-copy">${renderMarkdown(article.body)}</div>
    ${relatedRecords(article.relationships)}`;
  detail.hidden = false;
  document.title = article.title + ' | Scene Treasure Valley';
  document.querySelector('link[rel="canonical"]').href = new URL(articleHref(article), document.querySelector('link[rel="canonical"]').href);

  if (!article.images?.length) return;
  const gallery = document.createElement('div');
  gallery.className = 'zine-gallery';
  gallery.hidden = true;
  detail.insertBefore(gallery, detail.querySelector('.zine-related'));

  for (const item of article.images) {
    const figure = document.createElement('figure');
    figure.hidden = true;
    gallery.append(figure);
    void readArticleImage(item.path).then(blob => {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      img.alt = item.alt;
      img.decoding = 'async';
      img.addEventListener('load', () => {
        URL.revokeObjectURL(url);
        figure.hidden = false;
        gallery.hidden = false;
      }, { once: true });
      img.addEventListener('error', () => {
        URL.revokeObjectURL(url);
        figure.remove();
      }, { once: true });
      img.src = url;
      figure.append(img);
      if (item.credit) {
        const caption = document.createElement('figcaption');
        caption.textContent = item.credit;
        figure.append(caption);
      }
    }).catch(() => figure.remove());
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
