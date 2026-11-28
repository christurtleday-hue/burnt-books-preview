/* Client-side search for The Burnt Books.
 * Autocomplete and typo tolerance ("Did you mean") run in a Web Worker against a
 * prebuilt inverted index, so the page stays responsive. Adult works are filtered
 * unless the reader has passed the 18+ gate.
 */
(function () {
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const STOP = new Set(['the', 'of', 'a', 'an', 'and', 'or', 'in', 'on', 'to', 'by', 'for', 'de', 'la', 'le', 'les', 'l']);
  const tokenize = s => fold(s).split(/[^a-z0-9]+/).filter(t => t && !STOP.has(t));

  let worker = null, ready = false, readyWait = [], seq = 0, pending = new Map();
  let readyPromise = null;

  function failPending(err) {
    pending.forEach(p => p.reject(err));
    pending.clear();
  }

  function resolveReady() {
    ready = true;
    readyWait.forEach(fn => fn());
    readyWait = [];
  }

  function init() {
    if (readyPromise) return readyPromise;
    readyPromise = new Promise((resolve, reject) => {
      try {
        worker = new Worker('js/search-worker.js');
      } catch (err) {
        reject(err);
        return;
      }
      const C = window.CATALOG || {};
      const v = C.generated ? ('?v=' + encodeURIComponent(C.generated)) : '';
      const base = new URL('.', location.href).href;
      worker.onmessage = ev => {
        const msg = ev.data || {};
        if (msg.type === 'ready') {
          resolveReady();
          resolve(msg.stats || {});
          return;
        }
        if (msg.type === 'result') {
          const p = pending.get(msg.id);
          if (p) { pending.delete(msg.id); p.resolve(msg.result); }
          return;
        }
        if (msg.type === 'error') {
          const p = pending.get(msg.id);
          if (p) { pending.delete(msg.id); p.reject(new Error(msg.message)); }
          else if (!ready) reject(new Error(msg.message));
        }
      };
      worker.onerror = ev => {
        const err = new Error(ev.message || 'search worker failed');
        if (!ready) reject(err);
        failPending(err);
      };
      worker.postMessage({
        type: 'init',
        base,
        indexPath: (C.searchIndexPath || 'catalog/search/index.bin') + v,
        stubsPath: (C.stubPath || 'catalog/stubs.json') + v,
        rightsRules: C.copyrightRules || null,
      });
    });
    return readyPromise;
  }

  function isReady() { return ready; }
  function whenReady() { return init(); }

  function search(query, opts = {}) {
    return init().then(() => new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      worker.postMessage({
        type: 'search',
        id,
        query,
        adultOK: !!opts.adultOK,
        countryCode: opts.countryCode || 'strict',
        rightsRules: opts.rightsRules || (window.CATALOG && window.CATALOG.copyrightRules) || null,
        workLimit: opts.workLimit,
        authorLimit: opts.authorLimit,
      });
    }));
  }

  // Start loading the index as soon as this script runs, so typing later is instant.
  try { init(); } catch (e) { console.warn('Search worker failed to start', e); }

  window.BBSearch = { search, tokenize, fold, ready: whenReady, isReady, init };
})();
