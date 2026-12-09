export function communityHref(kind, record, id, name) {
  const params = new URLSearchParams({ request: kind });
  if (record && id && name) {
    params.set('record', record);
    params.set('id', id);
    params.set('name', name);
  }
  return '/community/?' + params + '#submit';
}

export function mountProfileCommunity(main, record, id) {
  const name = main.querySelector('h1')?.textContent.trim();
  if (!id || !name) return null;
  const nav = document.querySelector('.scene-menu');
  if (nav && !nav.querySelector('a[href="/community/"]')) {
    const link = document.createElement('a');
    link.href = '/community/';
    link.textContent = 'Community';
    nav.append(link);
  }
  const section = document.createElement('section');
  section.className = 'profile-community';
  section.setAttribute('aria-labelledby', 'profile-community-title');
  const heading = document.createElement('h2');
  heading.id = 'profile-community-title';
  heading.textContent = record === 'artist' ? 'Hey, is this you?' : 'Is this your venue?';
  const copy = document.createElement('p');
  copy.textContent = record === 'artist'
    ? 'Your music. Your story. Help us make sure we’re getting it right.'
    : 'Help people find your room and know what to expect when they get there.';
  const links = document.createElement('ul');
  const actions = [
    ['Update this profile', communityHref('update', record, id, name)],
    ['Submit a show', communityHref('show', record, id, name)],
    ['About being featured', '/community/#' + (record === 'artist' ? 'artists' : 'venues')]
  ];
  for (const [label, href] of actions) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.textContent = label;
    link.href = href;
    item.append(link);
    links.append(item);
  }
  section.append(heading, copy, links);
  main.append(section);
  return section;
}
