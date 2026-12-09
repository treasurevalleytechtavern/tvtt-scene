import { escapeHtml } from './profile-template.mjs';
import { relationshipTypes } from './zine-data.mjs';

const key = record => record.kind + ':' + record.id;

export function relationshipEditor(find, onChange) {
  const get = id => document.getElementById(id);
  const type = get('relationship-type');
  const query = get('relationship-query');
  const results = get('relationship-results');
  const selected = get('relationship-selected');
  const status = get('relationship-status');
  let references = [];
  let matches = [];
  let searchVersion = 0;
  let articleVersion = 0;
  const known = new Map();

  type.append(...Object.entries(relationshipTypes).map(([value, label]) => new Option(label, value)));

  function row(record, action, index) {
    const entry = known.get(key(record));
    const kind = relationshipTypes[record.kind];
    const label = entry?.label ?? 'Unavailable ' + kind.toLowerCase();
    const disabled = action === 'Add' && references.some(ref => key(ref) === key(record));
    return `<li><span>${escapeHtml(label)} <small>${kind}${entry?.detail ? ' · ' + escapeHtml(entry.detail) : ''}</small></span>
      <button type="button" data-record="${index}"${disabled ? ' disabled' : ''}>
        ${disabled ? 'Added' : action}<span class="sr-only"> ${escapeHtml(label)}</span>
      </button></li>`;
  }

  function render() {
    selected.innerHTML = references.map((ref, index) => row(ref, 'Remove', index)).join('');
    results.innerHTML = matches.map((ref, index) => row(ref, 'Add', index)).join('');
  }

  function clearSearch() {
    searchVersion++;
    matches = [];
    results.replaceChildren();
    status.textContent = '';
  }

  async function search() {
    const version = ++searchVersion;
    status.textContent = 'Finding records…';
    matches = [];
    results.replaceChildren();
    try {
      const rows = await find({ target_kind: type.value, search_text: query.value.trim() });
      if (searchVersion !== version) return;
      for (const row of rows) known.set(key(row), row);
      matches = rows;
      status.textContent = rows.length ? '' : 'No matching records.';
      render();
    } catch {
      if (searchVersion === version) status.textContent = 'Could not search related records. Try again.';
    }
  }

  get('relationship-search').addEventListener('click', search);
  type.addEventListener('change', clearSearch);
  query.addEventListener('input', clearSearch);
  query.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    void search();
  });

  results.addEventListener('click', event => {
    const button = event.target.closest('button[data-record]');
    if (!button) return;
    const { kind, id, label } = matches[Number(button.dataset.record)];
    references.push({ kind, id });
    status.textContent = label + ' added.';
    onChange();
    render();
    (results.querySelector('button:not(:disabled)') ?? query).focus();
  });

  selected.addEventListener('click', event => {
    const button = event.target.closest('button[data-record]');
    if (!button) return;
    const [ref] = references.splice(Number(button.dataset.record), 1);
    const name = known.get(key(ref))?.label ?? 'Record';
    status.textContent = name + ' removed.';
    onChange();
    render();
    (selected.querySelector('button') ?? query).focus();
  });

  return {
    async load(saved) {
      const version = ++articleVersion;
      references = saved.map(({ kind, id }) => ({ kind, id }));
      known.clear();
      clearSearch();
      render();
      if (!references.length) return;
      try {
        const rows = await find({ target_ids: [...new Set(references.map(ref => ref.id))] });
        if (articleVersion !== version) return;
        for (const row of rows) known.set(key(row), row);
        render();
      } catch {
        if (articleVersion === version) status.textContent = 'Could not load names for saved records.';
      }
    },
    values() { return references; }
  };
}
