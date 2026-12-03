import { voiceCandidates } from './voice.js';
import { categories, originalBase, pricePresets, step } from './catalogue.config.js';
import { facetKeys, facets, matchesFilters, planSearch, prepareProducts, searchProducts, sortMatches } from './search.js';

const $ = id => document.getElementById(id);
const escape = input => String(input).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const icons = {
  heart: '<path d="M20.8 4.9a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.3 1-1a5.5 5.5 0 0 0 0-7.8Z"/>',
  compare: '<path d="M12 3v18M5 21h14M4 7h16M5 7l-3 7h6L5 7Zm14 0-3 7h6l-3-7Z"/>',
  settings: '<path d="M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-6 1v4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  mic: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1M12 18v3.5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  'arrow-up': '<path d="M6 18 18 6M7 6h11v11"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8 11 8-5m-8 7 8 5"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8Z"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  down: '<path d="M12 4v15m-6-6 6 6 6-6"/>'
};

function icon(key) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;
}
function setIcons(root = document) {
  for (const holder of root.querySelectorAll('[data-icon]')) holder.innerHTML = icon(holder.dataset.icon);
}
function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem('eyili:' + key)) ?? fallback; }
  catch { return fallback; }
}
function saveLocal(key, value) {
  try { localStorage.setItem('eyili:' + key, JSON.stringify(value)); }
  catch { /* Continue in this tab when storage is unavailable. */ }
}
const sorts = ['relevance', 'price-asc', 'price-desc', 'name', 'brand'];
const languages = { 'en-US': 'English (US)', 'en-LK': 'English (Sri Lanka)', 'en-GB': 'English (UK)', 'si-LK': 'Sinhala', 'ta-LK': 'Tamil' };
const parameters = new URLSearchParams(location.search);
const preferences = readLocal('preferences', {});
const countFormat = new Intl.NumberFormat('en-LK');
const sourceUrl = product => originalBase + product.source.split('/').map(encodeURIComponent).join('/');
const thumb = product => `./assets/${product.id}.webp`;
const money = amount => 'Rs. ' + countFormat.format(amount);
const price = product => money(product.price) + (product.maxPrice ? '–' + countFormat.format(product.maxPrice) : '');
const amount = value => value !== null && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
const initialSort = parameters.get('sort') ?? preferences.sort;
const savedData = readLocal('saved', []);
const compareData = readLocal('compare', []);
const state = {
  query: (parameters.get('q') || '').slice(0, 200),
  category: Object.hasOwn(categories, parameters.get('category')) ? parameters.get('category') : '',
  sort: sorts.includes(initialSort) ? initialSort : 'relevance',
  min: amount(parameters.get('min')),
  max: amount(parameters.get('max')),
  facets: Object.fromEntries(facetKeys.map(key => [key, new Set(parameters.getAll(key))])),
  saved: new Set(Array.isArray(savedData) ? savedData : []),
  savedOnly: false,
  compare: new Set(Array.isArray(compareData) ? compareData.slice(0, 3) : []),
  view: preferences.view === 'list' ? 'list' : 'grid',
  density: preferences.density === 'compact' ? 'compact' : 'comfortable',
  lang: Object.hasOwn(languages, preferences.lang) ? preferences.lang : 'en-US',
  limit: step
};
const dialog = $('dialog');
const filterRoot = $('filters');
const queryInput = $('search-input');
const moneyOptions = ['min', 'max'];
let catalogue = [];
let byId = new Map();
let facetValues = {};
let dialogProduct = '';
let toastTimer;
let recognition;
let voiceOptions = [];
let lastVoiceQuery = '';
let voiceSettings = { correction: true, review: false, speak: false, seconds: 12 };
const themeMedia = matchMedia('(prefers-color-scheme: dark)');
let themeChoice = 'system';
try { themeChoice = localStorage.getItem('eyili:theme') || 'system'; }
catch { /* Use system appearance when local storage is unavailable. */ }

let scheduled;
let rankedQuery;
let rankedMatches = [];
let results = [];
let ready = false;

function selectedOption(value, label, current) {
  return `<option value="${escape(value)}"${value === current ? ' selected' : ''}>${escape(label)}</option>`;
}

function persistPreferences() {
  const { sort, view, density, lang } = state;
  saveLocal('preferences', { sort, view, density, lang });
}

function initializeFilters() {
  const categoryEntries = [['', 'All products'], ...Object.entries(categories)];
  $('categories').innerHTML = categoryEntries.map(([key, name]) => `
    <button type="button" class="category" data-category="${key}" aria-pressed="false">${escape(name)}<span class="cat-count" aria-hidden="true">0</span></button>`).join('');
  const options = (key, values) => values.map(value => `
    <label class="facet-row">
      <input type="checkbox" data-facet="${key}" value="${escape(value)}">
      <span>${escape(value)}</span><small aria-hidden="true">0</small>
    </label>`).join('');
  filterRoot.innerHTML = `
    <details class="filter-group" open>
      <summary>Price (LKR)</summary>
      <div class="facet-options">
        <div class="price-fields">${moneyOptions.map(key => `
          <label>${key === 'min' ? 'Minimum' : 'Maximum'}
            <input type="number" inputmode="numeric" min="0" step="1" data-price="${key}" aria-label="${key === 'min' ? 'Minimum price' : 'Maximum price'}" placeholder="Any">
          </label>`).join('')}</div>
        <div class="price-presets">${pricePresets.map(limit => `<button type="button" data-budget="${limit}" aria-pressed="false">Up to ${countFormat.format(limit)}</button>`).join('')}</div>
      </div>
    </details>
    <details class="filter-group" open>
      <summary>Category</summary>
      <div class="facet-options">${categoryEntries.map(([key, name]) => `
        <label class="facet-row"><input type="radio" name="category" data-facet-category value="${key}"><span>${escape(name)}</span><small aria-hidden="true">0</small></label>`).join('')}</div>
    </details>
    ${facetKeys.map(key => `<details class="filter-group"${key === 'brand' ? ' open' : ''}><summary>${facets[key].label}</summary><div class="facet-options">${options(key, facetValues[key])}</div></details>`).join('')}`;
}

function updateFilters(matches) {
  const general = matches.map(match => match.product);
  const categoryScope = general.filter(product => matchesFilters(product, state, 'category'));
  const categoryCounts = new Map([['', categoryScope.length]]);
  for (const product of categoryScope) categoryCounts.set(product.category, (categoryCounts.get(product.category) ?? 0) + 1);
  for (const button of $('categories').querySelectorAll('button')) {
    const key = button.dataset.category;
    button.setAttribute('aria-pressed', String(state.category === key));
    button.querySelector('span').textContent = categoryCounts.get(key) || 0;
  }
  for (const control of filterRoot.querySelectorAll('[data-facet-category]')) {
    control.checked = state.category === control.value;
    control.parentElement.querySelector('small').textContent = categoryCounts.get(control.value) || 0;
  }
  for (const key of facetKeys) {
    const counts = new Map();
    for (const product of general.filter(product => matchesFilters(product, state, key))) {
      for (const val of product.fields[key]) counts.set(val, (counts.get(val) || 0) + 1);
    }
    for (const control of filterRoot.querySelectorAll(`[data-facet="${key}"]`)) {
      const count = counts.get(control.value) ?? 0;
      control.checked = state.facets[key].has(control.value);
      control.parentElement.querySelector('small').textContent = count;
      control.parentElement.classList.toggle('unavailable', !count);
    }
  }
  for (const key of moneyOptions) {
    const input = filterRoot.querySelector(`[data-price="${key}"]`);
    if (document.activeElement !== input) input.value = state[key] ?? '';
  }
  for (const button of filterRoot.querySelectorAll('[data-budget]')) {
    button.setAttribute('aria-pressed', String(state.min == null && state.max === Number(button.dataset.budget)));
  }
}

function renderChips() {
  const entries = [];
  if (state.query) entries.push(['query', '', state.query]);
  if (state.savedOnly) entries.push(['saved', '', 'Saved only']);
  if (state.category) entries.push(['category', '', categories[state.category]]);
  if (state.min !== null) entries.push(['min', '', 'From ' + money(state.min)]);
  if (state.max !== null) entries.push(['max', '', 'Up to ' + money(state.max)]);
  for (const key of facetKeys) for (const value of state.facets[key]) entries.push([key, value, value]);
  const host = $('active-filters');
  host.hidden = !entries.length;
  host.innerHTML = entries.map(([key, value, label]) =>
    `<button type="button" data-remove="${key}" data-value="${escape(value)}" aria-label="Remove ${escape(label)}">${escape(label)} ${icon('close')}</button>`
  ).join('');
  const count = entries.filter(([key]) => key !== 'query' && key !== 'saved').length;
  $('filter-count').textContent = count;
  $('filter-count').hidden = !count;
  document.querySelector('[data-action="clear-search"]').hidden = !state.query;
}

function syncButtons(root = document) {
  document.querySelector('[data-action="saved"]').setAttribute('aria-pressed', String(state.savedOnly));
  document.querySelector('[data-action="saved"]').setAttribute('aria-label', `Saved products (${state.saved.size})`);
  $('saved-count').textContent = state.saved.size;
  $('compare-count').textContent = state.compare.size;
  document.querySelector('[data-action="compare"]').setAttribute('aria-label', `Compare products (${state.compare.size} selected)`);
  for (const button of root.querySelectorAll('[data-save], [data-compare]')) {
    const saved = button.hasAttribute('data-save');
    const id = saved ? button.dataset.save : button.dataset.compare;
    const pressed = (saved ? state.saved : state.compare).has(id);
    button.setAttribute('aria-pressed', String(pressed));
    const label = saved ? (pressed ? 'Saved' : 'Save') : (pressed ? 'Selected' : 'Compare');
    button.querySelector('.button-label').textContent = label;
    button.setAttribute('aria-label', `${label} ${byId.get(id).name}`);
  }
}

function productTools(product) {
  return `
    <button type="button" data-save="${product.id}">${icon('heart')}<span class="button-label">Save</span></button>
    <button type="button" data-compare="${product.id}">${icon('compare')}<span class="button-label">Compare</span></button>`;
}

function card(product, index) {
  const brand = product.brand || 'Brand not shown';
  return `
    <article class="product-card">
      <div class="card-meta"><span class="card-category">${escape(categories[product.category])}</span><span class="price">${price(product)}</span></div>
      <img class="card-image" src="${thumb(product)}" alt="" width="440" height="440" loading="${index < 3 ? 'eager' : 'lazy'}" decoding="async">
      <div class="card-content">
        <h3><button class="card-open" type="button" data-product="${product.id}">${escape(product.name)}</button></h3>
        <p class="card-bylines">${escape(brand)}</p>
        <p class="card-highlight">${escape(product.highlights.slice(0, 2).join(' · '))}</p>
        <div class="card-tools">${productTools(product)}</div>
      </div>
    </article>`;
}

function renderPagination() {
  const shown = Math.min(results.length, state.limit);
  $('visible-count').textContent = `Showing ${shown} of ${results.length} products`;
  $('pagination').hidden = !results.length;
  $('pagination').querySelector('button').hidden = results.length <= shown;
}

function render() {
  if (!ready) return;
  const nextQuery = state.query.trim();
  if (rankedQuery !== nextQuery) {
    rankedMatches = searchProducts(catalogue, planSearch(nextQuery));
    rankedQuery = nextQuery;
  }
  results = sortMatches(rankedMatches.filter(({ product }) => matchesFilters(product, state)), state.sort);
  updateFilters(rankedMatches);
  renderChips();
  $('sort').value = state.sort;
  document.documentElement.dataset.density = state.density;
  const list = state.view === 'list';
  $('result-grid').classList.toggle('list', list);
  const view = document.querySelector('[data-action="view"]');
  view.setAttribute('aria-label', list ? 'Switch to grid view' : 'Switch to list view');
  view.innerHTML = icon(list ? 'grid' : 'list');
  $('result-count').textContent = `${results.length} ${results.length === 1 ? 'product' : 'products'}`;
  $('result-grid').innerHTML = results.slice(0, state.limit).map(card).join('');
  const empty = $('empty');
  empty.hidden = !!results.length;
  if (!results.length) {
    const message = state.min !== null && state.max !== null && state.min > state.max
      ? 'The maximum price must be at least the minimum price.'
      : state.savedOnly && !state.saved.size ? 'Tap the heart on any product to save it here.' : 'Try a shorter search or remove a filter.';
    empty.innerHTML = `<h3>${state.savedOnly && !state.saved.size ? 'Your shortlist is empty' : 'No products match'}</h3><p>${message}</p><button type="button" class="control" data-action="show-all">Show all products</button>`;
  }
  renderPagination();
  syncButtons();
  if (dialog.open && dialog.dataset.kind === 'filters') {
    $('dialog-footer').querySelector('[data-action="close"]').textContent = `Show ${results.length} ${results.length === 1 ? 'product' : 'products'}`;
  }
}

function rerender({ resetPage = true } = {}) {
  if (resetPage) state.limit = step;
  render();
}

function scrollToProducts() {
  const browse = $('browse');
  browse.focus({ preventScroll: true });
  browse.scrollIntoView({ block: 'start' });
}

function applyQuery(query, scroll = false) {
  clearTimeout(scheduled);
  state.query = query.slice(0, 200);
  if (queryInput.value !== state.query) queryInput.value = state.query;
  rerender();
  if (scroll) scrollToProducts();
}

function notify(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2800);
}

function openDialog(kind, title, content, footer = '') {
  dialog.dataset.kind = kind;
  $('dialog-title').textContent = title;
  $('dialog-body').innerHTML = content;
  $('dialog-footer').hidden = !footer;
  $('dialog-footer').innerHTML = footer;
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector('[autofocus]').focus();
  syncButtons(dialog);
}

function openDetail(product) {
  dialogProduct = product.id;
  const relevantWords = product.name.toLowerCase().match(/[a-z]{4,}/g) || [];
  const similar = catalogue.filter(item => item.id !== product.id && item.category === product.category)
    .sort((a, b) => {
      const relevance = item => relevantWords.filter(word => item.titleWords.has(word)).length;
      return relevance(b) - relevance(a) || a.rank - b.rank;
    }).slice(0, 3);
  const descriptionList = [
    ['Brand', product.brand || 'Brand not shown'],
    ['Category', categories[product.category]],
    ['Colors shown', product.colors.join(', ')],
    ['Materials', product.materials.join(', ')]
  ].filter(([, value]) => value);
  openDialog('product', product.name, `
    <div class="detail">
      <figure>
        <img src="${thumb(product)}" width="440" height="440" alt="Catalogue artwork for ${escape(product.name)}">
        <a class="detail-art-link" href="${escape(sourceUrl(product))}" target="_blank" rel="noopener">Open original artwork ↗</a>
      </figure>
      <div>
        <span class="price">${price(product)}</span>
        <h3>Product highlights</h3>
        <ul>${product.highlights.map(item => `<li>${escape(item)}</li>`).join('')}</ul>
        <dl>${descriptionList.map(([name, value]) => `<dt>${name}</dt><dd>${escape(value)}</dd>`).join('')}</dl>
      </div>
    </div>
    ${similar.length ? `<section class="related"><h3>Related products</h3><div class="related-buttons">
      ${similar.map(item => `<button type="button" class="control" data-product="${item.id}">${escape(item.name)}</button>`).join('')}
    </div></section>` : ''}`,
  `<div class="card-tools">${productTools(product)}</div><button type="button" class="control" data-action="share-product">${icon('share')} Share product</button>`);
}

function openComparison() {
  const items = [...state.compare].map(id => byId.get(id)).filter(Boolean);
  if (!items.length) {
    openDialog('compare', 'Compare products', '<p>Use Compare on up to three product cards to see their prices and features side by side.</p>');
    return;
  }
  const rows = [
    ['Price', product => price(product)],
    ['Brand', product => escape(product.brand || 'Brand not shown')],
    ['Category', product => escape(categories[product.category])],
    ['Colors', product => escape(product.colors.join(', ') || '—')],
    ['Materials', product => escape(product.materials.join(', ') || '—')],
    ['Highlights', product => `<ul>${product.highlights.map(line => `<li>${escape(line)}</li>`).join('')}</ul>`]
  ];
  openDialog('compare', 'Compare products', `
    <div class="compare-scroll" tabindex="0" aria-label="Side-by-side product details">
      <table class="compare-table">
        <thead><tr><th scope="col">Product</th>${items.map(product => `<th scope="col"><img src="${thumb(product)}" alt="" width="440" height="440"><button type="button" class="card-open" style="position:relative" data-product="${product.id}">${escape(product.name)}</button><button type="button" class="text-button" data-uncompare="${product.id}" aria-label="Remove ${escape(product.name)} from comparison">Remove</button></th>`).join('')}</tr></thead>
        <tbody>${rows.map(([label, value]) => `<tr><th scope="row">${label}</th>${items.map(product => `<td>${value(product)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
    </div>`, '<button type="button" class="control" data-action="clear-comparison">Clear comparison</button><button type="button" class="control" data-action="close">Done</button>');
}

function updateTheme(choice = themeChoice) {
  themeChoice = ['light', 'dark', 'system'].includes(choice) ? choice : 'system';
  const dark = themeChoice === 'dark' || (themeChoice === 'system' && themeMedia.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const control = document.querySelector('[data-action="theme"]');
  control.textContent = dark ? '☀' : '☾';
  const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
  control.setAttribute('aria-label', label);
  control.title = label;
  document.querySelector('meta[name="theme-color"]').content = dark ? '#211e19' : '#f2eddf';
  try { localStorage.setItem('eyili:theme', themeChoice); }
  catch { /* Keep the choice for this tab. */ }
}
themeMedia.addEventListener('change', () => { if (themeChoice === 'system') updateTheme(); });

function openSettings() {
  openDialog('settings', 'Catalogue settings', `
    <div class="settings-form">
      <label>Theme <select data-setting="theme">${Object.entries({system:'System',light:'Light',dark:'Dark'}).map(([key, name]) => selectedOption(key, name, themeChoice)).join('')}</select></label>
      <label>Product view <select data-setting="view">${selectedOption('grid', 'Grid', state.view)}${selectedOption('list', 'List', state.view)}</select></label>
      <label>Grid spacing <select data-setting="density">${selectedOption('comfortable', 'Comfortable', state.density)}${selectedOption('compact', 'Compact', state.density)}</select></label>
      <label>Voice language <select data-setting="lang">${Object.entries(languages).map(([value, title]) => selectedOption(value, title, state.lang)).join('')}</select></label>
      <p>Preferences and saved products stay in this browser. Voice recognition uses your browser’s speech service where supported.</p>
    </div>`, '<button type="button" class="control" data-action="close">Done</button>');
}

function openFilters() {
  openDialog('filters', 'Filter products', '', `<button type="button" class="control" data-action="reset">Reset filters</button><button type="button" class="control action-button" data-action="close">Show ${results.length} products</button>`);
  $('dialog-body').append(filterRoot);
}

function clearFilters() {
  state.category = '';
  state.min = null;
  state.max = null;
  for (const key of facetKeys) state.facets[key].clear();
  rerender();
}

function sharedUrl(product) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  if (product) {
    url.searchParams.set('product', product);
    return url;
  }
  if (state.query.trim()) url.searchParams.set('q', state.query.trim());
  if (state.category) url.searchParams.set('category', state.category);
  if (state.sort !== 'relevance') url.searchParams.set('sort', state.sort);
  for (const key of moneyOptions) if (state[key] !== null) url.searchParams.set(key, state[key]);
  for (const key of facetKeys) for (const value of state.facets[key]) url.searchParams.append(key, value);
  return url;
}

async function share(product) {
  const url = sharedUrl(product);
  try {
    if (navigator.share) {
      await navigator.share({ title: product ? byId.get(product).name : 'Eyili H&S catalogue', url: url.href });
      return;
    }
    await navigator.clipboard.writeText(url.href);
    if (dialog.open) {
      const button = $('dialog-footer').querySelector('[data-action="share-product"]');
      if (button) button.textContent = 'Link copied';
    } else notify('Link copied');
  } catch (error) {
    if (error.name === 'AbortError') return;
    window.prompt('Copy this catalogue link', url.href);
  }
}

function voiceStatus(message) {
  $('voice-status').textContent = message;
  $('voice-status').hidden = !message;
}

function applyVoiceResult(query, choice) {
  const value = query.trim().slice(0, 200);
  if (!value) return;
  if (dialog.open && dialog.dataset.kind === 'voice-review') dialog.close();
  lastVoiceQuery = value;
  applyQuery(value, true);
  if (choice && choice.raw.toLowerCase() !== value.toLowerCase()) {
    voiceStatus('Heard “' + choice.raw + '”. Searched for “' + value + '”.');
  } else voiceStatus('Heard “' + value + '”.');
  if (voiceSettings.speak && window.speechSynthesis && window.SpeechSynthesisUtterance) {
    speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(results.length + ' products found.');
    speech.lang = state.lang;
    speechSynthesis.speak(speech);
  }
}

function reviewVoice() {
  if (!voiceOptions.length) return;
  openDialog('voice-review', 'Review voice search',
    '<div class="voice-review"><label>Recognition alternatives<select id="voice-alternative">'
    + voiceOptions.map((entry, index) => selectedOption(String(index), entry.query + ' · ' + entry.count + ' matches', '0')).join('')
    + '</select></label><label>Search text<input id="voice-edit" maxlength="200" value="' + escape(voiceOptions[0].query) + '"></label></div>',
    '<button type="button" class="control" data-action="close">Close</button><button type="button" class="control action-button" data-action="apply-voice">Search</button>'
  );
}

function startVoice() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    voiceStatus('Voice search is unavailable in this browser. Type your search or use your keyboard’s microphone.');
    queryInput.focus();
    return;
  }
  if (recognition) {
    try { recognition.stop(); } catch { /* It may already be stopping. */ }
    return;
  }
  const speech = new Speech();
  recognition = speech;
  speech.lang = state.lang;
  speech.interimResults = true;
  speech.maxAlternatives = 5;
  const mic = $('voice-button');
  const cancel = document.querySelector('[data-action="cancel-voice"]');
  const review = document.querySelector('[data-action="review-voice"]');
  mic.setAttribute('aria-pressed', 'true');
  mic.setAttribute('aria-label', 'Stop listening and use transcript');
  cancel.hidden = false;
  review.hidden = true;
  let finished = false;
  let cancelled = false;
  let outcome = '';
  voiceStatus('Listening… Tap the microphone again to finish.');
  const cleanup = () => {
    if (recognition !== speech) return;
    clearTimeout(timer);
    recognition = null;
    mic.setAttribute('aria-pressed', 'false');
    mic.setAttribute('aria-label', 'Voice search');
    cancel.hidden = true;
    if (outcome) voiceStatus(outcome);
    else if (!finished) voiceStatus('No speech was detected. Try again or type your search.');
  };
  const timer = setTimeout(() => {
    try { speech.stop(); } catch { /* End may already be in progress. */ }
  }, voiceSettings.seconds * 1000);
  cancel.onclick = () => {
    cancelled = true;
    outcome = 'Voice search cancelled.';
    try { speech.abort(); } finally { cleanup(); }
  };
  speech.onresult = event => {
    if (cancelled || recognition !== speech) return;
    const heard = event.results[event.resultIndex ?? 0];
    if (heard.isFinal === false) {
      voiceStatus('Listening… “' + heard[0].transcript.trim() + '”');
      return;
    }
    const alternatives = Array.from(heard);
    voiceOptions = voiceCandidates(alternatives, catalogue, voiceSettings.correction);
    if (!voiceOptions.length) return;
    finished = true;
    review.hidden = false;
    if (voiceSettings.review) {
      voiceStatus('Review or edit the transcript before searching.');
      reviewVoice();
    } else applyVoiceResult(voiceOptions[0].query, voiceOptions[0]);
  };
  speech.onerror = event => {
    if (cancelled || recognition !== speech) return;
    outcome = ['not-allowed', 'service-not-allowed'].includes(event.error)
      ? 'Microphone access is unavailable. Allow it in your browser or type your search.'
      : event.error === 'language-not-supported' ? 'Try another voice language in Catalogue settings.'
        : event.error === 'no-speech' ? 'No speech was detected. Try again or type your search.'
          : 'Voice search could not complete. Try typing your search.';
    cleanup();
  };
  speech.onend = cleanup;
  try { speech.start(); }
  catch {
    outcome = 'Voice search could not start. Try typing your search.';
    cleanup();
  }
}

function toggleProduct(id, key) {
  if (key === 'compare' && state.compare.size >= 3 && !state.compare.has(id)) {
    if (!dialog.open) notify('Compare up to three products. Remove one to add another.');
    else {
      const feedback = $('dialog-footer').querySelector('.compare-feedback') || document.createElement('span');
      feedback.className = 'compare-feedback';
      feedback.setAttribute('role', 'status');
      feedback.textContent = 'Compare up to three products.';
      $('dialog-footer').append(feedback);
    }
    return;
  }
  const selected = state[key];
  if (!selected.delete(id)) selected.add(id);
  saveLocal(key, [...selected]);
  if (state.savedOnly && key === 'saved') rerender({ resetPage: false });
  else syncButtons();
  if (dialog.open && dialog.dataset.kind === 'compare') openComparison();
}

const actions = {
  theme: () => updateTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'),
  'review-voice': reviewVoice,
  'apply-voice': () => applyVoiceResult($('voice-edit').value, voiceOptions[Number($('voice-alternative').value)]),
  'clear-search': () => { applyQuery(''); queryInput.focus(); },
  'show-all': () => { state.savedOnly = false; applyQuery(''); clearFilters(); scrollToProducts(); },
  reset: clearFilters,
  saved: () => { state.savedOnly = !state.savedOnly; rerender(); scrollToProducts(); },
  compare: openComparison,
  'clear-comparison': () => { state.compare.clear(); saveLocal('compare', []); syncButtons(); openComparison(); },
  settings: openSettings,
  filters: openFilters,
  voice: startVoice,
  view: () => { state.view = state.view === 'list' ? 'grid' : 'list'; persistPreferences(); rerender({ resetPage: false }); },
  close: () => dialog.close(),
  'share-search': () => share(),
  'share-product': () => share(dialogProduct),
  more: () => {
    const previous = state.limit;
    state.limit += step;
    $('result-grid').insertAdjacentHTML('beforeend', results.slice(previous, state.limit).map((item, index) => card(item, previous + index)).join(''));
    renderPagination();
    syncButtons();
    $('result-grid').children[previous]?.querySelector('.card-open')?.focus();
  },
  retry: loadCatalogue
};

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.action === 'voice') return startVoice();
  if (data.action === 'retry') return loadCatalogue();
  if (!ready) return;
  if (data.action) return actions[data.action]?.();
  if (data.query) return applyQuery(data.query, true);
  if (data.product) return openDetail(byId.get(data.product));
  if (data.save) return toggleProduct(data.save, 'saved');
  if (data.compare || data.uncompare) return toggleProduct(data.compare || data.uncompare, 'compare');
  if (Object.hasOwn(data, 'category')) {
    state.category = data.category;
    return rerender();
  }
  if (data.budget) {
    const limit = Number(data.budget);
    state.max = state.max === limit && state.min === null ? null : limit;
    state.min = null;
    return rerender();
  }
  if (data.remove) {
    if (data.remove === 'query') return applyQuery('');
    if (data.remove === 'saved') state.savedOnly = false;
    else if (data.remove === 'category') state.category = '';
    else if (moneyOptions.includes(data.remove)) state[data.remove] = null;
    else state.facets[data.remove]?.delete(data.value);
    rerender();
    $('active-filters').querySelector('button')?.focus();
  }
});

document.addEventListener('input', event => {
  const target = event.target;
  if (target === queryInput) {
    if (event.isComposing) return;
    clearTimeout(scheduled);
    scheduled = setTimeout(() => applyQuery(target.value), 75);
  }
  if (target.dataset.price) {
    state[target.dataset.price] = amount(target.value);
    rerender();
  }
});

document.addEventListener('change', event => {
  const input = event.target;
  if (input.id === 'voice-alternative') {
    $('voice-edit').value = voiceOptions[Number(input.value)].query;
    return;
  }
  if (input.dataset.setting === 'theme') return updateTheme(input.value);
  if (input === $('sort') || input.dataset.setting) {
    state[input.dataset.setting || 'sort'] = input.value;
    persistPreferences();
    return rerender({ resetPage: input === $('sort') });
  }
  if (Object.hasOwn(input.dataset, 'facetCategory')) state.category = input.value;
  else if (input.dataset.facet) {
    const values = state.facets[input.dataset.facet];
    if (input.checked) values.add(input.value);
    else values.delete(input.value);
  } else return;
  rerender();
});

$('search-form').addEventListener('submit', event => {
  event.preventDefault();
  applyQuery(queryInput.value, true);
});
queryInput.addEventListener('compositionend', () => applyQuery(queryInput.value));

dialog.addEventListener('close', () => {
  if (dialog.dataset.kind === 'filters') $('desktop-filters').querySelector('.filter-panel').append(filterRoot);
  if (dialog.dataset.kind === 'product' && parameters.has('product')) {
    const url = new URL(location.href);
    url.searchParams.delete('product');
    history.replaceState(null, '', url);
    parameters.delete('product');
  }
});
const desktopLayout = matchMedia('(min-width: 921px)');
desktopLayout.addEventListener('change', () => {
  if (desktopLayout.matches && dialog.open && dialog.dataset.kind === 'filters') dialog.close();
});

async function loadCatalogue() {
  if (ready) return;
  $('result-count').textContent = 'Loading products…';
  $('empty').hidden = true;
  try {
    const response = await fetch('./catalogue.json');
    if (!response.ok) throw new Error(`Catalogue returned ${response.status}`);
    catalogue = prepareProducts(await response.json());
    byId = new Map(catalogue.map(product => [product.id, product]));
    state.saved = new Set([...state.saved].filter(id => byId.has(id)));
    state.compare = new Set([...state.compare].filter(id => byId.has(id)));
    facetValues = Object.fromEntries(facetKeys.map(key => [
      key, [...new Set(catalogue.flatMap(product => product.fields[key]))].sort((a, b) => a.localeCompare(b, 'en'))
    ]));
    for (const key of facetKeys) state.facets[key] = new Set([...state.facets[key]].filter(value => facetValues[key].includes(value)));
    initializeFilters();
    ready = true;
    queryInput.value = state.query;
    render();
    const linked = byId.get(parameters.get('product'));
    if (linked) openDetail(linked);
  } catch (error) {
    $('result-count').textContent = 'Catalogue unavailable';
    $('empty').hidden = false;
    $('empty').innerHTML = '<h3>The catalogue could not load</h3><p>Check your connection and try again.</p><button type="button" class="control" data-action="retry">Try again</button>';
    console.error(error);
  }
}

setIcons();
updateTheme();
queryInput.maxLength = 200;
loadCatalogue();
