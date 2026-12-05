const TOLERANCE_SEC = 30;
const RESYNC_MS = 60_000;

let offsetSec = 0;
let syncedAt = 0;

export function offsetFor(networkSec, localSec) {
  const skew = Math.round(networkSec - localSec);
  return Math.abs(skew) > TOLERANCE_SEC ? skew : 0;
}

export const nowSec = () => Math.floor(Date.now() / 1000) + offsetSec;

export async function syncClock(readNetworkSec) {
  if (Date.now() - syncedAt < RESYNC_MS) return offsetSec;
  syncedAt = Date.now();
  try {
    const networkSec = await readNetworkSec();
    if (!Number.isFinite(networkSec)) throw new Error("no network time");
    offsetSec = offsetFor(networkSec, Date.now() / 1000);
  } catch {
    syncedAt = 0;
  }
  return offsetSec;
}
