const timeUrl = 'https://timeapi.io/api/Time/current/zone?timeZone=Etc%2FUTC';
const refreshInterval = 5 * 60 * 1000;
const retryInterval = 60 * 1000;

export function createDisplayClock(onCheck) {
  let offset;
  let checkedAt = -Infinity;
  let checkedWallTime;
  let nextCheck = retryInterval;
  let controller;
  let timer;

  async function check(signal) {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(2400)]);
    let best;
    for (let attempt = 0; attempt < 3 && !deadline.aborted; attempt++) {
      const start = performance.now();
      try {
        const response = await fetch(timeUrl, { signal: deadline, cache: 'no-store' });
        const received = performance.now();
        if (!response.ok) break;
        const data = await response.json();
        const serverTime = Date.parse(data.dateTime?.slice(0, 23) + 'Z');
        if (!Number.isFinite(serverTime)) break;
        const delay = received - start;
        // The lowest round trip limits the effect of queueing on the midpoint estimate.
        if (!best || delay < best.delay) best = { delay, offset: serverTime - (start + received) / 2 };
      } catch {
        break;
      }
    }
    if (signal.aborted) return;
    if (best) offset = best.offset;
    checkedAt = performance.now();
    checkedWallTime = Date.now();
    nextCheck = best ? refreshInterval : retryInterval;
    onCheck();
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
