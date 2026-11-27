/* The Burnt Books: static MVP. Hash-routed, no build step. Data: window.CATALOG (js/catalog.js). */
(function () {
  const C = window.CATALOG || { works: [], collections: [], categories: [] };
  // expand the string table written by build_catalog.py ("§n" -> strings[n])
  if (C.strings) { const T = C.strings; const dec = o => typeof o === 'string' ? (o[0] === '\u00a7' && /^\u00a7\d+$/.test(o) ? T[+o.slice(1)] : o) : Array.isArray(o) ? o.map(dec) : o && typeof o === 'object' ? (Object.keys(o).forEach(k => { o[k] = dec(o[k]); }), o) : o;
    C.works = dec(C.works); C.collections = dec(C.collections); C.categories = dec(C.categories); delete C.strings; }
  // 18+ gate: adult works (erotica) are left out of everything until the reader opts in (remembered locally)
  let adultOK = false; try { adultOK = localStorage.getItem('bb-adult') === 'yes'; } catch (e) {}
  const setAdult = v => { try { localStorage.setItem('bb-adult', v ? 'yes' : 'no'); } catch (e) {} location.reload(); };
  const ALL = C.works;
  const works = adultOK ? ALL : ALL.filter(w => !w.adult);
  const byId = Object.fromEntries(ALL.map(w => [w.id, w]));
  const colls = Object.fromEntries(C.collections.map(c => [c.id, c]));
  const cats = C.categories;
  const catById = Object.fromEntries(cats.map(c => [c.id, c]));
  cats.forEach(c => { c.total = c.count; c.count = works.filter(w => w.categories.includes(c.id)).length; });
  const banner = (title, sub, extra = '') => `<div class="page-banner"><h1 class="plate">${title}</h1>${sub ? `<p>${sub}</p>` : ''}${extra}</div>`;
  const shelfCats = cats.filter(c => c.shelf).sort((a, b) => a.order - b.order);
  const locked = c => c.adult && !adultOK;
  const photoOf = c => c.shelf ? c.id : (c.parent && catById[c.parent] && catById[c.parent].shelf ? c.parent : 'fiction');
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
  const allSubjects = uniq(works.flatMap(w => w.subjects)).sort();
  const allLangs = uniq(works.flatMap(w => w.languages)).sort();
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
      <div class="tags">${w.categories.slice(0, 3).map(t => `<span class="tag">${esc((catById[t] || {}).name || t)}</span>`).join('')}<span class="tag">${w.versions.length} version${w.versions.length > 1 ? 's' : ''}</span></div></div>
    </a>`;
  }
  const worksIn = id => works.filter(w => w.categories.includes(id)).sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));

  // ---------- search + autocomplete ----------
  const IDX = window.BBSearch.build({ works, collections: C.collections, categories: cats });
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
    function render() {
      const q = input.value;
      if (!q.trim()) { close(); return; }
      const r = window.BBSearch.search(IDX, q);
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

  function home(params) {
    const nv = works.reduce((n, w) => n + w.versions.length, 0);
    const nt = works.reduce((n, w) => n + w.versions.filter(v => v.text).length, 0);
    const featured = works.filter(w => w.featured);
    const user = getUser();
    app.innerHTML = `
      <section class="hero">
        <h1>Every book, every version, honestly labelled.</h1>
        <p class="lead">Originals, translations and editions grouped under one work, each with a short original summary and a clear label for what is attested, reconstructed, speculative or still unread.</p>
        <div id="hero-search"></div>
        <div class="stats"><div><b>${works.length}</b>works</div><div><b>${nv}</b>versions</div><div><b>${nt}</b>free to read here</div><div><b>${shelfCats.length}</b>genre shelves</div></div>
      </section>
      <h2>Featured books</h2>
      <div class="featured" tabindex="0" aria-label="Featured books">${featured.map(w => `<a class="feat" href="#/work/${esc(w.id)}">${cover(w, null, 'sm', 'div')}<div><h3>${esc(w.title)}</h3><div class="muted" style="font-size:.85rem">${esc(creators(w))}</div><div style="margin-top:4px">${conf(w.confidence)}</div><p>${esc(w.summary.short)}</p></div></a>`).join('')}</div>
      <h2>The bookcase</h2>
      <p class="muted">One shelf per genre. Click a shelf to open it, or see <a href="#/genres">all genres and subgenres</a>. ${user ? `Signed in as <b>${esc(user)}</b> (demo): use “Arrange shelves” to reorder or hide genres.` : `<a href="#/account">Sign in (demo)</a> to arrange the shelves your way.`} The shelf scenes are generated photographic artwork, not real photographs, and the books in them are props, not the real covers.</p>
      <section class="bookcase case" id="case" aria-label="Bookcase of genres"></section>`;
    mountSearch(document.getElementById('hero-search'), true);
    arranging = !!(user && params && params.get('arrange') === '1');
    renderCase();
  }

  let arranging = false;
  function shelfHTML(c, i, L) {
    const lk = locked(c), hid = L.hidden.has(c.id), scene = window.BBScenes.render(c.id, i < 4);
    const meta = lk ? '18+ · hidden' : c.free ? `Free to read · ${c.count ? c.count + ' works' : 'open for submissions'}` : `${c.count} work${c.count === 1 ? '' : 's'}`;
    if (arranging) {
      const n = esc(c.name);
      return `<section class="shelf arr${hid ? ' is-hidden' : ''}${lk ? ' locked' : ''}" data-id="${c.id}" draggable="true" aria-label="${n} shelf, position ${i + 1}${hid ? ', hidden' : ''}">
        <div class="window">${scene}<div class="arr-tools"><span class="grip" title="Drag to move" aria-hidden="true">⠿ Drag</span>
          <button type="button" data-top aria-label="Move ${n} to the top"${i === 0 ? ' disabled' : ''}>Top</button><button type="button" data-mv="-1" aria-label="Move ${n} up"${i === 0 ? ' disabled' : ''}>↑</button><button type="button" data-mv="1" aria-label="Move ${n} down"${i === L.order.length - 1 ? ' disabled' : ''}>↓</button>
          <button type="button" data-hide aria-pressed="${hid}" aria-label="${hid ? 'Show' : 'Hide'} ${n}">${hid ? 'Show' : 'Hide'}</button></div>${hid ? '<span class="hid-badge">Hidden</span>' : ''}</div>
        <div class="board"><span class="plate"><span class="pn">${n}</span></span><span class="meta"><span class="cnt">${i + 1} of ${L.order.length}</span></span></div></section>`;
    }
    return `<section class="shelf${lk ? ' locked' : ''}" data-id="${c.id}" aria-labelledby="sh-${c.id}">
      ${lk ? `<div class="window">${scene}<div class="gate" role="group" aria-label="Adult shelf"><b>18+ only</b><p>Adult literature. This shelf, and every adult book in search, featured and other shelves, stays hidden until you confirm your age. Your choice is remembered on this device only.</p><button type="button" class="btn adult-yes">I'm 18 or over: show this shelf</button></div></div>`
           : `<a class="window" href="#/category/${c.id}" aria-label="Open the ${esc(c.name)} shelf, ${esc(meta)}">${scene}<span class="open" aria-hidden="true">Open shelf →</span></a>`}
      <div class="board"><a class="plate" id="sh-${c.id}" href="#/category/${c.id}"><span class="pn">${esc(c.name)}</span></a><span class="meta"><span class="cnt">${esc(meta)}</span><a class="seeall" href="#/category/${c.id}" tabindex="-1">See all →</a></span></div></section>`;
  }

  function renderCase(focusSel) {
    const case_ = document.getElementById('case'); if (!case_) return;
    const user = getUser(), L = loadLayout(user);
    const list = L.order.map(id => catById[id]).filter(c => c && (arranging || !L.hidden.has(c.id)));
    const shown = list.filter(c => !L.hidden.has(c.id)).length;
    case_.classList.toggle('arranging', arranging);
    case_.innerHTML = `
      <div class="case-crown" aria-hidden="true"></div>
      <div class="case-title">${user ? `<button class="scene-toggle arr-btn" type="button" id="arrange-toggle" aria-pressed="${arranging}">${arranging ? 'Done arranging' : 'Arrange shelves'}</button>` : ''}<span>The Burnt Books Library</span><button class="scene-toggle" type="button" id="scene-toggle" aria-pressed="false">Pause scenes</button></div>
      ${arranging ? `<div class="arr-bar" role="region" aria-label="Arrange shelves">
        <p><b>Arranging shelves for ${esc(user)}</b> <span class="mock">Demo account: saved on this device only</span><br>Drag a shelf onto another to move it there, or use Top, ↑ and ↓. Hide genres you don't want; hidden shelves stay here, dimmed. ${shown} of ${list.length} shown.</p>
        <div><button type="button" class="btn ghost" id="arr-reset"${L.custom ? '' : ' disabled'}>Reset to default</button> <button type="button" class="btn" id="arr-done">Done</button></div>
        <p class="sr-only" aria-live="polite" id="arr-live"></p></div>` : ''}
      <div class="case-body${list.length % 2 ? ' odd' : ''}">${list.map((c, i) => shelfHTML(c, i, L)).join('')}${list.length % 2 ? '<div class="shelf spare" aria-hidden="true"><div class="window"></div><div class="board"></div></div>' : ''}<div class="upright" aria-hidden="true"></div></div>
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
    const commit = (sel, msg) => { saveLayout(user, L); renderCase(sel); live(msg); };
    const moveTo = (id, idx) => { const from = L.order.indexOf(id); if (from < 0 || idx === from) return false; L.order.splice(from, 1); L.order.splice(idx, 0, id); return true; };
    case_.querySelector('#arr-done').addEventListener('click', () => { arranging = false; if (/arrange=1/.test(location.hash)) history.replaceState(null, '', '#/'); renderCase('#arrange-toggle'); });
    case_.querySelector('#arr-reset').addEventListener('click', () => { resetLayout(user); renderCase('#arr-done'); live('Shelves reset to the default order.'); });
    case_.querySelectorAll('.shelf.arr').forEach(sh => {
      const id = sh.dataset.id;
      sh.querySelectorAll('[data-mv]').forEach(b => b.addEventListener('click', () => {
        const i = L.order.indexOf(id), j = i + Number(b.dataset.mv);
        if (j < 0 || j >= L.order.length) return;
        moveTo(id, j); commit(`.shelf[data-id="${id}"] [data-mv="${b.dataset.mv}"]`, `${name(id)} moved to position ${j + 1} of ${L.order.length}.`);
      }));
      sh.querySelector('[data-top]').addEventListener('click', () => {
        if (moveTo(id, 0)) commit(`.shelf[data-id="${id}"] [data-mv="1"]`, `${name(id)} moved to the top.`);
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
        if (src && src !== id && moveTo(src, L.order.indexOf(id))) commit(null, `${name(src)} moved to position ${L.order.indexOf(src) + 1} of ${L.order.length}.`);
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

  function account() {
    document.title = 'My library (demo) · The Burnt Books';
    const u = getUser();
    if (!u) {
      app.innerHTML = `${banner('Sign in', 'Demo accounts only: no password, stored on this device.', '<span class="mock">Demo</span>')}
        <div class="note"><b>This is a demo, not a real account.</b> There is no password and nothing is sent anywhere: your display name and shelf layout are kept in this browser only (localStorage). Real accounts come later.</div>
        <form id="signin" class="signin"><label for="dn">Display name</label><input id="dn" name="dn" maxlength="40" required autocomplete="off" placeholder="e.g. Chris"><button class="btn" type="submit">Sign in (demo)</button></form>`;
      document.getElementById('signin').addEventListener('submit', e => { e.preventDefault(); const v = document.getElementById('dn').value.trim().replace(/\s+/g, ' '); if (!v) return; try { localStorage.setItem(USER_KEY, v); } catch (er) {} setAcct(); location.hash = '#/account'; });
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

  const adultSwitch = () => `<div class="note adult-note">${adultOK
    ? `Adult (18+) books are <b>shown</b> on this device. <button type="button" class="btn ghost adult-no">Hide them again</button>`
    : `Adult (18+) books are <b>hidden</b>: they are left out of search, featured and every shelf. <button type="button" class="btn ghost adult-yes">I'm 18 or over: show them</button>`}</div>`;

  function genresPage() {
    document.title = 'All genres · The Burnt Books';
    const groups = uniq(shelfCats.map(c => c.group));
    const subs = id => cats.filter(s => s.parent === id && s.count).sort((a, b) => a.order - b.order);
    const subLinks = id => subs(id).map(s => `<a class="tag" href="#/category/${s.id}">${esc(s.name)} <span class="muted">${s.count}</span></a>`).join(' ');
    app.innerHTML = `${banner('All genres', `${shelfCats.length} genre shelves and ${cats.filter(c => !c.shelf).length} more subgenres. Imported books are sorted automatically from their Project Gutenberg subjects and bookshelves, so one book can sit in several genres.`)}
      ${adultSwitch()}
      ${groups.map(g => `<h2>${esc(g)}</h2><div class="genre-grid">${shelfCats.filter(c => c.group === g).map(c => `
        <div class="genre${locked(c) ? ' locked' : ''}">
          <a class="gthumb" href="#/category/${c.id}" aria-label="${esc(c.name)}"><img src="assets/photo/${c.id}.webp" alt="" loading="lazy" decoding="async" width="960" height="518"><span class="gplate">${esc(c.name)}</span></a>
          <div class="gbody"><div class="muted" style="font-size:.85rem">${locked(c) ? '18+ · hidden until you opt in' : c.free ? 'Free to read' + (c.count ? ` · ${c.count} works` : ' · open for submissions') : c.count + ' works'}</div>
          <p>${esc(c.description)}</p>${subs(c.id).length ? `<div class="subs">${subLinks(c.id)}</div>` : ''}</div></div>`).join('')}</div>`).join('')}
      <h2>Across the catalogue</h2><p>${['non-fiction', 'essays'].map(id => catById[id]).filter(Boolean).map(c => `<a class="tag" href="#/category/${c.id}">${esc(c.name)} <span class="muted">${c.count}</span></a>`).join(' ')}</p>`;
  }

  function categoryPage(id, params) {
    const c = catById[id];
    if (!c) { app.innerHTML = '<h1>Genre not found</h1><p><a href="#/genres">All genres</a></p>'; return; }
    document.title = c.name + ' · The Burnt Books';
    if (locked(c)) {
      app.innerHTML = `<p><a href="#/genres">← All genres</a></p><div class="cat-banner photo locked"><div class="cb-text"><h1>${esc(c.name)}</h1>
        <p>This genre is for adults only. Its books are hidden everywhere on the site until you confirm you are 18 or over. Your choice is stored on this device only.</p>
        <p><button type="button" class="btn adult-yes">I'm 18 or over: show adult books</button> <a class="btn ghost" href="#/">No thanks</a></p></div></div>`;
      return;
    }
    const all = worksIn(id);
    const langs = uniq(all.flatMap(w => w.languages)).sort(), eras = ERAS.filter(e => all.some(w => w.era === e));
    const opt = (list, cur, label) => `<option value="">${label}</option>` + list.map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
    const sample = all.slice(0, 5);
    const parent = c.parent && catById[c.parent], kids = cats.filter(s => s.parent === id && s.count);
    app.innerHTML = `<p><a href="#/genres">← All genres</a>${parent ? ` · <a href="#/category/${parent.id}">${esc(parent.name)}</a>` : ''}</p>
      <div class="cat-banner photo"><img class="cb-bg" src="assets/photo/${photoOf(c)}.webp" alt="" width="960" height="518">
        <div class="cb-text"><h1 class="plate">${esc(c.name)}</h1><p>${esc(c.description)}</p><p style="opacity:.85">${c.free ? 'Free to read · ' : ''}${all.length || !c.free ? all.length + ' works' : 'open for submissions'}</p></div>
      </div>
      ${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
      ${c.adult ? adultSwitch() : ''}
      ${kids.length ? `<p class="subs">Subgenres: ${kids.map(s => `<a class="tag" href="#/category/${s.id}">${esc(s.name)} <span class="muted">${s.count}</span></a>`).join(' ')}</p>` : ''}
      <div class="filters">
        <select id="cl" aria-label="Language">${opt(langs, params.get('language') || '', 'All languages')}</select>
        <select id="ce" aria-label="Era">${opt(eras, params.get('era') || '', 'All eras')}</select>
        <select id="cs" aria-label="Sort"><option value="rec">Curated first</option><option value="az">Title A–Z</option><option value="ver">Most versions</option></select>
        <label class="muted" style="align-self:center"><input type="checkbox" id="ct"> Free to read here</label>
      </div>
      <p class="muted" id="count"></p><div class="grid" id="results"></div>`;
    const run = () => {
      const l = cl.value, e = ce.value, s = cs.value, t = ct.checked;
      let res = all.filter(w => (!l || w.languages.includes(l)) && (!e || w.era === e) && (!t || w.versions.some(v => v.text)));
      if (s === 'az') res = res.slice().sort((a, b) => a.title.localeCompare(b.title));
      if (s === 'ver') res = res.slice().sort((a, b) => b.versions.length - a.versions.length);
      document.getElementById('count').textContent = `${res.length} of ${all.length} works`;
      document.getElementById('results').innerHTML = res.map(w => card(w, id)).join('') || `<p class="muted">${all.length ? 'Nothing matches these filters.' : c.free ? 'No fan fiction yet. Authors can submit their own: it is always free to read, and must be declared as fan fiction.' : 'Nothing here yet.'}</p>`;
    };
    const [cl, ce, cs, ct] = ['cl', 'ce', 'cs', 'ct'].map(x => document.getElementById(x));
    [cl, ce, cs, ct].forEach(x => x.addEventListener('change', run));
    run();
  }

  function searchPage(params) {
    const q = params.get('q') || '';
    app.innerHTML = `${banner('Search', 'Titles, authors, translators and subjects, with typo-tolerant matching.')}<div id="page-search"></div><div id="sr"></div>`;
    const input = mountSearch(document.getElementById('page-search'), true);
    input.value = q;
    const r = window.BBSearch.search(IDX, q);
    const ws = r.results.filter(x => x.doc.type === 'work').map(x => x.doc.work);
    const as = r.results.filter(x => x.doc.type === 'author');
    document.getElementById('sr').innerHTML = `
      ${r.suggestion ? `<div class="note">Did you mean <a href="#/search?q=${encodeURIComponent(r.suggestion)}"><b>${esc(r.suggestion)}</b></a>?${r.usedCorrection ? ` <span class="muted">Showing results for it instead of “${esc(q)}”.</span>` : ''}</div>` : ''}
      ${as.length ? `<p class="muted">Authors: ${as.slice(0, 6).map(a => `<a href="#/search?q=${encodeURIComponent(a.doc.label)}">${esc(a.doc.label)}</a>`).join(' · ')}</p>` : ''}
      <p class="muted">${ws.length} work${ws.length === 1 ? '' : 's'}</p>
      <div class="grid">${ws.slice(0, 60).map(w => card(w)).join('') || '<p>No matches. Try fewer words or another spelling.</p>'}</div>`;
  }

  function browse(params) {
    const q = params.get('q') || '', sub = params.get('subject') || '', lang = params.get('language') || '', era = params.get('era') || '', cat = params.get('category') || '';
    const opt = (list, cur, all, lab) => `<option value="">${all}</option>` + list.map(x => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(lab ? lab(x) : x)}</option>`).join('');
    app.innerHTML = `${banner('Browse', 'Filter the whole catalogue by genre, subject, language and era.')}
      <div class="filters">
        <input type="search" id="fq" placeholder="Filter by word…" value="${esc(q)}" aria-label="Filter by word">
        <select id="fc" aria-label="Category">${opt(cats.filter(c => c.count).map(c => c.id), cat, 'All genres', x => catById[x].name)}</select>
        <select id="fs" aria-label="Subject">${opt(allSubjects, sub, 'All subjects')}</select>
        <select id="fl" aria-label="Language">${opt(allLangs, lang, 'All languages')}</select>
        <select id="fe" aria-label="Era">${opt(ERAS.filter(e => works.some(w => w.era === e)), era, 'All eras')}</select>
      </div>
      <p class="muted" id="count"></p><div class="grid" id="results"></div>`;
    const run = () => {
      const t = fq.value.toLowerCase().trim(), c = fc.value, s = fs.value, l = fl.value, e = fe.value;
      const res = works.filter(w => (!c || w.categories.includes(c)) && (!s || w.subjects.includes(s)) && (!l || w.languages.includes(l)) && (!e || w.era === e) &&
        (!t || [w.title, creators(w), w.subjects.join(' ')].join(' ').toLowerCase().includes(t)))
        .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
      document.getElementById('count').textContent = `${res.length} of ${works.length} works${res.length > 90 ? ' (showing 90)' : ''}`;
      document.getElementById('results').innerHTML = res.slice(0, 90).map(w => card(w, c || null)).join('') || '<p class="muted">Nothing matches yet.</p>';
    };
    const [fq, fc, fs, fl, fe] = ['fq', 'fc', 'fs', 'fl', 'fe'].map(x => document.getElementById(x));
    [fq, fc, fs, fl, fe].forEach(x => x.addEventListener('input', run));
    run();
  }

  function work(id) {
    const w = byId[id];
    if (!w) { app.innerHTML = '<h1>Not found</h1><p><a href="#/browse">Browse the catalogue</a></p>'; return; }
    if (w.adult && !adultOK) { app.innerHTML = `<h1>Adults only</h1><p>This book is marked 18+. Adult books stay hidden until you confirm your age; the choice is stored on this device only.</p><p><button type="button" class="btn adult-yes">I'm 18 or over: show it</button> <a class="btn ghost" href="#/">Back to the library</a></p>`; return; }
    document.title = w.title + ' · The Burnt Books';
    const s = w.summary || {};
    const firstText = w.versions.find(v => v.text);
    const versions = w.versions.map(v => `<tr>
      <td><span class="lbl ${esc(v.label)}">${esc(v.label)}</span>${v.labelInferred ? '<div class="rights">auto-labelled</div>' : ''}</td>
      <td><b>${esc(v.title)}</b>${v.part ? ` <span class="tag">${esc(v.part)}</span>` : ''}<div class="muted">${esc(v.language)} · ${esc(v.year)}${v.contributors.length ? ' · ' + esc(v.contributors.join('; ')) : ''}</div>
        ${v.collection ? `<div class="rights">Part of: <b>${esc(v.collection)}</b></div>` : ''}
        ${v.confidence && v.confidence !== w.confidence ? `<div style="margin-top:4px">${conf(v.confidence)}</div>` : ''}
        ${v.notes ? `<div class="rights">${esc(v.notes)}</div>` : ''}
        <div class="rights">Rights: <b>US</b> ${esc(v.rights.US)} · <b>AU</b> ${esc(v.rights.AU)}</div></td>
      <td style="white-space:nowrap">${v.text ? `<a class="btn" href="#/read/${esc(w.id)}/${esc(v.id)}">Read free</a>` : ''}
        ${v.source && v.source.url ? `<div style="margin-top:6px"><a href="${esc(v.source.url)}" target="_blank" rel="noopener">${v.text ? 'Source' : 'View at source'}</a></div>` : ''}</td></tr>`).join('');
    const cl = (w.collections || []).map(c => colls[c]).filter(Boolean);
    const pc = catById[primaryCat(w)], strip = pc ? (pc.shelf ? pc : catById[pc.parent]) : null;
    app.innerHTML = `<p><a href="javascript:history.back()">← Back</a></p>
      ${strip && strip.shelf ? `<a class="shelf-strip" href="#/category/${strip.id}"><img src="assets/photo/${strip.id}.webp" alt="" width="960" height="518"><span class="plate-sm">From the ${esc(strip.name)} shelf</span></a>` : ''}
      <div class="layout"><div>
        <h1>${esc(w.title)}</h1>
        <p class="muted" style="font-size:1.1rem;margin-top:0">${esc(creators(w))}</p>
        <p>${conf(w.confidence)} <span class="muted" style="font-size:.9rem">${esc(w.confidenceNote || '')}</span></p>
        <div class="summary">
          ${s.pending ? '<p class="pending">Summary pending. Imported works get an original summary in a review batch; we never copy publisher or Wikipedia summaries.</p>' : `
          <p>${esc(s.short)}</p>
          <ul>${(s.keyPoints || []).map(k => `<li>${esc(k)}</li>`).join('')}</ul>
          ${s.takeaway ? `<p class="takeaway">${esc(s.takeaway)}</p>` : ''}
          ${s.versionNote ? `<div class="note"><b>About the versions:</b> ${esc(s.versionNote)}</div>` : ''}
          <p class="rights">Summary written for The Burnt Books. It describes the work; it is not a substitute for the text.</p>`}
        </div>
        ${firstText ? `<p><a class="btn" href="#/read/${esc(w.id)}/${esc(firstText.id)}">Start reading: ${esc(firstText.title)}</a></p>` : ''}
        <h2>Versions (${w.versions.length})</h2>
        <table><thead><tr><th>Type</th><th>Version</th><th></th></tr></thead><tbody>${versions}</tbody></table>
        <h2>Sources and licences</h2>
        <table><tbody>${(w.sources || []).map(x => `<tr><td>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>` : esc(x.name)}</td><td class="muted">${esc(x.use || '')}</td><td>${esc(x.licence)}</td></tr>`).join('')}</tbody></table>
      </div>
      <aside class="panel">
        <div style="display:flex;justify-content:center">${cover(w, null, 'lg', 'div')}</div>
        <dl class="meta">
          <dt>Creator</dt><dd>${esc(creators(w))}</dd>
          <dt>Original language</dt><dd>${esc(w.originalLanguage)}</dd>
          <dt>Date</dt><dd>${esc(w.date)}</dd>
          <dt>Era</dt><dd><a href="#/browse?era=${encodeURIComponent(w.era)}">${esc(w.era)}</a></dd>
          <dt>Status</dt><dd>${esc(w.status)}</dd>
          <dt>Categories</dt><dd>${w.categories.map(c => `<a class="tag" href="#/category/${c}">${esc((catById[c] || {}).name || c)}</a>`).join(' ')}</dd>
          <dt>Part of collection</dt><dd>${cl.length ? cl.map(c => `<div><b>${esc(c.title)}</b><div class="rights">${esc(c.description)}${c.source && c.source.url ? ` <a href="${esc(c.source.url)}" target="_blank" rel="noopener">source</a>` : ''}</div></div>`).join('') : '<span class="muted">None recorded</span>'}</dd>
          <dt>Subjects</dt><dd>${w.subjects.map(t => `<a class="tag" href="#/browse?subject=${encodeURIComponent(t)}">${esc(t)}</a>`).join(' ')}</dd>
          <dt>Languages</dt><dd>${esc(w.languages.join(', '))}</dd>
          <dt>Identifiers</dt><dd>${w.wikidata ? `<a href="https://www.wikidata.org/wiki/${esc(w.wikidata)}" target="_blank" rel="noopener">Wikidata ${esc(w.wikidata)}</a><br>` : ''}${w.openlibrary ? `<a href="https://openlibrary.org${esc(w.openlibrary)}" target="_blank" rel="noopener">Open Library ${esc(w.openlibrary.split('/').pop())}</a>` : '<span class="muted">No Open Library work linked</span>'}</dd>
        </dl>
        ${w.openlibraryNote ? `<div class="note">${esc(w.openlibraryNote)}</div>` : ''}
        ${(w.metadataNotes || []).map(n => `<div class="note"><b>Data note:</b> ${esc(n)}</div>`).join('')}
        <p class="rights">Cover generated for this site; not the book's real cover.</p>
      </aside></div>`;
  }

  const PAGE = 16000;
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
    const w = byId[wid], v = w && w.versions.find(x => x.id === vid);
    if (!v || !v.text) { app.innerHTML = '<h1>No hosted text</h1><p>This version is catalogue-only.</p>'; return; }
    app.innerHTML = '<p class="muted">Loading text…</p>';
    if (!textCache[v.text]) {
      try { const r = await fetch(v.text); if (!r.ok) throw new Error(r.status); textCache[v.text] = cleanText(await r.text()); }
      catch (err) { app.innerHTML = `<h1>Could not load the text</h1><p class="muted">Run the site through a local web server (see README). ${esc(err)}</p>`; return; }
    }
    const body = textCache[v.text];
    const pages = Math.max(1, Math.ceil(body.length / PAGE));
    const p = Math.min(pages, Math.max(1, parseInt(params.get('p') || '1', 10)));
    let start = (p - 1) * PAGE, end = Math.min(body.length, p * PAGE);
    if (p > 1) { const nl = body.lastIndexOf('\n\n', start); if (nl > start - 3000) start = nl + 2; }
    if (p < pages) { const nl = body.lastIndexOf('\n\n', end); if (nl > end - 3000) end = nl; }
    const nav = `<nav class="pager" aria-label="Pages">${p > 1 ? `<a class="btn ghost" href="#/read/${wid}/${vid}?p=${p - 1}">← Previous</a>` : '<span></span>'}
      <span class="muted">Page ${p} of ${pages}</span>${p < pages ? `<a class="btn ghost" href="#/read/${wid}/${vid}?p=${p + 1}">Next →</a>` : '<span></span>'}</nav>`;
    app.innerHTML = `<div class="reader">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><a href="#/work/${esc(wid)}">← ${esc(w.title)}</a>
        <div class="reader-tools" aria-label="Reading settings"><span class="muted" style="font-size:.85rem">Text size</span><button type="button" data-z="-1" aria-label="Smaller text">A−</button><button type="button" data-z="1" aria-label="Larger text">A+</button></div></div>
      <h1 style="font-size:1.9rem">${esc(v.title)}</h1>
      <p class="muted">${esc(v.contributors.join('; '))} · ${esc(v.year)} · <span class="lbl ${esc(v.label)}">${esc(v.label)}</span> ${conf(v.confidence || w.confidence)}</p>
      <div class="note">Free to read: public domain. Text derived from <a href="${esc(v.source.url)}" target="_blank" rel="noopener">${esc(v.source.name)}</a>. US: ${esc(v.rights.US)}. AU: ${esc(v.rights.AU)}.</div>
      ${nav}<article class="page"><pre>${esc(body.slice(start, end)).replace(/(^|[\s(“"'])_([^_\n]{1,80})_(?=[\s.,;:!?)”"']|$)/gm, "$1<em>$2</em>")}</pre></article>${nav}</div>`;
    app.querySelectorAll('[data-z]').forEach(b => b.addEventListener('click', () => {
      const cur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--reader-size')) || 21;
      const nx = Math.min(30, Math.max(16, cur + Number(b.dataset.z)));
      document.documentElement.style.setProperty('--reader-size', nx + 'px'); try { localStorage.setItem('bb-reader', nx); } catch (e) {}
    }));
    window.scrollTo(0, 0);
  }

  function pricing() {
    const packs = [[10, 11, false], [50, 55, true], [100, 115, false]];
    app.innerHTML = `${banner('Read packs', 'Public-domain books are always free. Read packs are for books still in copyright, once publishers and authors join.', '<span class="mock">Preview: purchases disabled</span>')}
      <div class="packs">${packs.map(([a, r, best]) => `<div class="pack ${best ? 'best' : ''}">
        ${best ? '<div class="tag" style="display:inline-block;margin-bottom:6px">Most popular</div>' : ''}
        <div class="price">A$${a}</div><div class="reads">${r} reads</div>
        <div class="per">A$${(a / r).toFixed(2)} a read · ${r - a} bonus</div>
        <div class="per">Authors get A$${(r * 0.6).toFixed(2)} (A$0.60 on every read, bonus reads included)</div>
        <button class="btn" disabled style="margin-top:12px;opacity:.55">Buy (coming soon)</button>
        <div><span class="mock">Mock only: payments are not live</span></div></div>`).join('')}</div>
      <div class="note"><b>Everyone gets a deal.</b> Readers get bonus reads on bigger packs. Authors are paid A$0.60 on every read, including bonus reads. The platform keeps a small, steady margin to cover hosting and card fees (about A$0.25 to A$0.29 a read after Stripe fees).</div>
      <div class="note"><b>Fan fiction is always free to read.</b> Paid reads never apply to fan fiction based on someone else's copyrighted work, because charging for it is a legal risk. Authors must declare fan fiction when they submit it. Publishing fan fiction still costs the standard author fee, the same as any other book.</div>
      <div class="note">Before launch: pack expiry and refund terms must follow Australian Consumer Law (see the plan Page). Prices include GST once registered.</div>`;
  }

  function about() {
    app.innerHTML = `${banner('Sources and licences', 'Where every record and text comes from, and how it may be used.')}
      <table><thead><tr><th>Source</th><th>What we use</th><th>Licence</th></tr></thead><tbody>
      <tr><td><a href="https://www.gutenberg.org" target="_blank" rel="noopener">Project Gutenberg</a></td><td>Public-domain texts (body text only, fetched from PG mirrors); subjects and bookshelves for categories</td><td>Public domain in the USA. We remove the PG header, licence and trademark and credit the eBook number.</td></tr>
      <tr><td><a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a></td><td>Identifiers, dates, languages, collection and series links</td><td>CC0 1.0</td></tr>
      <tr><td><a href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a></td><td>Work records and edition counts</td><td>CC0 (data)</td></tr>
      <tr><td>The Burnt Books</td><td>Summaries, key points, confidence labels, generated covers</td><td>Original</td></tr></tbody></table>
      <h2>Confidence labels</h2>
      <table><tbody>${Object.keys(CONF).map(k => `<tr><td>${conf(k)}</td><td>${esc(CONF[k][1])}</td></tr>`).join('')}</tbody></table>
      <h2>Version labels</h2>
      <table><tbody>
      <tr><td><span class="lbl">original</span></td><td>The work in its first form or language.</td></tr>
      <tr><td><span class="lbl">translation</span></td><td>The work in another language, credited to its translator.</td></tr>
      <tr><td><span class="lbl">edition</span></td><td>A revised, edited or expanded form of the same language text.</td></tr>
      <tr><td><span class="lbl">reprint</span></td><td>The same text, published again.</td></tr></tbody></table>
      <h2>Rights</h2><p class="muted">Each version stores its US and Australian status separately. A text is only hosted when it is public domain in both. For example, the Lionel Giles translation of The Art of War is public domain in the US but stays in copyright in Australia until 1 January 2029, so it is listed but not hosted.</p>`;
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
    document.querySelectorAll('.bar nav a').forEach(a => { const t = a.getAttribute('href').slice(2); if (t && (t === r || (t === 'genres' && ['genres', 'categories', 'category'].includes(r)) || (t === 'account' && r === 'library'))) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (!r) home(params);
    else if (r === 'browse') browse(params);
    else if (r === 'categories' || r === 'genres') genresPage();
    else if (r === 'category') categoryPage(parts[1], params);
    else if (r === 'search') searchPage(params);
    else if (r === 'work') work(decodeURIComponent(parts[1] || ''));
    else if (r === 'read') read(parts[1], parts[2], params);
    else if (r === 'pricing') pricing();
    else if (r === 'about') about();
    else if (r === 'account' || r === 'library') account();
    else home(params);
    if (r !== 'read') window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();
})();
