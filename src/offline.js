'use strict';
// Keeps the last trip loaded from Google Drive on this device (IndexedDB), so the site still opens
// with no network or after the sign-in has expired. Photos are stored as bytes, not Blobs, for older Safari.
const TripCache = (() => {
  const DB = 'honeymoon-offline';
  const STORE = 'cache';
  const KEY = 'trip';
  const open = () => new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  async function run(mode, action) {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const request = action(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = transaction.onabort = () => reject(transaction.error);
      });
    } finally {
      db.close();
    }
  }
  return {
    async load() {
      try { return (await run('readonly', (store) => store.get(KEY))) || null; } catch { return null; }
    },
    async save(entry) {
      await run('readwrite', (store) => store.put(entry, KEY));
      // Ask the browser not to clear this data when space runs low.
      try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
    },
    async clear() {
      try { await run('readwrite', (store) => store.clear()); } catch { /* nothing saved */ }
    },
  };
})();

// The service worker keeps the page itself and its font, so a reload works with no network.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Offline page not installed:', error));
}

// Saved flight booking code (訂位代號); also cleared by 「登出／清除資料」.
const BOOKING_CODE_KEY = 'pm-flight-booking-ref';
