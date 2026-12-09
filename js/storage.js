// Kleiner JSON-Wrapper um localStorage (im Test: beliebiges Backend).
export function createStore(backend = globalThis.localStorage) {
  return {
    get(key) {
      const raw = backend.getItem(key);
      if (raw == null) return null;
      try { return JSON.parse(raw); } catch { return null; }
    },
    set(key, value) {
      backend.setItem(key, JSON.stringify(value));
    },
  };
}
