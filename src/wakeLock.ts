let wakeLock: WakeLockSentinel | null = null;
let enabled = true;

export function isWakeLockSupported(): boolean {
  return 'wakeLock' in navigator;
}

export function isWakeLockEnabled(): boolean {
  return enabled;
}

export function isWakeLockHeld(): boolean {
  return wakeLock !== null;
}

export async function setWakeLockEnabled(value: boolean): Promise<boolean> {
  enabled = value;
  if (enabled) return acquireWakeLock();
  await releaseWakeLock();
  return false;
}

export async function acquireWakeLock(): Promise<boolean> {
  if (!enabled || !('wakeLock' in navigator)) return false;
  if (wakeLock) return true;

  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => {
      wakeLock = null;
    });
    return true;
  } catch {
    return false;
  }
}

export async function releaseWakeLock(): Promise<void> {
  if (wakeLock) {
    try {
      await wakeLock.release();
    } catch {
      // Ignore: the lock may already be released by the browser.
    }
    wakeLock = null;
  }
}

export function handleVisibilityChange(): void {
  if (document.visibilityState === 'visible') {
    void acquireWakeLock();
  }
}
