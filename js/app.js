/* The Burnt Books: static MVP. Hash-routed, no build step. Data: window.CATALOG (js/catalog.js). */
(function () {
  const C = window.CATALOG || { works: [], collections: [], categories: [] };
  // expand the string table written by build_catalog.py ("§n" -> strings[n])
  if (C.strings) { const T = C.strings; const dec = o => typeof o === 'string' ? (o[0] === '\u00a7' && /^\u00a7\d+$/.test(o) ? T[+o.slice(1)] : o) : Array.isArray(o) ? o.map(dec) : o && typeof o === 'object' ? (Object.keys(o).forEach(k => { o[k] = dec(o[k]); }), o) : o;
    C.works = dec(C.works); C.collections = dec(C.collections); C.categories = dec(C.categories); delete C.strings; }
  // 18+ gate: adult works (erotica) are left out of everything until the reader opts in (remembered locally).
  // School accounts (and the preview's school view) keep the Adult room permanently off.
  let schoolMode = false; try { schoolMode = localStorage.getItem('bb-school') === 'yes'; } catch (e) {}
  let adultOK = false; try { adultOK = !schoolMode && localStorage.getItem('bb-adult') === 'yes'; } catch (e) {}
  const setAdult = v => {
    if (schoolMode && v) return;
    try { localStorage.setItem('bb-adult', v ? 'yes' : 'no'); } catch (e) {}
    location.reload();
  };
  const setSchool = v => {
    try {
      localStorage.setItem('bb-school', v ? 'yes' : 'no');
      if (v) localStorage.setItem('bb-adult', 'no');
    } catch (e) {}
    location.reload();
  };
  const COUNTRY_KEY = 'bb-country';
  let countryCode = ''; try { countryCode = localStorage.getItem(COUNTRY_KEY) || ''; } catch (e) {}
  const setCountry = code => {
    try {
      if (code) localStorage.setItem(COUNTRY_KEY, code);
      else localStorage.removeItem(COUNTRY_KEY);
    } catch (e) {}
    location.reload();
  };
  const rightsRules = C.copyrightRules || null;
  let stubsLoaded = false, stubPromise = null;
  const rightsOK = w => !window.BBRights || BBRights.isAvailable(w, countryCode || 'strict', rightsRules);
  const visibleWork = w => (adultOK || !w.adult) && rightsOK(w);
  const featuredSeed = C.works || [];
  let ALL = featuredSeed.slice(), works = ALL.filter(visibleWork);
  let byId = Object.fromEntries(ALL.map(w => [w.id, w]));
  const colls = Object.fromEntries((C.collections || []).map(c => [c.id, c]));
  const cats = C.categories || [];
  const catById = Object.fromEntries(cats.map(c => [c.id, c]));
  cats.forEach(c => { c.total = c.count || 0; });
  const applyVisibleCounts = () => {
    if (stubsLoaded) {
      cats.forEach(c => { c.count = works.filter(w => (w.categories || []).includes(c.id)).length; });
      return;
    }
    cats.forEach(c => { c.count = adultOK ? c.total : Math.max(0, c.total - (c.adultCount || 0)); });
  };
  applyVisibleCounts();
  const banner = (title, sub, extra = '') => `<div class="page-banner"><h1 class="plate">${title}</h1>${sub ? `<p>${sub}</p>` : ''}${extra}</div>`;
  const shelfCats = cats.filter(c => c.shelf).sort((a, b) => a.order - b.order);
  const sections = C.sections || [];
  const sectionById = Object.fromEntries(sections.map(s => [s.id, s]));
  const librarySection = sections.find(s => s.home) || { id: 'library', name: 'The Library', shelves: shelfCats.map(c => c.id) };
  let activeSection = librarySection;
  const locked = c => c.adult && (!adultOK || schoolMode);
  const photoOf = c => {
    let x = c; const seen = new Set();
    while (x && !x.shelf && x.parent && catById[x.parent] && !seen.has(x.id)) { seen.add(x.id); x = catById[x.parent]; }
    if (x && x.shelf) return x.id;
    return c.photo || 'fiction';
  };
  const SHARDS = C.shardCount || 64;
  const shardOf = id => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0; return (Math.abs(h) % SHARDS).toString(16).padStart(2, '0'); };
  const versionCount = w => (w.versions && w.versions.length) || w.versionCount || 1;
  const peopleOf = (w, role) => {
    const p = (w.people && w.people[role]) || [];
    if (role === 'authors' && !p.length) return (w.creators || []).map(c => c.name).filter(Boolean);
    return p;
  };
  const unk = v => (v && String(v).trim() && v !== 'Unknown (needs review)') ? v : 'Unknown';
  const sectionShelves = (sec, L) => {
    const ids = (sec.shelves || []).filter(id => catById[id]);
    const order = (L ? L.order : ids).filter(id => ids.includes(id));
    ids.forEach(id => { if (!order.includes(id)) order.push(id); });
    return order;
  };
  const writeSectionOrder = (sec, newOrder, L) => {
    const set = new Set(sec.shelves || []);
    let i = 0;
    L.order = L.order.map(id => set.has(id) ? newOrder[i++] : id);
    newOrder.slice(i).forEach(id => { if (!L.order.includes(id)) L.order.push(id); });
  };
  const hasHostedText = w => !!(w.hasText || (w.versions && w.versions.some(v => v.text)));
  const PAGE_SIZE = 60;
  const pager = (total, page, hrefFn) => {
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const p = Math.min(pages, Math.max(1, page || 1));
    if (pages <= 1) return '';
    const item = (n, label, off) => off ? `<span class="muted">${label}</span>` : `<a href="${hrefFn(n)}">${label}</a>`;
    return `<nav class="pager" aria-label="Pagination">${item(p - 1, 'Previous', p <= 1)} <span>Page ${p} of ${pages}</span> ${item(p + 1, 'Next', p >= pages)}</nav>`;
  };
  const app = document.getElementById('app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CONF = {
    attested: ['Attested', 'Survives in physical sources; the text shown is what those sources say.'],
    reconstruction: ['Scholarly reconstruction', 'Rebuilt by scholars from partial evidence.'],
    speculative: ['Speculative', 'Creative or proposed content that is not in the surviving sources.'],
    undeciphered: ['Undeciphered', 'The object survives but no reading of its text is accepted. Nothing here is a claim about meaning.'],
  };
  const conf = c => `<span class="conf ${esc(c)}" title="${esc((CONF[c] || [])[1])}">${esc((CONF[c] || [c])[0])}</span>`;
  const creators = w => w.creators.map(c => c.name).join(', ');
  const ERAS = ['Ancient', 'Medieval', 'Early modern', '19th century', '20th century', 'Unknown'];
  const uniq = a => [...new Set(a)];
  let allSubjects = uniq(works.flatMap(w => w.subjects || [])).sort();
  let allLangs = uniq(works.flatMap(w => w.languages || [])).sort();
  const hash = s => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };
  const shortTitle = t => t.replace(/\s*[;:]\s.*$/, '').replace(/\s*—\s*Volume.*$/i, '').slice(0, 70);
  const shortAuthor = w => (w.creators[0] ? w.creators[0].name.replace(/\s*\(.*?\)/g, '').replace(/\s*\[.*?\]/g, '') : '') + (w.creators.length > 1 ? ' et al.' : '');
  const rank = w => (w.featured ? 0 : w.imported ? 2 : 1);   // curated first
  const primaryCat = w => (w.categories.find(c => !['fiction', 'non-fiction'].includes(c)) || w.categories[0]);

  // ---------- covers ----------
  function cover(w, catId, size = '', tag = 'a') {
    const c = catById[catId || primaryCat(w)] || cats[0];
    const h = hash(w.id);
    const cls = `cover m-${c.mood} v${h % 6} h${h % 4} ${size}`;
    const label = `${w.title} by ${creators(w)}`;
    const inner = `<span class="ct">${esc(shortTitle(w.title))}</span><span class="ca">${esc(shortAuthor(w))}</span>`;
    return tag === 'a' ? `<a class="${cls}" href="#/work/${esc(w.id)}" title="${esc(label)}" aria-label="${esc(label)}">${inner}</a>`
                       : `<div class="${cls}" aria-hidden="true">${inner}</div>`;
  }
  function card(w, catId) {
    const s = w.summary && w.summary.short;
    return `<a class="card" href="#/work/${esc(w.id)}">${cover(w, catId, 'sm', 'div')}
      <div class="body"><h3>${esc(w.title)}</h3>
      <div class="by">${esc(creators(w))} · ${esc(w.era)}</div>
      <div>${conf(w.confidence)}</div>
      ${s ? `<p>${esc(s)}</p>` : `<p class="pending">Summary pending</p>`}
      <div class="tags">${(w.categories || []).slice(0, 3).map(t => `<span class="tag">${esc((catById[t] || {}).name || t)}</span>`).join('')}<span class="tag">${versionCount(w)} version${versionCount(w) !== 1 ? 's' : ''}</span></div></div>
    </a>`;
  }
  const worksIn = id => works.filter(w => w.categories.includes(id)).sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));

  // ---------- catalogue index (lazy) + search ----------
  function expandStubs(data) {
    const ci = data.cats, langs = data.langs, eras = data.eras, confs = data.conf, subjects = data.subjects || [];
    return (data.rows || []).map(r => ({
      id: r[0], title: r[1],
      creators: r[2] ? r[2].split(' · ').map(name => ({ name, role: 'author' })) : [],
      categories: (r[3] || []).map(i => ci[i]).filter(Boolean),
      languages: (r[4] || []).map(i => langs[i]).filter(Boolean),
      era: eras[r[5]] || 'Unknown',
      versionCount: r[6],
      featured: !!(r[7] & 1), imported: !!(r[7] & 2), adult: !!(r[7] & 4), free: !!(r[7] & 8), hasText: !!(r[7] & 16),
      confidence: confs[r[8]] || 'attested',
      subjects: (r[9] || []).map(i => subjects[i]).filter(Boolean),
      latestDeath: r[10] || 0,
      publicationYear: r[11] || 0,
      summary: { short: null, pending: true },
    }));
  }
  function installWorks(list) {
    const seed = Object.fromEntries(featuredSeed.map(w => [w.id, w]));
    ALL = list.map(w => {
      const s = seed[w.id];
      if (!s) return w;
      return Object.assign({}, w, { summary: s.summary, versions: s.versions, confidenceNote: s.confidenceNote, featured: s.featured || w.featured, sources: s.sources });
    });
    works = ALL.filter(visibleWork);
    byId = Object.fromEntries(ALL.map(w => [w.id, w]));
    allSubjects = uniq(works.flatMap(w => w.subjects || [])).sort();
    allLangs = uniq(works.flatMap(w => w.languages || [])).sort();
    stubsLoaded = true;
    applyVisibleCounts();
  }
  function loadStubs() {
    if (stubsLoaded) return Promise.resolve();
    if (stubPromise) return stubPromise;
    stubPromise = fetch(C.stubPath || 'catalog/stubs.json')
      .then(r => { if (!r.ok) throw new Error('stubs ' + r.status); return r.json(); })
      .then(data => installWorks(expandStubs(data)))
      .catch(err => { console.warn('Catalogue index failed to load', err); stubPromise = null; });
    return stubPromise;
  }
  loadStubs();
  const workShardCache = {};
  async function loadWork(id) {
    if (byId[id] && byId[id].versions && byId[id].sources) return byId[id];
    const sh = shardOf(id);
    if (!workShardCache[sh]) {
      workShardCache[sh] = fetch((C.worksPath || 'catalog/works/') + sh + '.json')
        .then(r => { if (!r.ok) throw new Error('shard ' + r.status); return r.json(); })
        .then(arr => { const map = {}; (arr || []).forEach(w => { map[w.id] = w; }); return map; });
    }
    const map = await workShardCache[sh];
    const w = map[id];
    if (w) byId[id] = Object.assign(byId[id] || {}, w);
    return w || byId[id] || null;
  }
  const loadingMsg = () => { app.innerHTML = '<p class="muted" style="padding:2rem 0">Loading the catalogue…</p>'; };

  function highlight(text, tokens) {
    let out = esc(text);
    tokens.forEach(t => { if (t.length > 1) out = out.replace(new RegExp(`\\b(${t.replace(/[^a-z0-9]/g, '')}[a-z]*)`, 'gi'), '<mark>$1</mark>'); });
    return out;
  }
  let acSeq = 0;
  function mountSearch(host, big) {
    const id = 'ac' + (++acSeq);
    host.classList.add('search'); if (big) host.classList.add('big');
    host.innerHTML = `<form role="search" autocomplete="off">
        <input type="search" name="q" placeholder="Search titles and authors…" aria-label="Search titles and authors"
          role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}">
        ${big ? '<button type="submit">Search</button>' : ''}
      </form><div class="ac" id="${id}" role="listbox" hidden></div>`;
    const input = host.querySelector('input'), box = host.querySelector('.ac'), form = host.querySelector('form');
    let items = [], sel = -1, timer;
    const close = () => { box.hidden = true; input.setAttribute('aria-expanded', 'false'); sel = -1; };
    const go = href => { close(); location.hash = href; };
    let renderGen = 0;
    async function render() {
      const q = input.value;
      const gen = ++renderGen;
      if (!q.trim()) { close(); return; }
      if (!stubsLoaded || !window.BBSearch.isReady()) {
        box.innerHTML = '<div class="dym muted">Loading the catalogue…</div>'; box.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        await Promise.all([loadStubs(), window.BBSearch.ready()]).catch(() => {});
        if (gen !== renderGen) return;
        if (input.value.trim()) render();
        return;
      }
      const r = await window.BBSearch.search(q, { adultOK, countryCode: countryCode || 'strict', rightsRules });
      if (gen !== renderGen || input.value !== q) return;
      const toks = window.BBSearch.tokenize(r.usedCorrection ? r.suggestion : q);
      const ws = r.results.filter(x => x.doc.type === 'work').slice(0, 6);
      const as = r.results.filter(x => x.doc.type === 'author').slice(0, 3);
      items = [];
      let html = '';
      if (r.suggestion) {
        html += `<div class="dym">Did you mean <a href="#/search?q=${encodeURIComponent(r.suggestion)}" data-fill="${esc(r.suggestion)}"><b>${esc(r.suggestion)}</b></a>?${r.usedCorrection ? ' <span class="muted">Showing results for it.</span>' : ''}</div>`;
      }
      if (ws.length) {
        html += '<div class="grp">Books</div>';
        ws.forEach(x => { const w = x.doc.work; items.push('#/work/' + w.id);
          html += `<a role="option" id="${id}-${items.length - 1}" href="#/work/${esc(w.id)}" aria-selected="false">${cover(w, null, 'mini', 'div')}<span><span class="t">${highlight(w.title, toks)}</span><br><span class="s">${highlight(creators(w), toks)}</span></span></a>`; });
      }
      if (as.length) {
        html += '<div class="grp">Authors</div>';
        as.forEach(x => { const href = '#/search?q=' + encodeURIComponent(x.doc.label); items.push(href);
          html += `<a role="option" id="${id}-${items.length - 1}" href="${esc(href)}" aria-selected="false"><span><span class="t">${highlight(x.doc.label, toks)}</span><br><span class="s">${esc(x.doc.sub)}</span></span></a>`; });
      }
      if (!ws.length && !as.length) html += '<div class="dym muted">No close matches yet. Try another spelling.</div>';
      html += `<a class="all" href="#/search?q=${encodeURIComponent(q.trim())}">See all results for “${esc(q.trim())}”</a>`;
      box.innerHTML = html; box.hidden = false; input.setAttribute('aria-expanded', 'true'); sel = -1;
      const dym = box.querySelector('[data-fill]');
      if (dym) dym.addEventListener('mousedown', e => { e.preventDefault(); input.value = dym.dataset.fill; render(); input.focus(); });
    }
    const mark = () => { [...box.querySelectorAll('[role=option]')].forEach((el, i) => el.setAttribute('aria-selected', i === sel ? 'true' : 'false'));
      input.setAttribute('aria-activedescendant', sel >= 0 ? `${id}-${sel}` : ''); };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(render, 60); });
    input.addEventListener('focus', () => { if (input.value.trim()) render(); });
    input.addEventListener('keydown', e => {
      if (box.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(-1, sel - 1); mark(); }
      else if (e.key === 'Escape') close();
      else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); go(items[sel]); }
    });
    input.addEventListener('blur', () => setTimeout(close, 150));
    box.addEventListener('click', e => { if (e.target.closest('a')) close(); });
    form.addEventListener('submit', e => { e.preventDefault(); if (input.value.trim()) go('#/search?q=' + encodeURIComponent(input.value.trim())); });
    return input;
  }
  const headInput = mountSearch(document.getElementById('head-search'), false);

  // ---------- theme ----------
  const themeBtn = document.getElementById('theme');
  const setThemeLabel = () => { const dim = document.documentElement.dataset.theme === 'lamplight'; themeBtn.textContent = dim ? 'Parchment' : 'Lamplight'; themeBtn.setAttribute('aria-label', dim ? 'Switch to parchment (light) theme' : 'Switch to lamplight (dim) theme'); };
  themeBtn.addEventListener('click', () => { const d = document.documentElement; d.dataset.theme = d.dataset.theme === 'lamplight' ? 'parchment' : 'lamplight'; try { localStorage.setItem('bb-theme', d.dataset.theme); } catch (e) {} setThemeLabel(); });
  setThemeLabel();

  // ---------- pages ----------
  // ---------- demo accounts: NO real auth. A display name in localStorage, no password, this device only ----------
  const USER_KEY = 'bb-demo-user';
  const getUser = () => { try { return localStorage.getItem(USER_KEY) || ''; } catch (e) { return ''; } };
  const layoutKey = u => 'bb-shelves:' + u.trim().toLowerCase();
  const defaultOrder = () => shelfCats.map(c => c.id);
  function loadLayout(u) {
    let L = null;
    if (u) { try { L = JSON.parse(localStorage.getItem(layoutKey(u)) || 'null'); } catch (e) { L = null; } }
    const def = defaultOrder();
    const order = (L && Array.isArray(L.order) ? L.order.filter((id, i, a) => def.includes(id) && a.indexOf(id) === i) : []);
    def.forEach(id => { if (!order.includes(id)) order.push(id); });   // genres added later appear at the end
    return { order, hidden: new Set(L && Array.isArray(L.hidden) ? L.hidden.filter(id => def.includes(id)) : []), custom: !!L };
  }
  const saveLayout = (u, L) => { try { localStorage.setItem(layoutKey(u), JSON.stringify({ order: L.order, hidden: [...L.hidden], saved: new Date().toISOString() })); } catch (e) {} };
  const resetLayout = u => { try { localStorage.removeItem(layoutKey(u)); } catch (e) {} };
  const acctLink = document.getElementById('acct');
  const setAcct = () => { const u = getUser(); acctLink.textContent = u ? `My library (${u})` : 'Sign in (demo)'; };
  setAcct();

  const demoUnlocked = () => !!getUser();
  const safeNext = n => {
    if (!n) return '';
    let h = String(n);
    if (h.startsWith('/') && !h.startsWith('//')) h = '#' + h;
    if (!h.startsWith('#/')) return '';
    if (h.startsWith('#/account') || h.includes('//')) return '';
    return h;
  };
  const sourceInfo = v => {
    const url = v && v.source && v.source.url;
    if (!url) return null;
    const name = ((v.source.name) || '').trim();
    let label = 'Read at the official source';
    if (/gutenberg/i.test(name) || /gutenberg\.org/i.test(url)) label = 'Read at Project Gutenberg';
    else if (/standard\s*ebooks/i.test(name) || /standardebooks\.org/i.test(url)) label = 'Read at Standard Ebooks';
    return { url, label, name: name || label };
  };
  const bestSource = w => {
    const vs = (w && w.versions) || [];
    const rank = s => /gutenberg\.org/i.test(s.url) ? 0 : /standardebooks\.org/i.test(s.url) ? 1 : 2;
    return vs.map(sourceInfo).filter(Boolean).sort((a, b) => rank(a) - rank(b))[0] || null;
  };
  const sourceCtaHTML = (w, v) => {
    const s = (v && sourceInfo(v)) || bestSource(w);
    if (s) return `<p><a class="btn" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a></p>
      <p class="muted">We don’t host this text yet. The link opens the legitimate public-domain source.</p>`;
    return `<div class="note"><b>Full text coming soon.</b> We don’t host this book yet, and there is no Project Gutenberg or Standard Ebooks link in the catalogue.</div>`;
  };
  const readHref = (wid, vid) => `#/read/${esc(wid)}/${esc(vid)}`;
  const signInNextHref = next => `#/account?next=${encodeURIComponent(next)}`;
  const hostedReadCTA = (w, v, kind, primary) => {
    const href = readHref(w.id, v.id);
    const titleBit = primary ? `: ${esc(v.title)}` : '';
    if (kind === 'fanfic') {
      return primary ? `<p><a class="btn" href="${href}">Start reading${titleBit}</a></p>` : `<a class="btn" href="${href}">Read free</a>`;
    }
    if (demoUnlocked()) {
      const note = primary ? `<p class="muted">Preview: you are signed in on a demo account. This read is unlocked here and nothing is charged. When payments are live it will cost A$1.</p>` : '';
      return primary ? `<p><a class="btn" href="${href}">Read (preview)${titleBit}</a></p>${note}` : `<a class="btn" href="${href}">Read (preview)</a>`;
    }
    const sign = signInNextHref(href);
    const note = primary ? `<p class="muted">This read will cost A$1 when payments are live. On this preview, sign in to a demo account to open the book. Nothing is charged.</p>` : '';
    return primary ? `<p><a class="btn" href="${sign}">Sign in (demo) to preview this read</a></p>${note}` : `<a class="btn" href="${sign}">Sign in (demo) to read</a>`;
  };


  function home(params) {
    const eroticaHidden = (!adultOK && catById.erotica) ? (catById.erotica.adultCount || catById.erotica.total || 0) : 0;
    const nWorks = stubsLoaded ? works.length : ((C.totalWorks || works.length) - eroticaHidden);
    const nv = C.totalVersions || works.reduce((n, w) => n + versionCount(w), 0);
    const nt = C.hostedTexts || works.reduce((n, w) => n + (hasHostedText(w) ? 1 : 0), 0);
    const featured = featuredSeed.filter(w => w.featured && visibleWork(w));
    const user = getUser();
    app.innerHTML = `
      <section class="hero">
        <h1>Every book, every version, honestly labelled.</h1>
        <p class="lead">Originals, translations and editions grouped under one work, each with a short original summary and a clear label for what is attested, reconstructed, speculative or still unread.</p>
        <div id="hero-search"></div>
        <div class="stats"><div><b>${nWorks.toLocaleString()}</b>works</div><div><b>${nv.toLocaleString()}</b>versions</div><div><b>${nt.toLocaleString()}</b>hosted texts</div><div><b>${(librarySection.shelves || []).length}</b>library shelves</div></div>
      </section>
      <h2>Featured books</h2>
      <div class="featured" tabindex="0" aria-label="Featured books">${featured.map(w => `<a class="feat" href="#/work/${esc(w.id)}">${cover(w, null, 'sm', 'div')}<div><h3>${esc(w.title)}</h3><div class="muted" style="font-size:.85rem">${esc(creators(w))}</div><div style="margin-top:4px">${conf(w.confidence)}</div><p>${esc(w.summary.short)}</p></div></a>`).join('')}</div>
      <h2>The library</h2>
      <p class="muted">The main bookcase holds stories, poetry and plays. Other rooms of the library are just below, including <a href="#/research">Journals &amp; Research</a>. Schools can <a href="#/schools">apply for a cheaper site licence</a>. See also <a href="#/genres">all genres and subgenres</a>. ${user ? `Signed in as <b>${esc(user)}</b> (demo): use “Arrange shelves” to reorder or hide genres in this room.` : `<a href="#/account">Sign in (demo)</a> to arrange the shelves your way.`} The shelf scenes are generated photographic artwork, not real photographs, and the books in them are props, not the real covers. ${rightsBanner()}</p>
      <section class="bookcase case" id="case" aria-label="Main library bookcase"></section>
      <h2>Other rooms</h2>
      <p class="muted">Kids, comics, non-fiction, journals &amp; research, fan fiction and adult work each have their own room.</p>
      <div class="area-grid">${roomsHTML()}</div>`;
    mountSearch(document.getElementById('hero-search'), true);
    arranging = !!(user && params && params.get('arrange') === '1');
    activeSection = librarySection;
    renderCase();
  }

  function roomsHTML() {
    return sections.filter(s => !s.home).map(s => {
      const schoolBlocked = s.adult && schoolMode;
      const lk = (s.adult && !adultOK) || schoolBlocked;
      const n = (s.shelves || []).reduce((sum, id) => sum + ((catById[id] || {}).count || 0), 0);
      const researchN = (C.researchCounts && C.researchCounts.total) || 0;
      const meta = schoolBlocked ? 'Not available on school accounts'
        : (lk ? '18+ · hidden until you opt in'
        : (s.kind === 'research' || s.id === 'research') ? (researchN ? `${researchN.toLocaleString()} open-access records` : 'Open-access journals and preprints')
        : (s.free ? (n ? `Free to read · ${n.toLocaleString()} works` : 'Free to read · open for submissions') : (n ? `${n.toLocaleString()} works` : 'Open for submissions')));
      const href = (s.kind === 'research' || s.id === 'research') ? '#/research' : `#/section/${s.id}`;
      return `<a class="area-card${s.theme ? ' ' + s.theme : ''}${lk ? ' locked' : ''}" href="${href}">
        <img src="assets/photo/${esc(s.photo || 'fiction')}.webp" alt="" width="960" height="518" loading="lazy" decoding="async">
        <span class="gplate">${esc(s.name)}</span>
        <div class="abody"><div class="muted">${esc(meta)}</div><p>${esc(s.description)}</p></div>
      </a>`;
    }).join('');
  }

  async function sectionPage(id, params) {
    const sec = sectionById[id];
    if (!sec) { app.innerHTML = '<h1>Room not found</h1><p><a href="#/">Back to the library</a></p>'; return; }
    if (sec.kind === 'research' || sec.id === 'research') { researchPage(params); return; }
    if (sec.adult && schoolMode) {
      app.innerHTML = `<p><a href="#/">← The library</a></p><div class="room-banner"><div class="rb-text"><h1>${esc(sec.name)}</h1>
        <p>The Adult room is permanently off for school accounts. It cannot be turned on from a verified school, or from this preview's school view.</p>
        <p><a class="btn" href="#/">Back to the library</a></p></div></div>`;
      return;
    }
    if (sec.adult && !adultOK) {
      app.innerHTML = `<p><a href="#/">← The library</a></p><div class="room-banner"><div class="rb-text"><h1>${esc(sec.name)}</h1>
        <p>This room is for adults only. Its books are hidden everywhere on the site until you confirm you are 18 or over. Your choice is stored on this device only.</p>
        <p><button type="button" class="btn adult-yes">I'm 18 or over: show this room</button> <a class="btn ghost" href="#/">No thanks</a></p></div></div>`;
      return;
    }
    document.title = sec.name + ' · The Burnt Books';
    const user = getUser();
    const kids = cats.filter(c => (sec.shelves || []).includes(c.parent) || ((sec.shelves || []).includes(c.id) && !c.shelf));
    // subgenres of this section's shelves
    const subs = cats.filter(c => !c.shelf && (sec.shelves || []).includes(c.parent)).sort((a, b) => a.order - b.order);
    app.innerHTML = `<div class="room ${esc(sec.theme || '')}">
      <p><a href="#/">← The library</a></p>
      <div class="room-banner"><img src="assets/photo/${esc(sec.photo || 'fiction')}.webp" alt="">
        <div class="rb-text"><h1>${esc(sec.name)}</h1><p>${esc(sec.description)}</p></div></div>
      ${sec.note ? `<div class="note">${esc(sec.note)}</div>` : ''}
      ${sec.adult ? adultSwitch() : ''}
      ${subs.length ? `<p class="subs">In this room: ${subs.map(s => `<a class="tag" href="#/category/${s.id}">${esc(s.name)}${s.count ? ` <span class="muted">${s.count}</span>` : ''}</a>`).join(' ')}</p>` : ''}
      <p class="muted">${user ? `Signed in as <b>${esc(user)}</b> (demo): use “Arrange shelves” to reorder or hide genres in this room.` : `<a href="#/account">Sign in (demo)</a> to arrange these shelves your way.`}</p>
      <section class="bookcase case" id="case" aria-label="${esc(sec.name)} bookcase"></section>
    </div>`;
    arranging = !!(user && params && params.get('arrange') === '1');
    activeSection = sec;
    renderCase();
  }

  let arranging = false;
  function shelfHTML(c, i, L, listLength) {
    const lk = locked(c), hid = L.hidden.has(c.id), scene = window.BBScenes.render(c.id, i < 4);
    const meta = lk ? '18+ · hidden' : c.free ? `Free to read · ${c.count ? c.count + ' works' : 'open for submissions'}` : `${c.count} work${c.count === 1 ? '' : 's'}`;
    if (arranging) {
      const n = esc(c.name);
      return `<section class="shelf arr${hid ? ' is-hidden' : ''}${lk ? ' locked' : ''}" data-id="${c.id}" draggable="true" aria-label="${n} shelf, position ${i + 1}${hid ? ', hidden' : ''}">
        <div class="window">${scene}<div class="arr-tools"><span class="grip" title="Drag to move" aria-hidden="true">⠿ Drag</span>
          <button type="button" data-top aria-label="Move ${n} to the top"${i === 0 ? ' disabled' : ''}>Top</button><button type="button" data-mv="-1" aria-label="Move ${n} up"${i === 0 ? ' disabled' : ''}>↑</button><button type="button" data-mv="1" aria-label="Move ${n} down"${i === L.order.length - 1 ? ' disabled' : ''}>↓</button>
          <button type="button" data-hide aria-pressed="${hid}" aria-label="${hid ? 'Show' : 'Hide'} ${n}">${hid ? 'Show' : 'Hide'}</button></div>${hid ? '<span class="hid-badge">Hidden</span>' : ''}</div>
        <div class="board"><span class="plate"><span class="pn">${n}</span></span><span class="meta"><span class="cnt">${i + 1} of ${listLength}</span></span></div></section>`;
    }
    return `<section class="shelf${lk ? ' locked' : ''}" data-id="${c.id}" aria-labelledby="sh-${c.id}">
      ${lk ? `<div class="window">${scene}<div class="gate" role="group" aria-label="Adult shelf"><b>18+ only</b><p>Adult literature. This shelf, and every adult book in search, featured and other shelves, stays hidden until you confirm your age. Your choice is remembered on this device only.</p><button type="button" class="btn adult-yes">I'm 18 or over: show this shelf</button></div></div>`
           : `<a class="window" href="#/category/${c.id}" aria-label="Open the ${esc(c.name)} shelf, ${esc(meta)}">${scene}<span class="open" aria-hidden="true">Open shelf →</span></a>`}
      <div class="board"><a class="plate" id="sh-${c.id}" href="#/category/${c.id}"><span class="pn">${esc(c.name)}</span></a><span class="meta"><span class="cnt">${esc(meta)}</span><a class="seeall" href="#/category/${c.id}" tabindex="-1">See all →</a></span></div></section>`;
  }

  function renderCase(focusSel) {
    const case_ = document.getElementById('case'); if (!case_) return;
    const user = getUser(), L = loadLayout(user);
    const sec = activeSection || librarySection;
    const vis = sectionShelves(sec, L);
    const list = vis.map(id => catById[id]).filter(c => c && (arranging || !L.hidden.has(c.id)));
    const shown = list.filter(c => !L.hidden.has(c.id)).length;
    case_.classList.toggle('arranging', arranging);
    case_.innerHTML = `
      <div class="case-crown" aria-hidden="true"></div>
      <div class="case-title">${user ? `<button class="scene-toggle arr-btn" type="button" id="arrange-toggle" aria-pressed="${arranging}">${arranging ? 'Done arranging' : 'Arrange shelves'}</button>` : ''}<span>${esc(sec.name || 'The Burnt Books Library')}</span><button class="scene-toggle" type="button" id="scene-toggle" aria-pressed="false">Pause scenes</button></div>
      ${arranging ? `<div class="arr-bar" role="region" aria-label="Arrange shelves">
        <p><b>Arranging the ${esc(sec.name)} shelves for ${esc(user)}</b> <span class="mock">Demo account: saved on this device only</span><br>Drag a shelf onto another to move it there, or use Top, ↑ and ↓. Hide genres you don't want; hidden shelves stay here, dimmed. ${shown} of ${list.length} shown in this room.</p>
        <div><button type="button" class="btn ghost" id="arr-reset"${L.custom ? '' : ' disabled'}>Reset this room</button> <button type="button" class="btn" id="arr-done">Done</button></div>
        <p class="sr-only" aria-live="polite" id="arr-live"></p></div>` : ''}
      <div class="case-body${list.length % 2 ? ' odd' : ''}">${list.map((c, i) => shelfHTML(c, i, L, list.length)).join('')}${list.length % 2 ? '<div class="shelf spare" aria-hidden="true"><div class="window"></div><div class="board"></div></div>' : ''}<div class="upright" aria-hidden="true"></div></div>
      <div class="plinth" aria-hidden="true"></div>`;
    startScenes();
    if (arranging) wireArrange(case_, user, L);
    if (focusSel) { const el = case_.querySelector(focusSel); if (el && !el.disabled) el.focus(); else { const s = focusSel.match(/data-id="([^"]+)"/); const sh = s && case_.querySelector(`.shelf[data-id="${s[1]}"] button:not([disabled])`); if (sh) sh.focus(); } }
    const t = document.getElementById('arrange-toggle');
    if (t) t.addEventListener('click', () => { arranging = !arranging; if (!arranging && /arrange=1/.test(location.hash)) history.replaceState(null, '', '#/'); renderCase(arranging ? '#arr-done' : '#arrange-toggle'); });
  }

  function wireArrange(case_, user, L) {
    const live = msg => { const el = document.getElementById('arr-live'); if (el) el.textContent = msg; };
    const name = id => (catById[id] || {}).name || id;
    const sec = activeSection || librarySection;
    const commit = (sel, msg) => { saveLayout(user, L); renderCase(sel); live(msg); };
    const moveTo = (id, idx) => {
      const vis = sectionShelves(sec, L);
      const from = vis.indexOf(id); if (from < 0 || idx === from || idx < 0 || idx >= vis.length) return false;
      vis.splice(from, 1); vis.splice(idx, 0, id);
      writeSectionOrder(sec, vis, L); return true;
    };
    case_.querySelector('#arr-done').addEventListener('click', () => { arranging = false; if (/arrange=1/.test(location.hash)) history.replaceState(null, '', location.hash.replace(/([?&])arrange=1&?/, '$1').replace(/[?&]$/, '') || '#/'); renderCase('#arrange-toggle'); });
    case_.querySelector('#arr-reset').addEventListener('click', () => {
      writeSectionOrder(sec, (sec.shelves || []).slice(), L);
      saveLayout(user, L); renderCase('#arr-done'); live('This room was reset to the default shelf order.');
    });
    const visNow = () => sectionShelves(sec, L);
    case_.querySelectorAll('.shelf.arr').forEach(sh => {
      const id = sh.dataset.id;
      sh.querySelectorAll('[data-mv]').forEach(b => b.addEventListener('click', () => {
        const vis = visNow(), i = vis.indexOf(id), j = i + Number(b.dataset.mv);
        if (moveTo(id, j)) commit(`.shelf[data-id="${id}"] [data-mv="${b.dataset.mv}"]`, `${name(id)} moved to position ${j + 1} of ${visNow().length}.`);
      }));
      sh.querySelector('[data-top]').addEventListener('click', () => {
        if (moveTo(id, 0)) commit(`.shelf[data-id="${id}"] [data-mv="1"]`, `${name(id)} moved to the top of this room.`);
      });
      sh.querySelector('[data-hide]').addEventListener('click', () => {
        if (L.hidden.has(id)) L.hidden.delete(id); else L.hidden.add(id);
        commit(`.shelf[data-id="${id}"] [data-hide]`, `${name(id)} ${L.hidden.has(id) ? 'hidden' : 'shown'}.`);
      });
      sh.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; sh.classList.add('dragging'); });
      sh.addEventListener('dragend', () => { sh.classList.remove('dragging'); case_.querySelectorAll('.drop-target').forEach(x => x.classList.remove('drop-target')); });
      sh.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; sh.classList.add('drop-target'); });
      sh.addEventListener('dragleave', () => sh.classList.remove('drop-target'));
      sh.addEventListener('drop', e => {
        e.preventDefault();
        const src = e.dataTransfer.getData('text/plain');
        const vis = visNow();
        if (src && src !== id && moveTo(src, vis.indexOf(id))) commit(null, `${name(src)} moved to position ${visNow().indexOf(src) + 1} of ${visNow().length}.`);
      });
    });
  }
  app.addEventListener('click', e => {
    if (e.target.closest('.adult-yes')) { e.preventDefault(); setAdult(true); }
    else if (e.target.closest('.adult-no')) { e.preventDefault(); setAdult(false); }
  });

  // Animate only the shelves on screen; everything else stays paused (CSS default). Parallax: rAF, transform only.
  let sceneObserver = null, stopParallax = () => {};
  function startScenes() {
    if (sceneObserver) sceneObserver.disconnect();
    stopParallax();
    const shelvesEls = [...app.querySelectorAll('.shelf:not(.spare)')];
    const live = new Set();
    const case_ = app.querySelector('.bookcase'), btn = document.getElementById('scene-toggle');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let still = false; try { still = localStorage.getItem('bb-scenes') === 'paused'; } catch (e) {}
    let raf = 0, mx = 0;
    const measure = () => shelvesEls.forEach(el => { const L = el.querySelector('.layer'), W = el.querySelector('.window'); el._L = L; el._sy = Math.max(0, (L.offsetHeight - W.offsetHeight) / 2 - 2); el._sx = Math.max(0, (L.offsetWidth - W.offsetWidth) / 2 - 2); });
    const tick = () => {
      raf = 0;
      const vh = window.innerHeight;
      live.forEach(el => {
        const r = el.getBoundingClientRect(), p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2)));
        el._L.style.transform = `translate3d(calc(-50% + ${(-mx * Math.min(10, el._sx)).toFixed(1)}px),calc(-50% + ${(-p * el._sy).toFixed(1)}px),0)`;
      });
    };
    const kick = () => { if (!raf && !still && !reduce.matches) raf = requestAnimationFrame(tick); };
    const onMouse = e => { mx = e.clientX / window.innerWidth - .5; kick(); };
    const onResize = () => { measure(); kick(); };
    const reset = () => shelvesEls.forEach(el => { if (el._L) el._L.style.transform = ''; });
    measure();
    if ('IntersectionObserver' in window) {
      sceneObserver = new IntersectionObserver(entries => entries.forEach(e => {
        e.target.classList.toggle('live', e.isIntersecting);
        if (e.isIntersecting) live.add(e.target); else live.delete(e.target);
      }), { rootMargin: '60px 0px' });
      shelvesEls.forEach(el => sceneObserver.observe(el));
    } else shelvesEls.forEach(el => { el.classList.add('live'); live.add(el); });
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', onResize);
    case_.addEventListener('mousemove', onMouse);
    stopParallax = () => { window.removeEventListener('scroll', kick); window.removeEventListener('resize', onResize); case_.removeEventListener('mousemove', onMouse); if (raf) cancelAnimationFrame(raf); raf = 0; };
    const apply = () => { case_.classList.toggle('still', still); btn.textContent = still ? 'Play scenes' : 'Pause scenes'; btn.setAttribute('aria-pressed', String(still)); if (still || reduce.matches) reset(); else kick(); };
    btn.addEventListener('click', () => { still = !still; try { localStorage.setItem('bb-scenes', still ? 'paused' : 'playing'); } catch (e) {} apply(); });
    apply();
  }

  function account(params) {
    document.title = 'My library (demo) · The Burnt Books';
    const next = safeNext(params && params.get('next'));
    const u = getUser();
    if (!u) {
      app.innerHTML = `${banner('Sign in', 'Demo accounts only: no password, stored on this device.', '<span class="mock">Demo</span>')}
        <div class="note"><b>This is a demo, not a real account.</b> There is no password and nothing is sent anywhere: your display name and shelf layout are kept in this browser only (localStorage). Real accounts come later.</div>
        <form id="signin" class="signin"><label for="dn">Display name</label><input id="dn" name="dn" maxlength="40" required autocomplete="off" placeholder="e.g. Chris"><button class="btn" type="submit">Sign in (demo)</button></form>
        ${next ? `<p class="muted">After you sign in you’ll go back to the book.</p>` : ''}`;
      document.getElementById('signin').addEventListener('submit', e => { e.preventDefault(); const v = document.getElementById('dn').value.trim().replace(/\s+/g, ' '); if (!v) return; try { localStorage.setItem(USER_KEY, v); } catch (er) {} setAcct(); const dest = next || '#/account'; if ((location.hash || '#') === dest) account(); else location.hash = dest; });
      return;
    }
    const L = loadLayout(u);
    const hidden = L.order.filter(id => L.hidden.has(id));
    app.innerHTML = `${banner('My library', `Signed in as <b>${esc(u)}</b>. This demo account lives in this browser only, with no password.`, '<span class="mock">Demo account</span>')}
      <h2>Shelf layout</h2>
      <p>${L.custom ? `Custom order${hidden.length ? `, ${hidden.length} genre${hidden.length > 1 ? 's' : ''} hidden: ${hidden.map(id => esc(catById[id].name)).join(', ')}` : ''}.` : 'Default order.'}</p>
      <p><a class="btn" href="#/?arrange=1">Arrange shelves</a> <button type="button" class="btn ghost" id="acc-reset"${L.custom ? '' : ' disabled'}>Reset to default</button> <button type="button" class="btn ghost" id="signout">Sign out</button></p>
      <ol class="order-list">${L.order.map(id => `<li${L.hidden.has(id) ? ' class="muted"' : ''}>${esc(catById[id].name)}${L.hidden.has(id) ? ' (hidden)' : ''}</li>`).join('')}</ol>`;
    document.getElementById('signout').addEventListener('click', () => { try { localStorage.removeItem(USER_KEY); } catch (e) {} setAcct(); location.hash = '#/'; });
    document.getElementById('acc-reset').addEventListener('click', () => { resetLayout(u); account(); });
  }

  const adultSwitch = () => schoolMode
    ? `<div class="note adult-note">School view is on. The Adult (18+) room stays <b>off</b> and cannot be enabled. <button type="button" class="btn ghost" id="leave-school">Leave school view</button></div>`
    : `<div class="note adult-note">${adultOK
    ? `Adult (18+) books are <b>shown</b> on this device. <button type="button" class="btn ghost adult-no">Hide them again</button>`
    : `Adult (18+) books are <b>hidden</b>: they are left out of search, featured and every shelf. <button type="button" class="btn ghost adult-yes">I'm 18 or over: show them</button>`}</div>`;

  function genresPage() {
    document.title = 'All genres · The Burnt Books';
    const groups = uniq(shelfCats.map(c => c.group));
    const subs = id => cats.filter(s => s.parent === id).sort((a, b) => a.order - b.order);
    const subLinks = id => subs(id).map(s => `<a class="tag" href="#/category/${s.id}">${esc(s.name)} <span class="muted">${s.count}</span></a>`).join(' ');
    app.innerHTML = `${banner('All genres', `${shelfCats.length} genre shelves and ${cats.filter(c => !c.shelf).length} more subgenres. Imported books are sorted automatically from their catalogue subjects and bookshelves, so one book can sit in several genres.`)}
      ${adultSwitch()}
      ${groups.map(g => `<h2>${esc(g)}</h2><div class="genre-grid">${shelfCats.filter(c => c.group === g).map(c => `
        <div class="genre${locked(c) ? ' locked' : ''}">
          <a class="gthumb" href="#/category/${c.id}" aria-label="${esc(c.name)}"><img src="assets/photo/${c.id}.webp" alt="" loading="lazy" decoding="async" width="960" height="518"><span class="gplate">${esc(c.name)}</span></a>
          <div class="gbody"><div class="muted" style="font-size:.85rem">${locked(c) ? '18+ · hidden until you opt in' : c.free ? 'Free to read' + (c.count ? ` · ${c.count} works` : ' · open for submissions') : c.count + ' works'}</div>
          <p>${esc(c.description)}</p>${subs(c.id).length ? `<div class="subs">${subLinks(c.id)}</div>` : ''}</div></div>`).join('')}</div>`).join('')}
      <h2>Across the catalogue</h2><p>${['non-fiction', 'short-stories', 'world-literature', 'translations', 'lgbtq', 'indigenous', 'essays', 'letters-diaries', 'speeches', 'reference'].map(id => catById[id]).filter(c => c && c.count).map(c => `<a class="tag" href="#/category/${c.id}">${esc(c.name)} <span class="muted">${c.count}</span></a>`).join(' ')}</p>`;
  }

  async function categoryPage(id, params) {
    const c = catById[id];
    if (!c) { app.innerHTML = '<h1>Genre not found</h1><p><a href="#/genres">All genres</a></p>'; return; }
    document.title = c.name + ' · The Burnt Books';
    if (locked(c)) {
      app.innerHTML = `<p><a href="#/genres">← All genres</a></p><div class="cat-banner photo locked"><div class="cb-text"><h1>${esc(c.name)}</h1>
        <p>This genre is for adults only. Its books are hidden everywhere on the site until you confirm you are 18 or over. Your choice is stored on this device only.</p>
        <p><button type="button" class="btn adult-yes">I'm 18 or over: show adult books</button> <a class="btn ghost" href="#/">No thanks</a></p></div></div>`;
      return;
    }
    if (!stubsLoaded) { loadingMsg(); await loadStubs(); if ((location.hash.replace(/^#/, '').split('?')[0].split('/').filter(Boolean)[1] || '') !== id) return; }
    const all = worksIn(id);
    const langs = uniq(all.flatMap(w => w.languages || [])).sort(), eras = ERAS.filter(e => all.some(w => w.era === e));
    const opt = (list, cur, label) => `<option value="">${label}</option>` + list.map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
    const parent = c.parent && catById[c.parent], kids = cats.filter(s => s.parent === id);
    const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);
    app.innerHTML = `<p><a href="#/genres">← All genres</a>${parent ? ` · <a href="#/category/${parent.id}">${esc(parent.name)}</a>` : ''}</p>
      <div class="cat-banner photo"><img class="cb-bg" src="assets/photo/${photoOf(c)}.webp" alt="" width="960" height="518">
        <div class="cb-text"><h1 class="plate">${esc(c.name)}</h1><p>${esc(c.description)}</p><p style="opacity:.85">${c.free ? 'Free to read · ' : ''}${all.length || !c.free ? all.length.toLocaleString() + ' works' : 'open for submissions'}</p></div>
      </div>
      ${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
      ${c.adult ? adultSwitch() : ''}
      ${kids.length ? `<p class="subs">Subgenres: ${kids.map(s => `<a class="tag" href="#/category/${s.id}">${esc(s.name)} <span class="muted">${s.count}</span></a>`).join(' ')}</p>` : ''}
      <div class="filters">
        <select id="cl" aria-label="Language">${opt(langs, params.get('language') || '', 'All languages')}</select>
        <select id="ce" aria-label="Era">${opt(eras, params.get('era') || '', 'All eras')}</select>
        <select id="cs" aria-label="Sort"><option value="rec">Curated first</option><option value="az">Title A–Z</option><option value="ver">Most versions</option></select>
        <label class="muted" style="align-self:center"><input type="checkbox" id="ct"> Hosted text here</label>
      </div>
      <p class="muted" id="count"></p><div class="grid" id="results"></div><div id="pager"></div>`;
    const run = () => {
      const l = cl.value, e = ce.value, s = cs.value, tbox = ct.checked;
      let res = all.filter(w => (!l || (w.languages || []).includes(l)) && (!e || w.era === e) && (!tbox || hasHostedText(w)));
      if (s === 'az') res = res.slice().sort((a, b) => a.title.localeCompare(b.title));
      if (s === 'ver') res = res.slice().sort((a, b) => versionCount(b) - versionCount(a));
      const pages = Math.max(1, Math.ceil(res.length / PAGE_SIZE));
      const p = Math.min(pages, page);
      const slice = res.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);
      document.getElementById('count').textContent = `${res.length.toLocaleString()} work${res.length === 1 ? '' : 's'}${res.length > PAGE_SIZE ? ` (showing ${slice.length} on this page)` : ''}`;
      const q = new URLSearchParams();
      if (l) q.set('language', l); if (e) q.set('era', e); if (s && s !== 'rec') q.set('sort', s);
      const href = n => { const qq = new URLSearchParams(q); if (n > 1) qq.set('page', n); const qs = qq.toString(); return `#/category/${id}${qs ? '?' + qs : ''}`; };
      document.getElementById('results').innerHTML = slice.map(w => card(w, id)).join('') || `<p class="muted">${all.length ? 'Nothing matches these filters.' : c.free ? 'No fan fiction yet. Authors can submit their own: it is always free to read, and must be declared as fan fiction.' : 'Nothing here yet.'}</p>`;
      document.getElementById('pager').innerHTML = pager(res.length, p, href);
    };
    const [cl, ce, cs, ct] = ['cl', 'ce', 'cs', 'ct'].map(x => document.getElementById(x));
    if (params.get('sort')) cs.value = params.get('sort');
    [cl, ce, cs, ct].forEach(x => x.addEventListener('change', () => {
      const q = new URLSearchParams();
      if (cl.value) q.set('language', cl.value); if (ce.value) q.set('era', ce.value); if (cs.value && cs.value !== 'rec') q.set('sort', cs.value);
      location.hash = `#/category/${id}${q.toString() ? '?' + q : ''}`;
    }));
    run();
  }

  async function searchPage(params) {
    const q = params.get('q') || '';
    app.innerHTML = `${banner('Search', 'Titles, authors, translators and subjects, with typo-tolerant matching.')}<div id="page-search"></div><div id="sr"></div>`;
    const input = mountSearch(document.getElementById('page-search'), true);
    input.value = q;
    if (!stubsLoaded || !window.BBSearch.isReady()) { document.getElementById('sr').innerHTML = '<p class="muted">Loading the catalogue…</p>'; await Promise.all([loadStubs(), window.BBSearch.ready()]); }
    const r = await window.BBSearch.search(q, { adultOK, countryCode: countryCode || 'strict', rightsRules });
    const ws = r.results.filter(x => x.doc.type === 'work').map(x => {
      const stub = byId[x.doc.work.id] || x.doc.work;
      return stub;
    });
    const as = r.results.filter(x => x.doc.type === 'author');
    document.getElementById('sr').innerHTML = `
      ${r.suggestion ? `<div class="note">Did you mean <a href="#/search?q=${encodeURIComponent(r.suggestion)}"><b>${esc(r.suggestion)}</b></a>?${r.usedCorrection ? ` <span class="muted">Showing results for it instead of “${esc(q)}”.</span>` : ''}</div>` : ''}
      ${as.length ? `<p class="muted">Authors: ${as.slice(0, 6).map(a => `<a href="#/search?q=${encodeURIComponent(a.doc.label)}">${esc(a.doc.label)}</a>`).join(' · ')}</p>` : ''}
      <p class="muted">${(r.workTotal != null ? r.workTotal : ws.length)} work${(r.workTotal != null ? r.workTotal : ws.length) === 1 ? '' : 's'}${ws.length > 60 || (r.workTotal || 0) > 60 ? ' (showing 60)' : ''}</p>
      <div class="grid">${ws.slice(0, 60).map(w => card(w)).join('') || '<p>No matches. Try fewer words or another spelling.</p>'}</div>`;
  }

  async function browse(params) {
    if (!stubsLoaded) { loadingMsg(); await loadStubs(); }
    const q = params.get('q') || '', sub = params.get('subject') || '', lang = params.get('language') || '', era = params.get('era') || '', cat = params.get('category') || '';
    const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);
    const opt = (list, cur, all, lab) => `<option value="">${all}</option>` + list.map(x => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(lab ? lab(x) : x)}</option>`).join('');
    app.innerHTML = `${banner('Browse', 'Filter the whole catalogue by genre, subject, language and era.')}
      <div class="filters">
        <input type="search" id="fq" placeholder="Filter by word…" value="${esc(q)}" aria-label="Filter by word">
        <select id="fc" aria-label="Category">${opt(cats.filter(c => c.count).map(c => c.id), cat, 'All genres', x => catById[x].name)}</select>
        <select id="fs" aria-label="Subject">${opt(allSubjects, sub, 'All subjects')}</select>
        <select id="fl" aria-label="Language">${opt(allLangs, lang, 'All languages')}</select>
        <select id="fe" aria-label="Era">${opt(ERAS.filter(e => works.some(w => w.era === e)), era, 'All eras')}</select>
      </div>
      <p class="muted" id="count"></p><div class="grid" id="results"></div><div id="pager"></div>`;
    const run = (push) => {
      const tq = fq.value.toLowerCase().trim(), c = fc.value, s = fs.value, l = fl.value, e = fe.value;
      const res = works.filter(w => (!c || (w.categories || []).includes(c)) && (!s || (w.subjects || []).includes(s)) && (!l || (w.languages || []).includes(l)) && (!e || w.era === e) &&
        (!tq || [w.title, creators(w), (w.subjects || []).join(' ')].join(' ').toLowerCase().includes(tq)))
        .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
      const pages = Math.max(1, Math.ceil(res.length / PAGE_SIZE));
      const p = Math.min(pages, push ? 1 : page);
      const slice = res.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);
      document.getElementById('count').textContent = `${res.length.toLocaleString()} of ${works.length.toLocaleString()} works${res.length > PAGE_SIZE ? ` (showing ${slice.length} on this page)` : ''}`;
      const href = n => {
        const qq = new URLSearchParams();
        if (tq) qq.set('q', fq.value.trim()); if (c) qq.set('category', c); if (s) qq.set('subject', s); if (l) qq.set('language', l); if (e) qq.set('era', e);
        if (n > 1) qq.set('page', n);
        const qs = qq.toString();
        return `#/browse${qs ? '?' + qs : ''}`;
      };
      document.getElementById('results').innerHTML = slice.map(w => card(w, c || null)).join('') || '<p class="muted">Nothing matches yet.</p>';
      document.getElementById('pager').innerHTML = pager(res.length, p, href);
    };
    const [fq, fc, fs, fl, fe] = ['fq', 'fc', 'fs', 'fl', 'fe'].map(x => document.getElementById(x));
    const browseHash = () => {
      const qq = new URLSearchParams();
      if (fq.value.trim()) qq.set('q', fq.value.trim());
      if (fc.value) qq.set('category', fc.value);
      if (fs.value) qq.set('subject', fs.value);
      if (fl.value) qq.set('language', fl.value);
      if (fe.value) qq.set('era', fe.value);
      location.hash = `#/browse${qq.toString() ? '?' + qq : ''}`;
    };
    [fc, fs, fl, fe].forEach(x => x.addEventListener('change', browseHash));
    let tmr;
    fq.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => run(true), 150); });
    run(false);
  }

  function metadataTeaser(w) {
    const author = creators(w);
    const names = (w.categories || []).filter(c => !['fiction', 'non-fiction'].includes(c)).map(c => (catById[c] || {}).name).filter(Boolean);
    const subs = (w.subjects || []).filter(s => s && s !== 'Uncategorised').slice(0, 3);
    const bits = [`${w.title}${author ? ' by ' + author : ''}.`];
    if (names.length) bits.push('Listed under ' + names.slice(0, 3).join(', ') + '.');
    if (subs.length) bits.push('Catalogue subjects: ' + subs.join('; ') + '.');
    const lang = w.originalLanguage;
    if (lang && !/^unknown/i.test(lang)) bits.push('Original language: ' + lang + '.');
    bits.push('A short spoiler-free synopsis will be written for this book.');
    return bits.join(' ');
  }
  function lssKind(w) {
    if (w.free || (w.categories || []).includes('fan-fiction')) return 'fanfic';
    const pd = (w.versions || []).some(v => /public domain/i.test((v.rights && v.rights.US) || '') || /Project Gutenberg|originally digitised by volunteers/i.test((v.source && v.source.name) || ''));
    if (w.imported || pd) return 'pd';
    return 'author';
  }
  function lssPriceLine(kind) {
    if (kind === 'fanfic') return 'Long Story Short is free, the same as the book';
    if (kind === 'pd') return '10c to unlock Long Story Short; full book $1';
    return '10c to unlock Long Story Short; full book $1';
  }
  function openPurchase(opts) {
    const prev = document.getElementById('purchase-modal');
    if (prev) prev.remove();
    const modal = document.createElement('div');
    modal.id = 'purchase-modal';
    modal.className = 'purchase-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'purchase-title');
    modal.innerHTML = `<div class="purchase-card">
      <h2 id="purchase-title">${esc(opts.title || 'Checkout')}</h2>
      <div class="price">${esc(opts.priceLabel || 'A$0.10')}</div>
      <p>${esc(opts.blurb || '')}</p>
      <div class="note"><b>Preview: purchases disabled.</b> Nothing is charged. Payments are not live on this preview, the same as read packs.</div>
      <div class="actions">
        <button type="button" class="btn" disabled style="opacity:.55">${esc(opts.action || 'Pay')} (coming soon)</button>
        <button type="button" class="btn ghost" id="purchase-close">Close</button>
      </div>
      <p class="mock">Mock only: payments are not live</p>
    </div>`;
    document.body.appendChild(modal);
    const close = () => { modal.remove(); };
    modal.addEventListener('click', e => { if (e.target === modal) close(); });
    modal.querySelector('#purchase-close').addEventListener('click', close);
    document.addEventListener('keydown', function escKey(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', escKey); } });
    modal.querySelector('#purchase-close').focus();
  }
  function detailsPanel(w) {
    const people = w.people || {};
    const authors = peopleOf(w, 'authors');
    const pub = w.originalPublication || {};
    const editions = (w.versions || []).map(v => {
      const ed = v.edition || {};
      const year = ed.year || v.year || 'Unknown';
      const label = ed.label || v.label || 'edition';
      const stmt = ed.statement ? ` — ${ed.statement}` : '';
      const vol = v.volume || v.part;
      return `${label}, ${year}${vol ? ', ' + vol : ''}${stmt}`;
    });
    const row = (dt, dd, always) => {
      if (!always && (dd == null || dd === '' || dd === 'Unknown')) return '';
      return `<dt>${dt}</dt><dd>${dd || 'Unknown'}</dd>`;
    };
    const list = arr => (arr && arr.length) ? esc(arr.join(', ')) : '';
    const series = w.series || (w.versions || []).map(v => v.series).find(Boolean);
    return `<dl class="details meta">
      ${row('Author(s)', esc(authors.join(', ') || 'Unknown'), true)}
      ${row('Illustrator(s)', list(people.illustrators), false)}
      ${row('Translator(s)', list(people.translators), false)}
      ${row('Editor(s)', list(people.editors), false)}
      ${row('Original language', esc(unk(w.originalLanguage)), true)}
      ${row('Original publication year', esc(unk(pub.year || w.date)), true)}
      ${row('Publisher', esc(pub.publisher || 'Unknown'), true)}
      ${pub.place ? row('Place of publication', esc(pub.place), false) : ''}
      ${pub.identifier ? row('Identifier', esc(pub.identifier), false) : ''}
      ${row('Series', esc(series), false)}
      <dt>Era</dt><dd><a href="#/browse?era=${encodeURIComponent(w.era)}">${esc(w.era)}</a></dd>
      <dt>Categories</dt><dd>${(w.categories || []).map(c => `<a class="tag" href="#/category/${c}">${esc((catById[c] || {}).name || c)}</a>`).join(' ') || 'Unknown'}</dd>
      <dt>Subjects</dt><dd>${(w.subjects || []).map(s => `<a class="tag" href="#/browse?subject=${encodeURIComponent(s)}">${esc(s)}</a>`).join(' ') || 'Unknown'}</dd>
      <dt>Languages of editions</dt><dd>${esc((w.languages || []).join(', ') || 'Unknown')}</dd>
      <dt>Text</dt><dd>${(w.versions || []).some(v => v.text) ? 'Complete, hosted here' : 'Not hosted yet'}</dd>
    </dl>`;
  }

  // Compact, verified version display: which edition this is, and how many versions are known.
  function versionSummaryHTML(w, kind) {
    const hosted = (w.versions || []).filter(v => v.text);
    const total = Math.max(w.versionCount || (w.versions || []).length, hosted.length);
    const line = v => esc(v.editionLine || v.title || 'Edition');
    if (!hosted.length) return `<div class="version-summary"><b>Versions:</b> ${total > 1 ? `${total} known versions` : 'Only one version known'}. None is hosted yet.</div>`;
    if (total <= 1) return `<div class="version-summary"><b>Only one version known.</b> <span class="muted">${line(hosted[0])}</span></div>`;
    if (hosted.length === 1) return `<div class="version-summary"><b>Edition:</b> ${line(hosted[0])}, one of ${total} known versions.</div>`;
    return `<div class="version-summary"><b>Editions hosted here</b> <span class="muted">(${hosted.length} of ${total} known versions)</span>
      <ul class="version-list">${hosted.map(v => `<li><span>${line(v)}</span> ${hostedReadCTA(w, v, kind, false)}</li>`).join('')}</ul></div>`;
  }

  async function work(id) {

    loadingMsg();
    let w = null;
    try { w = await loadWork(id); } catch (e) { w = byId[id] || null; }
    if (!w) { app.innerHTML = '<h1>Not found</h1><p><a href="#/browse">Browse the catalogue</a></p>'; return; }
    if (w.adult && schoolMode) { app.innerHTML = `<h1>Not available on school accounts</h1><p>The Adult (18+) room, and every adult book, stays off for school accounts.</p><p><a class="btn" href="#/">Back to the library</a></p>`; return; }
    if (w.adult && !adultOK) { app.innerHTML = `<h1>Adults only</h1><p>This book is marked 18+. Adult books stay hidden until you confirm your age; the choice is stored on this device only.</p><p><button type="button" class="btn adult-yes">I'm 18 or over: show it</button> <a class="btn ghost" href="#/">Back to the library</a></p>`; return; }
    if (!rightsOK(w)) {
      document.title = w.title + ' · Not available · The Burnt Books';
      app.innerHTML = `<p><a href="#/">← The library</a></p>
        <div class="unavailable"><h1>${esc(w.title)}</h1>
        <h2>${esc(BBRights.unavailableMessage(countryCode || 'strict', rightsRules))}</h2>
        <p>This work is listed in the global catalogue but is not treated as public domain under the copyright rule for <b>${esc(BBRights.countryLabel(countryCode || 'strict', rightsRules))}</b>. We do not offer a read or Long Story Short here. This is a catalogue filter, not legal advice.</p></div>
        ${rightsTableHTML(w)}
        ${detailsPanel(w)}`;
      return;
    }
    document.title = w.title + ' · The Burnt Books';
    const s = w.summary || {};
    const firstText = (w.versions || []).find(v => v.text);
    const kind = lssKind(w);
    const versions = (w.versions || []).map(v => `<tr>
      <td><span class="lbl ${esc(v.label)}">${esc(v.label)}</span>${v.labelInferred ? '<div class="rights">auto-labelled</div>' : ''}</td>
      <td><b>${esc(v.title)}</b>${v.part ? ` <span class="tag">${esc(v.part)}</span>` : ''}<div class="muted">${esc(v.language)} · ${esc(v.year)}${v.contributors && v.contributors.length ? ' · ' + esc(v.contributors.join('; ')) : ''}</div>
        ${v.collection ? `<div class="rights">Part of: <b>${esc(v.collection)}</b></div>` : ''}
        ${v.confidence && v.confidence !== w.confidence ? `<div style="margin-top:4px">${conf(v.confidence)}</div>` : ''}
        ${v.notes ? `<div class="rights">${esc(v.notes)}</div>` : ''}
        <div class="rights">Rights: <b>US</b> ${esc((v.rights && v.rights.US) || 'Unknown')} · <b>AU</b> ${esc((v.rights && v.rights.AU) || 'Unknown')}</div></td>
      <td style="white-space:nowrap">${v.text ? hostedReadCTA(w, v, kind, false) : (sourceInfo(v) ? `<a class="btn" href="${esc(sourceInfo(v).url)}" target="_blank" rel="noopener">${esc(sourceInfo(v).label)}</a>` : `<span class="muted">Full text coming soon</span>`)}
        ${v.text && v.source && v.source.url ? `<div style="margin-top:6px"><a href="${esc(v.source.url)}" target="_blank" rel="noopener">Source</a></div>` : ''}</td></tr>`).join('');
    const cl = (w.collections || []).map(c => colls[c]).filter(Boolean);
    const pc = catById[primaryCat(w)], strip = pc ? (pc.shelf ? pc : catById[pc.parent]) : null;
    const priceLine = lssPriceLine(kind);
    const pendingSummary = !!(s.pending || !s.short);
    app.innerHTML = `<p><a href="javascript:history.back()">← Back</a></p>
      ${strip && strip.shelf ? `<a class="shelf-strip" href="#/category/${strip.id}"><img src="assets/photo/${strip.id}.webp" alt="" width="960" height="518"><span class="plate-sm">From the ${esc(strip.name)} shelf</span></a>` : ''}
      <div class="layout"><div>
        <h1>${esc(w.title)}</h1>
        <p class="muted" style="font-size:1.1rem;margin-top:0">${esc(creators(w))}</p>
        <p>${conf(w.confidence)} <span class="muted" style="font-size:.9rem">${esc(w.confidenceNote || '')}</span></p>
        <div class="work-tabs" role="tablist" aria-label="Book and Long Story Short">
          <button type="button" role="tab" id="tab-btn-book" aria-selected="true" aria-controls="tab-book">Book</button>
          <button type="button" role="tab" id="tab-btn-lss" aria-selected="false" aria-controls="tab-lss">Long Story Short</button>
          <span class="tab-price" id="lss-price-line">${esc(priceLine)}</span>
        </div>
        <div id="tab-book" role="tabpanel" aria-labelledby="tab-btn-book">
          <div class="synopsis">
            <h2>Synopsis</h2>
            <p id="synopsis-text">${pendingSummary ? 'Loading a short, spoiler-free synopsis…' : esc(s.short)}</p>
            <p class="rights" id="synopsis-credit">${pendingSummary ? '' : 'Synopsis written for The Burnt Books. It is spoiler-free, and is not a substitute for the book.'}</p>
          </div>
          ${!pendingSummary && s.keyPoints && s.keyPoints.length ? `<div class="summary"><ul>${s.keyPoints.map(k => `<li>${esc(k)}</li>`).join('')}</ul>${s.takeaway ? `<p class="takeaway">${esc(s.takeaway)}</p>` : ''}${s.versionNote ? `<div class="note"><b>About the versions:</b> ${esc(s.versionNote)}</div>` : ''}</div>` : ''}
          ${w.speculation ? `<div class="speculation"><h2>Speculation</h2><p>${esc(w.speculation)}</p></div>` : ''}
          ${firstText ? hostedReadCTA(w, firstText, kind, true) : sourceCtaHTML(w)}
          ${versionSummaryHTML(w, kind)}
          <h2>Sources and licences</h2>
          <table><tbody>${(w.sources || []).map(x => `<tr><td>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>` : esc(x.name)}</td><td class="muted">${esc(x.use || '')}</td><td>${esc(x.licence)}</td></tr>`).join('')}</tbody></table>
        </div>
        <div id="tab-lss" role="tabpanel" aria-labelledby="tab-btn-lss" hidden>
          <div class="lss-panel" id="lss-panel"><p class="muted">Loading Long Story Short…</p></div>
        </div>
      </div>
      <aside class="panel">
        <div style="display:flex;justify-content:center">${cover(w, null, 'lg', 'div')}</div>
        <h2 style="font-size:1.05rem">Details</h2>
        ${detailsPanel(w)}
        ${rightsTableHTML(w)}
        ${cl.length ? `<p class="muted"><b>Part of collection</b><br>${cl.map(c => `<b>${esc(c.title)}</b> — ${esc(c.description)}`).join('<br>')}</p>` : ''}
        ${w.openlibrary || w.wikidata ? `<p class="muted">Identifiers<br>${w.wikidata ? `<a href="https://www.wikidata.org/wiki/${esc(w.wikidata)}" target="_blank" rel="noopener">Wikidata ${esc(w.wikidata)}</a><br>` : ''}${w.openlibrary ? `<a href="https://openlibrary.org${esc(w.openlibrary)}" target="_blank" rel="noopener">Open Library ${esc(w.openlibrary.split('/').pop())}</a>` : ''}</p>` : ''}
        ${w.openlibraryNote ? `<div class="note">${esc(w.openlibraryNote)}</div>` : ''}
        ${(w.metadataNotes || []).map(n => `<div class="note"><b>Data note:</b> ${esc(n)}</div>`).join('')}
        <p class="rights">Cover generated for this site; not the book's real cover.</p>
      </aside></div>`;

    const bookBtn = document.getElementById('tab-btn-book'), lssBtn = document.getElementById('tab-btn-lss');
    const bookPanel = document.getElementById('tab-book'), lssPanel = document.getElementById('tab-lss');
    const showTab = which => {
      const lss = which === 'lss';
      bookBtn.setAttribute('aria-selected', lss ? 'false' : 'true');
      lssBtn.setAttribute('aria-selected', lss ? 'true' : 'false');
      bookPanel.hidden = lss; lssPanel.hidden = !lss;
    };
    bookBtn.addEventListener('click', () => showTab('book'));
    lssBtn.addEventListener('click', () => showTab('lss'));

    const fillComingSoon = teaser => {
      const syn = document.getElementById('synopsis-text');
      const cred = document.getElementById('synopsis-credit');
      if (syn) syn.textContent = teaser;
      if (cred) cred.textContent = 'This short synopsis is drawn from the catalogue record (title, author, genre and subjects). A written blurb will follow. It does not describe the plot.';
      const panel = document.getElementById('lss-panel');
      if (panel) panel.innerHTML = `<div class="lss-soon"><h2>Long Story Short</h2>
        <p class="muted">Long Story Short coming soon.</p>
        <p>A condensed retelling, told in order like the book itself, will be written from the source text. It is hidden behind this tab, with a spoiler warning, so casual browsers are not spoiled.</p>
        <p class="tab-price">${esc(priceLine)}</p></div>`;
    };
    const renderReadyLss = data => {
      const syn = document.getElementById('synopsis-text');
      const cred = document.getElementById('synopsis-credit');
      if (data.teaser && syn) syn.textContent = data.teaser;
      if (cred) cred.textContent = 'Synopsis written for The Burnt Books. It is spoiler-free, and is not a substitute for the book.';
      const panel = document.getElementById('lss-panel');
      const paras = (data.lss || '').split(/\n\s*\n/).map(pr => `<p>${esc(pr.trim())}</p>`).join('');
      const words = data.word_count || (data.lss || '').trim().split(/\s+/).filter(Boolean).length;
      const body = `<article class="lss-body" id="lss-body" hidden>${paras}
        <p class="rights">${words ? words.toLocaleString() + ' words. ' : ''}${data.generated_by ? esc(data.generated_by) + '. ' : ''}Long Story Short retells the whole book, including the ending. It is not a substitute for the book.</p></article>`;
      const payBlurb = kind === 'pd'
        ? 'Public-domain Long Story Short costs A$0.10, kept by the house. The full book costs A$1, also kept by the house, so the house receives A$1.10 if you unlock both.'
        : 'A$0.10 unlocks Long Story Short. For author-published works this is opt-in: the house keeps 9c and the author gets 1c. The full book is A$1, so unlocking both costs A$1.10.';
      if (kind === 'fanfic' || demoUnlocked()) {
        const extra = kind === 'fanfic'
          ? 'Fan fiction Long Story Short is free, the same as its reads.'
          : 'Preview: you are signed in on a demo account, so Long Story Short is unlocked here and nothing is charged. When payments are live it will cost 10c.';
        panel.innerHTML = `<div class="spoiler-gate"><p><b>Spoiler warning.</b> Long Story Short retells the whole book, in order, including the ending. ${esc(extra)}</p>
          <button type="button" class="btn" id="lss-reveal">Show Long Story Short</button></div>${body}`;
      } else {
        const next = `#/work/${encodeURIComponent(w.id)}`;
        panel.innerHTML = `<div class="spoiler-gate" id="lss-gate"><p><b>Spoiler warning.</b> Long Story Short retells the whole book, in order, including the ending.</p>
          <p class="tab-price">${esc(priceLine)}</p>
          <p>${esc(payBlurb)}</p>
          <p>On this preview, sign in to a demo account to open Long Story Short. Nothing is charged.</p>
          <p><a class="btn" href="${signInNextHref(next)}">Sign in (demo) to preview Long Story Short</a></p></div>${body}`;
      }
      const reveal = document.getElementById('lss-reveal');
      if (reveal) reveal.addEventListener('click', () => {
        const gate = reveal.closest('.spoiler-gate'); if (gate) gate.hidden = true;
        const art = document.getElementById('lss-body'); if (art) art.hidden = false;
      });
    };

    const lssKnown = Array.isArray(C.lssReady) ? C.lssReady.includes(w.id) : true;
    (lssKnown ? fetch('lss/' + encodeURIComponent(w.id) + '.json').then(r => r.ok ? r.json() : null) : Promise.resolve(null)).then(data => {
      if (data && data.status === 'ready' && data.lss) renderReadyLss(data);
      else {
        const teaser = (data && data.teaser) || (!pendingSummary && s.short) || metadataTeaser(w);
        if (data && data.teaser) {
          const syn = document.getElementById('synopsis-text');
          const cred = document.getElementById('synopsis-credit');
          if (syn) syn.textContent = data.teaser;
          if (cred) cred.textContent = 'Synopsis written for The Burnt Books. It is spoiler-free, and is not a substitute for the book.';
        } else if (pendingSummary) {
          /* use metadata teaser */
        }
        fillComingSoon(teaser);
        if (data && data.teaser) {
          const syn = document.getElementById('synopsis-text');
          if (syn) syn.textContent = data.teaser;
        }
      }
    }).catch(() => fillComingSoon((!pendingSummary && s.short) || metadataTeaser(w)));
  }

  const PAGE = 16000;
  // Hosted texts are stored gzipped (texts/pgN.txt.gz) to stay well inside GitHub Pages limits.
  async function fetchText(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') throw new Error('this browser cannot open compressed texts; please update it');
      const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
      return await new Response(stream).text();
    }
    return new TextDecoder('utf-8').decode(buf);
  }
  const textCache = {};
  function cleanText(raw) {
    let t = raw.replace(/\r\n/g, '\n');
    const s = t.search(/\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
    if (s >= 0) t = t.slice(t.indexOf('\n', s) + 1);
    const e = t.search(/\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG EBOOK/i);
    if (e >= 0) t = t.slice(0, e);
    // Remove remaining Project Gutenberg boilerplate lines (trademark is not used for redistributed body text)
    return t.split('\n').filter(l => !/project gutenberg/i.test(l)).join('\n').trim();
  }
  async function read(wid, vid, params) {
    wid = decodeURIComponent(wid || '');
    vid = decodeURIComponent(vid || '');
    let w = byId[wid];
    if (!w || !w.versions) {
      try { w = await loadWork(wid); } catch (e) { w = byId[wid]; }
    }
    if (w && !rightsOK(w)) { location.hash = '#/work/' + encodeURIComponent(wid); return; }
    const v = w && (w.versions || []).find(x => x.id === vid);
    const kind = lssKind(w || {});
    const back = w ? `<p><a href="#/work/${esc(wid)}">← ${esc(w.title)}</a></p>` : `<p><a href="#/">← The library</a></p>`;
    if (!v || !v.text) {
      app.innerHTML = `${back}<h1>Full text coming soon</h1>
        <p>We don’t host this version yet, so it can’t be opened in the reader.</p>
        ${sourceCtaHTML(w, v)}`;
      return;
    }
    if (kind !== 'fanfic' && !demoUnlocked()) {
      const href = readHref(wid, vid);
      app.innerHTML = `${back}
        <h1>Sign in to preview this read</h1>
        <p>${kind === 'pd' ? 'Public-domain books will cost A$1 per read when payments are live, kept by the house. Packs will apply. Only fan fiction is free to read.' : 'This book will cost A$1 per read when payments are live. Packs will apply.'}</p>
        <p>Purchases are not live on this preview. Sign in to a demo account to open the hosted text. Nothing is charged.</p>
        <p><a class="btn" href="${signInNextHref(href)}">Sign in (demo) to preview this read</a></p>`;
      return;
    }
    app.innerHTML = '<p class="muted">Loading text…</p>';
    if (!textCache[v.text]) {
      try { textCache[v.text] = cleanText(await fetchText(v.text)); }
      catch (err) {
        const s = sourceInfo(v) || bestSource(w);
        app.innerHTML = `${back}<h1>Could not load the text</h1>
          <p>The hosted file didn’t load (${esc(err)}).</p>
          ${s ? `<p><a class="btn" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a></p>
            <p class="muted">You can still read it at the legitimate public-domain source.</p>` : `<div class="note"><b>Full text coming soon.</b> We couldn’t open the hosted file, and there is no Project Gutenberg or Standard Ebooks link to fall back on.</div>`}`;
        return;
      }
    }
    const body = textCache[v.text];
    const pages = Math.max(1, Math.ceil(body.length / PAGE));
    const p = Math.min(pages, Math.max(1, parseInt(params.get('p') || '1', 10)));
    let start = (p - 1) * PAGE, end = Math.min(body.length, p * PAGE);
    if (p > 1) { const nl = body.lastIndexOf('\n\n', start); if (nl > start - 3000) start = nl + 2; }
    if (p < pages) { const nl = body.lastIndexOf('\n\n', end); if (nl > end - 3000) end = nl; }
    const nav = `<nav class="pager" aria-label="Pages">${p > 1 ? `<a class="btn ghost" href="#/read/${encodeURIComponent(wid)}/${encodeURIComponent(vid)}?p=${p - 1}">← Previous</a>` : '<span></span>'}
      <span class="muted">Page ${p} of ${pages}</span>${p < pages ? `<a class="btn ghost" href="#/read/${encodeURIComponent(wid)}/${encodeURIComponent(vid)}?p=${p + 1}">Next →</a>` : '<span></span>'}</nav>`;
    const credit = kind === 'fanfic'
      ? 'Free to read (fan fiction).'
      : 'Preview: you are signed in on a demo account, so this read is unlocked and nothing is charged. When payments are live, a public-domain read will cost A$1.';
    app.innerHTML = `<div class="reader">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><a href="#/work/${esc(wid)}">← ${esc(w.title)}</a>
        <div class="reader-tools" aria-label="Reading settings"><span class="muted" style="font-size:.85rem">Text size</span><button type="button" data-z="-1" aria-label="Smaller text">A−</button><button type="button" data-z="1" aria-label="Larger text">A+</button></div></div>
      <h1 style="font-size:1.9rem">${esc(v.title)}</h1>
      <p class="muted">${esc((v.contributors || []).join('; '))} · ${esc(v.year)} · <span class="lbl ${esc(v.label)}">${esc(v.label)}</span> ${conf(v.confidence || w.confidence)}</p>
      <div class="note">${credit} ${esc((v.source && v.source.name) || 'Public domain text, originally digitised by volunteers')}.${v.editionLine ? ' ' + esc(v.editionLine) + '.' : ''} US: ${esc((v.rights && v.rights.US) || 'Unknown')}. AU: ${esc((v.rights && v.rights.AU) || 'Unknown')}.</div>
      ${nav}<article class="page"><pre>${esc(body.slice(start, end)).replace(/(^|[\s(“"'])_([^_\n]{1,80})_(?=[\s.,;:!?)”"']|$)/gm, "$1<em>$2</em>")}</pre></article>${nav}</div>`;
    app.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => {
      const cur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--reader-size')) || 21;
      const nx = Math.min(30, Math.max(16, cur + Number(b.dataset.z)));
      document.documentElement.style.setProperty('--reader-size', nx + 'px'); try { localStorage.setItem('bb-reader', nx); } catch (e) {}
    }));
    window.scrollTo(0, 0);
  }


  function rightsBanner() {
    const label = window.BBRights ? BBRights.countryLabel(countryCode || 'strict', rightsRules) : 'strict set';
    const counts = C.rightsCounts || {};
    const n = works.length || C.totalWorks;
    if (!countryCode) {
      return `Showing the default catalogue: works that appear to be public domain in Australia, the US and the EU (${(counts.strict || n).toLocaleString()} works). Choose your country above to see what is available there. This is not legal advice.`;
    }
    return `Showing works that appear to be public domain in ${esc(label)} (${n.toLocaleString()} in this view). A work that is not public domain there is marked “Not available in your country”. This is not legal advice.`;
  }

  function rightsTableHTML(w) {
    if (!window.BBRights || !rightsRules) return '';
    const rm = w.rightsMeta || {};
    const rows = BBRights.statusTable(w, rightsRules).map(r => {
      const lab = r.status === 'pd' ? 'Public domain (catalogue rule)' : r.status === 'in-copyright' ? 'In copyright (catalogue rule)' : 'Rights unverified';
      return `<tr><td>${esc(r.name)}</td><td>${esc(lab)}</td></tr>`;
    }).join('');
    const death = rm.latestDeath || w.latestDeath;
    const pub = rm.publicationYear || w.publicationYear;
    const authors = (rm.authors || []).map(a => `${a.name}${a.death ? ` (d. ${a.death})` : ' (death year unknown)'}`).join('; ');
    const translators = (rm.translators || []).map(a => `${a.name}${a.death ? ` (d. ${a.death})` : ' (death year unknown)'}`).join('; ');
    return `<h2>Rights by jurisdiction group</h2>
      <p class="muted">Mechanical rules for ${rightsRules.asOfYear || 2026}, from <a href="catalog/copyright_rules.json">copyright_rules.json</a>. Not legal advice; get a lawyer before launch. Latest relevant death year: <b>${death ? death : 'unknown'}</b>. Publication year used: <b>${pub ? pub : 'unknown'}</b>${authors ? `. Authors: ${esc(authors)}` : ''}${translators ? `. Translators: ${esc(translators)}` : ''}.</p>
      <table class="rights-table"><thead><tr><th>Rule</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function initCountrySelect() {
    const sel = document.getElementById('country-sel');
    if (!sel || !rightsRules) return;
    const groups = {};
    (rightsRules.countries || []).forEach(c => { (groups[c.group] = groups[c.group] || []).push(c); });
    const groupNames = Object.fromEntries((rightsRules.groups || []).map(g => [g.id, g.name]));
    sel.innerHTML = '';
    const opt0 = document.createElement('option');
    opt0.value = '';
    opt0.textContent = (rightsRules.defaultCatalogue || {}).label || 'Not sure yet (AU, US & EU)';
    sel.appendChild(opt0);
    Object.keys(groups).sort((a, b) => a.localeCompare(b)).forEach(gid => {
      const og = document.createElement('optgroup');
      og.label = groupNames[gid] || gid;
      groups[gid].sort((a, b) => a.name.localeCompare(b.name)).forEach(c => {
        const o = document.createElement('option');
        o.value = c.code;
        o.textContent = c.name;
        og.appendChild(o);
      });
      sel.appendChild(og);
    });
    sel.value = countryCode || '';
    sel.addEventListener('change', () => setCountry(sel.value));
  }
  initCountrySelect();

  document.addEventListener('click', e => {
    if (e.target && e.target.id === 'leave-school') { e.preventDefault(); setSchool(false); }
  });

  let researchList = null, researchById = {}, researchMeta = null, researchPromise = null;
  function expandResearch(data) {
    const subjects = data.subjects || [];
    return (data.rows || []).map(r => ({
      id: r[0], title: r[1], authors: r[2] || '',
      subject: subjects[r[3]] || { id: 'research', name: 'Research' },
      year: r[4] || 0, licence: r[5] || '', licenceFamily: r[6] || 'unknown',
      redistributable: !!r[7], peerReviewed: !!r[8], teaser: r[9] || '',
      url: r[10] || '', doi: r[11] || '', source: r[12] || '', journal: r[13] || '',
    }));
  }
  function loadResearch() {
    if (researchList) return Promise.resolve(researchList);
    if (researchPromise) return researchPromise;
    researchPromise = fetch('catalog/research/stubs.json')
      .then(r => { if (!r.ok) throw new Error('research ' + r.status); return r.json(); })
      .then(data => {
        researchMeta = data;
        researchList = expandResearch(data);
        researchById = Object.fromEntries(researchList.map(x => [x.id, x]));
        return researchList;
      })
      .catch(err => { console.warn(err); researchPromise = null; return []; });
    return researchPromise;
  }
  const researchWorksCache = { list: null };
  function loadResearchWorks() {
    if (researchWorksCache.list) return Promise.resolve(researchWorksCache.list);
    return fetch('catalog/research/works.json').then(r => r.json()).then(list => {
      (list || []).forEach(w => { researchById[w.id] = Object.assign(researchById[w.id] || {}, w); });
      researchWorksCache.list = list;
      return list;
    }).catch(() => []);
  }

  async function researchPage(params) {
    document.title = 'Journals & Research · The Burnt Books';
    loadingMsg();
    const list = await loadResearch();
    const q = (params.get('q') || '').trim().toLowerCase();
    const sub = params.get('subject') || '';
    const subjects = (researchMeta && researchMeta.subjects) || [];
    let rows = list;
    if (sub) rows = rows.filter(r => (r.subject && r.subject.id) === sub);
    if (q) rows = rows.filter(r => (r.title + ' ' + r.authors + ' ' + (r.teaser || '') + ' ' + (r.journal || '')).toLowerCase().includes(q));
    const page = Math.max(1, parseInt(params.get('p') || '1', 10) || 1);
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const p = Math.min(pages, page);
    const slice = rows.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);
    const counts = (researchMeta && researchMeta.counts) || {};
    const hrefFn = n => {
      const qs = new URLSearchParams();
      if (q) qs.set('q', params.get('q'));
      if (sub) qs.set('subject', sub);
      if (n > 1) qs.set('p', n);
      return '#/research' + (qs.toString() ? '?' + qs : '');
    };
    app.innerHTML = `${banner('Journals &amp; Research', 'Open-access papers and preprints, useful for schools. We store metadata and official links only — we do not host PDFs. Verified schools get research free. This is a starter index; a fetch script is included for later scale.')}
      <div class="note"><b>Licences matter.</b> Each record shows its licence. CC BY, CC BY-SA, CC0 and public-domain works could later be hosted (a proposed public price is A$0.20 a read). NC, ND, custom, unstated and arXiv-default licences are <b>link-out only and free</b>: we do not host those files and we do not charge a toll on the official link.</div>
      <form class="search big" id="research-search"><input type="search" name="q" value="${esc(params.get('q') || '')}" placeholder="Search titles, authors, journals" aria-label="Search research"><button type="submit">Search</button></form>
      <p class="subs">Subjects: <a class="tag" href="#/research">All <span class="muted">${(counts.total || list.length).toLocaleString()}</span></a> ${subjects.map(s => `<a class="tag" href="#/research?subject=${encURI(s.id)}">${esc(s.name)} <span class="muted">${((counts.bySubject || {})[s.id] || '')}</span></a>`).join(' ')}</p>
      <p class="muted">${rows.length.toLocaleString()} record${rows.length === 1 ? '' : 's'}${q ? ` matching “${esc(params.get('q'))}”` : ''}${sub ? ` in this subject` : ''}. Sources: ${Object.entries(counts.bySource || {}).map(([k, v]) => `${esc(k)} ${v}`).join(' · ') || 'DOAJ, PubMed Central, arXiv, OpenAlex'}.</p>
      <div class="grid">${slice.map(r => researchCard(r)).join('') || '<p class="muted">No records in this view.</p>'}</div>
      ${pager(rows.length, p, hrefFn)}`;
    const form = document.getElementById('research-search');
    if (form) form.addEventListener('submit', e => {
      e.preventDefault();
      const qq = new URLSearchParams();
      const val = form.q.value.trim();
      if (val) qq.set('q', val);
      if (sub) qq.set('subject', sub);
      location.hash = '#/research' + (qq.toString() ? '?' + qq : '');
    });
  }
  function encURI(s) { return encodeURIComponent(s); }
  function researchCard(r) {
    const licClass = r.redistributable ? 'lic-ok' : 'lic-nc';
    const pr = r.peerReviewed ? 'Peer-reviewed' : 'Preprint (not necessarily peer-reviewed)';
    return `<a class="card research-card" href="#/paper/${esc(r.id)}">
      <div class="body">
        <h3>${esc(r.title)}</h3>
        <div class="by">${esc(r.authors || 'Unknown authors')}${r.year ? ` · ${r.year}` : ''}</div>
        <div class="src">${esc(r.journal || r.source)}${r.subject && r.subject.name ? ` · ${esc(r.subject.name)}` : ''} · ${pr}</div>
        <p>${esc(r.teaser || '')}</p>
        <div class="tags"><span class="tag ${licClass}">${esc(r.licence || 'Licence not stated')}</span><span class="tag">${r.redistributable ? 'May be hostable later' : 'Link-out only · free'}</span></div>
      </div></a>`;
  }
  async function paperPage(id) {
    document.title = 'Research · The Burnt Books';
    loadingMsg();
    await loadResearch();
    await loadResearchWorks();
    const r = researchById[id];
    if (!r) { app.innerHTML = '<h1>Record not found</h1><p><a href="#/research">Back to Journals &amp; Research</a></p>'; return; }
    document.title = r.title + ' · The Burnt Books';
    const pricing = (C.pricing || {}).research || {};
    const schoolFree = 'Verified schools: free.';
    const publicNote = r.redistributable
      ? `This licence (${esc(r.licence)}) allows redistribution. A proposed public price, if we later host the full text, is A$${(pricing.publicRead && pricing.publicRead.proposedPrice) || 0.20} a read. In this preview we only link out, and nothing is charged.`
      : `This licence (${esc(r.licence)}) is link-out only and free. We do not host the file, and we do not charge a toll to follow the official link.`;
    app.innerHTML = `<p><a href="#/research">← Journals &amp; Research</a></p>
      ${banner(esc(r.title), `${esc(r.authors || 'Unknown authors')}${r.year ? ' · ' + r.year : ''}${r.journal ? ' · ' + esc(r.journal) : ''}`)}
      <p><span class="tag ${r.redistributable ? 'lic-ok' : 'lic-nc'}">${esc(r.licence || 'Licence not stated')}</span>
        <span class="tag">${r.peerReviewed ? 'Peer-reviewed' : 'Preprint'}</span>
        <span class="tag">${esc(r.source)}</span>
        ${r.subject && r.subject.name ? `<span class="tag">${esc(r.subject.name)}</span>` : ''}</p>
      ${r.peerReviewedNote ? `<p class="muted">${esc(r.peerReviewedNote)}</p>` : ''}
      <div class="summary">${esc(r.abstract || r.teaser || '')}</div>
      <div class="note"><b>Access.</b> ${schoolFree} ${publicNote}</div>
      <p><a class="btn" href="${esc(r.url)}" target="_blank" rel="noopener">Open official page</a> ${r.doi ? `<a class="btn ghost" href="https://doi.org/${esc(r.doi)}" target="_blank" rel="noopener">DOI</a>` : ''}
        <span class="muted"> We do not host the PDF.</span></p>`;
  }

  function schoolsPage() {
    document.title = 'Schools · The Burnt Books';
    const S = (C.pricing || {}).schools || {};
    const tiers = S.tiers || [];
    app.innerHTML = `${banner('Schools', 'A cheaper annual site licence for registered schools, with Journals &amp; Research included. Adult (18+) stays off.')}
      <p class="lead">If a school can show it is a registered public, private, independent, religious or home school — or a TAFE or university — it should be able to get the public-domain library and open-access research its students and staff need, at a flat annual rate.</p>
      <div class="note"><span class="proposal">Proposal</span> The figures below are proposed for Chris to review. They are not live. The application form on this preview is <b>disabled and stores nothing</b>.</div>
      <h2>Proposed annual site licence (Australian dollars)</h2>
      <p>Priced by enrolled student numbers. Verified students and staff get <b>unlimited public-domain reads</b> and <b>unlimited Long Story Short</b> included. Journals &amp; Research is <b>free</b> for the school. The Adult room is permanently off. Author-published books are not automatically included unless the author opts in.</p>
      <div class="tier-grid">${tiers.map(t => `<div class="tier"><div class="proposal">Proposal</div><div class="price">A$${Number(t.annual).toLocaleString("en-AU")}<span class="muted"> / year</span></div><div class="who"><b>${esc(t.name)}</b> · ${esc(t.students)} students</div><p>${esc(t.note || '')}</p></div>`).join('')}</div>
      <h2>How verification would work</h2>
      <ol class="steps">
        <li>The contact submits this form from an <b>official school-domain email</b> (not a personal Gmail or similar).</li>
        <li>We send a <b>one-time code</b> to that address, to prove control of the domain.</li>
        <li>We check the school against a <b>public register</b>: in Australia, <a href="https://www.myschool.edu.au/" target="_blank" rel="noopener">ACARA My School</a> (school ID), or an ABN or CRICOS code; in the United States, the <a href="https://nces.ed.gov/" target="_blank" rel="noopener">NCES</a> school ID; in the United Kingdom, a <a href="https://www.get-information-schools.service.gov.uk/" target="_blank" rel="noopener">GIAS</a> URN. Other countries would use their official register where one exists. Registered homeschools would use the number their state or country issues.</li>
        <li>Once verified, student and staff accounts on that licence have the Adult room permanently switched off.</li>
      </ol>
      <p class="muted">This preview does not send email, does not check any register, and does not store an application.</p>
      <h2>Application</h2>
      <form class="school-form" id="school-form" aria-disabled="true">
        <label class="full">School name <input name="schoolName" required disabled autocomplete="organization"></label>
        <label>School type
          <select name="schoolType" required disabled>
            <option value="">Choose…</option>
            <option>Public</option>
            <option>Private</option>
            <option>Independent</option>
            <option>Religious</option>
            <option>Homeschool registered</option>
            <option>TAFE</option>
            <option>University</option>
          </select>
        </label>
        <label>Country
          <select name="country" required disabled>
            <option value="">Choose…</option>
            ${(rightsRules && rightsRules.countries || []).map(c => `<option value="${esc(c.code)}">${esc(c.name)}</option>`).join('')}
          </select>
        </label>
        <label class="full">Official registration ID <span class="hint">For example an Australian ACARA school ID, ABN or CRICOS code; a US NCES ID; or a UK GIAS URN</span>
          <input name="registrationId" required disabled placeholder="ACARA / ABN / CRICOS / NCES / URN">
        </label>
        <label>Official domain email <span class="hint">Must use the school’s official domain</span>
          <input name="email" type="email" required disabled placeholder="name@school.edu.au" autocomplete="off">
        </label>
        <label>Your role
          <input name="role" required disabled placeholder="Librarian, principal, IT lead…">
        </label>
        <label>Student count <input name="students" type="number" min="1" required disabled></label>
        <label>Staff count <input name="staff" type="number" min="1" required disabled></label>
        <div class="full"><button class="btn" type="submit" disabled>Submit application (disabled in preview)</button></div>
      </form>
      <div class="note">The form cannot be submitted and nothing is saved in this preview — not even in this browser.</div>
      <h2>Preview the school view</h2>
      <p>This switch only sets a flag on this device so you can see how the Adult room stays off. It is <b>not</b> an application and it does not store the form.</p>
      <p>${schoolMode
        ? `<button type="button" class="btn" id="leave-school">Leave school view</button> <span class="muted">School view is on. The Adult room is off.</span>`
        : `<button type="button" class="btn" id="enter-school">View the site as a school</button>`}</p>`;
    const form = document.getElementById('school-form');
    if (form) form.addEventListener('submit', e => { e.preventDefault(); });
    const enter = document.getElementById('enter-school');
    if (enter) enter.addEventListener('click', () => setSchool(true));
  }

  function pricing() {
    const packs = [[10, 11, false], [50, 55, true], [100, 115, false]];
    app.innerHTML = `${banner('Read packs', 'Public-domain and author-published books cost A$1 a read. Packs apply. Only fan fiction is free to read.', '<span class="mock">Preview: purchases disabled</span>')}
      <div class="packs">${packs.map(([a, r, best]) => `<div class="pack ${best ? 'best' : ''}">
        ${best ? '<div class="tag" style="display:inline-block;margin-bottom:6px">Most popular</div>' : ''}
        <div class="price">A$${a}</div><div class="reads">${r} reads</div>
        <div class="per">A$${(a / r).toFixed(2)} a read · ${r - a} bonus</div>
        <div class="per">Authors get A$${(r * 0.6).toFixed(2)} (A$0.60 on every read, bonus reads included)</div>
        <button class="btn pack-buy" type="button" data-price="${a}" data-reads="${r}" style="margin-top:12px">Buy (preview)</button>
        <div><span class="mock">Mock only: payments are not live</span></div></div>`).join('')}</div>
      <div class="note"><b>Everyone gets a deal.</b> Readers get bonus reads on bigger packs. Authors are paid A$0.60 on every paid read, including bonus reads. The platform keeps a small, steady margin to cover hosting and card fees (about A$0.25 to A$0.29 a read after Stripe fees).</div>
      <h2>Long Story Short</h2>
      <p>A condensed retelling of the book, told in order, including the ending, lives behind a spoiler tab on each book page. Unlocking it costs <b>A$0.10</b>. The full-read price stays <b>A$1</b>, so a reader who unlocks Long Story Short and then the book pays <b>A$1.10</b> in total.</p>
      <ul>
        <li>The tab is labelled “10c to unlock Long Story Short; full book $1” on paid books.</li>
        <li>For author-published works, Long Story Short is <b>opt-in</b>. The house keeps 9c and the author gets 1c.</li>
        <li>Fan fiction Long Story Short is <b>free</b>, the same as its reads.</li>
        <li>Public-domain books cost <b>A$1</b> per read, with 100% kept by the house. Public-domain Long Story Short is A$0.10, also kept by the house, so the house receives <b>A$1.10</b> if you unlock both.</li>
      </ul>
      <div class="note"><b>Fan fiction is always free to read.</b> Paid reads never apply to fan fiction based on someone else's copyrighted work, because charging for it is a legal risk. Authors must declare fan fiction when they submit it. Publishing fan fiction still costs the standard author fee, the same as any other book.</div>
      <div class="note">Before launch: pack expiry and refund terms must follow Australian Consumer Law (see the plan Page). Prices include GST once registered.</div>
      <h2>Schools <span class="proposal">Proposal</span></h2>
      <p>Registered schools would pay a flat annual site licence by enrolment, with unlimited public-domain reads and Long Story Short for verified students and staff, and Journals &amp; Research included free. The Adult room stays off. <a href="#/schools">See the Schools page</a> for the proposed tiers (from A$59 a year for a registered homeschool to A$1,799 for a large campus) and the verification process. Nothing is live in this preview.</p>
      <h2>Journals &amp; Research <span class="proposal">Proposal</span></h2>
      <p>Browsing metadata and following official open-access links is free for everyone. Verified schools get research free. If we later host a CC BY, CC BY-SA, CC0 or public-domain full text, a suggested public price is <b>A$0.20</b> a read. NC, ND and other non-redistributable licences stay link-out only and free. <a href="#/research">Open the research room</a>.</p>`;
    app.querySelectorAll('.pack-buy').forEach(b => b.addEventListener('click', () => openPurchase({
      title: 'Buy a read pack',
      priceLabel: 'A$' + b.dataset.price,
      blurb: `${b.dataset.reads} reads in this pack. Packs apply to public-domain and author-published books (A$1 a read). Only fan fiction stays free.`,
      action: 'Buy pack'
    })));
  }

  function about() {
    app.innerHTML = `${banner('Sources and licences', 'Where every record and text comes from, and how it may be used.')}
      <table><thead><tr><th>Source</th><th>What we use</th><th>Licence</th></tr></thead><tbody>
      <tr><td>Volunteer-digitised public-domain texts</td><td>Complete public-domain texts hosted here (body text only; transcriber headers, footers and licences removed). Credit: public domain text, originally digitised by volunteers. Subjects and shelves for categorisation also come from the same public-domain catalogue</td><td>Public domain under the AU/EU life+70 rule and in the USA. The original transcriber's header, licence and trademark are removed.</td></tr>
      <tr><td><a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a></td><td>Identifiers, dates, languages, collection and series links</td><td>CC0 1.0</td></tr>
      <tr><td><a href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a></td><td>Work records and edition counts</td><td>CC0 (data)</td></tr>
      <tr><td>The Burnt Books</td><td>Summaries, key points, confidence labels, generated covers</td><td>Original</td></tr>
      <tr><td><a href="https://doaj.org" target="_blank" rel="noopener">DOAJ</a>, <a href="https://www.ncbi.nlm.nih.gov/pmc/" target="_blank" rel="noopener">PubMed Central</a> (via Europe PMC), <a href="https://arxiv.org" target="_blank" rel="noopener">arXiv</a>, <a href="https://openalex.org" target="_blank" rel="noopener">OpenAlex</a></td><td>Open-access research metadata and official landing-page or DOI links only. PDFs are not downloaded or hosted.</td><td>Each record shows its own licence. NC/ND and unstated licences are link-out only.</td></tr></tbody></table>
      <h2>Confidence labels</h2>
      <table><tbody>${Object.keys(CONF).map(k => `<tr><td>${conf(k)}</td><td>${esc(CONF[k][1])}</td></tr>`).join('')}</tbody></table>
      <h2>Version labels</h2>
      <table><tbody>
      <tr><td><span class="lbl">original</span></td><td>The work in its first form or language.</td></tr>
      <tr><td><span class="lbl">translation</span></td><td>The work in another language, credited to its translator.</td></tr>
      <tr><td><span class="lbl">edition</span></td><td>A revised, edited or expanded form of the same language text.</td></tr>
      <tr><td><span class="lbl">reprint</span></td><td>The same text, published again.</td></tr></tbody></table>
      <h2>Rights</h2>
      <p>Each version stores author and translator death years and a publication year, and a rights table for jurisdiction groups (life+50, life+60, life+70, longer terms, and the US published-before-1931 rule). Rules and sources are in <a href="catalog/copyright_rules.json">catalog/copyright_rules.json</a>. Until you choose a country, the catalogue shows the strict common set: works that appear to be public domain in Australia, the United States and the European Union. A work that is not public domain in the selected country is marked “Not available in your country”. Full texts are only hosted when they appear to be public domain in both Australia and the United States under those rules.</p>
      <div class="note"><b>This is not legal advice.</b> National terms, wartime extensions, formalities, restoration and the rule of the shorter term are simplified or omitted. Have a qualified lawyer review the rules before launch.</div>`;
  }

  function route() {
    const h = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = h.split('?');
    const params = new URLSearchParams(qs || '');
    const parts = path.split('/').filter(Boolean);
    document.title = 'The Burnt Books';
    const r = parts[0];
    headInput.value = r === 'search' ? (params.get('q') || '') : '';
    if (document.activeElement === headInput) headInput.blur();
    stopParallax();
    document.querySelectorAll('.bar nav a').forEach(a => { const t = a.getAttribute('href').slice(2); if (t && (t === r || (t === 'genres' && ['genres', 'categories', 'category'].includes(r)) || (t === 'account' && r === 'library') || (t === 'research' && (r === 'research' || r === 'paper')) || (t === 'schools' && r === 'schools'))) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (!r) home(params);
    else if (r === 'browse') browse(params);
    else if (r === 'categories' || r === 'genres') genresPage();
    else if (r === 'category') categoryPage(parts[1], params);
    else if (r === 'search') searchPage(params);
    else if (r === 'section') sectionPage(parts[1], params);
    else if (r === 'research') researchPage(params);
    else if (r === 'paper') paperPage(decodeURIComponent(parts[1] || ''));
    else if (r === 'schools') schoolsPage();
    else if (r === 'work') work(decodeURIComponent(parts[1] || ''));
    else if (r === 'read') read(parts[1], parts[2], params);
    else if (r === 'pricing') pricing();
    else if (r === 'about') about();
    else if (r === 'account' || r === 'library') account(params);
    else home(params);
    if (r !== 'read') window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();
})();
