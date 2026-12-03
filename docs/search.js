import { categories, featureRules, featured, synonyms } from './catalogue.config.js';

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const ignore = new Set('a an the i me my for with of in is and or want need looking look find show give something thing item please get to can could use using be by which what that this would you how it one any rs lkr rupee rupees price around under below over above between'.split(' '));
const normalize = input => input.normalize('NFD')
  .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
  .toLowerCase()
  .replace(/(\d),(?=\d{3}\b)/g, '$1')
  .replace(/(\d+(?:\.\d+)?)\s*(?:litres?|liters?|l)\b/g, (_, amount) => `${Math.round(Number(amount) * 1000)}ml`)
  .replace(/(\d+(?:\.\d+)?)\s*(ml|kg|cm|mm|watts?|w|v|inches?)\b/g, (_, amount, unit) => `${amount}${unit.startsWith('w') ? 'w' : unit.startsWith('inch') ? 'in' : unit}`)
  .replace(/[^\p{L}\p{M}\p{N}.]+/gu, ' ')
  .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
  .trim()
  .replace(/\s+/g, ' ');
const words = value => normalize(value).split(' ').filter(Boolean);
const lexicon = synonyms.map(group => group.map(normalize));
const naturalRank = new Map(featured.map((id, index) => [id, index]));

export const facetKeys = ['brand', 'color', 'material', 'feature'];
export const facets = {
  brand: { label: 'Brand' },
  color: { label: 'Color' },
  material: { label: 'Material' },
  feature: { label: 'Features & specifications' }
};

export function prepareProducts(source) {
  return source.map(product => {
    const appearance = [...product.colors, ...product.materials].join(' ');
    const featureText = [product.name, ...product.highlights, appearance].join(' ').toLowerCase();
    const features = Object.entries(featureRules).filter(([, rule]) => rule.test(featureText)).map(([name]) => name);
    const fields = {
      brand: [product.brand || 'Brand not shown'],
      color: product.colors,
      material: product.materials,
      feature: features
    };
    const title = normalize([product.name, product.brand ?? ''].join(' '));
    const description = normalize([appearance, ...product.highlights, ...features, categories[product.category]].join(' '));
    return {
      ...product,
      fields,
      title,
      description,
      titleWords: new Set(title.split(' ')),
      descriptionWords: new Set(description.split(' ')),
      rank: naturalRank.get(product.id) ?? featured.length + Number(product.id)
    };
  });
}

const amount = '(?:rs\\.?\\s*|lkr\\s*)?(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*(?:lkr|rupees?))?';
const rangeRule = new RegExp(`\\bbetween\\s+${amount}\\s+(?:and|to)\\s+${amount}`, 'i');
const ceilingRule = new RegExp(`\\b(under|below|less than|up to|at most|max(?:imum)?)\\s+${amount}`, 'i');
const floorRule = new RegExp(`\\b(over|above|more than|at least|min(?:imum)?)\\s+${amount}`, 'i');
const parse = string => Number(string.replaceAll(',', ''));

export function planSearch(raw) {
  let query = raw;
  let min = null;
  let max = null;
  query = query.replace(rangeRule, (_, a, b) => {
    [min, max] = [parse(a), parse(b)].sort((x, y) => x - y);
    return ' ';
  });
  query = query.replace(ceilingRule, (_, mode, limit) => {
    const price = parse(limit);
    max = /^(under|below|less than)$/i.test(mode) ? Math.ceil(price) - 1 : Math.floor(price);
    return ' ';
  });
  query = query.replace(floorRule, (_, mode, limit) => {
    const price = parse(limit);
    min = /^(over|above|more than)$/i.test(mode) ? Math.floor(price) + 1 : Math.ceil(price);
    return ' ';
  });
  query = query
    .replace(/\bcleaning tools?\b/gi, 'cleaning')
    .replace(/\bcharg(?:es|ed|ing)\s+(?:up\s+)?(?:in|by|from|with)\s+(?:the\s+)?sun(?:light)?\b/gi, 'solar')
    .replace(/\borgani[sz]e\s+(?:(?:my|the)\s+)?(?:fridge|refrigerator)\b/gi, 'fridge organizer');
  const normalized = normalize(query);
  const terms = [...new Set(words(query).filter(word => !ignore.has(word)))];
  const phrases = lexicon.flatMap(group => group
    .filter(phrase => phrase.includes(' ') && (' ' + normalized + ' ').includes(' ' + phrase + ' '))
    .map(phrase => ({ group, words: phrase.split(' ') })));
  return { terms, phrases, normalized, min, max };
}

function stem(word) {
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && /(ches|shes|xes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function typo(word, other) {
  if (word.length < 5 || !/^[a-z]+$/.test(word) || Math.abs(word.length - other.length) > 1) return false;
  if (word.length > other.length) return oneExtra(other, word);
  if (word.length < other.length) return oneExtra(word, other);
  const difference = [...word].flatMap((letter, index) => letter === other[index] ? [] : [index]);
  if (difference.length === 1) return true;
  const [a, b] = difference;
  return difference.length === 2 && b === a + 1 && word[a] === other[b] && word[b] === other[a];
}

function oneExtra(short, long) {
  let index = 0;
  while (index < short.length && short[index] === long[index]) index++;
  return short.slice(index) === long.slice(index + 1);
}

function termScore(word, product) {
  if (product.titleWords.has(word)) return 12;
  if (normalize(product.colors[0] || '') === word) return 10;
  if (product.descriptionWords.has(word)) return 7;
  if (/^\d/.test(word)) return 0;
  const stemmed = stem(word);
  const prefixes = value => stem(value) === stemmed || (word.length >= 3 && value.startsWith(word));
  if ([...product.titleWords].some(prefixes)) return 9;
  if ([...product.descriptionWords].some(prefixes)) return 4;
  const group = lexicon.filter(entries => entries.some(entry => stem(entry) === stemmed)).flat();
  if (group.some(alias => (' ' + product.title + ' ').includes(' ' + alias + ' '))) return 6;
  if (group.some(alias => (' ' + product.description + ' ').includes(' ' + alias + ' '))) return 3;
  if ([...product.titleWords].some(value => typo(word, value))) return 5;
  if ([...product.descriptionWords].some(value => typo(word, value))) return 2;
  return 0;
}

function inBudget(product, min, max) {
  return [product.price, product.maxPrice].some(price =>
    price != null && (min == null || price >= min) && (max == null || price <= max)
  );
}

export function searchProducts(products, plan) {
  return products.flatMap(product => {
    if (!inBudget(product, plan.min, plan.max)) return [];
    const scores = plan.terms.map(word => termScore(word, product));
    const matchedPhrases = plan.phrases.filter(({ group }) => group.some(phrase => (' ' + product.title + ' ').includes(' ' + phrase + ' ')));
    const covered = new Set(matchedPhrases.flatMap(phrase => phrase.words));
    const missingTerms = plan.terms.filter((word, index) => !scores[index] && !covered.has(word));
    if (missingTerms.length) return [];
    const phraseMatch = matchedPhrases.length > 0;
    const literal = plan.normalized && product.title.includes(plan.normalized);
    const score = scores.reduce((sum, value) => sum + value, 0) + (phraseMatch ? 16 : 0) + (literal ? 20 : 0);
    return [{ product, score }];
  });
}

export function matchesFilters(product, state, except) {
  if (state.savedOnly && !state.saved.has(product.id)) return false;
  if (except !== 'category' && state.category && product.category !== state.category) return false;
  if (!inBudget(product, state.min, state.max)) return false;
  return facetKeys.every(key =>
    key === except || !state.facets[key].size || product.fields[key].some(value => state.facets[key].has(value))
  );
}

export function sortMatches(matches, sort) {
  return matches.sort((a, b) => {
    const x = a.product;
    const y = b.product;
    if (sort === 'price-asc') return x.price - y.price || y.score - a.score || x.rank - y.rank;
    if (sort === 'price-desc') return (y.maxPrice || y.price) - (x.maxPrice || x.price) || y.score - a.score || x.rank - y.rank;
    if (sort === 'name') return collator.compare(x.name, y.name) || x.rank - y.rank;
    if (sort === 'brand') return collator.compare(x.brand || '\uffff', y.brand || '\uffff') || collator.compare(x.name, y.name);
    return b.score - a.score || x.rank - y.rank;
  }).map(match => match.product);
}
