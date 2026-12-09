export const genreFamilies = [
  { id: 'rock', label: 'Rock & Indie', pattern: /rock|grunge|shoegaze|slowcore|heavy psych|riot grrrl/ },
  { id: 'punk', label: 'Punk & Emo', pattern: /punk|hardcore|\bemo\b|powerviolence|screamo/ },
  { id: 'metal', label: 'Metal', pattern: /metal|grindcore|djent/ },
  { id: 'roots', label: 'Folk & Country', pattern: /folk|country|americana|bluegrass|singer songwriter|old time|roots rock/ },
  { id: 'hip-hop', label: 'Hip-Hop & Rap', pattern: /hip hop|\brap\b|nerdcore/ },
  { id: 'electronic', label: 'Electronic & Dance', pattern: /electronic|dance|synth|dubstep|\bedm\b|house|techno|drum and bass/ },
  { id: 'soul', label: 'Jazz, Blues & Soul', pattern: /jazz|blues|\bsoul\b|funk|rhythm and blues|\br b\b|swing/ },
  { id: 'pop', label: 'Pop', pattern: /\bpop\b|synthpop|electropop/ },
  { id: 'global', label: 'Reggae, Ska & Global', pattern: /reggae|\bska\b|world|afro|latin|celtic|\bdub\b/ }
];

export function matchesGenreFamily(artist, id) {
  const family = genreFamilies.find(entry => entry.id === id);
  return Boolean(family && artist.genres?.some(genre => family.pattern.test(
    genre.toLowerCase().replace(/[^a-z0-9]+/g, ' ')
  )));
}
