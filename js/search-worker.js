/* Search Web Worker: loads the prebuilt index + stubs and answers queries off the main thread. */
importScripts('search-core.js', 'rights.js');

let engine = null;
let ready = false;

self.onmessage = async ev => {
  const msg = ev.data || {};
  try {
    if (msg.type === 'init') {
      const base = msg.base || '/';
      const indexPath = new URL(msg.indexPath || 'catalog/search/index.bin', base).href;
      const stubsPath = new URL(msg.stubsPath || 'catalog/stubs.json', base).href;
      const [indexRes, stubsRes] = await Promise.all([fetch(indexPath), fetch(stubsPath)]);
      if (!indexRes.ok) throw new Error('index ' + indexRes.status);
      if (!stubsRes.ok) throw new Error('stubs ' + stubsRes.status);
      const [buf, stubs] = await Promise.all([indexRes.arrayBuffer(), stubsRes.json()]);
      engine = self.BBSearchEngine.load(buf, stubs);
      if (msg.rightsRules && self.BBRights) self.BBRights._rules = msg.rightsRules;
      ready = true;
      self.postMessage({ type: 'ready', stats: engine.stats });
      return;
    }
    if (msg.type === 'search') {
      if (!ready) throw new Error('search index not ready');
      const result = self.BBSearchEngine.search(engine.idx, msg.query, {
        adultOK: !!msg.adultOK,
        countryCode: msg.countryCode || 'strict',
        rightsRules: msg.rightsRules || null,
        workLimit: msg.workLimit,
        authorLimit: msg.authorLimit,
      });
      self.postMessage({ type: 'result', id: msg.id, result });
      return;
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: msg.id, message: String(err && err.message || err) });
  }
};
