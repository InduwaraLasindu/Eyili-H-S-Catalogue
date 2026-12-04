import { canonicalProductId, createId, mergeWorkspaces, safeAmount, sanitizeWorkspace, toCSV } from './catalogue-tools.js?v=20261204-12';
import { cachePhotos, clearPhotos, photoCount, registerOffline } from './offline.js?v=20261204-12';

const tabs = ['Search', 'Filters', 'Discover', 'Lists', 'View', 'Voice', 'Data', 'Help'];
const searchModes = { all: 'All words and related terms', any: 'Any word', exact: 'Exact words' };
const priceTypes = { '': 'Any', variants: 'Multiple prices', single: 'One price' };
const formats = { '': 'Any', png: 'PNG', jpeg: 'JPEG' };
const comparisonModes = { all: 'All fields', different: 'Differences', common: 'In common' };

export function createToolsUI(ctx) {
  const { $, state, prefs, dialog, escape: esc, selectedOption, price, money, thumb, categories } = ctx;
  let activePanel = 'Search';
  let removedCollection = null;
  let organizerId = '';
  let installPrompt = null;
  let cachedCount = null;
  let offlineReady = false;
  let usingCache = false;
  let downloading = false;

  const disabled = value => value ? ' disabled' : '';
  const button = (label, action, arg = '', off = false, description = '') =>
    '<button type="button" class="control" data-extra="' + action + '" data-arg="' + esc(arg) + '"'
    + (description ? ' aria-label="' + esc(description) + '"' : '') + disabled(off) + '>' + esc(label) + '</button>';
  const productButton = (product, label) => product
    ? '<button class="control" type="button" data-product="' + product.id + '">' + esc(label || product.name) + '</button>' : '';
  const group = (title, content) => '<section class="tool-group"><h3>' + esc(title) + '</h3>' + content + '</section>';
  const controls = content => '<div class="tool-controls">' + content + '</div>';
  const optionMarkup = (options, value) => Object.entries(options)
    .map(([key, label]) => selectedOption(key, label, String(value))).join('');
  const field = (key, label, options, config = {}) => {
    const fieldType = config.fieldType || 'toolpref';
    const value = config.value ?? prefs[key];
    const attr = 'data-' + fieldType + '="' + key + '" aria-label="' + esc(label) + '"';
    const control = options ? '<select ' + attr + '>' + optionMarkup(options, value) + '</select>'
      : '<input type="checkbox" ' + attr + (value ? ' checked' : '') + '>';
    return '<label class="tool-setting">' + esc(label) + control + '</label>';
  };
  const labelInput = (id, label, value = '') => '<input type="text" id="' + id + '" maxlength="60" aria-label="'
    + esc(label) + '" placeholder="' + esc(label) + '" value="' + esc(value) + '">';
  const itemList = ids => ids.map(id => ctx.byId.get(id)).filter(Boolean);
  const members = list => itemList(list.items);
  const productRef = product => 'EY-' + product.id;
  const resultText = items => items.map(product => productRef(product) + ' · ' + product.name + ' · ' + price(product)).join('\n');

  function feedback(message) {
    const host = $('tool-status') || $('modal-feedback');
    if (dialog.open) {
      const status = host || document.createElement('p');
      status.id = host?.id || 'modal-feedback';
      status.setAttribute('role', 'status');
      status.classList.add('tool-help');
      status.textContent = message;
      if (!host) $('dialog-body').prepend(status);
    } else ctx.notify(message);
  }

  function headingChoice(key, label, options) {
    return field(key, label, options, {fieldType: 'advanced', value: state.advanced[key]});
  }

  function namedRow(item, type, actions) {
    const id = type + '-' + item.id;
    return '<div class="tool-row">' + labelInput(id, type === 'list' ? 'Collection name' : 'Saved search name', item.name)
      + button('Rename', type + '-rename', item.id, false, 'Rename ' + item.name) + actions + '</div>';
  }

  function searchPanel() {
    const savedRows = ctx.workspace.searches.map(item => namedRow(item, 'search',
      button('Run', 'search-run', item.id, false, 'Run ' + item.name) + button('Delete', 'search-delete', item.id, false, 'Delete ' + item.name)
    )).join('');
    const recent = ctx.workspace.history.map((query, index) =>
      '<div class="tool-row"><strong>' + esc(query) + '</strong>' + button('Run', 'history-run', index, false, 'Run ' + query)
      + button('Remove', 'history-remove', index, false, 'Remove ' + query) + '</div>'
    ).join('');
    return group('Search matching',
      field('searchMode', 'Match mode', searchModes) + field('explain', 'Show match explanations')
      + field('personalSearch', 'Include personal notes and tags')
      + '<div class="tool-row"><label for="target-price">Target price (LKR)</label>'
      + '<input type="number" inputmode="numeric" min="0" id="target-price" value="' + esc(prefs.target) + '">'
      + button('Sort by target', 'target-sort') + '</div>'
      + '<p class="tool-help">Try <code>"stainless steel"</code>, <code>kettle -portable</code>, <code>brand:nexon</code>, <code>category:"Home &amp; tools"</code>, or <code>Rs. 1950</code>.</p>'
    ) + group('Saved searches', '<div class="tool-row">' + labelInput('search-name', 'Name this search')
      + button('Save current search', 'search-save') + '</div>' + savedRows
    ) + group('Search history', field('remember', 'Remember searches')
      + (recent || '<p class="tool-help">Submitted searches appear here.</p>')
      + (recent ? controls(button('Clear history', 'history-clear')) : ''));
  }

  function filterPanel() {
    return group('More filters',
      headingChoice('priceType', 'Price type', priceTypes) + headingChoice('sourceType', 'Original image format', formats)
      + headingChoice('branded', 'Known brands only') + headingChoice('requireAll', 'Require all values in each group')
      + field('available', 'Show available options only')
    ) + group('Price bands', controls(ctx.bands.map((band, index) => button(band.label, 'band', index)).join('')))
      + controls(button('Reset filters', 'filter-reset') + button('Undo filter reset', 'filter-undo', '', !ctx.undoFilters)
        + button('Show results', 'back-results'));
  }

  function discoveryPanel() {
    const records = ctx.results;
    const counts = new Map();
    for (const product of records) counts.set(product.category, (counts.get(product.category) || 0) + 1);
    const ranked = [...counts].sort((a, b) => b[1] - a[1]);
    const brands = new Set(records.map(product => product.brand).filter(Boolean)).size;
    const prices = ctx.bands.map(({ min, max }) => records.filter(product =>
      (min === null || product.price >= min) && (max === null || product.price <= max)
    ).length);
    const maxCount = Math.max(1, ...prices);
    const viewed = itemList(ctx.workspace.viewed);
    return group('Explore products', controls(button('Random match', 'random-match', '', !records.length)
      + button('Random catalogue product', 'random-all') + button('Cheapest match', 'cheapest', '', !records.length)
      + button('Highest price', 'highest', '', !records.length) + button('Add results to compare', 'compare-bulk', '', !records.length || state.compare.size >= 3)
    )) + group('Recently viewed', controls(
      productButton(viewed[0], 'Last viewed') + button('Clear viewed history', 'viewed-clear', '', !viewed.length)
    ) + controls(viewed.map(product => productButton(product)).join('')
    )) + group('Current results', '<p>' + records.length + ' products · ' + brands + ' known brands</p>'
      + controls(ranked.map(([key, count]) => button(categories[key] + ' (' + count + ')', 'category', key)).join(''))
      + '<div class="tool-group price-distribution" aria-label="Starting price distribution">'
      + ctx.bands.map((band, index) => '<button type="button" class="control" data-extra="band" data-arg="' + index + '" aria-label="'
        + esc(band.label + ', ' + prices[index] + ' products') + '"><span>' + esc(band.label) + '</span><meter min="0" max="'
        + maxCount + '" value="' + prices[index] + '"></meter><span>' + prices[index] + '</span></button>').join('') + '</div>');
  }

  function listPanel() {
    const rows = ctx.workspace.collections.map(list => namedRow(list, 'list',
      '<small>' + list.items.length + ' products</small>'
      + button('Browse', 'list-open', list.id, false, 'Browse ' + list.name)
      + button('Share', 'list-share', list.id, false, 'Share ' + list.name)
      + button('CSV', 'list-csv', list.id, false, 'Export ' + list.name + ' CSV')
      + button('Print', 'list-print', list.id, false, 'Print ' + list.name)
      + button('Delete', 'list-delete', list.id, false, 'Delete ' + list.name)
    )).join('');
    return group('Personal collections', '<div class="tool-row">' + labelInput('new-list', 'New collection name')
      + button('Create collection', 'list-create') + '</div>' + rows
      + (removedCollection ? controls(button('Undo list deletion', 'list-undo')) : '')
    ) + group('Hidden items', controls(button('Hidden products (' + ctx.workspace.hidden.length + ')', 'hidden-open')));
  }

  function viewPanel() {
    return group('Results layout',
      field('view', 'Product view', {grid:'Grid', list:'List', table:'Table'}, {fieldType:'setting',value:state.view})
      + field('batch', 'Results per batch', {12:'12', 24:'24', 48:'48'})
      + field('loading', 'Result loading', {manual:'Load more', auto:'Auto-load', pages:'Pages'})
      + field('group', 'Group by category') + field('sticky', 'Keep result controls visible')
      + field('highlights', 'Show highlights on grid cards') + field('brands', 'Show brand labels')
      + field('crop', 'Crop images to fill') + field('featured', 'Show featured products')
      + field('dataSaver', 'Data saver') + '<small>Data saver omits images from result cards and featured products.</small>'
    ) + group('Reading and motion',
      field('textSize', 'Text size', {normal:'Normal', large:'Large', largest:'Largest'})
      + field('highContrast', 'High contrast') + field('calmMotion', 'Reduce motion')
      + controls(button('Theme and language', 'settings') + button('Reset display settings', 'display-reset')));
  }

  function voicePanel() {
    return group('Recognition options',
      field('correction', 'Sound-alike correction')
      + field('review', 'Voice results', {false:'Search automatically', true:'Review first'})
      + field('speak', 'Read out voice results')
      + field('seconds', 'Maximum listening time', {6:'6 seconds', 12:'12 seconds', 20:'20 seconds'})
      + controls(button('Start voice search', 'start-voice')
        + button('Search last voice query', 'repeat-voice', '', !ctx.lastVoiceQuery)
        + button('Voice language', 'settings'))
    ) + group('Example commands', controls(['kettle', 'kettle under two thousand rupees', 'one point eight litre kettle', 'blue water bottle'].map(query => button(query, 'example', query)).join(''))
      + '<small>Tap the microphone again to finish. You can review the transcript or switch to keyboard dictation.</small>');
  }

  function dataPanel() {
    return group('Results exports', controls(button('Results CSV', 'results-csv', '', !ctx.results.length)
      + button('Print results', 'results-print', '', !ctx.results.length) + button('Copy results', 'results-copy', '', !ctx.results.length)
    )) + group('Personal backup', controls(button('Download backup', 'backup-export') + button('Import backup', 'backup-picker'))
      + '<input id="backup-file" type="file" accept="application/json,.json" hidden>'
      + '<small>Import merges lists, favorites and notes. Imported versions take precedence for the same note or saved search.</small>'
    ) + group('Offline and installation',
      '<p>' + (offlineReady ? 'Offline service enabled.' : 'Offline service is unavailable or still starting.') + '</p>'
      + '<p id="photo-count">Cached images: ' + (cachedCount === null ? 'unavailable' : cachedCount + ' of ' + ctx.all.length) + '</p>'
      + controls(button('Download all images', 'photos-get', '', !offlineReady || downloading || !navigator.onLine)
        + button('Clear offline images', 'photos-clear', '', !offlineReady || downloading)
        + (installPrompt ? button('Install catalogue', 'install') : ''))
      + '<p class="tool-help">To install, use the browser menu’s Install app or Add to Home Screen command when available.</p>');
  }

  function helpPanel() {
    return group('Keyboard commands',
      field('shortcuts', 'Enable keyboard shortcuts') + '<ul><li><kbd>/</kbd> Search products</li><li><kbd>F</kbd> Find a filter</li>'
      + '<li><kbd>S</kbd> Toggle saved products</li><li><kbd>?</kbd> Open this panel</li></ul>'
      + controls(button('Focus search', 'focus-search') + button('Find filters', 'focus-filters') + button('Show saved products', 'show-saved'))
    ) + group('Catalogue help', '<p class="tool-help">Search by name, details, or reference code. Your collections and notes stay in this browser unless you export them.</p>'
      + '<a href="https://github.com/InduwaraLasindu/Eyili-H-S-Catalogue/blob/main/FEATURES.md" target="_blank" rel="noopener">Feature guide and verification steps ↗</a>');
  }

  const panels = {
    Search: searchPanel, Filters: filterPanel, Discover: discoveryPanel, Lists: listPanel,
    View: viewPanel, Voice: voicePanel, Data: dataPanel, Help: helpPanel
  };

  function openPanel(panel = activePanel) {
    activePanel = tabs.includes(panel) ? panel : 'Search';
    const tabBar = '<nav class="tools-tabs" aria-label="Catalogue tools">'
      + tabs.map(name => '<button type="button" class="control" data-panel="' + name + '" aria-pressed="'
        + (name === activePanel) + '">' + name + '</button>').join('') + '</nav>';
    ctx.openDialog('tools', 'Catalogue tools', tabBar + '<div class="tools-panel">' + panels[activePanel]()
      + '<p id="tool-status" class="tool-help" role="status"></p></div>');
    if (activePanel === 'Data') updatePhotoCount();
  }

  function detailControls(product) {
    const position = ctx.results.findIndex(item => item.id === product.id);
    const before = position > 0 ? ctx.results[position - 1] : null;
    const after = position >= 0 ? ctx.results[position + 1] : null;
    const note = ctx.workspace.notes[product.id];
    const features = product.fields.feature;
    return '<div class="detail-navigation">' + productButton(before, '← Previous product') + productButton(after, 'Next product →') + '</div>'
      + '<section class="related"><h3>Product tools</h3><p class="tool-help">Reference ' + productRef(product) + '</p>'
      + (note?.tags.length ? '<p class="tool-help">Your tags: ' + esc(note.tags.join(', ')) + '</p>' : '')
      + '<div class="detail-utilities">' + button('Copy reference', 'copy-reference', product.id)
      + button('Zoom image', 'zoom', product.id) + button('Copy summary', 'copy-summary', product.id)
      + button('Copy price', 'copy-price', product.id) + button('Print product', 'product-print', product.id)
      + (product.brand ? button('Browse ' + product.brand, 'product-brand', product.id) : '')
      + button('Organize', 'organize', product.id) + '</div>'
      + (features.length ? '<label class="tool-setting">Browse by feature <select data-detail-feature><option value="">Choose a feature</option>'
        + optionMarkup(Object.fromEntries(features.map(value => [value, value])), '') + '</select></label>' : '') + '</section>';
  }

  function openOrganize(product) {
    if (!product) return;
    organizerId = product.id;
    const note = ctx.workspace.notes[product.id];
    const hidden = ctx.workspace.hidden.includes(product.id);
    const checkboxes = ctx.workspace.collections.map(list => '<label class="tool-setting">'
      + esc(list.name) + '<input type="checkbox" data-member="' + esc(list.id) + '"'
      + (list.items.includes(product.id) ? ' checked' : '') + '></label>').join('');
    ctx.openDialog('organize', 'Organize ' + product.name,
      '<div class="tools-panel">' + group('Collections', checkboxes || '<p class="tool-help">Create a collection in Tools → Lists.</p>')
      + group('Your notes and tags', '<label for="personal-note">Note</label><textarea id="personal-note" maxlength="800">'
        + esc(note?.note || '') + '</textarea><label for="personal-tags">Tags separated by commas</label>'
        + '<input id="personal-tags" type="text" maxlength="320" value="' + esc(note?.tags.join(', ') || '') + '">'
        + controls(button('Save notes and tags', 'notes-save', product.id))
      ) + controls(button(hidden ? 'Restore product' : 'Hide product', 'hide-toggle', product.id)) + '</div>',
      productButton(product, 'Back to product'));
  }

  function openZoom(product) {
    ctx.openDialog('zoom', 'Product artwork', '<div class="tool-controls"><label for="zoom-size">Zoom</label>'
      + '<input id="zoom-size" type="range" min="100" max="300" step="25" value="100"></div>'
      + '<div class="detail-zoom" tabindex="0" aria-label="Scrollable product image"><img src="' + thumb(product)
      + '" alt="' + esc(product.name) + ' artwork"></div>', productButton(product, 'Back to product'));
  }

  const comparisonRows = [
    ['Price', price],
    ['Brand', product => product.brand || '—'],
    ['Category', product => categories[product.category]],
    ['Colors', product => [...product.colors].sort().join(', ') || '—'],
    ['Materials', product => [...product.materials].sort().join(', ') || '—'],
    ['Highlights', product => product.highlights.join(' · ')]
  ];

  function openComparison() {
    const items = itemList([...state.compare]);
    if (!items.length) {
      ctx.openDialog('compare', 'Compare products', '<p>Use Compare on up to three product cards to see their prices and features side by side.</p>');
      return;
    }
    const matchType = prefs.compareMode;
    const rows = comparisonRows.filter(([, value]) => {
      if (items.length < 2 || matchType === 'all') return true;
      const unique = new Set(items.map(value)).size;
      return matchType === 'different' ? unique > 1 : unique === 1 && value(items[0]) !== '—';
    });
    const low = Math.min(...items.map(item => item.price));
    const sum = items.reduce((total, item) => total + item.price, 0);
    const max = items.reduce((total, item) => total + (item.maxPrice || item.price), 0);
    const header = items.map((product, index) => '<th scope="col"><img src="' + thumb(product) + '" width="440" height="440" alt="">'
      + productButton(product)
      + '<div class="compare-column-actions">' + button('←', 'move-left', product.id, index === 0, 'Move ' + product.name + ' left')
      + button('→', 'move-right', product.id, index === items.length - 1, 'Move ' + product.name + ' right')
      + '<button class="text-button" type="button" data-uncompare="' + product.id + '" aria-label="Remove ' + esc(product.name)
      + ' from comparison">Remove</button></div></th>').join('');
    const bodyRows = rows.map(([label, value]) => '<tr><th scope="row">' + esc(label) + '</th>'
      + items.map(product => '<td>' + esc(value(product)) + '</td>').join('') + '</tr>').join('');
    const diffRow = '<tr><th scope="row">Above lowest starting price</th>'
      + items.map(product => '<td>' + money(product.price - low) + '</td>').join('') + '</tr>';
    ctx.openDialog('compare', 'Compare products', '<div class="compare-tools"><label>Fields <select data-toolpref="compareMode" aria-label="Fields">'
      + optionMarkup(comparisonModes, matchType) + '</select></label>' + button('Share comparison', 'compare-share')
      + button('CSV', 'compare-csv') + button('Print', 'compare-print') + button('Show compared items', 'compare-scope')
      + '</div><div class="compare-scroll" tabindex="0" aria-label="Side-by-side product details"><table class="compare-table"><thead>'
      + '<tr><th scope="col">Product</th>' + header + '</tr></thead><tbody>' + bodyRows + (matchType === 'all' ? diffRow : '')
      + '</tbody></table></div>' + (!rows.length ? '<p class="tool-help">No fields in this view.</p>' : '')
      + '<p class="compare-summary">Combined price: <strong>' + money(sum) + (max !== sum ? '–' + money(max) : '') + '</strong></p>',
      '<button type="button" class="control" data-action="clear-comparison">Clear comparison</button><button type="button" class="control" data-action="close">Done</button>');
  }

  function closeAndBrowse(scope = {}) {
    if (dialog.open) dialog.close();
    ctx.clearScopes();
    ctx.clearFilters(false);
    Object.assign(state, scope);
    ctx.applyQuery('', true, false);
  }

  function runQuery(query) {
    if (dialog.open) dialog.close();
    ctx.applyQuery(query, true);
  }

  function createNamed(list, input, entry) {
    const name = $(input)?.value.trim().slice(0, 60);
    if (!name) return feedback('Enter a name.');
    if (list.length >= 100) return feedback('Remove an existing entry before adding another.');
    list.push({ id: createId(), name, ...entry });
    ctx.persistWorkspace();
    openPanel();
  }

  function rename(list, input, id) {
    const name = $(input)?.value.trim().slice(0, 60);
    const entry = list.find(item => item.id === id);
    if (!name || !entry) return feedback('Enter a name.');
    entry.name = name;
    ctx.persistWorkspace();
    ctx.render();
    openPanel();
  }

  function remove(listName, id) {
    const item = ctx.workspace[listName].find(entry => entry.id === id);
    if (!item) return;
    if (listName === 'collections') removedCollection = { item, wasActive: state.collection === id };
    ctx.workspace[listName] = ctx.workspace[listName].filter(entry => entry.id !== id);
    if (state.collection === id) state.collection = '';
    ctx.persistWorkspace();
    ctx.rerender();
    openPanel();
  }

  function productsRows(items) {
    return [['Reference', 'Product', 'Brand', 'Category', 'Price (LKR)', 'Maximum price (LKR)', 'Highlights'],
      ...items.map(product => [productRef(product), product.name, product.brand, categories[product.category],
        product.price, product.maxPrice || product.price, product.highlights.join(' · ')])];
  }

  function download(content, name, format) {
    const url = URL.createObjectURL(new Blob([content], { type: format }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    feedback('Download prepared.');
  }

  function downloadProducts(items, filename) {
    download('\ufeff' + toCSV(productsRows(items)), filename, 'text/csv;charset=utf-8');
  }

  function printProducts(items, title, summary = '') {
    const headers = ['Reference', 'Product', 'Brand', 'Price', 'Highlights'];
    const rows = items.map(product => [productRef(product), product.name, product.brand || '—', price(product), product.highlights.join(' · ')]);
    $('print-area').innerHTML = '<h1>' + esc(title) + '</h1>' + (summary ? '<p>' + esc(summary) + '</p>' : '')
      + '<table><thead><tr>' + headers.map(label => '<th>' + label + '</th>').join('') + '</tr></thead><tbody>'
      + rows.map(row => '<tr>' + row.map(value => '<td>' + esc(value) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
    document.body.classList.add('printing');
    const restore = () => document.body.classList.remove('printing');
    window.addEventListener('afterprint', restore, { once: true });
    try { window.print(); } catch { restore(); feedback('Printing is unavailable in this browser.'); }
  }

  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      feedback('Copied.');
    } catch {
      window.prompt('Copy this text', value);
    }
  }

  function shareList(items, name) {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('ids', items.map(product => product.id).join(','));
    url.searchParams.set('list', name);
    return copy(url.href);
  }

  function updateCompare(list) {
    state.compare = new Set(list);
    ctx.saveLocal('compare', list);
    ctx.render();
  }

  function moveComparison(id, direction) {
    const ids = [...state.compare];
    const original = ids.indexOf(id);
    const target = original + direction;
    if (original < 0 || target < 0 || target >= ids.length) return;
    [ids[original], ids[target]] = [ids[target], ids[original]];
    updateCompare(ids);
    openComparison();
  }

  async function readBackup(file) {
    if (!file) return;
    if (file.size > 1_000_000) return feedback('Choose a catalogue backup smaller than 1 MB.');
    try {
      const decoded = JSON.parse(await file.text());
      if (decoded.version !== 1 || !decoded.workspace || typeof decoded.workspace !== 'object') throw new Error('Unknown format');
      const incoming = sanitizeWorkspace(decoded.workspace, id => ctx.byId.has(id));
      ctx.workspace = mergeWorkspaces(ctx.workspace, incoming);
      if (Array.isArray(decoded.saved)) {
        state.saved = new Set([...state.saved, ...decoded.saved.map(canonicalProductId).filter(id => ctx.byId.has(id))]);
        ctx.saveLocal('saved', [...state.saved]);
      }
      if (Array.isArray(decoded.compare)) updateCompare([...new Set([...state.compare, ...decoded.compare.map(canonicalProductId).filter(id => ctx.byId.has(id))])].slice(0, 3));
      ctx.refreshTools();
      feedback('Backup merged.');
    } catch {
      feedback('That file could not be read as an Eyili catalogue backup.');
    }
  }

  function updateOnline() {
    const banner = $('offline-status');
    banner.hidden = navigator.onLine && !usingCache;
    banner.textContent = navigator.onLine
      ? 'Viewing the cached catalogue.'
      : 'Offline · Search and saved data are available.';
    if (dialog.open && dialog.dataset.kind === 'tools' && activePanel === 'Data') {
      const downloadAction = dialog.querySelector('[data-extra="photos-get"]');
      if (downloadAction) downloadAction.disabled = !offlineReady || !navigator.onLine || downloading;
    }
  }

  async function updatePhotoCount() {
    cachedCount = await photoCount();
    const status = $('photo-count');
    if (status) status.textContent = 'Cached images: ' + (cachedCount === null ? 'unavailable' : cachedCount + ' of ' + ctx.all.length);
  }

  async function startOffline(cached) {
    usingCache = cached;
    updateOnline();
    offlineReady = await registerOffline();
    updateOnline();
  }

  async function downloadPhotos() {
    if (downloading) return;
    downloading = true;
    updateOnline();
    const clearAction = dialog.querySelector('[data-extra="photos-clear"]');
    if (clearAction) clearAction.disabled = true;
    try {
      const failed = await cachePhotos(ctx.all, (count, total) => {
        const status = $('photo-count');
        if (status) status.textContent = 'Caching images: ' + count + ' of ' + total;
      });
      feedback(failed ? failed + ' images could not be saved. You can retry.' : 'All catalogue images are available offline.');
    } catch {
      feedback('Offline image storage is unavailable.');
    } finally {
      downloading = false;
      if (clearAction) clearAction.disabled = false;
      updateOnline();
      updatePhotoCount();
    }
  }

  window.addEventListener('online', () => { usingCache = false; updateOnline(); });
  window.addEventListener('offline', updateOnline);
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    if (dialog.open && dialog.dataset.kind === 'tools' && activePanel === 'Data') openPanel('Data');
  });

  const actions = {
    'target-sort': () => {
      const value = safeAmount($('target-price').value);
      if (value === null) return feedback('Enter a valid target price.');
      prefs.target = value;
      state.sort = 'target';
      ctx.persistPreferences();
      ctx.refreshTools();
      feedback('Results sorted by closest price to ' + money(value) + '.');
    },
    'search-save': () => {
      const url = ctx.sharedUrl();
      if (state.savedOnly) url.searchParams.set('saved', '1');
      if (state.hiddenOnly) url.searchParams.set('hidden', '1');
      createNamed(ctx.workspace.searches, 'search-name', { queryString: url.search });
    },
    'search-rename': id => rename(ctx.workspace.searches, 'search-' + id, id),
    'search-run': id => ctx.applySearchSnapshot(ctx.workspace.searches.find(item => item.id === id)?.queryString || ''),
    'search-delete': id => remove('searches', id),
    'history-run': index => runQuery(ctx.workspace.history[index] || ''),
    'history-remove': index => { ctx.workspace.history.splice(Number(index), 1); ctx.persistWorkspace(); openPanel(); },
    'history-clear': () => { ctx.workspace.history = []; ctx.persistWorkspace(); openPanel(); },
    'filter-reset': () => { ctx.clearFilters(); openPanel('Filters'); },
    'filter-undo': () => { ctx.restoreFilters(); openPanel('Filters'); },
    'back-results': () => { dialog.close(); ctx.scrollToProducts(); },
    band: index => {
      const band = ctx.bands[index];
      if (!band) return;
      state.min = band.min;
      state.max = band.max;
      dialog.close();
      ctx.rerender();
      ctx.scrollToProducts();
    },
    category: key => { state.category = key; dialog.close(); ctx.rerender(); ctx.scrollToProducts(); },
    'random-match': () => ctx.openDetail(ctx.results[Math.floor(Math.random() * ctx.results.length)]),
    'random-all': () => {
      const visible = ctx.all.filter(product => !ctx.workspace.hidden.includes(product.id));
      if (visible.length) ctx.openDetail(visible[Math.floor(Math.random() * visible.length)]);
      else feedback('All products are hidden.');
    },
    cheapest: () => ctx.openDetail([...ctx.results].sort((a,b) => a.price - b.price)[0]),
    highest: () => ctx.openDetail([...ctx.results].sort((a,b) => (b.maxPrice || b.price) - (a.maxPrice || a.price))[0]),
    'viewed-clear': () => { ctx.workspace.viewed = []; ctx.persistWorkspace(); ctx.render(); openPanel(); },
    'compare-bulk': () => {
      const list = [...new Set([...state.compare, ...ctx.results.map(product => product.id)])].slice(0, 3);
      updateCompare(list);
      openComparison();
    },
    'list-create': () => createNamed(ctx.workspace.collections, 'new-list', { items: [] }),
    'list-rename': id => rename(ctx.workspace.collections, 'list-' + id, id),
    'list-open': id => closeAndBrowse({ collection: id }),
    'list-delete': id => remove('collections', id),
    'list-undo': () => {
      if (!removedCollection) return;
      ctx.workspace.collections.push(removedCollection.item);
      if (removedCollection.wasActive && !state.collection && !state.sharedList) state.collection = removedCollection.item.id;
      removedCollection = null;
      ctx.persistWorkspace();
      ctx.rerender();
      openPanel();
    },
    'list-share': id => withList(id, list => shareList(members(list), list.name)),
    'list-csv': id => withList(id, list => downloadProducts(members(list), 'eyili-collection.csv')),
    'list-print': id => withList(id, list => printProducts(members(list), list.name)),
    'hidden-open': () => closeAndBrowse({ hiddenOnly: true }),
    'display-reset': () => {
      Object.assign(prefs, ctx.displayDefaults);
      state.view = 'grid';
      state.density = 'comfortable';
      ctx.updateTheme('system');
      ctx.persistPreferences();
      ctx.refreshTools();
      openPanel('View');
    },
    settings: ctx.openSettings,
    'start-voice': () => { dialog.close(); ctx.startVoice(); },
    'repeat-voice': () => runQuery(ctx.lastVoiceQuery),
    example: runQuery,
    'focus-search': () => { dialog.close(); $('search-input').focus(); },
    'focus-filters': () => { dialog.close(); document.querySelector('[data-skip-filters]').click(); },
    'show-saved': () => closeAndBrowse({ savedOnly: true }),
    organize: id => openOrganize(ctx.byId.get(id)),
    zoom: id => openZoom(ctx.byId.get(id)),
    'notes-save': id => {
      ctx.workspace.notes[id] = {
        note: $('personal-note').value.trim().slice(0, 800),
        tags: [...new Set($('personal-tags').value.split(',').map(tag => tag.trim().slice(0, 32)).filter(Boolean))].slice(0, 12)
      };
      ctx.persistWorkspace();
      ctx.refreshTools();
      feedback('Notes and tags saved.');
    },
    'hide-toggle': id => {
      const hidden = ctx.workspace.hidden.includes(id);
      ctx.workspace.hidden = hidden ? ctx.workspace.hidden.filter(value => value !== id) : [...ctx.workspace.hidden, id];
      ctx.persistWorkspace();
      ctx.rerender();
      openOrganize(ctx.byId.get(id));
      feedback(hidden ? 'Product restored.' : 'Product moved to Hidden products.');
    },
    'copy-reference': id => copy(productRef(ctx.byId.get(id))),
    'copy-summary': id => {
      const product = ctx.byId.get(id);
      copy(resultText([product]) + '\n' + product.highlights.join('\n'));
    },
    'copy-price': id => copy(price(ctx.byId.get(id))),
    'product-print': id => {
      const product = ctx.byId.get(id);
      printProducts([product], product.name);
    },
    'product-brand': id => {
      const product = ctx.byId.get(id);
      if (!product?.brand) return;
      closeAndBrowse();
      state.facets.brand.add(product.brand);
      ctx.rerender();
    },
    'move-left': id => moveComparison(id, -1),
    'move-right': id => moveComparison(id, 1),
    'compare-share': () => {
      const url = new URL(location.pathname, location.origin);
      url.searchParams.set('compare', [...state.compare].join(','));
      copy(url.href);
    },
    'compare-scope': () => closeAndBrowse({ compareOnly: true }),
    'compare-csv': () => downloadProducts(itemList([...state.compare]), 'eyili-comparison.csv'),
    'compare-print': () => printProducts(itemList([...state.compare]), 'Product comparison'),
    'results-csv': () => downloadProducts(ctx.results, 'eyili-results.csv'),
    'results-print': () => printProducts(ctx.results, 'Catalogue results', ctx.results.length + ' products'),
    'results-copy': () => copy(resultText(ctx.results)),
    'backup-export': () => download(JSON.stringify({
      version: 1, workspace: ctx.workspace, saved: [...state.saved], compare: [...state.compare]
    }, null, 2), 'eyili-backup.json', 'application/json'),
    'backup-picker': () => $('backup-file').click(),
    'photos-get': downloadPhotos,
    'photos-clear': async () => {
      try { await clearPhotos(); await updatePhotoCount(); feedback('Cached images cleared.'); }
      catch { feedback('Offline image storage is unavailable.'); }
    },
    install: async () => {
      if (installPrompt) {
        const prompt = installPrompt;
        installPrompt = null;
        await prompt.prompt();
        if (dialog.open && activePanel === 'Data') openPanel('Data');
      }
    }
  };

  function withList(id, callback) {
    const list = ctx.workspace.collections.find(item => item.id === id);
    if (list) callback(list);
  }

  function click(target) {
    const { panel, extra, arg } = target.dataset;
    if (panel) { openPanel(panel); return true; }
    if (!Object.hasOwn(actions, extra)) return false;
    actions[extra](arg);
    return true;
  }

  function change(input) {
    const { toolpref, advanced, member, detailFeature } = input.dataset;
    if (Object.hasOwn(prefs, toolpref)) {
      const value = input.type === 'checkbox' ? input.checked
        : typeof prefs[toolpref] === 'number' ? Number(input.value)
          : typeof prefs[toolpref] === 'boolean' ? input.value === 'true' : input.value;
      prefs[toolpref] = value;
      if (toolpref === 'available') for (const control of document.querySelectorAll('[data-toolpref="available"]')) control.checked = value;
      ctx.refreshTools({ resetPage: ['batch', 'loading', 'searchMode', 'personalSearch'].includes(toolpref) });
      if (toolpref === 'compareMode') openComparison();
      return true;
    }
    if (Object.hasOwn(state.advanced, advanced)) {
      state.advanced[advanced] = input.type === 'checkbox' ? input.checked : input.value;
      ctx.rerender();
      return true;
    }
    if (member) {
      withList(member, list => {
        const items = new Set(list.items);
        if (input.checked) items.add(organizerId);
        else items.delete(organizerId);
        list.items = [...items];
        ctx.persistWorkspace();
        ctx.render();
      });
      return true;
    }
    if (Object.hasOwn(input.dataset, 'detailFeature')) {
      if (input.value) {
        closeAndBrowse();
        state.facets.feature.add(input.value);
        ctx.rerender();
      }
      return true;
    }
    if (input.id === 'backup-file') {
      readBackup(input.files?.[0]);
      input.value = '';
      return true;
    }
    return false;
  }

  dialog.addEventListener('input', event => {
    if (event.target.id === 'zoom-size') dialog.querySelector('.detail-zoom').style.setProperty('--zoom', event.target.value + '%');
  });

  return { openPanel, openComparison, detailControls, click, change, startOffline };
}
