const timeUrl = 'https://timeapi.io/api/Time/current/zone?timeZone=Etc%2FUTC';
const refreshInterval = 5 * 60 * 1000;
const retryInterval = 2 * 60 * 1000;

async function withDeadline(signal, duration, read) {
  if (signal.aborted) return;
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, duration);
  try {
    return await read(controller.signal);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

async function preciseOffset(signal) {
  let best;
  for (let attempt = 0; attempt < 3 && !signal.aborted; attempt++) {
    const start = performance.now();
    try {
      const response = await fetch(timeUrl, { signal, cache: 'no-store' });
      const received = performance.now();
      if (!response.ok) break;
      const data = await response.json();
      const serverTime = Date.parse(data.dateTime?.slice(0, 23) + 'Z');
      const delay = received - start;
      if (!Number.isFinite(serverTime)) break;
      // A slow round trip leaves too much room for one-sided network delay.
      if (delay < 1800 && (!best || delay < best.delay)) {
        best = { delay, offset: serverTime - (start + received) / 2 };
      }
    } catch {
      break;
    }
  }
  if (best) return { offset: best.offset, uncertainty: best.delay / 2 + 1 };
}

function narrowTimeRange(range, stamp, start, received) {
  if (!range) return;
  const lower = Math.max(range.lower, stamp - received);
  const upper = Math.min(range.upper, stamp + 1000 - start);
  if (lower <= upper) return { lower, upper };
}

async function hostOffset(signal) {
  const url = new URL('./sw.js', location.href);
  const nonce = Math.random().toString(36).slice(2);
  let responseClock = { lower: -Infinity, upper: Infinity };
  let cachedClock = responseClock;
  let firstStamp;
  let dateChanges = false;

  for (let attempt = 0; attempt < 11 && !signal.aborted; attempt++) {
    url.searchParams.set('clock', nonce + '-' + attempt);
    const start = performance.now();
    try {
      const response = await fetch(url, { method: 'HEAD', cache: 'no-store', signal });
      const received = performance.now();
      const stamp = Date.parse(response.headers.get('Date'));
      if (!response.ok || !Number.isFinite(stamp)) break;
      const age = Number(response.headers.get('Age')) || 0;

      // Some CDNs send the response time as Date. Others keep the original Date
      // and advance Age. Check both against the observed second boundaries.
      firstStamp ??= stamp;
      dateChanges ||= stamp !== firstStamp;
      responseClock = narrowTimeRange(responseClock, stamp, start, received);
      cachedClock = narrowTimeRange(cachedClock, stamp + age * 1000, start, received);
      if (!responseClock && !cachedClock) return;
      const current = dateChanges ? responseClock ?? cachedClock : cachedClock;
      if (current && current.upper - current.lower < 100) break;
      await new Promise(resolve => setTimeout(resolve, 105));
    } catch {
      break;
    }
  }
  const range = dateChanges ? responseClock ?? cachedClock : cachedClock ?? responseClock;
  if (range && Number.isFinite(range.lower)) {
    return { offset: (range.lower + range.upper) / 2, uncertainty: (range.upper - range.lower) / 2 };
  }
}

export function createDisplayClock(onCheck) {
  let calibration;
  let checkedAt = -Infinity;
  let checkedWallTime;
  let nextCheck = retryInterval;
  let controller;
  let timer;

  async function check(signal) {
    let shown = false;
    const show = () => {
      if (signal.aborted) return;
      shown = true;
      onCheck();
    };
    const use = sample => {
      if (signal.aborted || !sample) return;
      const now = performance.now();
      // Prefer the narrowest estimate while allowing for drift since the last sample.
      if (calibration && sample.uncertainty > calibration.uncertainty + (now - calibration.at) * .00005) return;
      calibration = { ...sample, at: now };
      show();
    };

    // Give a newly opened screen a short chance to join using network time.
    if (calibration) show();
    const fallback = setTimeout(() => { if (!shown) show(); }, 3000);
    await Promise.all([
      withDeadline(signal, 8500, preciseOffset).then(use),
      withDeadline(signal, 2800, hostOffset).then(use)
    ]);
    clearTimeout(fallback);
    if (signal.aborted) return;
    if (!shown) show();
    checkedAt = performance.now();
    checkedWallTime = Date.now();
    nextCheck = calibration ? refreshInterval : retryInterval;
    timer = setTimeout(() => check(signal), nextCheck);
  }

  function start() {
    if (controller) return;
    controller = new AbortController();
    const signal = controller.signal;
    const elapsed = performance.now() - checkedAt;
    const remaining = nextCheck - elapsed;
    // Some platforms pause their monotonic clock while the display sleeps.
    const clockAdvancedNormally = Math.abs(Date.now() - checkedWallTime - elapsed) < 250;
    if (remaining > 0 && clockAdvancedNormally) {
      timer = setTimeout(() => check(signal), remaining);
      onCheck();
    } else {
      if (checkedWallTime !== undefined && !clockAdvancedNormally) calibration = undefined;
      check(signal);
    }
  }

  function stop() {
    controller?.abort();
    controller = undefined;
    clearTimeout(timer);
  }

  return { now: () => calibration ? performance.now() + calibration.offset : Date.now(), start, stop };
}
