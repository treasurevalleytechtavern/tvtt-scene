import { escapeHtml, publicUrl } from './profile-template.mjs';

// Supported markup is rendered in one pass. Text from the editor always goes through escaping.
function inline(text, allowLinks = true) {
  const tokens = /`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
  let result = '';
  let end = 0;
  for (const match of text.matchAll(tokens)) {
    const [source, code, label, link, bold, emph] = match;
    result += escapeHtml(text.slice(end, match.index));
    if (code) result += `<code>${escapeHtml(code)}</code>`;
    else if (label) {
      const url = allowLinks && (publicUrl(link) || (/^\/(?![/\\])[^\s\\]*$/.test(link) ? link : ''));
      result += url ? `<a href="${escapeHtml(url)}">${inline(label, false)}</a>` : escapeHtml(label);
    } else if (bold) result += `<strong>${escapeHtml(bold)}</strong>`;
    else result += `<em>${escapeHtml(emph)}</em>`;
    end = match.index + source.length;
  }
  return result + escapeHtml(text.slice(end));
}

export function renderMarkdown(markdown) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let text = [];
  let type = 'p';

  function flush() {
    if (!text.length) return;
    const body = type === 'ul' || type === 'ol'
      ? text.map(item => `<li>${inline(item)}</li>`).join('')
      : inline(text.join(' '));
    blocks.push(`<${type}>${body}</${type}>`);
    text = [];
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    const numbered = /^\d+\.\s+(.+)$/.exec(line);
    const quote = /^>\s?(.+)$/.exec(line);
    if (!line || heading || line === '```') {
      flush();
      if (heading) {
        const level = heading[1].length + 1;
        blocks.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      } else if (line === '```') {
        const code = [];
        while (++index < lines.length && lines[index].trim() !== '```') code.push(lines[index]);
        blocks.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      }
      continue;
    }
    const nextType = bullet ? 'ul' : numbered ? 'ol' : quote ? 'blockquote' : 'p';
    if (type !== nextType) flush();
    type = nextType;
    text.push(bullet?.[1] ?? numbered?.[1] ?? quote?.[1] ?? line);
  }
  flush();
  return blocks.join('\n');
}
