import { normalize, planSearch, searchProducts } from './search.js?v=20261204-11';

const commonMishearings = [
  [/\b(?:cattles?|kettals?|keddles?|kettels?|ketels?|kettul|cat[ -]tles?)\b/gi, 'kettle'],
  [/\b(?:hair|air)\s+(?:friars?|friers?|fry[ -]?ers?)\b/gi, 'air fryer'],
  [/\bsnow\s+glasses\b/gi, 'sunglasses'],
  [/\bshoe\s+wrack\b/gi, 'shoe rack'],
  [/\b(?:soler|soller)\s+light\b/gi, 'solar light'],
  [/\bflower\s+clean(?:er|ing)\b/gi, 'floor cleaning'],
  [/\btooth\s+brush\b/gi, 'toothbrush'],
  [/\bduck\s+tape\b/gi, 'duct tape'],
  [/\bvacu+me?\s+cleaner\b/gi, 'vacuum cleaner'],
  [/\bfood\s+pro[ -]?cessor\b/gi, 'food processor'],
  [/\b(?:stain less|stainless) steal\b/gi, 'stainless steel'],
  [/\b(?:yous? bee|you ess bee)\b/gi, 'USB'],
  [/\blunch\s+box(?:es)?\b/gi, 'lunch box']
];

const numberWords = new Map([
  ...'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((word, value) => [word, value]),
  ...'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((word, i) => [word, (i + 2) * 10])
]);
const numberPart = [...numberWords.keys(), 'hundred', 'thousand', 'point'].join('|');
const spelled = '(?:' + numberPart + ')(?:[ -]+(?:and +)?(?:' + numberPart + ')){0,10}';
const range = new RegExp('\\bbetween\\s+(' + spelled + '|\\d[\\d,.]*)(?:\\s+(?:rupees?|lkr))?\\s+(?:and|to)\\s+(' + spelled + '|\\d[\\d,.]*)\\b', 'gi');
const quantifiable = /\b(?:under|below|over|above|between|up to|at least|at most|than|rs\.?|lkr)\s*$/i;
const units = /^\s*(?:rupees?|lkr|k\b|eggs?\b|centimet(?:er|re)s?\b|millimet(?:er|re)s?\b|lit(?:er|re)s?\b|millilit(?:er|re)s?\b|inch(?:es)?\b|watts?\b|volts?\b|kilograms?\b|pieces?\b|layers?\b|tiers?\b)/i;

function parseSpokenNumber(value) {
  if (/^\d[\d,.]*$/.test(value)) return value;
  const [whole, decimal] = value.toLowerCase().split(' point ');
  const chunks = whole.split(/[ -]+/);
  if (!decimal && /^\w+(?: \w+){1,2}$/.test(whole) && numberWords.has(chunks[0])
      && numberWords.get(chunks[0]) > 0 && numberWords.get(chunks[1]) >= 20) {
    return String(numberWords.get(chunks[0]) * 100 + chunks.slice(1).reduce((sum, word) => sum + (numberWords.get(word) || 0), 0));
  }
  let group = 0;
  let subtotal = 0;
  for (const word of whole.split(/[ -]+/)) {
    if (word === 'hundred') group = (group || 1) * 100;
    else if (word === 'thousand') { subtotal += (group || 1) * 1000; group = 0; }
    else group += numberWords.get(word) || 0;
  }
  const digits = decimal?.split(/[ -]+/).map(word => numberWords.get(word));
  return String(subtotal + group) + (digits?.length && digits.every(digit => digit >= 0 && digit < 10) ? '.' + digits.join('') : '');
}

export function normalizeSpeech(raw) {
  let query = raw
    .replace(/[–—]/g, ' ')
    .replace(/\b(?:would you (?:please )?|could you (?:please )?|can you (?:please )?)(?=(?:show|find|search|give)\b)/gi, '')
    .replace(/\b(?:search(?: the catalogue)? for|do you (?:have|sell)|have you got|where can i buy|i(?:'m| am) looking for|i(?:'d| would) like)\b/gi, '')
    .replace(/\b(?:okay|um+|uh+|buy|shop for|price of|thank you|thanks|just|only)\b/gi, '')
    .replace(/\b(?:in stock|on sale|in the catalogue|available)\s*[?.!,]*$/i, '')
    .replace(/\b(?:cheaper than|costing less than|priced below|no more than|maximum of|budget of)\b/gi, match =>
      /cheaper|costing less|below/i.test(match) ? 'under' : 'up to')
    .replace(/\b(?:a|an)\s+(hundred|thousand)\b/gi, 'one $1')
    .replace(/\b(\d+(?:\.\d+)?)\s+(hundred|thousand)\b/gi, (_, digit, scale) =>
      String(Number(digit) * (scale.toLowerCase() === 'hundred' ? 100 : 1000)))
    .replace(range, (_, low, high) => 'between ' + parseSpokenNumber(low) + ' and ' + parseSpokenNumber(high));
  query = query.replace(new RegExp('\\b' + spelled + '\\b', 'gi'), (value, index, text) => {
    if (value.toLowerCase() === 'one' && !quantifiable.test(text.slice(0, index)) && !units.test(text.slice(index + value.length))) return value;
    return parseSpokenNumber(value);
  });
  return query
    .replace(/\b(?:for|costs?|priced at)\s+(?=(?:rs\.?|lkr)?\s*\d[\d,.]*(?:\s*k)?\s*(?:rupees?)?\s*[.!?]?\s*$)/gi, 'Rs. ')
    .replace(/\b(\d[\d,.]*)(?:\s+)(?:rupees?|lkr)\b/gi, 'Rs. $1')
    .replace(/\bRs\.\s+(?=(?:Rs\.?|LKR)\s*\d)/gi, '')
    .replace(/\bcentimet(?:re|er)s?\b/gi, 'cm').replace(/\bmillimet(?:re|er)s?\b/gi, 'mm')
    .replace(/\bmillilit(?:re|er)s?\b/gi, 'ml').replace(/\bkilograms?\b/gi, 'kg')
    .replace(/\bvolts?\b/gi, 'V')
    .replace(/^[\s,;:?!]+|[\s,;:?!\.]+$/g, '').replace(/\s{2,}/g, ' ').trim();
}

function phoneticKey(word) {
  return word.replace(/ph/g, 'f').replace(/ck|qu|c(?=[aou])|q/g, 'k').replace(/c(?=[iey])/g, 's')
    .replace(/dg|j/g, 'g').replace(/z/g, 's').replace(/d/g, 't').replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1');
}

const indices = new WeakMap();
function soundIndex(products) {
  if (indices.has(products)) return indices.get(products);
  const words = new Set();
  const sounds = new Map();
  for (const product of products) {
    for (const word of [...product.titleWords, ...product.descriptionWords]) words.add(word);
    for (const word of product.titleWords) {
      if (!/^[a-z]{4,}$/.test(word)) continue;
      const key = phoneticKey(word);
      if (key.length < 2) continue;
      if (!sounds.has(key)) sounds.set(key, new Set());
      sounds.get(key).add(word);
    }
  }
  const brands = [...new Set(products.map(product => product.brand).filter(Boolean))];
  const brandPhrase = brands.length ? new RegExp('\\b(?:made by|from|brand)\\s+('
    + brands.map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\$&')).join('|')
    + ')(?![\\p{L}\\p{N}])', 'giu') : null;
  const index = { words, sounds, brandPhrase };
  indices.set(products, index);
  return index;
}

function alternativesWithSounds(query, index) {
  const candidates = [];
  for (const match of query.matchAll(/\b[a-z]{4,}\b/gi)) {
    const word = match[0].toLowerCase();
    if (index.words.has(word)) continue;
    const options = [...(index.sounds.get(phoneticKey(word)) || [])]
      .filter(value => Math.abs(word.length - value.length) <= 2).slice(0, 3);
    for (const option of options) candidates.push(query.slice(0, match.index) + option + query.slice(match.index + word.length));
  }
  return candidates.slice(0, 8);
}

export function readSpeechResults(results) {
  let final = [];
  let interim = '';
  for (const segment of Array.from(results || [])) {
    const choices = Array.from(segment).slice(0, 4).map(({ transcript, confidence }) => ({
      transcript: String(transcript || '').trim(),
      confidence: Number(confidence) || 0
    })).filter(item => item.transcript);
    if (!choices.length) continue;
    if (segment.isFinal === false) {
      interim = [interim, choices[0].transcript].filter(Boolean).join(' ');
      continue;
    }
    const prefix = final.length ? final : [{ transcript: '', confidence: 0 }];
    final = prefix.flatMap((item, prefixIndex) => choices.map((choice, choiceIndex) => ({
      transcript: [item.transcript, choice.transcript].filter(Boolean).join(' ').slice(0, 200),
      confidence: item.confidence && choice.confidence ? (item.confidence + choice.confidence) / 2 : item.confidence || choice.confidence,
      order: prefixIndex + choiceIndex
    }))).sort((a, b) => a.order - b.order || b.confidence - a.confidence).slice(0, 6);
  }
  return { final, interim };
}

function preserveBudget(query, budget) {
  const plan = planSearch(query);
  const ensureMin = plan.min === null && budget.min !== null;
  const ensureMax = plan.max === null && budget.max !== null;
  return [query, ensureMin ? 'at least ' + budget.min : '', ensureMax ? 'up to ' + budget.max : ''].filter(Boolean).join(' ');
}

export function voiceCandidates(alternatives, products, correction = true, searchOptions) {
  const index = correction ? soundIndex(products) : null;
  const phrases = alternatives.slice(0, 6).flatMap(({ transcript, confidence }) => {
    const raw = String(transcript || '').trim().slice(0, 200);
    return raw ? [{ raw, confidence: Number(confidence) || 0, clean: normalizeSpeech(raw) }] : [];
  });
  const budget = planSearch(phrases[0]?.clean || '');
  const best = new Map();
  phrases.forEach(({ raw, confidence, clean }, ordinal) => {
    const brandQuery = index?.brandPhrase ? clean.replace(index.brandPhrase, '$1') : clean;
    const corrected = correction ? commonMishearings.reduce((value, [rule, term]) => value.replace(rule, term), brandQuery) : brandQuery;
    const variants = [
      { query: clean, change: 0 }, { query: raw, change: clean === raw ? 0 : 8 },
      { query: corrected, change: 3 }, ...(index ? alternativesWithSounds(corrected, index).map(query => ({ query, change: 12 })) : [])
    ];
    for (const { query, change } of variants) {
      const value = preserveBudget(query, budget);
      if (!value.trim() || value.length > 200) continue;
      const key = value.toLowerCase();
      const plan = planSearch(value);
      const meaningful = plan.terms.length || plan.min !== null || plan.max !== null || plan.ref;
      if (!meaningful || (query === raw && clean !== raw && value !== raw)) continue;
      const matches = searchProducts(products, plan, searchOptions);
      const strongest = matches.reduce((score, item) => Math.max(score, item.score), 0);
      if ((budget.min !== null && plan.min !== budget.min) || (budget.max !== null && plan.max !== budget.max)) continue;
      const score = Math.min(strongest, 65) + confidence * 8 - ordinal * 5 - change;
      const candidate = { raw, query: value, count: matches.length, score, confidence };
      const previous = best.get(key);
      if (!previous || candidate.score > previous.score) best.set(key, candidate);
    }
  });
  return [...best.values()].sort((a, b) => Number(b.count > 0) - Number(a.count > 0) || b.score - a.score).slice(0, 7);
}

export function createSpeechSession(Speech, { language, seconds, onStatus, onComplete }) {
  const native = new Speech();
  native.lang = language;
  native.continuous = false;
  native.interimResults = true;
  native.maxAlternatives = 6;
  let capture = { final: [], interim: '' };
  let completed = false;
  let stopping = false;
  let timeout;
  let resultTimeout;

  function complete(reason = '') {
    if (completed) return;
    completed = true;
    clearTimeout(timeout);
    clearTimeout(resultTimeout);
    onComplete({ ...capture, reason });
  }

  function abort(reason) {
    complete(reason);
    try { native.abort(); } catch { /* The service may already be disconnected. */ }
  }

  function stop() {
    if (stopping || completed) return;
    stopping = true;
    clearTimeout(timeout);
    onStatus('Finishing…');
    timeout = setTimeout(() => abort('timeout'), 2200);
    try { native.stop(); } catch { abort('timeout'); }
  }

  native.onstart = () => {
    if (completed || stopping) return;
    clearTimeout(timeout);
    timeout = setTimeout(stop, seconds * 1000);
    onStatus('Listening… Say a product, feature, or price.');
  };
  native.onspeechend = () => { if (!completed) onStatus('Finishing…'); };
  native.onresult = event => {
    if (completed) return;
    const seen = readSpeechResults(event.results);
    if (seen.final.length || seen.interim) capture = seen;
    clearTimeout(resultTimeout);
    if (capture.interim) {
      onStatus('Listening… “' + [capture.final[0]?.transcript, capture.interim].filter(Boolean).join(' ') + '”');
    } else if (capture.final.length) {
      onStatus('Checking matching products…');
      resultTimeout = setTimeout(() => abort(''), 1450);
    }
  };
  native.onnomatch = () => complete('no-match');
  native.onerror = event => complete(event.error || 'unknown');
  native.onend = () => complete(capture.final.length || capture.interim ? '' : 'no-speech');

  return {
    start() {
      onStatus('Starting microphone…');
      timeout = setTimeout(() => abort('start-timeout'), 12000);
      try { native.start(); } catch (error) { complete(error.name === 'NotAllowedError' ? 'not-allowed' : 'start-failed'); }
    },
    stop,
    cancel: () => abort('cancelled')
  };
}
