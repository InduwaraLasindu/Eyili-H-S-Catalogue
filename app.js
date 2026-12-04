import { createScreensaver } from './screensaver.js?v=20261204-11';
import { createToolsUI } from './tools-ui.js?v=20261204-11';
import { bands, canonicalProductId, displayDefaults, filterDefaults, matchesAdvanced, readAdvanced, sanitizeWorkspace, sortLabels, sortRefinements, toolDefaults } from './catalogue-tools.js?v=20261204-11';
import { createSpeechSession, voiceCandidates } from './voice.js?v=20261204-11';
import { categories, originalBase, pricePresets, step } from './catalogue.config.js?v=20261204-11';
import { explainMatch, facetKeys, facets, matchesFilters, normalize, planSearch, prepareProducts, searchProducts, sortMatches } from './search.js?v=20261204-11';
import { bagName, packingBags, packingEnabled, productBagLabel, productBags } from './packing.js?v=20261204-11';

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
  down: '<path d="M12 4v15m-6-6 6 6 6-6"/>',
  screensaver: '<rect x="2" y="3" width="20" height="15" rx="1.5"/><path d="M8 22h8m-4-4v4"/><circle cx="12" cy="10.5" r="4"/><path d="M12 8v2.5l1.5 1"/>',
  qr: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4h-3m-4 0v-3m7-4h-1"/><path d="M6 6h1m10 0h1M6 17h1"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
  moon: '<path d="M20.8 15.1A8.7 8.7 0 0 1 8.9 3.2a9 9 0 1 0 11.9 11.9Z"/>',
  amoled: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M9.5 18.5h5"/><circle cx="12" cy="10" r="2.2" fill="currentColor" stroke="none"/>' 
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
const sorts = Object.keys(sortLabels);
const catalogueUrl = 'https://induwaralasindu.github.io/Eyili-H-S-Catalogue/';
const themeOptions = { system: 'System', light: 'Light', dark: 'Dark', amoled: 'AMOLED Black' };
const themeColors = { light: '#f2eddf', dark: '#211e19', amoled: '#000000' };
const themeCycle = { light: 'dark', dark: 'amoled', amoled: 'light' };
const languages = { 'en-US': 'English (US)', 'en-LK': 'English (Sri Lanka)', 'en-GB': 'English (UK)', 'si-LK': 'Sinhala', 'ta-LK': 'Tamil' };
const parameters = new URLSearchParams(location.search);
const preferences = readLocal('preferences', {});
const screensaverDelays = { '0': 'Off', '1': '1 minute', '5': '5 minutes', '10': '10 minutes' };
const toolPrefs = { ...toolDefaults, ...readLocal('tools', {}) };
let workspace = sanitizeWorkspace(readLocal('workspace', {}));
if (['all', 'any', 'exact'].includes(parameters.get('mode'))) toolPrefs.searchMode = parameters.get('mode');
const readProductIds = value => new Set((value || '').split(',').filter(id => /^\d{3,6}$/.test(id)).map(canonicalProductId));
const readBag = value => packingBags.has(value) ? value : '';
const linkCompare = [...readProductIds(parameters.get('compare'))].slice(0, 3);
const sharedIds = parameters.has('ids') ? readProductIds(parameters.get('ids')) : null;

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
  bag: readBag(parameters.get('bag')),
  query: (parameters.get('q') || '').slice(0, 200),
  category: Object.hasOwn(categories, parameters.get('category')) ? parameters.get('category') : '',
  sort: sorts.includes(initialSort) ? initialSort : 'relevance',
  min: amount(parameters.get('min')),
  max: amount(parameters.get('max')),
  facets: Object.fromEntries(facetKeys.map(key => [key, new Set(parameters.getAll(key))])),
  saved: new Set(Array.isArray(savedData) ? savedData.map(canonicalProductId) : []),
  savedOnly: false,
  compare: new Set(linkCompare.length ? linkCompare : Array.isArray(compareData) ? [...new Set(compareData.map(canonicalProductId))].slice(0, 3) : []),
  collection: '', compareOnly: false, hiddenOnly: false, sharedList: sharedIds,
  listName: (parameters.get('list') || 'Shared list').slice(0, 60),
  advanced: readAdvanced(parameters),
  page: 1,
  view: ['list', 'table'].includes(preferences.view) ? preferences.view : 'grid',
  density: preferences.density === 'compact' ? 'compact' : 'comfortable',
  screensaverMinutes: Object.hasOwn(screensaverDelays, preferences.screensaverMinutes) ? String(preferences.screensaverMinutes) : '5',
  lang: Object.hasOwn(languages, preferences.lang) ? preferences.lang : 'en-US',
  limit: [12, 24, 48].includes(toolPrefs.batch) ? toolPrefs.batch : step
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
let voiceScopeFallback = false;
const voiceSettings = toolPrefs;
const themeMedia = matchMedia('(prefers-color-scheme: dark)');
let themeChoice = 'system';
try { themeChoice = localStorage.getItem('eyili:theme') || 'system'; }
catch { /* Use system appearance when local storage is unavailable. */ }

let scheduled;
let rankedQuery;
let rankedMatches = [];
let queryPlan = planSearch('');
let filterLookup = '';
let undoFilters = null;
let loader;
let results = [];
let ready = false;

function selectedOption(value, label, current) {
  return `<option value="${escape(value)}"${value === current ? ' selected' : ''}>${escape(label)}</option>`;
}

function persistPreferences() {
  const { sort, view, density, lang, screensaverMinutes } = state;
  saveLocal('preferences', { sort, view, density, lang, screensaverMinutes });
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
    <input type="search" class="facet-search" id="facet-search" placeholder="Find a filter option" aria-label="Find a filter option">
    <div class="facet-search-tools"><label class="facet-row"><input type="checkbox" data-toolpref="available"${toolPrefs.available ? ' checked' : ''}> Available only</label></div>
    <button type="button" class="control facet-tools-button" data-panel="Filters">More filters</button>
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
    ${facetKeys.map(key => `<details class="filter-group"${key === 'brand' ? ' open' : ''}><summary>${facets[key].label}</summary><div class="facet-options"><button type="button" class="text-button" data-clear-facet="${key}" aria-label="Clear ${facets[key].label.toLowerCase()}">Clear group</button>${options(key, facetValues[key])}</div></details>`).join('')}`;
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
      if (state.advanced.requireAll && ![...state.facets[key]].every(value => product.fields[key].includes(value))) continue;
      for (const val of product.fields[key]) counts.set(val, (counts.get(val) || 0) + 1);
    }
    for (const control of filterRoot.querySelectorAll(`[data-facet="${key}"]`)) {
      const count = counts.get(control.value) ?? 0;
      control.checked = state.facets[key].has(control.value);
      control.parentElement.querySelector('small').textContent = count;
      control.parentElement.classList.toggle('unavailable', !count);
    }
  }
  for (const row of filterRoot.querySelectorAll('.facet-row:has([data-facet],[data-facet-category])')) {
    const checked = row.querySelector('input').checked;
    const label = row.querySelector('span').textContent.toLowerCase();
    const count = Number(row.querySelector('small').textContent);
    row.hidden = Boolean((toolPrefs.available && !count && !checked) || (filterLookup && !label.includes(filterLookup) && !checked));
  }
  if (filterLookup) {
    for (const group of filterRoot.querySelectorAll('details')) {
      if (group.querySelector('.facet-row:not([hidden])')) group.open = true;
    }
  }
  const lookup = $('facet-search');
  if (lookup && lookup !== document.activeElement) lookup.value = filterLookup;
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
  if (state.bag) entries.push(['bag', '', bagName(state.bag)]);
  if (state.min !== null) entries.push(['min', '', 'From ' + money(state.min)]);
  if (state.max !== null) entries.push(['max', '', 'Up to ' + money(state.max)]);
  for (const key of facetKeys) for (const value of state.facets[key]) entries.push([key, value, value]);
  const named = workspace.collections.find(list => list.id === state.collection);
  if (named || state.sharedList) entries.push(['collection', '', named?.name || state.listName]);
  if (state.compareOnly) entries.push(['compare', '', 'Compared items']);
  if (state.hiddenOnly) entries.push(['hidden', '', 'Hidden products']);
  if (state.advanced.priceType) entries.push(['priceType', '', state.advanced.priceType === 'variants' ? 'Multiple prices' : 'One price']);
  if (state.advanced.sourceType) entries.push(['sourceType', '', state.advanced.sourceType.toUpperCase()]);
  if (state.advanced.branded) entries.push(['branded', '', 'Known brands only']);
  if (state.advanced.requireAll) entries.push(['requireAll', '', 'Require all facet values']);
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

function highlightedTitle(product) {
  const terms = [...queryPlan.terms, ...queryPlan.filters.phrases].filter(word => word.length >= 2);
  if (!terms.length) return escape(product.name);
  const literals = terms.map(word => word.replace(/[.*+?^$(){}|\[\]\\]/g, '\\$&'));
  const match = new RegExp('(' + literals.join('|') + ')', 'gi');
  return product.name.split(match).map((part, index) =>
    index % 2 ? '<mark class="lookup-mark">' + escape(part) + '</mark>' : escape(part)
  ).join('');
}

function bagBadge(product) {
  const label = productBagLabel(product.id);
  return label ? '<small class="product-bag">' + escape(label) + '</small>' : '';
}

function card(product, index) {
  const brand = product.brand || 'Brand not shown';
  return `
    <article class="product-card">
      <div class="card-meta"><span class="card-category">${escape(categories[product.category])}</span><span class="price">${price(product)}</span></div>
      ${toolPrefs.dataSaver ? '' : `<img class="card-image" src="${thumb(product)}" alt="" width="440" height="440" loading="${index < 3 ? 'eager' : 'lazy'}" decoding="async">`}
      <div class="card-content">
        <h3><button class="card-open" type="button" data-product="${product.id}">${highlightedTitle(product)}</button></h3>
        <p class="card-bylines">${escape(brand)}</p>
        ${bagBadge(product)}
        ${toolPrefs.explain && state.query ? '<p class="match-note">' + escape(explainMatch(product, queryPlan, toolPrefs.personalSearch ? workspace.notes[product.id] : null)) + '</p>' : ''}
        <p class="card-highlight">${escape(product.highlights.slice(0, 2).join(' · '))}</p>
        <div class="card-tools">${productTools(product)}</div>
      </div>
    </article>`;
}

function renderPagination() {
  const pages = $('result-pages');
  const more = $('pagination').querySelector('[data-action="more"]');
  const size = toolPrefs.batch;
  const total = Math.max(1, Math.ceil(results.length / size));
  const pagesMode = toolPrefs.loading === 'pages';
  const shown = Math.min(results.length, pagesMode ? state.page * size : state.limit);
  const start = pagesMode ? (state.page - 1) * size + 1 : 1;
  $('visible-count').textContent = (pagesMode ? 'Showing ' + start + '–' : 'Showing ') + shown + ' of ' + results.length + ' products';
  $('pagination').hidden = !results.length;
  more.hidden = pagesMode || results.length <= shown;
  pages.hidden = !pagesMode || total === 1;
  if (!pages.hidden) {
    pages.innerHTML = '<button class="control" type="button" data-page="' + (state.page - 1) + '"' + (state.page === 1 ? ' disabled' : '') + '>Previous page</button>'
      + '<select aria-label="Results page" id="result-page">'
      + Array.from({ length: total }, (_, i) => selectedOption(String(i + 1), 'Page ' + (i + 1), String(state.page))).join('')
      + '</select><button class="control" type="button" data-page="' + (state.page + 1) + '"' + (state.page === total ? ' disabled' : '') + '>Next page</button>';
  }
  loader?.disconnect();
  if (toolPrefs.loading === 'auto' && results.length > shown && 'IntersectionObserver' in window) {
    loader ||= new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && toolPrefs.loading === 'auto' && state.limit < results.length && !dialog.open) {
        state.limit += toolPrefs.batch;
        render();
      }
    }, { rootMargin: '120px' });
    loader.observe($('pagination'));
  }
}

function renderResultList() {
  const start = toolPrefs.loading === 'pages' ? (state.page - 1) * toolPrefs.batch : 0;
  const end = toolPrefs.loading === 'pages' ? start + toolPrefs.batch : state.limit;
  const visible = results.slice(start, end);
  const groups = toolPrefs.group ? [...new Set(visible.map(product => product.category))] : [];
  const header = (key, table) => table
    ? '<tr id="group-' + key + '" class="group-heading"><th scope="rowgroup" colspan="4">' + escape(categories[key]) + '</th></tr>'
    : '<h3 id="group-' + key + '" class="group-heading" tabindex="-1">' + escape(categories[key]) + '</h3>';
  const table = state.view === 'table';
  const template = table ? product => '<tr><td><button class="card-open" type="button" data-product="' + product.id + '">' + highlightedTitle(product)
    + '</button>' + bagBadge(product) + '</td><td>' + escape(product.brand || '—') + '</td><td>' + price(product)
    + '</td><td><div class="card-tools">' + productTools(product) + '</div></td></tr>' : card;
  const markup = groups.length ? groups.map(key => header(key, table) + visible.filter(product => product.category === key).map(template).join('')).join('') : visible.map(template).join('');
  const grid = $('result-grid');
  grid.innerHTML = table && visible.length
    ? '<div class="product-table-wrap" tabindex="0" aria-label="Products table"><table class="catalogue-table"><thead><tr><th scope="col">Product</th><th scope="col">Brand</th><th scope="col">Price</th><th scope="col">Actions</th></tr></thead><tbody>' + markup + '</tbody></table></div>'
    : markup;
  if (visible.length && !toolPrefs.calmMotion && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const animation of grid.getAnimations()) animation.cancel();
    grid.animate([{ opacity: .9 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
  }
  $('group-links').hidden = groups.length <= 1;
  $('group-links').innerHTML = groups.map(key => '<a href="#group-' + key + '">' + escape(categories[key]) + '</a>').join('');
}

function refreshSuggestions() {
  const prefix = normalize(queryInput.value);
  const suggest = prefix.length >= 2 && !/["-]|:/.test(queryInput.value) ? catalogue
    .filter(product => product.title.includes(prefix) && !workspace.hidden.includes(product.id))
    .slice(0, 8).map(product => '<option value="' + escape(product.name) + '"></option>').join('') : '';
  $('search-suggestions').innerHTML = suggest;
}

function applyDisplay() {
  Object.assign(document.documentElement.dataset, {
    contrast: toolPrefs.highContrast, textSize: toolPrefs.textSize, calmMotion: toolPrefs.calmMotion,
    dataSaver: toolPrefs.dataSaver, featured: toolPrefs.featured, crop: toolPrefs.crop,
    highlights: toolPrefs.highlights, brands: toolPrefs.brands, sticky: toolPrefs.sticky,
    density: state.density
  });
  if (toolPrefs.featured && !toolPrefs.dataSaver) {
    for (const image of document.querySelectorAll('.feature-card img[data-src]')) {
      if (!image.hasAttribute('src')) image.src = image.dataset.src;
    }
  }
}

function scopeMatches(matches) {
  return matches.filter(({ product }) => (!state.bag || productBags.get(product.id)?.has(state.bag)) && matchesAdvanced(product, state, workspace));
}

function renderPacking() {
  if (!packingEnabled) return;
  $('bag-filter').value = state.bag;
  const unmatched = packingBags.get(state.bag) || [];
  $('packing-unmatched').hidden = !unmatched.length;
  $('packing-unmatched-items').innerHTML = unmatched.map(name => '<li>' + escape(name) + '</li>').join('');
}

function render() {
  if (!ready) return;
  const nextQuery = state.query.trim();
  if (rankedQuery !== nextQuery) {
    queryPlan = planSearch(nextQuery);
    rankedMatches = searchProducts(catalogue, queryPlan, { mode: toolPrefs.searchMode, personal: toolPrefs.personalSearch ? workspace.notes : {} });
    rankedQuery = nextQuery;
  }
  const scoped = scopeMatches(rankedMatches);
  results = sortRefinements(sortMatches(scoped.filter(({ product }) => matchesFilters(product, state)), state.sort), state, workspace, toolPrefs);
  state.page = Math.min(state.page, Math.max(1, Math.ceil(results.length / toolPrefs.batch)));
  updateFilters(scoped);
  renderChips();
  $('sort').value = state.sort;
  applyDisplay();
  $('result-grid').classList.toggle('list', state.view === 'list');
  $('result-grid').classList.toggle('table', state.view === 'table');
  const view = document.querySelector('[data-action="view"]');
  const alternate = state.view === 'grid' ? 'list' : state.view === 'list' ? 'table' : 'grid';
  view.setAttribute('aria-label', 'Switch to ' + alternate + ' view');
  view.innerHTML = icon(alternate === 'grid' ? 'grid' : 'list');
  $('result-count').textContent = results.length + (results.length === 1 ? ' product' : ' products');
  renderResultList();

  const empty = $('empty');
  empty.hidden = !!results.length;
  if (!results.length) {
    const message = state.min !== null && state.max !== null && state.min > state.max
      ? 'The maximum price must be at least the minimum price.'
      : state.savedOnly && !state.saved.size ? 'Tap the heart on any product to save it here.' : 'Try a shorter search or remove a filter.';
    empty.innerHTML = `<h3>${state.savedOnly && !state.saved.size ? 'Your shortlist is empty' : 'No products match'}</h3><p>${message}</p><button type="button" class="control" data-action="show-all">Show all products</button>`;
    if (voiceScopeFallback && state.query === lastVoiceQuery) {
      empty.innerHTML = '<h3>No products match these filters</h3><p>The catalogue has matches for this voice search.</p><button type="button" class="control" data-action="voice-all">Search across the catalogue</button>';
    }
  }
  renderPagination();
  renderPacking();
  syncButtons();
  if (dialog.open && dialog.dataset.kind === 'filters') {
    $('dialog-footer').querySelector('[data-action="close"]').textContent = `Show ${results.length} ${results.length === 1 ? 'product' : 'products'}`;
  }
}

function rerender({ resetPage = true } = {}) {
  if (resetPage) { state.limit = toolPrefs.batch; state.page = 1; }
  render();
}

function scrollToProducts() {
  const browse = $('browse');
  browse.focus({ preventScroll: true });
  browse.scrollIntoView({ block: 'start' });
}

function applyQuery(query, scroll = false, remember = scroll) {
  if (remember && toolPrefs.remember && query.trim()) {
    workspace.history = [query.trim().slice(0, 200), ...workspace.history.filter(value => value !== query.trim().slice(0, 200))].slice(0, 20);
    persistWorkspace();
  }
  clearTimeout(scheduled);
  state.query = query.slice(0, 200);
  if (queryInput.value !== state.query) queryInput.value = state.query;
  refreshSuggestions();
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
  if (dialog.open && dialog.dataset.kind === 'filters' && kind !== 'filters') $('desktop-filters').querySelector('.filter-panel').append(filterRoot);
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
  if (!product) return;
  dialogProduct = product.id;
  workspace.viewed = [product.id, ...workspace.viewed.filter(id => id !== product.id)].slice(0, 24);
  persistWorkspace();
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
        <div class="detail-hero-actions"><a class="detail-art-link" href="${escape(sourceUrl(product))}" target="_blank" rel="noopener">Open original artwork ↗</a>
        <a class="detail-art-link" href="${thumb(product)}" download="Eyili-${product.id}.webp">Download image</a></div>
      </figure>
      <div>
        <span class="price">${price(product)}</span>
        ${bagBadge(product)}
        <h3>Product highlights</h3>
        <ul>${product.highlights.map(item => `<li>${escape(item)}</li>`).join('')}</ul>
        <dl>${descriptionList.map(([name, value]) => `<dt>${name}</dt><dd>${escape(value)}</dd>`).join('')}</dl>
      </div>
    </div>
    ${toolsUI.detailControls(product)}
    ${similar.length ? `<section class="related"><h3>Related products</h3><div class="related-buttons">
      ${similar.map(item => `<button type="button" class="control" data-product="${item.id}">${escape(item.name)}</button>`).join('')}
    </div></section>` : ''}`,
  `<div class="card-tools">${productTools(product)}</div><button type="button" class="control" data-action="share-product">${icon('share')} Share product</button>`);
}

function openComparison() { toolsUI.openComparison(); }

function updateTheme(choice = themeChoice) {
  themeChoice = Object.hasOwn(themeOptions, choice) ? choice : 'system';
  const effective = themeChoice === 'system' ? (themeMedia.matches ? 'dark' : 'light') : themeChoice;
  document.documentElement.dataset.theme = effective;
  const control = document.querySelector('[data-action="theme"]');
  const next = themeCycle[effective];
  control.innerHTML = icon({ light: 'sun', dark: 'moon', amoled: 'amoled' }[next]);
  const label = 'Switch to ' + { light: 'light mode', dark: 'dark mode', amoled: 'AMOLED Black' }[next];
  control.setAttribute('aria-label', label);
  control.title = label;
  document.querySelector('meta[name="theme-color"]').content = themeColors[effective];
  try { localStorage.setItem('eyili:theme', themeChoice); }
  catch { /* Keep the choice for this tab. */ }
}
themeMedia.addEventListener('change', () => { if (themeChoice === 'system') updateTheme(); });

function openSettings() {
  openDialog('settings', 'Catalogue settings', `
    <div class="settings-form">
      <label>Theme <select data-setting="theme" aria-label="Theme">${Object.entries(themeOptions).map(([key, name]) => selectedOption(key, name, themeChoice)).join('')}</select></label>
      <label>Product view <select data-setting="view">${selectedOption('grid', 'Grid', state.view)}${selectedOption('list', 'List', state.view)}${selectedOption('table', 'Table', state.view)}</select></label>
      <label>Grid spacing <select data-setting="density">${selectedOption('comfortable', 'Comfortable', state.density)}${selectedOption('compact', 'Compact', state.density)}</select></label>
      <label>Screensaver starts after <select data-setting="screensaverMinutes" aria-label="Screensaver starts after">${Object.entries(screensaverDelays).map(([key, label]) => selectedOption(key, label, state.screensaverMinutes)).join('')}</select></label>
      <label>Voice language <select data-setting="lang">${Object.entries(languages).map(([value, title]) => selectedOption(value, title, state.lang)).join('')}</select></label>
      <p>Preferences and saved products stay in this browser. Voice recognition uses your browser’s speech service where supported.</p>
    </div>`, '<button type="button" class="control" data-action="close">Done</button>');
}

function openFilters() {
  openDialog('filters', 'Filter products', '', `<button type="button" class="control" data-action="reset">Reset filters</button><button type="button" class="control action-button" data-action="close">Show ${results.length} products</button>`);
  $('dialog-body').append(filterRoot);
}

function clearFilters(allowUndo = true) {
  if (allowUndo) undoFilters = {
    category: state.category, bag: state.bag, min: state.min, max: state.max, advanced: { ...state.advanced },
    facets: Object.fromEntries(facetKeys.map(key => [key, new Set(state.facets[key])]))
  };
  state.advanced = { ...filterDefaults };
  filterLookup = '';
  state.category = '';
  state.bag = '';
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
  if (toolPrefs.searchMode !== 'all') url.searchParams.set('mode', toolPrefs.searchMode);
  if (state.advanced.priceType) url.searchParams.set('priceType', state.advanced.priceType);
  if (state.advanced.sourceType) url.searchParams.set('sourceType', state.advanced.sourceType);
  if (state.advanced.branded) url.searchParams.set('knownBrand', '1');
  if (state.advanced.requireAll) url.searchParams.set('allValues', '1');
  if (state.sort === 'target') url.searchParams.set('target', toolPrefs.target);
  if (state.category) url.searchParams.set('category', state.category);
  if (state.bag) url.searchParams.set('bag', state.bag);
  if (state.sort !== 'relevance') url.searchParams.set('sort', state.sort);
  for (const key of moneyOptions) if (state[key] !== null) url.searchParams.set(key, state[key]);
  for (const key of facetKeys) for (const value of state.facets[key]) url.searchParams.append(key, value);
  const list = workspace.collections.find(item => item.id === state.collection);
  const scoped = list?.items || (state.sharedList ? [...state.sharedList] : null) || (state.compareOnly ? [...state.compare] : null);
  if (scoped) {
    url.searchParams.set('ids', scoped.join(','));
    url.searchParams.set('list', list?.name || (state.compareOnly ? 'Comparison items' : state.listName));
  }
  return url;
}

async function share(product) {
  const url = sharedUrl(product);
  try {
    if (navigator.share) {
      await navigator.share({ title: product ? byId.get(product).name : 'Eyili Home and Style catalogue', url: url.href });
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

function openCatalogueQr() {
  openDialog('catalogue-qr', 'Catalogue QR code',
    '<section class="catalogue-qr"><img src="./catalogue-qr.png" width="492" height="492" alt="QR code for the Eyili Home and Style catalogue">'
    + '<p>Scan with your phone camera to open the catalogue.</p><a href="' + catalogueUrl + '">Open the catalogue</a>'
    + '<input id="qr-link" class="qr-link" type="url" value="' + catalogueUrl + '" aria-label="Catalogue link" readonly hidden>'
    + '<p id="qr-feedback" class="tool-help" role="status" hidden></p></section>',
    '<a class="control" href="./catalogue-qr.png" download="eyili-catalogue-qr.png">Download QR</a>'
    + '<button type="button" class="control" data-action="copy-catalogue-url">Copy link</button>'
  );
}

async function copyCatalogueUrl() {
  try {
    await navigator.clipboard.writeText(catalogueUrl);
    const feedback = $('qr-feedback');
    if (feedback) { feedback.hidden = false; feedback.textContent = 'Catalogue link copied.'; }
  } catch {
    const field = $('qr-link');
    if (field) { field.hidden = false; field.focus(); field.select(); }
  }
}

function voiceStatus(message) {
  $('voice-status').textContent = message;
  $('voice-status').hidden = !message;
}

const voiceControl = action => document.querySelector('[data-action="' + action + '"]');
const voiceErrors = {
  'not-allowed': 'Microphone permission was denied. Allow it in your browser and try again.',
  'service-not-allowed': 'This browser has disabled speech recognition. Try keyboard dictation or type your search.',
  'audio-capture': 'No working microphone was found. Check your input device or use keyboard dictation.',
  network: 'The speech service could not connect. Try again, or use keyboard dictation in the search box.',
  'language-not-supported': 'Your browser could not recognize the selected language. Try another voice language.',
  'start-timeout': 'The microphone did not start. Check for a permission prompt or try again.',
  'start-failed': 'Voice search could not start. Try again or use keyboard dictation.',
  'no-match': 'The browser could not make out those words. Try a product name or a shorter phrase.',
  'no-speech': 'No speech was detected. Try again and wait for the listening prompt.',
  timeout: 'Voice search did not finish. Try a shorter phrase.'
};

function voiceMatchOptions() {
  return { mode: toolPrefs.searchMode, personal: toolPrefs.personalSearch ? workspace.notes : {} };
}

function applyVoiceResult(query, choice) {
  const value = query.trim().slice(0, 200);
  if (!value) { voiceStatus('Enter the product or details you want to search for.'); return; }
  if (dialog.open && dialog.dataset.kind === 'voice-review') dialog.close();
  lastVoiceQuery = value;
  voiceScopeFallback = searchProducts(catalogue, planSearch(value), voiceMatchOptions())
    .some(({ product }) => !workspace.hidden.includes(product.id));
  applyQuery(value, true);
  const interpreted = choice && choice.raw.toLowerCase() !== value.toLowerCase();
  const count = results.length + (results.length === 1 ? ' product.' : ' products.');
  voiceStatus((interpreted ? 'Heard “' + choice.raw + '”. Searched for “' + value + '”.' : 'Heard “' + value + '”.') + ' ' + count);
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
    '<div class="voice-review"><label>Recognition alternatives<select id="voice-alternative" aria-label="Recognition alternatives">'
    + voiceOptions.map((entry, index) => selectedOption(String(index), entry.query + ' · ' + entry.count + ' catalogue matches', '0')).join('')
    + '</select></label><label>Search text<input id="voice-edit" maxlength="200" value="' + escape(voiceOptions[0].query) + '"></label></div>',
    '<button type="button" class="control" data-action="retry-voice">Try again</button><button type="button" class="control action-button" data-action="apply-voice">Search</button>'
  );
}

function onVoiceComplete({ final, interim, reason }) {
  recognition = null;
  $('voice-button').setAttribute('aria-pressed', 'false');
  $('voice-button').setAttribute('aria-label', 'Voice search');
  voiceControl('cancel-voice').hidden = true;
  if (reason === 'cancelled') { voiceStatus('Voice search cancelled.'); return; }

  const incomplete = Boolean(interim);
  const transcripts = incomplete
    ? [{ transcript: [final[0]?.transcript, interim].filter(Boolean).join(' ') }, ...final]
    : final;
  voiceOptions = voiceCandidates(transcripts, catalogue, voiceSettings.correction, voiceMatchOptions());
  if (!voiceOptions.length && transcripts[0]?.transcript?.trim()) {
    const raw = transcripts[0].transcript.trim().slice(0, 200);
    voiceOptions = [{ query: raw, raw, count: 0 }];
  }

  voiceControl('retry-voice').hidden = false;
  voiceControl('voice-keyboard').hidden = false;
  voiceControl('voice-language').hidden = reason !== 'language-not-supported';
  if (!voiceOptions.length) {
    voiceStatus(voiceErrors[reason] || 'The browser’s voice service stopped. Try again or use keyboard dictation.');
    return;
  }

  voiceControl('review-voice').hidden = false;
  const best = voiceOptions[0];
  if (voiceSettings.review || incomplete || !best.count) {
    voiceStatus(incomplete ? 'Only part of that was recognized. Check the text before searching.'
      : best.count ? 'Review or edit the transcript before searching.'
        : 'No catalogue products clearly match this transcript. Try a shorter phrase or edit the text.');
    reviewVoice();
  } else {
    voiceControl('retry-voice').hidden = true;
    voiceControl('voice-keyboard').hidden = true;
    applyVoiceResult(best.query, best);
  }
}

function startVoice() {
  if (!ready) { voiceStatus('The catalogue is still loading. Try voice search again in a moment.'); return; }
  if (recognition) { recognition.stop(); return; }
  if (dialog.open && dialog.dataset.kind === 'voice-review') dialog.close();
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech || !window.isSecureContext) {
    voiceStatus('Voice search is unavailable in this browser. Use keyboard dictation or type your search.');
    voiceControl('voice-keyboard').hidden = false;
    queryInput.focus();
    return;
  }
  for (const action of ['review-voice', 'retry-voice', 'voice-keyboard', 'voice-language']) voiceControl(action).hidden = true;
  try {
    recognition = createSpeechSession(Speech, {
      language: state.lang, seconds: voiceSettings.seconds, onStatus: voiceStatus, onComplete: onVoiceComplete
    });
  } catch {
    onVoiceComplete({ final: [], interim: '', reason: 'start-failed' });
    return;
  }
  $('voice-button').setAttribute('aria-pressed', 'true');
  $('voice-button').setAttribute('aria-label', 'Stop listening and use transcript');
  voiceControl('cancel-voice').hidden = false;
  recognition.start();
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
  if ((state.savedOnly && key === 'saved') || state.sort === 'saved' || state.compareOnly) rerender({ resetPage: false });
  else syncButtons();
  if (dialog.open && dialog.dataset.kind === 'compare') openComparison();
}

const actions = {
  theme: () => updateTheme(themeCycle[document.documentElement.dataset.theme]),
  'catalogue-qr': openCatalogueQr,
  screensaver: () => {
    recognition?.cancel();
    screensaver.open();
  },
  'copy-catalogue-url': copyCatalogueUrl,
  'cancel-voice': () => recognition?.cancel(),
  'retry-voice': startVoice,
  'voice-keyboard': () => queryInput.focus(),
  'voice-language': openSettings,
  'voice-all': () => {
    clearScopes();
    clearFilters();
    applyQuery(lastVoiceQuery, true, false);
  },
  'review-voice': reviewVoice,
  'apply-voice': () => applyVoiceResult($('voice-edit').value, voiceOptions[Number($('voice-alternative').value)]),
  'clear-search': () => { applyQuery(''); queryInput.focus(); },
  'show-all': () => { clearScopes(); applyQuery(''); clearFilters(); scrollToProducts(); },
  tools: () => toolsUI.openPanel('Search'),
  'results-top': () => { $('results-tools').focus({preventScroll:true}); $('results-tools').scrollIntoView({block:'start'}); },
  reset: () => clearFilters(),
  saved: () => { state.savedOnly = !state.savedOnly; rerender(); scrollToProducts(); },
  compare: openComparison,
  'clear-comparison': () => { state.compare.clear(); saveLocal('compare', []); syncButtons(); openComparison(); },
  settings: openSettings,
  filters: openFilters,
  voice: startVoice,
  view: () => { state.view = state.view === 'grid' ? 'list' : state.view === 'list' ? 'table' : 'grid'; persistPreferences(); rerender({ resetPage: false }); },
  close: () => dialog.close(),
  'share-search': () => share(),
  'share-product': () => share(dialogProduct),
  more: () => {
    const next = results[state.limit]?.id;
    state.limit += toolPrefs.batch;
    render();
    if (next) $('result-grid').querySelector('[data-product="' + next + '"]')?.focus();
  },
  retry: loadCatalogue
};

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.action === 'voice') return startVoice();
  if (data.action === 'retry') return loadCatalogue();
  if (data.action === 'theme') return actions.theme();
  if (!ready && !['catalogue-qr', 'copy-catalogue-url', 'close'].includes(data.action)) return;
  if (ready && toolsUI.click(button)) return;
  if (data.action) return actions[data.action]?.();
  if (data.page) {
    state.page = Number(data.page);
    render();
    actions['results-top']();
    return;
  }
  if (data.clearFacet) {
    state.facets[data.clearFacet].clear();
    return rerender();
  }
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
    if (data.remove === 'collection') { state.collection = ''; state.sharedList = null; }
    else if (data.remove === 'compare') state.compareOnly = false;
    else if (data.remove === 'hidden') state.hiddenOnly = false;
    else if (Object.hasOwn(filterDefaults, data.remove)) state.advanced[data.remove] = filterDefaults[data.remove];
    else if (data.remove === 'saved') state.savedOnly = false;
    else if (data.remove === 'category') state.category = '';
    else if (data.remove === 'bag') state.bag = '';
    else if (moneyOptions.includes(data.remove)) state[data.remove] = null;
    else state.facets[data.remove]?.delete(data.value);
    rerender();
    $('active-filters').querySelector('button')?.focus();
  }
});

document.addEventListener('input', event => {
  const target = event.target;
  if (target.id === 'facet-search') { filterLookup = target.value.toLowerCase().trim(); updateFilters(scopeMatches(rankedMatches)); }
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
  if (toolsUI.change(input)) return;
  if (input.id === 'result-page') {
    state.page = Number(input.value);
    render();
    $('result-page').focus();
    return;
  }
  if (input.id === 'bag-filter') { state.bag = readBag(input.value); return rerender(); }
  if (input.id === 'voice-alternative') {
    $('voice-edit').value = voiceOptions[Number(input.value)].query;
    return;
  }
  if (input.dataset.setting === 'theme') return updateTheme(input.value);
  if (input.dataset.setting === 'screensaverMinutes' && Object.hasOwn(screensaverDelays, input.value)) {
    state.screensaverMinutes = input.value;
    persistPreferences();
    screensaver.resetIdle();
    return;
  }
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
  if (parameters.has('product') && ['product', 'organize', 'zoom'].includes(dialog.dataset.kind)) {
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
    const response = await fetch('./catalogue.json?v=20261204-11');
    if (!response.ok) throw new Error(`Catalogue returned ${response.status}`);
    catalogue = prepareProducts(await response.json());
    $('sort').innerHTML = Object.entries(sortLabels).map(([key, name]) => selectedOption(key, name, state.sort)).join('');
    byId = new Map(catalogue.map(product => [product.id, product]));
    const linkedTarget = amount(parameters.get('target'));
    if (linkedTarget !== null) toolPrefs.target = linkedTarget;
    workspace = sanitizeWorkspace(workspace, id => byId.has(id));
    state.saved = new Set([...state.saved].filter(id => byId.has(id)));
    state.compare = new Set([...state.compare].filter(id => byId.has(id)));
    facetValues = Object.fromEntries(facetKeys.map(key => [
      key, [...new Set(catalogue.flatMap(product => product.fields[key]))].sort((a, b) => a.localeCompare(b, 'en'))
    ]));
    for (const key of facetKeys) state.facets[key] = new Set([...state.facets[key]].filter(value => facetValues[key].includes(value)));
    initializeFilters();
    if (packingEnabled) {
      $('bag-filter').innerHTML = selectedOption('', 'All bags', state.bag)
        + [...packingBags.keys()].map(number => selectedOption(number, bagName(number), state.bag)).join('');
      $('packing-filter').hidden = false;
    }
    ready = true;
    screensaver.resetIdle();
    queryInput.value = state.query;
    render();
    const linked = byId.get(canonicalProductId(parameters.get('product')));
    if (linked) openDetail(linked);
    else if (linkCompare.length && state.compare.size) openComparison();
    toolsUI.startOffline(response.headers.get('X-Eyili-Cached') === '1');
  } catch (error) {
    $('result-count').textContent = 'Catalogue unavailable';
    $('empty').hidden = false;
    $('empty').innerHTML = '<h3>The catalogue could not load</h3><p>Check your connection and try again.</p><button type="button" class="control" data-action="retry">Try again</button>';
    console.error(error);
  }
}

function persistWorkspace() { saveLocal('workspace', workspace); }
function refreshTools({ resetPage = true } = {}) {
  rankedQuery = undefined;
  saveLocal('tools', toolPrefs);
  rerender({ resetPage });
}
function clearScopes() {
  state.collection = '';
  state.sharedList = null;
  state.savedOnly = false;
  state.compareOnly = false;
  state.hiddenOnly = false;
}
function applySearchSnapshot(queryString) {
  const params = new URLSearchParams(queryString);
  clearScopes();
  state.bag = readBag(params.get('bag'));
  state.category = Object.hasOwn(categories, params.get('category')) ? params.get('category') : '';
  state.min = amount(params.get('min'));
  state.max = amount(params.get('max'));
  state.advanced = readAdvanced(params);
  state.savedOnly = params.get('saved') === '1';
  state.hiddenOnly = params.get('hidden') === '1';
  state.sort = sorts.includes(params.get('sort')) ? params.get('sort') : 'relevance';
  toolPrefs.searchMode = ['any','exact'].includes(params.get('mode')) ? params.get('mode') : 'all';
  if (amount(params.get('target')) !== null) toolPrefs.target = amount(params.get('target'));
  if (params.has('ids')) {
    state.sharedList = new Set([...readProductIds(params.get('ids'))].filter(id => byId.has(id)));
    state.listName = (params.get('list') || 'Shared list').slice(0, 60);
  }
  for (const key of facetKeys) state.facets[key] = new Set(params.getAll(key).filter(value => facetValues[key].includes(value)));
  if (dialog.open) dialog.close();
  rankedQuery = undefined;
  applyQuery(params.get('q') || '', true);
}
const toolsUI = createToolsUI({
  $, state, prefs: toolPrefs, dialog, escape, icon, selectedOption, price, money, thumb, categories, displayDefaults, bands,
  get results() { return results; }, get all() { return catalogue; }, get byId() { return byId; },
  get workspace() { return workspace; }, set workspace(value) { workspace = value; persistWorkspace(); },
  get currentProduct() { return byId.get(dialogProduct); }, get lastVoiceQuery() { return lastVoiceQuery; },
  get undoFilters() { return undoFilters; },
  restoreFilters() { if (undoFilters) { Object.assign(state, undoFilters); undoFilters = null; rerender(); } },
  openDialog, openDetail, openFilters, openSettings, updateTheme, notify, applyQuery, render, rerender, refreshTools, persistWorkspace,
  persistPreferences, clearFilters, clearScopes, applySearchSnapshot, sharedUrl, scrollToProducts, saveLocal, reviewVoice, startVoice
});

const screensaver = createScreensaver({
  dialog: $('screensaver'),
  getProducts: () => {
    const hidden = new Set(workspace.hidden);
    return catalogue.filter(product => !hidden.has(product.id)).sort((a, b) => a.rank - b.rank);
  },
  getIdleDelay: () => Number(state.screensaverMinutes) * 60000,
  isBusy: () => !ready || dialog.open || Boolean(recognition),
  openProduct: openDetail,
  imageUrl: thumb,
  price,
  category: product => categories[product.category],
  showImages: () => !toolPrefs.dataSaver
});

document.querySelector('[data-skip-filters]').addEventListener('click', event => {
  if (!ready) return;
  event.preventDefault();
  if (desktopLayout.matches) $('facet-search').focus();
  else openFilters();
});
document.addEventListener('keydown', event => {
  if (!ready || !toolPrefs.shortcuts || dialog.open || screensaver.isOpen() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
      || event.target.closest?.('input, select, textarea, [contenteditable]')) return;
  const action = { '/': () => queryInput.focus(), '?': () => toolsUI.openPanel('Help'), f: () => desktopLayout.matches ? $('facet-search').focus() : openFilters(), s: actions.saved }[event.key];
  if (action) { event.preventDefault(); action(); }
});
setIcons();
applyDisplay();
updateTheme();
queryInput.maxLength = 200;
loadCatalogue();
