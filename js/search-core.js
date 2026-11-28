/* Compact inverted-index search engine for The Burnt Books.
 * Used by the Web Worker (and by Node timing scripts). Does not touch the DOM.
 */
(function (global) {
  const STOP = new Set(['the', 'of', 'a', 'an', 'and', 'or', 'in', 'on', 'to', 'by', 'for', 'de', 'la', 'le', 'les', 'l']);
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const tokenize = s => fold(s).split(/[^a-z0-9]+/).filter(t => t && !STOP.has(t));

  function dl(a, b, max) {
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
  const grams = t => { const s = `  ${t} `; const g = new Set(); for (let i = 0; i < s.length - 2; i++) g.add(s.slice(i, i + 3)); return g; };
  function trigramSim(a, b) { const A = grams(a), B = grams(b); let k = 0; A.forEach(g => B.has(g) && k++); return k / (A.size + B.size - k); }
  const maxEdits = len => (len <= 3 ? 0 : len <= 5 ? 1 : 2);

  function uleb(view, i) {
    let n = 0, shift = 0, b;
    do {
      b = view[i++];
      n |= (b & 0x7f) << shift;
      shift += 7;
    } while (b & 0x80);
    return [n, i];
  }

  function parseIndex(buf) {
    const u8 = new Uint8Array(buf);
    const dv = new DataView(buf);
    const magic = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
    if (magic !== 'BBS1') throw new Error('bad search index magic');
    const version = dv.getUint32(4, true);
    if (version !== 1) throw new Error('unsupported search index version ' + version);
    const vocabN = dv.getUint32(8, true);
    const vocabSz = dv.getUint32(12, true);
    const postSz = dv.getUint32(16, true);
    let off = 24;
    const vocabStr = new TextDecoder('utf-8').decode(u8.subarray(off, off + vocabSz));
    off += vocabSz;
    const vocab = vocabStr.split('\n');
    if (vocab.length !== vocabN) throw new Error('vocab count mismatch');
    const freq = u8.subarray(off, off + vocabN);
    off += vocabN;
    const post = new Array(vocabN);
    const postView = u8.subarray(off, off + postSz);
    let p = 0;
    for (let vi = 0; vi < vocabN; vi++) {
      let count, cur;
      [count, p] = uleb(postView, p);
      const ids = new Array(count);
      let prev = 0;
      for (let k = 0; k < count; k++) {
        [cur, p] = uleb(postView, p);
        prev += cur;
        ids[k] = prev;
      }
      post[vi] = ids;
    }
    const tokIndex = new Map();
    for (let i = 0; i < vocabN; i++) tokIndex.set(vocab[i], i);
    return { vocab, freq, post, tokIndex };
  }

  function expandStubs(data) {
    const ci = data.cats, subjects = data.subjects || [];
    return (data.rows || []).map(r => ({
      id: r[0],
      title: r[1],
      authors: r[2] || '',
      categories: r[3] || [],
      catNames: (r[3] || []).map(i => ci[i]).filter(Boolean),
      adult: !!(r[7] & 4),
      featured: !!(r[7] & 1),
      imported: !!(r[7] & 2),
      subjects: (r[9] || []).map(i => subjects[i]).filter(Boolean),
      latestDeath: r[10] || 0,
      publicationYear: r[11] || 0,
    }));
  }

  function buildAuthors(docs) {
    const map = new Map();
    docs.forEach((d, i) => {
      if (!d.authors) return;
      d.authors.split(' · ').forEach(raw => {
        const name = raw.replace(/\s*\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
        if (!name || /^unknown/i.test(name)) return;
        const key = fold(name);
        let a = map.get(key);
        if (!a) { a = { name, toks: tokenize(name), works: [], adultWorks: 0 }; map.set(key, a); }
        a.works.push(i);
        if (d.adult) a.adultWorks++;
      });
    });
    const authors = [...map.values()];
    const byTok = new Map();
    authors.forEach((a, ai) => {
      a.toks.forEach(t => {
        const arr = byTok.get(t);
        if (arr) arr.push(ai);
        else byTok.set(t, [ai]);
      });
    });
    return { authors, byTok };
  }

  // SymSpell-style delete index for typo candidates (built in the worker, not shipped).
  function buildDeletes(vocab) {
    const del = new Map();
    const add = (key, vi) => {
      const arr = del.get(key);
      if (arr) { if (arr.length < 24) arr.push(vi); }
      else del.set(key, [vi]);
    };
    for (let vi = 0; vi < vocab.length; vi++) {
      const w = vocab[vi];
      add(w, vi);
      if (w.length <= 3) continue;
      for (let i = 0; i < w.length; i++) {
        const d1 = w.slice(0, i) + w.slice(i + 1);
        add(d1, vi);
        if (w.length > 5) {
          for (let j = 0; j < d1.length; j++) add(d1.slice(0, j) + d1.slice(j + 1), vi);
        }
      }
    }
    return del;
  }

  function prefixRange(vocab, prefix) {
    let lo = 0, hi = vocab.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (vocab[mid] < prefix) lo = mid + 1; else hi = mid;
    }
    const start = lo;
    const endKey = prefix + '\uffff';
    hi = vocab.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (vocab[mid] <= endKey) lo = mid + 1; else hi = mid;
    }
    return [start, lo];
  }

  function typoCandidates(idx, q) {
    const lim = Math.max(1, maxEdits(q.length));
    if (q.length < 3) return [];
    const seen = new Set();
    const out = [];
    const consider = key => {
      const arr = idx.deletes.get(key);
      if (!arr) return;
      for (const vi of arr) {
        if (seen.has(vi)) continue;
        seen.add(vi);
        const t = idx.vocab[vi];
        if (Math.abs(t.length - q.length) > lim) continue;
        const d = dl(q, t, lim);
        if (d <= lim) out.push({ t, vi, d, freq: idx.freq[vi] });
      }
    };
    consider(q);
    for (let i = 0; i < q.length; i++) {
      const d1 = q.slice(0, i) + q.slice(i + 1);
      consider(d1);
      if (q.length > 5) {
        for (let j = 0; j < d1.length; j++) consider(d1.slice(0, j) + d1.slice(j + 1));
      }
    }
    if (!out.length && q.length >= 6) {
      // rare long typo not reached by deletes: sample trigram overlap on length-similar tokens only is expensive;
      // walk deletes already covers edit distance 2. Leave empty.
    }
    return out;
  }

  function tokenScore(q, t, isLast) {
    if (q === t) return 1;
    if (isLast && q.length >= 2 && t.startsWith(q)) return 0.85 + 0.1 * (q.length / t.length);
    const lim = maxEdits(q.length);
    if (lim) {
      const d = dl(q, t, lim);
      if (d <= lim) return 0.8 - 0.15 * (d - 1);
      if (isLast && t.length > q.length) {
        const d2 = dl(q, t.slice(0, q.length), 1);
        if (q.length >= 4 && d2 <= 1) return 0.6;
      }
    }
    if (q.length >= 6 && trigramSim(q, t) >= 0.5) return 0.5;
    return 0;
  }

  function collectDocs(idx, q, isLast, endsWithSpace) {
    const set = new Set();
    const vi = idx.tokIndex.get(q);
    if (vi !== undefined) idx.post[vi].forEach(d => set.add(d));
    if (isLast && !endsWithSpace && q.length >= 2) {
      const [a, b] = prefixRange(idx.vocab, q);
      for (let i = a; i < b; i++) idx.post[i].forEach(d => set.add(d));
    }
    if (!set.size || (vi === undefined && !(isLast && !endsWithSpace && q.length >= 2))) {
      typoCandidates(idx, q).forEach(c => idx.post[c.vi].forEach(d => set.add(d)));
    }
    return set;
  }

  function correctToken(idx, q, isLast, endsWithSpace) {
    if (idx.tokIndex.has(q)) return null;
    if (isLast && !endsWithSpace && q.length >= 2) {
      const [a, b] = prefixRange(idx.vocab, q);
      if (a < b && idx.vocab[a].length > q.length) return null;
    }
    if (q.length < 3) return null;
    const cands = typoCandidates(idx, q);
    if (!cands.length) return null;
    let best = null;
    for (const c of cands) {
      const score = -c.d * 10 + Math.log(1 + c.freq) - (c.t[0] === q[0] ? 0 : 1.5);
      if (!best || score > best.score) best = { t: c.t, score };
    }
    return best ? best.t : null;
  }

  function scoreWork(doc, tokens, endsWithSpace) {
    const fields = [
      [tokenize(doc.title), 3],
      [tokenize(doc.authors), 3],
      [tokenize((doc.subjects || []).join(' ') + ' ' + (doc.catNames || []).join(' ')), 0.6],
    ];
    const toks = new Map();
    fields.forEach(([ts, wt]) => ts.forEach(t => { toks.set(t, Math.max(toks.get(t) || 0, wt)); }));
    let total = 0, matched = 0;
    tokens.forEach((q, i) => {
      let best = 0;
      toks.forEach((wt, t) => {
        const s = tokenScore(q, t, i === tokens.length - 1 && !endsWithSpace);
        if (s) best = Math.max(best, s * Math.min(wt, 3) / 3 + s * 0.5);
      });
      if (best) { matched++; total += best; }
    });
    if (matched !== tokens.length) return 0;
    const boost = (doc.featured ? 0.3 : 0) + (doc.imported ? 0 : 0.4);
    return total / tokens.length + boost * 0.2;
  }

  function scoreAuthor(a, tokens, endsWithSpace, visibleCount) {
    let total = 0, matched = 0;
    tokens.forEach((q, i) => {
      let best = 0;
      a.toks.forEach(t => {
        const s = tokenScore(q, t, i === tokens.length - 1 && !endsWithSpace);
        if (s) best = Math.max(best, s * 1 + s * 0.5);
      });
      if (best) { matched++; total += best; }
    });
    if (matched !== tokens.length) return 0;
    const boost = Math.min(0.3, visibleCount * 0.05);
    return total / tokens.length + boost * 0.2 - 0.02;
  }

  function search(idx, query, opts = {}) {
    const adultOK = !!opts.adultOK;
    const countryCode = opts.countryCode || 'strict';
    const rights = opts.rightsRules || (global.BBRights && global.BBRights._rules) || null;
    const workLimit = opts.workLimit || 80;
    const authorLimit = opts.authorLimit || 8;
    const raw = fold(query).trim();
    const qt = tokenize(raw);
    if (!qt.length) return { results: [], suggestion: null, tokens: [], usedCorrection: false };
    const endsWithSpace = /\s$/.test(query);

    let changed = false;
    const corrected = qt.map((q, i) => {
      const c = correctToken(idx, q, i === qt.length - 1, endsWithSpace);
      if (c && c !== q) { changed = true; return c; }
      return q;
    });
    let suggestion = null;
    if (changed) {
      let k = 0;
      suggestion = query.trim().replace(/[A-Za-z0-9\u00C0-\u024F]+/g, w => {
        const f = fold(w);
        if (!f || STOP.has(f)) return w;
        const c = corrected[k], q = qt[k]; k++;
        return c && c !== q ? c : w;
      });
    }

    const rightsOK = d => !global.BBRights || !rights ? true : global.BBRights.isAvailable(d, countryCode, rights);
    const visible = i => (adultOK || !idx.docs[i].adult) && rightsOK(idx.docs[i]);

    const run = tokens => {
      let cand = null;
      tokens.forEach((q, i) => {
        const set = collectDocs(idx, q, i === tokens.length - 1, endsWithSpace);
        if (!cand) cand = set;
        else {
          const next = new Set();
          cand.forEach(d => { if (set.has(d)) next.add(d); });
          cand = next;
        }
      });
      const out = [];
      (cand || []).forEach(i => {
        if (!visible(i)) return;
        const score = scoreWork(idx.docs[i], tokens, endsWithSpace);
        if (score) {
          const d = idx.docs[i];
          out.push({
            doc: {
              type: 'work',
              id: d.id,
              label: d.title,
              sub: d.authors,
              work: { id: d.id, title: d.title, creators: d.authors ? d.authors.split(' · ').map(name => ({ name, role: 'author' })) : [], adult: d.adult, featured: d.featured, imported: d.imported, subjects: d.subjects, categories: d.catNames },
            },
            score,
          });
        }
      });
      const authorCands = new Set();
      tokens.forEach((q, i) => {
        const isLast = i === tokens.length - 1;
        const addTok = t => { const arr = idx.authorTok.get(t); if (arr) arr.forEach(ai => authorCands.add(ai)); };
        if (idx.authorTok.has(q)) addTok(q);
        if (isLast && !endsWithSpace && q.length >= 2) {
          idx.authorTok.forEach((arr, t) => { if (t.startsWith(q)) arr.forEach(ai => authorCands.add(ai)); });
        }
        typoCandidates(idx, q).forEach(c => addTok(c.t));
      });
      authorCands.forEach(ai => {
        const a = idx.authors[ai];
        const vis = a.works.reduce((n, i) => n + (visible(i) ? 1 : 0), 0);
        if (!vis) return;
        const score = scoreAuthor(a, tokens, endsWithSpace, vis);
        if (score) out.push({ doc: { type: 'author', id: a.name, label: a.name, sub: vis + ' work' + (vis > 1 ? 's' : '') }, score });
      });
      out.sort((a, b) => b.score - a.score);
      return out;
    };

    let results = run(qt);
    let usedCorrection = false;
    if (suggestion) {
      const alt = run(corrected);
      if (!results.length || (alt.length && alt[0].score > results[0].score + 0.05)) {
        results = alt;
        usedCorrection = true;
      }
    }
    if (results.length) {
      const top = results[0].score;
      results = results.filter(r => r.score >= top * 0.55);
    }
    const works = results.filter(r => r.doc.type === 'work').slice(0, workLimit);
    const authors = results.filter(r => r.doc.type === 'author').slice(0, authorLimit);
    const workTotal = results.reduce((n, r) => n + (r.doc.type === 'work' ? 1 : 0), 0);
    return { results: works.concat(authors), suggestion, usedCorrection, tokens: qt, workTotal };
  }

  function load(indexBuf, stubsData) {
    const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const parsed = parseIndex(indexBuf);
    const docs = expandStubs(stubsData);
    const builtA = buildAuthors(docs);
    const deletes = buildDeletes(parsed.vocab);
    const idx = { ...parsed, docs, authors: builtA.authors, authorTok: builtA.byTok, deletes };
    const ms = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - t0;
    return { idx, stats: { docs: docs.length, vocab: parsed.vocab.length, authors: builtA.authors.length, loadMs: Math.round(ms) } };
  }

  global.BBSearchEngine = { fold, tokenize, dl, load, search, parseIndex };
})(typeof self !== 'undefined' ? self : globalThis);
