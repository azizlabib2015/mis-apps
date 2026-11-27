// Caché en memoria con TTL y deduplicación de peticiones en vuelo (ahorra cuota de la API).
const store = new Map();
const inflight = new Map();

export const cache = {
  async wrap(key, ttlSec, fn) {
    const hit = store.get(key);
    if (hit && hit.exp > Date.now()) return hit.val;
    if (inflight.has(key)) return inflight.get(key);
    const p = (async () => {
      try {
        const val = await fn();
        store.set(key, { val, exp: Date.now() + ttlSec * 1000 });
        return val;
      } finally {
        inflight.delete(key);
      }
    })();
    inflight.set(key, p);
    return p;
  },
  size: () => store.size,
  clear: () => store.clear(),
};
