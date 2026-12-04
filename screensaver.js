const slideDuration = 10000;
const galleryMotion = 820;
const clockFormat = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric', minute: '2-digit', second: '2-digit', hourCycle: 'h12'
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
  const dayPeriod = find('[data-saver-period]');
  const dateLabel = find('[data-saver-date]');
  const washes = [...dialog.querySelectorAll('.saver-wash')];
  const stage = find('.saver-stage');
  const gallery = find('.saver-gallery');
  const card = find('.saver-card');
  const categoryLabel = find('[data-saver-category]');
  const nameLabel = find('[data-saver-name]');
  const brandLabel = find('[data-saver-brand]');
  const priceLabel = find('[data-saver-price]');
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
  let retireTimer;
  let swipeStart;
  let swiped = false;
  let lastActivity = Date.now();
  let washRequest = 0;
  let incomingWash = 0;
  const covers = new Map();

  function allowsMotion() {
    return !reducedMotion.matches && document.documentElement.dataset.calmMotion !== 'true';
  }

  function updateClock() {
    const now = new Date();
    const parts = Object.fromEntries(clockFormat.formatToParts(now).map(({ type, value }) => [type, value]));
    const currentMinute = parts.hour + ':' + parts.minute;
    if (hoursMinutes.textContent !== currentMinute) hoursMinutes.textContent = currentMinute;
    if (seconds.textContent !== parts.second) seconds.textContent = parts.second;
    if (dayPeriod.textContent !== parts.dayPeriod) dayPeriod.textContent = parts.dayPeriod;
    clock.dateTime = now.toISOString();
    clock.setAttribute('aria-label', clockFormat.format(now));
    const today = dateFormat.format(now);
    if (dateLabel.textContent !== today) dateLabel.textContent = today;
    clearTimeout(clockTimer);
    if (dialog.open && !document.hidden) clockTimer = setTimeout(updateClock, 1008 - now.getMilliseconds());
  }

  function createCover(product, offset) {
    const figure = document.createElement('figure');
    figure.className = 'saver-art';
    figure.dataset.slot = offset;
    const image = new Image(440, 440);
    image.alt = '';
    image.decoding = 'async';
    image.fetchPriority = offset === 0 ? 'high' : 'low';
    image.addEventListener('error', () => { image.hidden = true; }, { once: true });
    image.src = imageUrl(product);
    figure.append(image);
    return figure;
  }

  function renderGallery(direction) {
    gallery.hidden = !showImages();
    if (gallery.hidden) return;
    clearTimeout(retireTimer);
    const animate = direction && allowsMotion();
    const slots = new Map();
    // Nearest products take priority when the list wraps onto itself.
    for (const offset of [0, -1, 1, -2, 2]) {
      const index = (position + offset + products.length * 2) % products.length;
      const product = products[index];
      if (slots.has(product.id)) continue;
      slots.set(product.id, offset);
      if (covers.has(product.id)) continue;
      const start = animate ? 3 * direction : offset;
      const cover = createCover(product, start);
      covers.set(product.id, cover);
      gallery.append(cover);
    }
    // Establish entering positions before changing the slots in one update.
    if (animate) gallery.getBoundingClientRect();
    const retiring = [];
    for (const [id, cover] of covers) {
      if (slots.has(id)) {
        cover.dataset.slot = slots.get(id);
      } else if (animate && Math.abs(Number(cover.dataset.slot)) < 3) {
        cover.dataset.slot = -3 * direction;
        retiring.push(id);
      } else {
        cover.remove();
        covers.delete(id);
      }
    }
    if (retiring.length) retireTimer = setTimeout(() => {
      for (const id of retiring) {
        covers.get(id).remove();
        covers.delete(id);
      }
    }, galleryMotion);
  }

  function showBackdrop(image) {
    const request = ++washRequest;
    if (!image) {
      for (const wash of washes) wash.classList.remove('is-current');
      return;
    }

    const paint = () => {
      if (!dialog.open || washRequest !== request) return;
      if (!image.naturalWidth) { showBackdrop(); return; }
      const wash = washes[incomingWash];
      const context = wash.getContext('2d');
      if (!context) return;
      // Sample the loaded thumbnail at low resolution to diffuse detail across the backdrop.
      context.imageSmoothingQuality = 'high';
      context.clearRect(0, 0, wash.width, wash.height);
      context.drawImage(image, 0, 0, wash.width, wash.height);
      washes[1 - incomingWash].classList.remove('is-current');
      wash.classList.add('is-current');
      incomingWash = 1 - incomingWash;
    };
    if (image.complete) paint();
    else image.decode().then(paint, paint);
  }

  function showProduct(announce = false, direction = 0) {
    const product = products[position];
    if (!product) {
      stage.hidden = true;
      controls.hidden = true;
      showBackdrop();
      return;
    }
    stage.hidden = false;
    controls.hidden = false;
    categoryLabel.textContent = category(product);
    nameLabel.textContent = product.name;
    brandLabel.hidden = !product.brand;
    brandLabel.textContent = product.brand || '';
    priceLabel.textContent = price(product);
    indexLabel.textContent = (position + 1) + ' / ' + products.length;
    renderGallery(direction);
    showBackdrop(gallery.hidden ? undefined : covers.get(product.id)?.firstElementChild);
    if (direction && allowsMotion()) {
      for (const animation of card.getAnimations()) animation.cancel();
      card.animate([{ opacity: .45, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], {
        duration: 300, easing: 'cubic-bezier(.2,.65,.3,1)'
      });
    }
    if (announce) announcement.textContent = product.name + ', ' + price(product);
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
    showProduct(announce, step);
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
    if (swiped && gallery.contains(event.target)) { swiped = false; return; }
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

  gallery.addEventListener('pointerdown', event => {
    swiped = false;
    if (!event.isPrimary || event.pointerType === 'mouse') return;
    swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  gallery.addEventListener('pointerup', event => {
    if (swipeStart?.id !== event.pointerId) return;
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    swipeStart = undefined;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swiped = true;
    move(dx < 0 ? 1 : -1, true);
  });
  gallery.addEventListener('pointercancel', () => { swipeStart = undefined; });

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
    clearTimeout(retireTimer);
    gallery.replaceChildren();
    covers.clear();
    showBackdrop();
    swipeStart = undefined;
    swiped = false;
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
    }
  });

  return { open, resetIdle, isOpen: () => dialog.open };
}
