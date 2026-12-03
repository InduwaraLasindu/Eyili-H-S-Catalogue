const photoCache = 'eyili-catalogue-photos-v1';
const photoPattern = /\/assets\/\d{3,6}\.webp$/;

export async function registerOffline() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return false;
  try {
    const installed = await navigator.serviceWorker.getRegistration('./');
    if (!installed) await navigator.serviceWorker.register('./sw.js');
    return true;
  } catch {
    return false;
  }
}

export async function photoCount() {
  if (!('caches' in window)) return null;
  try {
    const cache = await caches.open(photoCache);
    return (await cache.keys()).filter(key => photoPattern.test(new URL(key.url).pathname)).length;
  } catch {
    return null;
  }
}

export async function clearPhotos() {
  if (!('caches' in window)) throw new Error('Offline storage is unavailable.');
  await caches.delete(photoCache);
}

export async function cachePhotos(products, progress) {
  if (!('caches' in window)) throw new Error('Offline storage is unavailable.');
  const cache = await caches.open(photoCache);
  let complete = 0;
  let failed = 0;
  for (let index = 0; index < products.length; index += 5) {
    const chunk = products.slice(index, index + 5);
    const finished = await Promise.allSettled(chunk.map(async product => {
      const url = new URL('./assets/' + product.id + '.webp', location.href);
      if (await cache.match(url)) return;
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      await cache.put(url, response);
    }));
    failed += finished.filter(result => result.status === 'rejected').length;
    complete += finished.length;
    progress(complete - failed, products.length);
  }
  return failed;
}
