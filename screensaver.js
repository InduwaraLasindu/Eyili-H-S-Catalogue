const slideDuration = 6500;
const fadeDuration = 660;
const clockFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});
const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
});

export function createScreensaver({
  dialog, getProducts, getIdleDelay, isBusy, openProduct, imageUrl, price, category, showImages
}) {
  const find = selector => dialog.querySelector(selector);
  const clock = find('.saver-time');
  const hoursMinutes = find('[data-saver-hours]');
  const seconds = find('[data-saver-seconds]');
  const dateLabel = find('[data-saver-date]');
  const stage = find('.saver-stage');
  const template = find('template');
  const controls = find('.saver-controls');
  const pauseButton = find('[data-saver="pause"]');
  const progress = find('.saver-progress');
  const progressFill = find('.saver-progress-fill');
  const announcement = find('.saver-announcement');
  const indexLabel = find('.saver-index');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let products = [];
  let position = 0;
  let paused = false;
  let idleOpened = false;
  let clockTimer;
  let slideTimer;
  let idleTimer;
  let lastActivity = Date.now();
  let nextImage;

  function updateClock() {
    const now = new Date();
    const parts = Object.fromEntries(clockFormat.formatToParts(now).map(({ type, value }) => [type, value]));
    const currentMinute = parts.hour + ':' + parts.minute;
    if (hoursMinutes.textContent !== currentMinute) hoursMinutes.textContent = currentMinute;
    if (seconds.textContent !== parts.second) seconds.textContent = parts.second;
    clock.dateTime = now.toISOString();
    clock.setAttribute('aria-label', clockFormat.format(now));
    const today = dateFormat.format(now);
    if (dateLabel.textContent !== today) dateLabel.textContent = today;
    clearTimeout(clockTimer);
    if (dialog.open && !document.hidden) clockTimer = setTimeout(updateClock, 1008 - now.getMilliseconds());
  }

  function preloadNext() {
    if (document.hidden || paused || !showImages() || products.length < 2) return;
    const url = imageUrl(products[(position + 1) % products.length]);
    if (nextImage?.getAttribute('src') === url) return;
    nextImage = new Image();
    nextImage.fetchPriority = 'low';
    nextImage.src = url;
  }

  function crossfade(previous, image) {
    if (!previous || !previous.animate || document.hidden || reducedMotion.matches || document.documentElement.dataset.calmMotion === 'true') return;

    previous.classList.replace('saver-card', 'saver-outgoing');
    previous.setAttribute('aria-hidden', 'true');
    previous.inert = true;
    stage.append(previous);

    let started = false;
    let imageTimer;
    const fade = () => {
      if (started || !previous.isConnected) return;
      started = true;
      clearTimeout(imageTimer);
      previous.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: fadeDuration, easing: 'cubic-bezier(.32, 0, .28, 1)', fill: 'forwards'
      }).finished.then(() => previous.remove(), () => previous.remove());
    };

    if (image.hasAttribute('src') && !image.complete && typeof image.decode === 'function') {
      // Let the incoming thumbnail become ready without blocking the slideshow.
      imageTimer = setTimeout(fade, 260);
      image.decode().then(fade, fade);
    } else fade();
  }

  function showProduct(announce = false) {
    const product = products[position];
    if (!product) {
      stage.replaceChildren();
      stage.hidden = true;
      controls.hidden = true;
      return;
    }
    stage.hidden = false;
    controls.hidden = false;
    const panel = template.content.cloneNode(true);
    const artwork = panel.querySelector('.saver-art');
    const image = artwork.querySelector('img');
    panel.querySelector('[data-saver-category]').textContent = category(product);
    panel.querySelector('[data-saver-name]').textContent = product.name;
    const brand = panel.querySelector('[data-saver-brand]');
    brand.hidden = !product.brand;
    brand.textContent = product.brand || '';
    panel.querySelector('[data-saver-price]').textContent = price(product);
    indexLabel.textContent = (position + 1) + ' / ' + products.length;
    if (showImages()) {
      image.addEventListener('error', () => { artwork.hidden = true; }, { once: true });
      image.src = imageUrl(product);
    } else artwork.hidden = true;
    const previous = stage.querySelector('.saver-card');
    stage.replaceChildren(panel);
    crossfade(previous, image);
    if (announce) announcement.textContent = product.name + ', ' + price(product);
    preloadNext();
  }

  function scheduleSlide() {
    clearTimeout(slideTimer);
    const plays = dialog.open && !document.hidden && !paused && products.length > 1;
    progress.hidden = !plays;
    if (!plays) return;
    progressFill.style.setProperty('--saver-cycle', slideDuration + 'ms');
    // Recreate the bar to restart its timing when a slide changes.
    const pulse = document.createElement('span');
    pulse.className = 'saver-progress-pulse';
    progressFill.replaceChildren(pulse);
    slideTimer = setTimeout(() => move(1), slideDuration);
  }

  function move(step, announce = false) {
    if (products.length < 2) return;
    position = (position + step + products.length) % products.length;
    showProduct(announce);
    scheduleSlide();
  }

  function open(fromIdle = false) {
    if (dialog.open) return;
    clearTimeout(idleTimer);
    idleTimer = undefined;
    products = getProducts();
    position = 0;
    paused = false;
    idleOpened = fromIdle;
    announcement.textContent = '';
    pauseButton.textContent = 'Pause';
    for (const button of controls.querySelectorAll('[data-saver="pause"], [data-saver="previous"], [data-saver="next"]')) {
      button.hidden = products.length < 2;
    }
    dialog.showModal();
    updateClock();
    showProduct();
    scheduleSlide();
  }

  function scheduleIdle(wait = getIdleDelay()) {
    clearTimeout(idleTimer);
    idleTimer = undefined;
    if (!wait || document.hidden || dialog.open) return;
    idleTimer = setTimeout(() => {
      idleTimer = undefined;
      const remaining = getIdleDelay() - (Date.now() - lastActivity);
      if (!getIdleDelay() || document.hidden || dialog.open) return;
      if (remaining > 0) scheduleIdle(remaining);
      else if (isBusy()) scheduleIdle(1000);
      else open(true);
    }, wait);
  }

  function resetIdle() {
    lastActivity = Date.now();
    scheduleIdle();
  }

  function activity() {
    if (dialog.open) return;
    lastActivity = Date.now();
    if (!idleTimer) scheduleIdle();
  }

  for (const event of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll']) {
    document.addEventListener(event, activity, { passive: true, capture: true });
  }

  dialog.addEventListener('click', event => {
    const button = event.target.closest('[data-saver]');
    if (!button) {
      if (idleOpened) dialog.close();
      return;
    }
    switch (button.dataset.saver) {
      case 'close':
        dialog.close();
        break;
      case 'pause':
        paused = !paused;
        pauseButton.textContent = paused ? 'Resume' : 'Pause';
        scheduleSlide();
        preloadNext();
        break;
      case 'previous':
        move(-1, true);
        break;
      case 'next':
        move(1, true);
        break;
      case 'product': {
        const product = products[position];
        dialog.close();
        if (product) openProduct(product);
        break;
      }
    }
  });

  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1, true);
    }
  });

  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    clearTimeout(clockTimer);
    clearTimeout(slideTimer);
    stage.replaceChildren();
    nextImage = undefined;
    resetIdle();
  });

  document.addEventListener('visibilitychange', () => {
    if (!dialog.open) { resetIdle(); return; }
    if (document.hidden) {
      clearTimeout(clockTimer);
      clearTimeout(slideTimer);
      progress.hidden = true;
    } else {
      updateClock();
      scheduleSlide();
      preloadNext();
    }
  });

  return { open, resetIdle, isOpen: () => dialog.open };
}
