import { projectUrl, publishableKey } from './config.mjs';
import { escapeHtml, validSlug } from './profile-template.mjs';
import { articleAudioBucket, articleAudioUrl, articleHref, articleTypes, readArticleImage } from './zine-data.mjs?v=article-audio';
import { renderMarkdown } from './zine-markdown.mjs';
import { relationshipEditor } from './zine-relationships.mjs';

const get = id => document.getElementById(id);
const signIn = get('editor-signin');
const status = get('editor-status');
const saveStatus = get('editor-save-status');
const form = get('editor-form');
const fields = form.elements;
const workspace = get('editor-workspace');
const articles = get('editor-articles');
const images = get('editor-images');
const preview = get('editor-preview');
const previewToggle = get('editor-preview-toggle');
const unpublish = get('editor-unpublish');
const imageTypes = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };
const client = window.supabase.createClient(projectUrl, publishableKey, {
  auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: true },
  global: { fetch: (url, init = {}) => fetch(url, {
    ...init,
    signal: init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(45000)]) : AbortSignal.timeout(45000)
  }) }
});

let current;
let media = [];
let narration;
let dirty = false;
let fixedSlug = false;
const relationships = relationshipEditor(params => rpc('find_scene_zine_relationships', params), () => { dirty = true; });

const typeDescriptions = {
  'music-discovery': 'Genre guides, local listening recommendations, curated playlists, and introductions to the Treasure Valley music scene.',
  'artist-resources': 'Practical guidance for independent musicians on promotion, discoverability, digital tools, and connecting with audiences.'
};

async function rpc(name, params = {}) {
  const { data, error } = await client.rpc(name, params);
  if (error) throw error;
  return data;
}

function slugFrom(title) {
  return title.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').slice(0, 100).replace(/^-|-$/g, '');
}

function allowLeave() {
  return !dirty || window.confirm('Discard unsaved article changes?');
}

function setBusy(busy) {
  get('article-fields').disabled = articles.disabled = get('editor-signout').disabled = busy;
}

async function refreshList() {
  const next = [new Option('New article', '')];
  const limit = 100;
  for (let page_offset = 0; ; page_offset += limit) {
    const rows = await rpc('read_scene_zine_editor', { page_offset });
    next.push(...rows.map(row => new Option(row.title + (row.published_at ? ' (published)' : ' (draft)'), row.id)));
    if (rows.length < limit) break;
  }
  articles.replaceChildren(...next);
  articles.value = current?.version ? current.id : '';
}

function renderPublication() {
  const publication = get('publication-status');
  unpublish.hidden = !current.published_at;
  publication.textContent = current.published_at
    ? (current.pending_changes ? 'Published with unpublished draft changes. ' : 'Published. ')
    : (current.version ? 'Draft. ' : 'New article. ');
  if (current.published_at) {
    const link = document.createElement('a');
    link.href = articleHref(current);
    link.textContent = 'View published article';
    publication.append(link);
  }
}

function renderPreview() {
  preview.innerHTML = renderMarkdown(fields.body.value) || '<p>Article formatting will appear here.</p>';
}

function describeType() {
  const help = get('article-type-help');
  help.textContent = typeDescriptions[fields.kind.value] ?? '';
  help.hidden = !help.textContent;
}

function releasePreview(item) {
  if (item.url) URL.revokeObjectURL(item.url);
}

function showNarration(item) {
  if (narration?.url) URL.revokeObjectURL(narration.url);
  narration = item;
  const panel = get('editor-audio-panel');
  const player = get('editor-audio-preview');
  const name = get('editor-audio-name');
  player.pause();
  player.removeAttribute('src');
  player.load();
  player.hidden = true;
  panel.hidden = !item;
  if (!item) return;
  name.textContent = item.file?.name ?? 'Audio attached';
  if (item.url) {
    player.src = item.url;
    player.hidden = false;
    return;
  }
  void client.auth.getSession().then(async ({ data: { session } }) => {
    if (!session || narration !== item) return;
    const url = await articleAudioUrl(item.path, session.access_token);
    if (narration !== item) return;
    player.src = url;
    player.hidden = false;
  }).catch(() => {
    if (narration === item) name.textContent = 'Audio attached. Preview is unavailable.';
  });
}

async function renderImages() {
  images.innerHTML = media.map((item, index) => `<li>
    <strong>Image ${index + 1}</strong>
    <img data-preview="${index}" alt="" hidden>
    <label>Alt text <input name="alt" required maxlength="350" value="${escapeHtml(item.alt)}"></label>
    <label>Photo credit <input name="credit" maxlength="160" value="${escapeHtml(item.credit)}"></label>
    <button type="button" data-remove="${index}">Remove image <span class="sr-only">${index + 1}</span></button>
  </li>`).join('');
  if (!media.length) return;
  const rows = [...images.querySelectorAll('[data-preview]')];
  const { data: { session } } = await client.auth.getSession();
  for (const img of rows) {
    if (!img.isConnected) continue;
    const item = media[Number(img.dataset.preview)];
    if (item.url) {
      img.src = item.url;
      img.hidden = false;
      continue;
    }
    if (!item.path || !session) continue;
    void readArticleImage(item.path, session.access_token).then(blob => {
      if (!img.isConnected) return;
      item.url = URL.createObjectURL(blob);
      img.src = item.url;
      img.hidden = false;
    }).catch(() => {});
  }
}

function loadEditor(record) {
  for (const item of media) releasePreview(item);
  form.reset();
  current = record ?? { id: crypto.randomUUID(), slug: '', version: 0 };
  const draft = current.draft ?? {};
  const editable = ['title', 'kind', 'summary', 'byline', 'body'];
  for (const name of editable) fields[name].value = draft[name] ?? (name === 'kind' ? 'field-guide' : '');
  fields.slug.value = current.slug;
  fields.slug.readOnly = Boolean(current.version);
  fields.topic_tags.value = (draft.topic_tags ?? []).join(', ');
  fixedSlug = Boolean(current.version);
  media = (draft.images ?? []).map(item => ({ ...item }));
  showNarration(draft.audio_path ? { path: draft.audio_path } : null);
  preview.hidden = true;
  previewToggle.setAttribute('aria-expanded', 'false');
  dirty = false;
  articles.value = current.version ? current.id : '';
  renderPublication();
  renderPreview();
  describeType();
  void relationships.load(draft.relationships ?? []);
  void renderImages();
}

fields.kind.append(...Object.entries(articleTypes).map(([value, label]) => new Option(label, value)));
fields.kind.addEventListener('change', describeType);

signIn.addEventListener('submit', async event => {
  event.preventDefault();
  const signinFields = get('signin-fields');
  signinFields.disabled = true;
  status.textContent = 'Signing in…';
  try {
    const { error } = await client.auth.signInWithPassword({
      email: signIn.elements.email.value.trim(), password: signIn.elements.password.value
    });
    if (error) throw error;
    await refreshList();
    loadEditor();
    signIn.hidden = true;
    workspace.hidden = false;
    status.textContent = '';
    articles.focus();
  } catch (error) {
    status.textContent = error.code === '42501' ? error.message
      : error.code === 'invalid_credentials' ? 'Check your TVTT Core email and password.'
      : 'The editor could not sign in or load articles. Check your connection and the TVTT Core setup.';
    await client.auth.signOut({ scope: 'local' }).catch(() => {});
  } finally {
    signIn.elements.password.value = '';
    signinFields.disabled = false;
  }
});

articles.addEventListener('change', async () => {
  const id = articles.value;
  if (!allowLeave()) {
    articles.value = current.version ? current.id : '';
    return;
  }
  setBusy(true);
  status.textContent = 'Opening article…';
  try {
    const record = id ? await rpc('read_scene_zine_editor', { target: id }) : null;
    if (id && !record) throw new Error('This article is unavailable.');
    loadEditor(record);
    saveStatus.textContent = '';
    status.textContent = '';
  } catch {
    status.textContent = 'The article could not be opened.';
    articles.value = current.version ? current.id : '';
  } finally {
    setBusy(false);
  }
});

get('editor-signout').addEventListener('click', async () => {
  if (!allowLeave()) return;
  setBusy(true);
  try {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    loadEditor();
    articles.replaceChildren(new Option('New article', ''));
    workspace.hidden = true;
    signIn.hidden = false;
    signIn.elements.email.focus();
    status.textContent = 'Signed out.';
  } catch {
    status.textContent = 'Sign-out could not be completed. Try again.';
  } finally {
    setBusy(false);
  }
});

form.addEventListener('input', event => {
  const input = event.target;
  if (input === get('editor-upload') || input === get('editor-audio-upload') || input.closest('#editor-relationships')) return;
  dirty = true;
  if (input === fields.slug) fixedSlug = Boolean(input.value);
  if (input === fields.title && !fixedSlug) fields.slug.value = slugFrom(input.value);
  if (input === fields.body && !preview.hidden) renderPreview();
  const imageRow = input.closest('#editor-images li');
  if (imageRow) media[[...images.children].indexOf(imageRow)][input.name] = input.value;
});

get('editor-upload').addEventListener('change', event => {
  const input = event.target;
  const files = Array.from(input.files);
  input.value = '';
  if (!files.length) return;
  if (media.length + files.length > 8 || files.some(file => !Object.hasOwn(imageTypes, file.type) || file.size > 10485760 || !file.size)) {
    saveStatus.textContent = 'Choose supported images up to 10 MB each, with a maximum of eight per article.';
    return;
  }
  media.push(...files.map(file => ({
    file, url: URL.createObjectURL(file), alt: '', credit: '',
    path: `${current.id}/${crypto.randomUUID()}.${imageTypes[file.type]}`
  })));
  dirty = true;
  saveStatus.textContent = 'Add alt text for each new image, then save the article.';
  void renderImages();
});

images.addEventListener('click', event => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  const [item] = media.splice(Number(button.dataset.remove), 1);
  releasePreview(item);
  dirty = true;
  void renderImages();
  get('editor-upload').focus();
});

get('editor-audio-upload').addEventListener('change', event => {
  const input = event.target;
  const [file] = input.files;
  input.value = '';
  if (!file) return;
  const extension = file.name.match(/\.(mp3|m4a)$/i)?.[1].toLowerCase();
  const acceptedTypes = extension === 'mp3' ? ['audio/mpeg', 'audio/mp3'] : ['audio/mp4', 'audio/x-m4a', 'audio/m4a'];
  if (!extension || !file.size || file.size > 52428800 || (file.type && !acceptedTypes.includes(file.type))) {
    saveStatus.textContent = 'Choose an MP3 or M4A file up to 50 MB.';
    return;
  }
  showNarration({
    file, url: URL.createObjectURL(file), contentType: acceptedTypes[0],
    path: `${current.id}/${crypto.randomUUID()}.${extension}`
  });
  dirty = true;
  saveStatus.textContent = 'Save the article to upload this recording.';
});

get('editor-audio-remove').addEventListener('click', () => {
  showNarration(null);
  dirty = true;
  get('editor-audio-upload').focus();
});

previewToggle.addEventListener('click', () => {
  preview.hidden = !preview.hidden;
  previewToggle.setAttribute('aria-expanded', String(!preview.hidden));
  if (!preview.hidden) renderPreview();
});

async function save(operation) {
  const isUnpublishing = operation === 'unpublish';
  const slug = fields.slug.value.trim();
  const draft = Object.fromEntries(['kind', 'title', 'summary', 'byline', 'body'].map(name => [name, fields[name].value.trim()]));
  draft.topic_tags = fields.topic_tags.value.split(',').map(tag => tag.trim()).filter(Boolean);
  draft.relationships = relationships.values();
  draft.audio_path = narration?.path ?? null;
  if (!isUnpublishing && (!validSlug(slug) || !draft.title)) {
    saveStatus.textContent = 'Enter a title and a valid URL slug.';
    return;
  }
  if (operation === 'publish' && (!draft.summary || !draft.body)) {
    saveStatus.textContent = 'Add a summary and article text before publishing.';
    fields[draft.summary ? 'body' : 'summary'].focus();
    return;
  }
  setBusy(true);
  saveStatus.textContent = isUnpublishing ? 'Unpublishing…' : 'Saving article…';
  try {
    if (!isUnpublishing) {
      for (const item of media) {
        if (!item.file) continue;
        const { error } = await client.storage.from('scene-zine').upload(item.path, item.file, { cacheControl: '0' });
        if (error) {
          // A request may have reached Storage before the connection failed.
          const { data: { session } } = await client.auth.getSession();
          await readArticleImage(item.path, session?.access_token).catch(() => { throw error; });
        }
        item.file = null;
      }
      if (narration?.file) {
        const { error } = await client.storage.from(articleAudioBucket)
          .upload(narration.path, narration.file, { cacheControl: '0', contentType: narration.contentType });
        if (error) {
          const { data: { session } } = await client.auth.getSession();
          await articleAudioUrl(narration.path, session?.access_token).catch(() => { throw error; });
        }
        narration.file = null;
      }
    }
    const record = await rpc('save_scene_zine_article', {
      target: current.id, article_slug: slug, expected_version: current.version, operation,
      fields: { ...draft, images: media.map(({ path, alt, credit }) => ({ path, alt: alt.trim(), credit: credit.trim() })) }
    });
    current = record;
    fixedSlug = fields.slug.readOnly = true;
    if (!isUnpublishing) {
      fields.topic_tags.value = (record.draft.topic_tags ?? draft.topic_tags).join(', ');
      dirty = false;
    }
    renderPublication();
    saveStatus.textContent = { draft: 'Draft saved.', publish: 'Article published.', unpublish: 'Article unpublished. Its saved draft is still available.' }[operation];
    try {
      await refreshList();
    } catch {
      status.textContent = 'The article list could not be refreshed.';
    }
  } catch (error) {
    saveStatus.textContent = error.message || 'The article could not be saved.';
  } finally {
    setBusy(false);
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  void save(event.submitter?.value || 'draft');
});
unpublish.addEventListener('click', () => {
  if (window.confirm('Remove the published article from The Zine?')) void save('unpublish');
});
window.addEventListener('beforeunload', event => {
  if (!dirty) return;
  event.preventDefault();
  event.returnValue = '';
});

signIn.hidden = false;
status.textContent = '';
