import { createDisplayClock } from './display-clock.js?v=20261205-4';

const slideDuration = 5000;
const transitionDuration = 820;
const weatherCheck = 10000;
const weatherRetry = 5 * 60000;
const weatherUrl = 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=6.9017&lon=79.8734';
const clockFormat = new Intl.DateTimeFormat(undefined, {
  timeZone: 'Asia/Colombo', hour: 'numeric', minute: '2-digit', second: '2-digit', hourCycle: 'h12'
});
const forecastTime = new Intl.DateTimeFormat(undefined, {
  timeZone: 'Asia/Colombo', hour: 'numeric', minute: '2-digit', hourCycle: 'h12'
});

const rainCloud = '<path d="M5.7 17h11.1a3 3 0 0 0 .1-6 4.2 4.2 0 0 0-8.1.5 2.9 2.9 0 1 0-3.1 5.5Z"/>';
const icons = {
  cloud: rainCloud,
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/>',
  moon: '<path d="M20.7 14A8.8 8.8 0 0 1 10 3.3 8.8 8.8 0 1 0 20.7 14Z"/>',
  partlyCloudy: '<path d="M14 5.5a4 4 0 0 1 4 4M14 1v1m8 7.5h1m-3-6-1 1"/>' + rainCloud,
  partlyNight: '<path d="M13 11.3a6.3 6.3 0 0 1-.5-8.8 6.5 6.5 0 0 0 8.9 8.5 6.2 6.2 0 0 1-2.2 1.6"/><path d="M5.7 20h11.1a3 3 0 0 0 .1-6 4.2 4.2 0 0 0-8.1.5 2.9 2.9 0 1 0-3.1 5.5Z"/>',
  rain: rainCloud + '<path d="m8 19-1 3m6-3-1 3m6-3-1 3"/>',
  storm: rainCloud + '<path d="m13 16-4 4h4l-2 3"/>'
};

function describeWeather(symbol) {
  if (symbol.includes('thunder')) return ['storm', 'Thunderstorms'];
  if (/rain|sleet|snow/.test(symbol)) return ['rain', 'Precipitation'];
  const night = symbol.includes('night');
  if (symbol.startsWith('clear')) return [night ? 'moon' : 'sun', 'Clear'];
  if (symbol.startsWith('fair') || symbol.startsWith('partlycloudy')) {
    return [night ? 'partlyNight' : 'partlyCloudy', 'Partly cloudy'];
  }
  return ['cloud', symbol.startsWith('fog') ? 'Fog' : 'Cloudy'];
}

export function createScreensaver({ dialog, getProducts, getIdleDelay, isBusy, imageUrl, showImages }) {
  const find = selector => dialog.querySelector(selector);
  const clock = find('.saver-time');
  const hoursMinutes = find('[data-saver-hours]');
  const seconds = find('[data-saver-seconds]');
  const dayPeriod = find('[data-saver-period]');
  const weatherIcon = find('.saver-weather-icon');
  const weatherValue = find('[data-saver-weather]');
  const weatherLabel = find('.saver-weather');
  const washes = [...dialog.querySelectorAll('.saver-wash')];
  const sweep = find('.saver-light');
  const art = find('.saver-art');
  const stage = find('.saver-stage');
  const caption = find('[data-saver-product]');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const motionOffsets = [[24, 4], [-18, 13], [10, -16]];

  let products = [];
  const artwork = new Map();
  let activeSlot;
  let animations = [];
  let idleOpened = false;
  let lastActivity = Date.now();
  let clockTimer;
  let slideTimer;
  let idleTimer;
  let weatherTimer;
  let weatherRequest;
  let weatherSeries = [];
  let weatherExpires = 0;

  const displayClock = createDisplayClock(() => {
    updateClock();
    scheduleSlide(true);
  });

  function canAnimate() {
    return !reducedMotion.matches && document.documentElement.dataset.calmMotion !== 'true';
  }

  function updateClock() {
    const now = new Date(displayClock.now());
    const parts = Object.fromEntries(clockFormat.formatToParts(now).map(({ type, value }) => [type, value]));
    hoursMinutes.textContent = parts.hour + ':' + parts.minute;
    seconds.textContent = parts.second;
    dayPeriod.textContent = parts.dayPeriod;
    clock.dateTime = now.toISOString();
    clock.setAttribute('aria-label', clockFormat.format(now));
    clearTimeout(clockTimer);
    if (dialog.open && !document.hidden) clockTimer = setTimeout(updateClock, 1008 - now.getMilliseconds());
  }

  function renderWeather() {
    const now = Date.now();
    const current = weatherSeries.findLast(row => Date.parse(row.time) <= now) || weatherSeries[0];
    const temperature = current?.data?.instant?.details?.air_temperature;
    if (!Number.isFinite(temperature)) {
      weatherIcon.innerHTML = icons.cloud;
      weatherLabel.title = 'Weather forecast unavailable for BMICH, Colombo';
      return;
    }
    const symbol = current.data.next_1_hours?.summary?.symbol_code || current.data.next_6_hours?.summary?.symbol_code || '';
    const [icon, condition] = describeWeather(symbol);
    if (weatherIcon.dataset.icon !== icon) {
      // The symbols are local markup, selected by name from the forecast.
      weatherIcon.innerHTML = icons[icon];
      weatherIcon.dataset.icon = icon;
    }
    const text = Math.round(temperature) + '°C';
    weatherValue.textContent = text;
    weatherLabel.title = 'BMICH, Colombo · ' + text + ' · ' + condition + ' · Forecast for ' + forecastTime.format(new Date(current.time));
  }

  async function checkWeather() {
    clearTimeout(weatherTimer);
    if (!dialog.open || document.hidden) return;
    renderWeather();
    weatherTimer = setTimeout(checkWeather, weatherCheck);
    if (weatherRequest || Date.now() < weatherExpires) return;
    const request = new AbortController();
    weatherRequest = request;
    const timeout = setTimeout(() => request.abort(), 9000);
    try {
      const response = await fetch(weatherUrl, { signal: request.signal });
      if (!response.ok) throw new Error('Weather forecast unavailable');
      const data = await response.json();
      if (weatherRequest !== request) return;
      weatherSeries = data.properties?.timeseries?.filter(row => Number.isFinite(Date.parse(row.time))) || [];
      const expires = Date.parse(response.headers.get('Expires'));
      // Refresh the visible forecast independently of the provider's cache lifetime.
      weatherExpires = Math.max(Date.now() + weatherRetry, expires || 0);
      renderWeather();
    } catch {
      if (weatherRequest === request) weatherExpires = Date.now() + weatherRetry;
    } finally {
      clearTimeout(timeout);
      if (weatherRequest === request) weatherRequest = undefined;
    }
  }

  function stopWeather() {
    clearTimeout(weatherTimer);
    weatherRequest?.abort();
    weatherRequest = undefined;
  }

  function slideFor(slot) {
    return products[slot % products.length];
  }

  function preload(slot) {
    if (artwork.has(slot)) return;
    const product = slideFor(slot);
    const image = new Image(440, 440);
    image.className = 'saver-art-image';
    image.alt = '';
    image.decoding = 'async';
    image.src = imageUrl(product);
    const entry = { image, ready: false };
    artwork.set(slot, entry);
    image.decode().then(() => {
      entry.ready = true;
      if (!dialog.open || document.hidden || artwork.get(slot) !== entry) return;
      const current = Math.floor(displayClock.now() / slideDuration);
      if (slot === current || (slot === current - 1 && activeSlot === current && displayClock.now() % slideDuration < transitionDuration)) {
        scheduleSlide(true);
      }
    }, () => { /* A failed image should not stop the shared schedule. */ });
  }

  function paintBackdrop(wash, image) {
    wash.style.opacity = image ? '.94' : '0';
    if (!image) return;
    const context = wash.getContext('2d');
    if (!context) return;
    context.imageSmoothingQuality = 'high';
    context.clearRect(0, 0, wash.width, wash.height);
    context.drawImage(image, 0, 0, wash.width, wash.height);
  }

  function showSlide(slot, phase) {
    for (const animation of animations) animation.cancel();
    animations = [];
    const incoming = artwork.get(slot);
    const departing = artwork.get(slot - 1);
    const image = incoming?.ready ? incoming.image : null;
    const motion = image && canAnimate();
    const previous = motion && phase < transitionDuration && departing?.ready ? departing.image : null;
    art.hidden = !image;
    caption.textContent = image ? slideFor(slot).name : '';
    previous?.classList.remove('is-current');
    image?.classList.add('is-current');
    stage.replaceChildren(...[previous, image].filter(Boolean));
    paintBackdrop(washes[0], previous);
    paintBackdrop(washes[1], image);
    if (!motion) return;

    const [x, y] = motionOffsets[slot % motionOffsets.length];
    // Seek to the shared phase so newly opened or resumed screens join the same animation.
    const play = (element, frames, duration, easing = 'linear') => {
      const animation = element.animate(frames, { duration, easing, fill: 'both' });
      animation.currentTime = Math.max(0, displayClock.now() - slot * slideDuration);
      animations.push(animation);
    };
    play(image, [
      { transform: 'translate(' + x + 'px,' + y + 'px) scale(.95)', opacity: 0, offset: 0, easing: 'ease-out' },
      { transform: 'scale(1.025)', opacity: 1, offset: .095, easing: 'ease-out' },
      { transform: 'scale(1)', opacity: 1, offset: .154 },
      { transform: 'scale(1.038)', opacity: 1 }
    ], slideDuration);
    if (phase < transitionDuration) {
      if (previous) {
        play(previous, [
          { transform: 'scale(1.038)', opacity: 1 },
          { transform: 'translate(' + -x * .48 + 'px,' + -y * .45 + 'px) scale(1.01)', opacity: 0 }
        ], 730, 'ease-out');
        play(washes[0], [{ opacity: .94 }, { opacity: 0 }], 760, 'ease-out');
      }
      play(washes[1], [{ opacity: 0 }, { opacity: .94 }], 760, 'ease-out');
      play(sweep, [
        { transform: 'translateX(' + (x < 0 ? 37 : -37) + '%)', opacity: 0 },
        { opacity: .11, offset: .48 },
        { transform: 'translateX(' + (x < 0 ? -37 : 37) + '%)', opacity: 0 }
      ], transitionDuration, 'ease-out');
    }
  }

  function scheduleSlide(refresh = false) {
    clearTimeout(slideTimer);
    if (!dialog.open || document.hidden || !products.length || !showImages()) return;
    const now = displayClock.now();
    const slot = Math.floor(now / slideDuration);
    const phase = now - slot * slideDuration;
    if (slot !== activeSlot || refresh) {
      activeSlot = slot;
      preload(slot);
      if (phase < transitionDuration) preload(slot - 1);
      preload(slot + 1);
      for (const key of artwork.keys()) if (key < slot - 1 || key > slot + 1) artwork.delete(key);
      showSlide(slot, phase);
    }
    slideTimer = setTimeout(scheduleSlide, Math.max(1, Math.ceil(slideDuration - phase)));
  }

  function open(fromIdle = false) {
    if (dialog.open) return;
    clearTimeout(idleTimer);
    idleTimer = undefined;
    products = getProducts();
    idleOpened = fromIdle;
    dialog.showModal();
    updateClock();
    checkWeather();
    displayClock.start();
  }

  function scheduleIdle(wait = getIdleDelay()) {
    clearTimeout(idleTimer);
    idleTimer = undefined;
    if (!wait || document.hidden || dialog.open) return;
    idleTimer = setTimeout(() => {
      idleTimer = undefined;
      const delay = getIdleDelay();
      if (!delay || document.hidden || dialog.open) return;
      const remaining = delay - (Date.now() - lastActivity);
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
    if (event.target.closest('[data-saver="close"]') || (idleOpened && !event.target.closest('a'))) dialog.close();
  });

  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    clearTimeout(clockTimer);
    clearTimeout(slideTimer);
    stopWeather();
    displayClock.stop();
    for (const animation of animations) animation.cancel();
    animations = [];
    artwork.clear();
    activeSlot = undefined;
    stage.replaceChildren();
    art.hidden = true;
    for (const wash of washes) wash.style.opacity = '0';
    resetIdle();
  });

  document.addEventListener('visibilitychange', () => {
    if (!dialog.open) { resetIdle(); return; }
    if (document.hidden) {
      clearTimeout(clockTimer);
      clearTimeout(slideTimer);
      stopWeather();
      displayClock.stop();
    } else {
      updateClock();
      checkWeather();
      displayClock.start();
    }
  });

  reducedMotion.addEventListener('change', () => scheduleSlide(true));

  return { open, resetIdle, isOpen: () => dialog.open };
}
