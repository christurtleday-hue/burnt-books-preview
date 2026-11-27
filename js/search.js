/* Client-side fuzzy search for The Burnt Books.
 * - Autocomplete over titles (work + version titles) and authors.
 * - Typo tolerance: Damerau-Levenshtein (adjacent transpositions) with a length-scaled limit,
 *   plus a trigram-similarity fallback for longer words.
 * - "Did you mean": each unknown query word is replaced by its closest known word.
 * No server needed: the index is built in the browser from window.CATALOG.
 */
(function () {
  const STOP = new Set(['the', 'of', 'a', 'an', 'and', 'or', 'in', 'on', 'to', 'by', 'for', 'de', 'la', 'le', 'les', 'l']);
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const tokenize = s => fold(s).split(/[^a-z0-9]+/).filter(t => t && !STOP.has(t));

  function dl(a, b, max) {            // Damerau-Levenshtein (optimal string alignment), early exit above max
    const n = a.length, m = b.length;
    if (Math.abs(n - m) > max) return max + 1;
    let p2 = null, p = Array.from({ length: m + 1 }, (_, j) => j);
    for (let i = 1; i <= n; i++) {
      const c = [i]; let best = i;
      for (let j = 1; j <= m; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + cost);
        if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
        c[j] = v; if (v < best) best = v;
      }
      if (best > max) return max + 1;
      p2 = p; p = c;
    }
    return p[m];
  }
  const grams = t => { const s = `  ${t} `, g = new Set(); for (let i = 0; i < s.length - 2; i++) g.add(s.slice(i, i + 3)); return g; };
  function trigramSim(a, b) { const A = grams(a), B = grams(b); let k = 0; A.forEach(g => B.has(g) && k++); return k / (A.size + B.size - k); }
  const maxEdits = len => (len <= 3 ? 0 : len <= 5 ? 1 : 2);

  function build(catalog) {
    const docs = [], vocab = new Map();       // token -> {freq, df weight}
    const addVocab = (t, w) => { const v = vocab.get(t) || { t, freq: 0 }; v.freq += w; vocab.set(t, v); };
    const authors = new Map();
    catalog.works.forEach(w => {
      const creators = w.creators.map(c => c.name);
      const altTitles = w.versions.map(v => v.title);
      const contributors = w.versions.flatMap(v => v.contributors.map(c => c.replace(/\s*\(.*?\)\s*/g, ' ').trim()));
      const fields = [
        [tokenize(w.title), 3], [tokenize(creators.join(' ')), 3], [tokenize(altTitles.join(' ')), 1.5],
        [tokenize(contributors.join(' ')), 1.2], [tokenize(w.subjects.join(' ') + ' ' + (w.categories || []).join(' ')), 0.6],
      ];
      const toks = new Map();
      fields.forEach(([ts, wt]) => ts.forEach(t => { toks.set(t, Math.max(toks.get(t) || 0, wt)); }));
      toks.forEach((wt, t) => addVocab(t, wt >= 1.5 ? 2 : 0.5));
      docs.push({ type: 'work', id: w.id, label: w.title, sub: creators.join(', '), toks, boost: (w.featured ? 0.3 : 0) + (w.imported ? 0 : 0.4), work: w });
      creators.concat(contributors).map(n => n.replace(/\s*\(.*?\)/g, '').replace(/\s+/g, ' ').trim()).forEach(name => {
        if (!name || /^unknown/i.test(name)) return;
        const key = fold(name);
        if (!authors.has(key)) authors.set(key, { name, works: new Set() });
        authors.get(key).works.add(w.id);
      });
    });
    authors.forEach(a => {
      const toks = new Map(tokenize(a.name).map(t => [t, 3]));
      if (toks.size) docs.push({ type: 'author', id: a.name, label: a.name, sub: `${a.works.size} work${a.works.size > 1 ? 's' : ''}`, toks, boost: Math.min(0.3, a.works.size * 0.05) });
    });
    const vocabList = [...vocab.values()];
    return { docs, vocab, vocabList };
  }

  // how well does query token q match a document token t? (1 exact, ~.9 prefix, fuzzy lower)
  function tokenScore(q, t, isLast) {
    if (q === t) return 1;
    if (isLast && q.length >= 2 && t.startsWith(q)) return 0.85 + 0.1 * (q.length / t.length);
    const lim = maxEdits(q.length);
    if (lim) {
      const d = dl(q, t, lim);
      if (d <= lim) return 0.8 - 0.15 * (d - 1);
      if (isLast && t.length > q.length) {         // typo while still typing: compare to prefix
        const d2 = dl(q, t.slice(0, q.length), 1);
        if (q.length >= 4 && d2 <= 1) return 0.6;
      }
    }
    if (q.length >= 6 && trigramSim(q, t) >= 0.5) return 0.5;
    return 0;
  }

  // closest known word for a query token, or null if the token is known / nothing close
  function correctToken(idx, q, isLast) {
    if (idx.vocab.has(q)) return null;
    if (isLast && idx.vocabList.some(v => v.t.startsWith(q) && v.t.length > q.length)) return null;
    const lim = Math.max(1, maxEdits(q.length));
    if (q.length < 3) return null;
    let best = null;
    for (const v of idx.vocabList) {
      if (Math.abs(v.t.length - q.length) > lim) continue;
      const d = dl(q, v.t, lim);
      if (d > lim) continue;
      const score = -d * 10 + Math.log(1 + v.freq) - (v.t[0] === q[0] ? 0 : 1.5);
      if (!best || score > best.score) best = { t: v.t, d, score };
    }
    if (!best && q.length >= 6) {
      for (const v of idx.vocabList) {
        const s = trigramSim(q, v.t);
        if (s >= 0.45 && (!best || s > best.score)) best = { t: v.t, score: s };
      }
    }
    return best ? best.t : null;
  }

  function search(idx, query, opts = {}) {
    const raw = fold(query).trim();
    const qt = tokenize(raw);
    if (!qt.length) return { results: [], suggestion: null, tokens: [] };
    const endsWithSpace = /\s$/.test(query);
    // did-you-mean
    let changed = false;
    const corrected = qt.map((q, i) => { const c = correctToken(idx, q, i === qt.length - 1 && !endsWithSpace); if (c && c !== q) { changed = true; return c; } return q; });
    let suggestion = null;
    if (changed) {        // rebuild the user's own wording, swapping only the misspelt words
      let k = 0;
      suggestion = query.trim().replace(/[A-Za-z0-9\u00C0-\u024F]+/g, w => {
        const f = fold(w);
        if (!f || STOP.has(f)) return w;
        const c = corrected[k], q = qt[k]; k++;
        return c && c !== q ? c : w;
      });
    }
    const run = tokens => {
      const out = [];
      for (const d of idx.docs) {
        if (opts.types && !opts.types.includes(d.type)) continue;
        let total = 0, matched = 0;
        tokens.forEach((q, i) => {
          let best = 0;
          d.toks.forEach((wt, t) => { const s = tokenScore(q, t, i === tokens.length - 1 && !endsWithSpace); if (s) best = Math.max(best, s * Math.min(wt, 3) / 3 + s * 0.5); });
          if (best) { matched++; total += best; }
        });
        if (matched === tokens.length) out.push({ doc: d, score: total / tokens.length + d.boost * 0.2 + (d.type === 'author' ? -0.02 : 0) });
      }
      return out.sort((a, b) => b.score - a.score);
    };
    let results = run(qt);
    let usedCorrection = false;
    if (suggestion) {
      const alt = run(corrected);
      // prefer the corrected query when the typed one finds little or only weak fuzzy matches
      if (!results.length || (alt.length && alt[0].score > results[0].score + 0.05)) { results = alt; usedCorrection = true; }
    }
    if (results.length) { const top = results[0].score; results = results.filter(r => r.score >= top * 0.55); }
    return { results, suggestion, usedCorrection, tokens: qt };
  }

  window.BBSearch = { build, search, fold, tokenize, _dl: dl };
})();
