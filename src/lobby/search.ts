function normalize(text: string) {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function oneEditApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) [a, b] = [b, a];
  const index = [...a].findIndex((character, offset) => character !== b[offset]);
  if (index === -1) return true;
  if (a.length < b.length) return a.slice(index) === b.slice(index + 1);
  return a.slice(index + 1) === b.slice(index + 1) ||
    (a[index] === b[index + 1] && a[index + 1] === b[index] &&
      a.slice(index + 2) === b.slice(index + 2));
}

export function matchesTitle(title: string, query: string) {
  const name = normalize(title);
  const search = normalize(query);
  if (name.replaceAll(' ', '').includes(search.replaceAll(' ', ''))) return true;
  const words = name.split(' ');
  return search.split(' ').every(term => words.some(word =>
    word.includes(term) || (term.length >= 4 && oneEditApart(term, word))));
}
