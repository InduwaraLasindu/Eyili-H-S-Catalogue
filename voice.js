import { normalize, planSearch, searchProducts } from './search.js?v=20261204-2';

const commonMishearings = [
  [/\b(?:cattles?|kettals?|keddles?|kettels?|ketels?|kettul|cat[ -]tles?)\b/gi, 'kettle'],
  [/\bair\s+fri(?:ar|er)\b/gi, 'air fryer'],
  [/\bsnow\s+glasses\b/gi, 'sunglasses'],
  [/\bshoe\s+wrack\b/gi, 'shoe rack'],
  [/\b(?:soler|soller)\s+light\b/gi, 'solar light'],
  [/\bflower\s+cleaner\b/gi, 'floor cleaner'],
  [/\btooth\s+brush\b/gi, 'toothbrush']
];

function phoneticKey(word) {
  return word.toLowerCase().replace(/ph/g, 'f').replace(/ck|qu|c(?=[aou])|q/g, 'k')
    .replace(/c(?=[iey])/g, 's').replace(/dg|j/g, 'g').replace(/z/g, 's').replace(/d/g, 't')
    .replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1');
}

function nearLength(a, b) {
  return Math.abs(a.length - b.length) <= 2;
}

export function voiceCandidates(alternatives, products, correction = true) {
  const vocabulary = new Map();
  if (correction) {
    for (const product of products) {
      for (const word of normalize(product.name).split(' ')) {
        if (!/^[a-z]{4,}$/.test(word)) continue;
        const key = phoneticKey(word);
        if (key.length >= 2) {
          if (!vocabulary.has(key)) vocabulary.set(key, new Set());
          vocabulary.get(key).add(word);
        }
      }
    }
  }
  const makeCandidate = (raw, query, priority) => ({
    raw, query, count: searchProducts(products, planSearch(query)).length, priority
  });
  const combined = alternatives.flatMap(({ transcript }, index) => {
    const raw = String(transcript || '').trim().slice(0, 200);
    if (!raw) return [];
    const literal = makeCandidate(raw, raw, index * 4);
    if (!correction || literal.count) return [literal];
    const curated = commonMishearings.reduce((value, [rule, term]) => value.replace(rule, term), raw);
    const corrected = makeCandidate(raw, curated, index * 4 + 1);
    if (corrected.count) return [corrected, literal];
    const existing = new Set(products.flatMap(product => [...product.titleWords, ...product.descriptionWords]));
    const approximate = curated.replace(/\b[a-z]{4,}\b/gi, word => {
      if (existing.has(word.toLowerCase())) return word;
      const options = [...(vocabulary.get(phoneticKey(word)) || [])].filter(value => nearLength(word, value));
      return options.length === 1 ? options[0] : word;
    });
    return [corrected, makeCandidate(raw, approximate, index * 4 + 2), literal];
  });
  const best = new Map();
  for (const entry of combined) {
    if (!best.has(entry.query) || best.get(entry.query).priority > entry.priority) best.set(entry.query, entry);
  }
  return [...best.values()].sort((a, b) => Number(b.count > 0) - Number(a.count > 0) || a.priority - b.priority);
}
