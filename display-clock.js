const timeUrl = 'https://timeapi.io/api/Time/current/zone?timeZone=Etc%2FUTC';
const refreshInterval = 5 * 60 * 1000;
const retryInterval = 2 * 60 * 1000;

async function preciseOffset(signal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(4200)]);
  let best;
  for (let attempt = 0; attempt < 3 && !deadline.aborted; attempt++) {
    const start = performance.now();
    try {
      const response = await fetch(timeUrl, { signal: deadline, cache: 'no-store' });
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
  return best?.offset;
}

async function hostOffset(signal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(2800)]);
  const url = new URL('./sw.js', location.href);
  const nonce = Math.random().toString(36).slice(2);
  let lower = -Infinity;
  let upper = Infinity;

  for (let attempt = 0; attempt < 7 && !deadline.aborted; attempt++) {
    url.searchParams.set('clock', nonce + '-' + attempt);
    const start = performance.now();
    try {
      const response = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: deadline });
      const received = performance.now();
      const stamp = Date.parse(response.headers.get('Date'));
      if (!response.ok || !Number.isFinite(stamp) || Number(response.headers.get('Age')) > 0) break;

      // HTTP Date is rounded to a second. Intersect the clock ranges from multiple
      // requests rather than assuming the server responded at the start of that second.
      const earliest = Math.max(lower, stamp - received);
      const latest = Math.min(upper, stamp + 1000 - start);
      if (earliest <= latest) {
        lower = earliest;
        upper = latest;
      }
      if (upper - lower < 120) break;
      await new Promise(resolve => setTimeout(resolve, 95));
    } catch {
      break;
    }
  }
  return Number.isFinite(lower) && Number.isFinite(upper) ? (lower + upper) / 2 : undefined;
}

export function createDisplayClock(onCheck) {
  let offset;
  let quality = 0;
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
    const use = (sample, priority) => {
      if (signal.aborted || sample === undefined || priority < quality) return;
      offset = sample;
      quality = priority;
      show();
    };

    // Give a newly opened screen a short chance to join using network time.
    if (offset !== undefined) show();
    const fallback = setTimeout(() => { if (!shown) show(); }, 3000);
    await Promise.all([
      preciseOffset(signal).then(sample => use(sample, 2)),
      hostOffset(signal).then(sample => use(sample, 1))
    ]);
    clearTimeout(fallback);
    if (signal.aborted) return;
    if (!shown) show();
    checkedAt = performance.now();
    checkedWallTime = Date.now();
    nextCheck = quality ? refreshInterval : retryInterval;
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
      if (checkedWallTime !== undefined && !clockAdvancedNormally) {
        quality = 0;
        offset = undefined;
      }
      check(signal);
    }
  }

  function stop() {
    controller?.abort();
    controller = undefined;
    clearTimeout(timer);
  }

  return { now: () => offset === undefined ? Date.now() : performance.now() + offset, start, stop };
}
