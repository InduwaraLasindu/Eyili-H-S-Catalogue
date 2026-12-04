export const sortLabels = {
  relevance: 'Relevance', 'price-asc': 'Price: low to high', 'price-desc': 'Price: high to low',
  name: 'Name: A–Z', brand: 'Brand: A–Z', reference: 'Reference code', recent: 'Recently viewed',
  saved: 'Saved first', target: 'Closest to target price', variants: 'Multiple prices first', branded: 'Known brands first'
};

export const displayDefaults = {
  highContrast: false, textSize: 'normal', calmMotion: false, dataSaver: false, featured: true,
  batch: 12, loading: 'manual', crop: false, highlights: false, brands: true,
  sticky: false, group: false
};

export const toolDefaults = {
  ...displayDefaults, shortcuts: true, searchMode: 'all', explain: false, personalSearch: false, remember: true,
  target: 2000, correction: true, review: false, speak: false, seconds: 12, available: false,
  compareMode: 'all'
};

export const filterDefaults = { priceType: '', sourceType: '', branded: false, requireAll: false };
export const bands = [
  { label: 'Below Rs. 500', min: null, max: 499 },
  { label: 'Rs. 500–999', min: 500, max: 999 },
  { label: 'Rs. 1,000–1,999', min: 1000, max: 1999 },
  { label: 'Rs. 2,000 and above', min: 2000, max: null }
];

export function safeAmount(value) {
  if (value === '' || value == null || typeof value === 'boolean') return null;
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 && price <= 1_000_000_000 ? price : null;
}

export function readAdvanced(params) {
  const priceType = params.get('priceType') || '';
  const sourceType = params.get('sourceType') || '';
  return {
    priceType: ['single', 'variants'].includes(priceType) ? priceType : '',
    sourceType: ['png', 'jpeg'].includes(sourceType) ? sourceType : '',
    branded: params.get('knownBrand') === '1',
    requireAll: params.get('allValues') === '1'
  };
}

export function matchesAdvanced(product, state, workspace) {
  if (state.compareOnly && !state.compare.has(product.id)) return false;
  const collection = workspace.collections.find(entry => entry.id === state.collection);
  if (collection && !collection.items.includes(product.id)) return false;
  if (state.sharedList && !state.sharedList.has(product.id)) return false;
  if (workspace.hidden.includes(product.id) !== state.hiddenOnly) return false;
  const { priceType, sourceType, branded } = state.advanced;
  if (branded && !product.brand) return false;
  if (priceType && (priceType === 'variants') !== Boolean(product.maxPrice)) return false;
  if (sourceType && !new RegExp(sourceType === 'png' ? '\\.png$' : '\\.jpe?g$', 'i').test(product.source)) return false;
  return true;
}

export function sortRefinements(products, state, workspace, prefs) {
  const recentOrder = new Map(workspace.viewed.map((id, i) => [id, i]));
  const proximity = product => Math.min(
    Math.abs(product.price - prefs.target), Math.abs((product.maxPrice || product.price) - prefs.target)
  );
  const modes = {
    reference: (a, b) => a.id.localeCompare(b.id),
    recent: (a, b) => (recentOrder.get(a.id) ?? Infinity) - (recentOrder.get(b.id) ?? Infinity),
    saved: (a, b) => Number(state.saved.has(b.id)) - Number(state.saved.has(a.id)),
    target: (a, b) => proximity(a) - proximity(b),
    variants: (a, b) => Number(Boolean(b.maxPrice)) - Number(Boolean(a.maxPrice)),
    branded: (a, b) => Number(Boolean(b.brand)) - Number(Boolean(a.brand))
  };
  if (modes[state.sort]) products.sort(modes[state.sort]);
  return products;
}

export function toCSV(rows) {
  return rows.map(row => row.map(cell => {
    let value = String(cell ?? '');
    if (/^[\t\r\n]|^\s*[=+\-@]/.test(value)) value = "'" + value;
    return '"' + value.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}

const records = value => Array.isArray(value) ? value : [];
const string = (value, length) => typeof value === 'string' ? value.trim().slice(0, length) : '';
// Preserve links and personal data for listings merged into an existing product.
const mergedProductIds = new Map([['041', '008'], ['018', '138'], ['164', '043']]);
export const canonicalProductId = id => mergedProductIds.get(id) ?? id;
export const createId = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);

export function sanitizeWorkspace(source, validId = id => /^\d{3,6}$/.test(id)) {
  const obj = source && typeof source === 'object' ? source : {};
  const ids = value => [...new Set(records(value).map(canonicalProductId).filter(id => typeof id === 'string' && validId(id)))].slice(0, 800);
  const named = (value, mapper) => records(value).slice(0, 100).flatMap(item => {
    const name = string(item?.name, 60);
    if (!name) return [];
    const id = string(item.id, 80);
    return [{ id: /^[a-z0-9-]+$/i.test(id) ? id : createId(), name, ...mapper(item) }];
  });
  const notes = {};
  const noteEntries = Object.entries(obj.notes && typeof obj.notes === 'object' ? obj.notes : {});
  for (const [id, value] of noteEntries.filter(([id]) => validId(canonicalProductId(id))).slice(0, 800)) {
    const productId = canonicalProductId(id);
    const previous = notes[productId];
    const note = string(value?.note, 800);
    const tags = records(value?.tags).map(tag => string(tag, 32)).filter(Boolean);
    notes[productId] = {
      note: [...new Set([previous?.note, note].filter(Boolean))].join('\n\n').slice(0, 800),
      tags: [...new Set([...(previous?.tags || []), ...tags])].slice(0, 12)
    };
  }
  return {
    collections: named(obj.collections, item => ({ items: ids(item.items) })),
    searches: named(obj.searches, item => ({ queryString: string(item.queryString, 2500) })),
    history: [...new Set(records(obj.history).map(value => string(value, 200)).filter(Boolean))].slice(0, 20),
    viewed: ids(obj.viewed).slice(0, 24),
    hidden: ids(obj.hidden),
    notes
  };
}

export function mergeWorkspaces(current, incoming) {
  const byId = (a, b) => [...new Map([...a, ...b].map(item => [item.id, item])).values()].slice(0, 100);
  return {
    collections: byId(current.collections, incoming.collections.map(item => {
      const existing = current.collections.find(list => list.id === item.id);
      return { ...item, items: [...new Set([...(existing?.items || []), ...item.items])] };
    })),
    searches: byId(current.searches, incoming.searches),
    notes: { ...current.notes, ...incoming.notes },
    history: [...new Set([...incoming.history, ...current.history])].slice(0, 20),
    viewed: [...new Set([...incoming.viewed, ...current.viewed])].slice(0, 24),
    hidden: [...new Set([...current.hidden, ...incoming.hidden])]
  };
}
