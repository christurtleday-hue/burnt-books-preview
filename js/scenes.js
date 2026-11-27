/* Photoreal shelves: light overlays.
 * Each homepage shelf is one generated photoreal diorama (assets/photo/<genre>.webp, 960x518, lazy-loaded).
 * On top sit a few soft light sprites blended with `screen` at low opacity: candle/lamp flicker, light shafts,
 * dust motes, embers, fireflies, stars, petals. All animate transform/opacity only. app.js pauses off-screen
 * shelves and drives a small parallax; CSS turns everything off for prefers-reduced-motion and the Pause button.
 * Coordinates are percentages of the photo, matched to where its lights are.
 */
(function () {
  function rng(seed) { let a = 0; for (const c of seed) a = (a * 31 + c.charCodeAt(0)) | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const f = n => Math.round(n * 10) / 10;
  // particles: [type, count, x0, x1, y0, y1, tint] in % of the photo
  const P = {
    fiction: [['fly', 14, 2, 98, 4, 60]],
    fantasy: [['mist', 3, 10, 90, 25, 55], ['mote', 6, 30, 60, 40, 80, 'gold']],
    'science-fiction': [['star', 10, 0, 100, 0, 14], ['mote', 6, 10, 90, 20, 70, 'blue']],
    horror: [['mist', 4, 0, 95, 40, 70], ['mote', 4, 76, 92, 42, 64, 'gold']],
    mystery: [['mist', 3, 0, 90, 30, 60], ['rain', 18, 0, 100, -10, 30]],
    thriller: [['rain', 22, 0, 100, -10, 30], ['mist', 2, 20, 80, 30, 55]],
    adventure: [['mist', 2, 60, 95, 10, 40], ['mote', 8, 20, 80, 10, 60, 'gold']],
    romance: [['petal', 8, 40, 100, -5, 30], ['mote', 6, 10, 90, 10, 60, 'gold']],
    erotica: [['mote', 8, 50, 95, 20, 70, 'red'], ['petal', 4, 30, 90, -5, 25, 'red']],
    western: [['mote', 14, 0, 100, 35, 85, 'gold'], ['bird', 1, 0, 0, 2, 10]],
    'historical-fiction': [['mote', 12, 20, 80, 20, 70, 'gold']],
    'young-adult': [['fly', 12, 5, 98, 15, 55], ['ember', 5, 45, 50, 38, 45]],
    childrens: [['cloud', 2, 5, 80, 2, 18], ['mote', 6, 10, 90, 30, 80]],
    comics: [['star', 12, 0, 100, 5, 45]],
    humour: [['bird', 2, 0, 0, 2, 14], ['star', 6, 55, 95, 30, 42]],
    'fan-fiction': [['mote', 10, 10, 95, 5, 60, 'gold']],
    mythology: [['mist', 3, 0, 80, 20, 50], ['mote', 8, 5, 95, 5, 60, 'gold']],
    religion: [['mote', 14, 40, 75, 5, 90]],
    occult: [['mote', 8, 10, 90, 10, 80, 'gold']],
    philosophy: [['mote', 10, 30, 95, 10, 70, 'gold'], ['bird', 1, 0, 0, 4, 14]],
    poetry: [['petal', 7, 30, 100, -5, 30, 'white'], ['star', 6, 10, 90, 2, 18]],
    drama: [['mote', 14, 40, 62, 5, 70, 'gold']],
    history: [['star', 5, 45, 70, 2, 25], ['mote', 5, 5, 95, 20, 80, 'gold']],
    biography: [['mote', 10, 5, 40, 5, 70]],
    'true-crime': [['mote', 12, 25, 55, 10, 60]],
    science: [['star', 12, 20, 100, 0, 16], ['mote', 6, 10, 90, 20, 80, 'blue']],
    nature: [['mote', 12, 35, 75, 5, 60, 'gold'], ['fly', 4, 5, 95, 30, 60]],
    travel: [['bird', 2, 0, 0, 3, 14], ['mist', 2, 30, 90, 20, 45]],
    'how-to': [['mote', 12, 30, 90, 5, 70, 'gold']],
    cooking: [['ember', 8, 28, 38, 34, 44], ['steam', 3, 34, 44, 50, 58]],
    arts: [['mote', 10, 30, 80, 5, 60, 'gold']],
    music: [['mote', 12, 30, 55, 5, 45, 'gold']],
    society: [['star', 6, 10, 90, 2, 12], ['mote', 4, 10, 90, 30, 60, 'gold']],
    lost: [['ember', 14, 2, 98, 70, 98], ['ash', 8, 5, 95, -5, 30]],
  };
  // fixed lights: [x%, y%, size (% of photo width), kind]; 'shaft' draws a soft beam from the top
  const G = {
    fiction: [[63, 20, 10, 'lantern']],
    fantasy: [[45, 62, 9, 'lantern']],
    'science-fiction': [[50, 6, 26, 'cool']],
    horror: [[83.7, 56, 7, 'candle'], [37, 16, 18, 'moon']],
    mystery: [[34, 9, 9, 'lantern'], [57, 14, 7, 'lantern'], [91, 14, 7, 'lantern']],
    thriller: [[47, 12, 12, 'red'], [29, 10, 10, 'teal'], [78, 14, 8, 'lantern']],
    adventure: [[55, 0, 0, 'shaft'], [82, 20, 18, 'cool']],
    romance: [[92, 8, 26, 'warm']],
    erotica: [[84, 40, 10, 'candle'], [60, 30, 40, 'red']],
    western: [[50, 2, 40, 'warm']],
    'historical-fiction': [[40, 14, 9, 'candle'], [50, 11, 11, 'candle'], [60, 14, 9, 'candle'], [50, 55, 20, 'gold']],
    'young-adult': [[87, 64, 12, 'candle'], [47, 42, 7, 'candle']],
    childrens: [[6, 4, 30, 'warm']],
    comics: [[40, 0, 0, 'shaft']],
    humour: [[80, 36, 22, 'warm']],
    'fan-fiction': [[60, 4, 24, 'gold'], [85, 88, 10, 'candle']],
    mythology: [[10, 4, 36, 'warm']],
    religion: [[55, 0, 0, 'shaft'], [50, 6, 22, 'gold']],
    occult: [[30, 24, 7, 'candle'], [48, 22, 6, 'candle'], [57, 26, 6, 'candle'], [85, 25, 6, 'candle']],
    philosophy: [[50, 30, 30, 'warm']],
    poetry: [[40, 8, 18, 'moon']],
    drama: [[52, 0, 0, 'shaft'], [50, 51, 22, 'gold']],
    history: [[41, 14, 9, 'lantern'], [58, 2, 14, 'moon']],
    biography: [[55, 33, 6, 'candle'], [10, 15, 16, 'cool']],
    'true-crime': [[34, 26, 10, 'green'], [85, 10, 16, 'cool']],
    science: [[8, 30, 9, 'lantern']],
    nature: [[50, 0, 0, 'shaft'], [55, 25, 30, 'warm']],
    travel: [[40, 4, 30, 'warm']],
    'how-to': [[55, 4, 28, 'warm']],
    cooking: [[33, 40, 14, 'fire']],
    arts: [[55, 10, 30, 'warm']],
    music: [[40, 0, 0, 'shaft'], [40, 28, 20, 'gold']],
    society: [[22, 15, 6, 'lantern'], [76, 15, 6, 'lantern'], [95, 15, 6, 'lantern']],
    lost: [[60, 0, 0, 'shaft'], [20, 100, 24, 'fire'], [85, 100, 22, 'fire']],
  };
  // Coordinates above were measured on the old 1280x590 crop (source rows 100-690). Photos are now cropped
  // from rows 15-705 (1280x690), so y is remapped; shelves listed in NEW were measured on the new crop.
  const NEW = new Set(['horror']);
  function sprites(id) {
    const r = rng(id); let h = '';
    const Y = NEW.has(id) ? (y => y) : (y => 12.3 + y * .855);
    const sp = (cls, x, y, css) => `<i class="fx-${cls}" style="left:${f(x)}%;top:${f(Y(y))}%;${css}"></i>`;
    (G[id] || []).forEach(([x, y, s, kind]) => {
      if (kind === 'shaft') h += sp('shaft', x, y, `animation-duration:${f(9 + r() * 4)}s;animation-delay:-${f(r() * 8)}s`);
      else h += sp('glow g-' + kind, x, y, `width:${s}%;margin-left:-${s / 2}%;margin-top:-${s / 2}%;animation-duration:${['candle', 'lantern', 'fire'].includes(kind) ? f(1.6 + r() * 1.6) : f(7 + r() * 5)}s;animation-delay:-${f(r() * 6)}s`);
    });
    (P[id] || []).forEach(([type, n, x0, x1, y0, y1, tint]) => {
      for (let i = 0; i < n; i++) {
        const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), d = r();
        const t = tint ? ' t-' + tint : '';
        if (type === 'ember') h += sp('ember', x, y, `--dx:${f(-30 + r() * 60)}px;--dy:-${f(90 + r() * 120)}px;animation-duration:${f(6 + d * 7)}s;animation-delay:-${f(r() * 14)}s`);
        else if (type === 'mote') h += sp('mote' + t, x, y, `animation-duration:${f(11 + d * 10)}s;animation-delay:-${f(r() * 20)}s`);
        else if (type === 'fly') h += sp('fly', x, y, `animation-duration:${f(6 + d * 7)}s;animation-delay:-${f(r() * 12)}s`);
        else if (type === 'star') h += sp('star', x, y, `animation-duration:${f(2.5 + d * 4)}s;animation-delay:-${f(r() * 6)}s`);
        else if (type === 'petal') h += sp('petal' + t, x, y, `--dx:-${f(120 + r() * 160)}px;--dy:${f(240 + r() * 120)}px;--r:${f(200 + r() * 300)}deg;animation-duration:${f(13 + d * 9)}s;animation-delay:-${f(r() * 20)}s`);
        else if (type === 'rain') h += sp('rain', x, y, `--dy:${f(320 + r() * 120)}px;animation-duration:${f(.7 + d * .5)}s;animation-delay:-${f(r() * 2)}s`);
        else if (type === 'ash') h += sp('ash', x, y, `--dx:${f(-40 + r() * 80)}px;--dy:${f(260 + r() * 80)}px;--r:${f(180 + r() * 180)}deg;animation-duration:${f(15 + d * 10)}s;animation-delay:-${f(r() * 24)}s`);
        else if (type === 'steam') h += sp('steam', x, y, `--dx:${f(-20 + r() * 40)}px;animation-duration:${f(6 + d * 4)}s;animation-delay:-${f(r() * 8)}s`);
        else if (type === 'mist') h += sp('mist', x, y, `--dx:${f(60 + r() * 60)}px;animation-duration:${f(30 + d * 20)}s;animation-delay:-${f(r() * 30)}s`);
        else if (type === 'cloud') h += sp('mist', x, y, `--dx:${f(60 + r() * 60)}px;animation-duration:${f(40 + d * 20)}s;animation-delay:-${f(r() * 30)}s;opacity:.5`);
        else if (type === 'bird') h += sp('bird', -5, y, `--y:${f(r() * 20)}px;animation-duration:${f(38 + d * 20)}s;animation-delay:-${f(r() * 40)}s`);
      }
    });
    return h;
  }
  window.BBScenes = {
    has: id => !!P[id],
    photo: id => `assets/photo/${id}.webp`,
    render(id, eager) {
      return `<div class="layer" aria-hidden="true"><img class="photo" src="assets/photo/${id}.webp" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" width="960" height="518"><div class="fx">${sprites(id)}</div><div class="grade"></div></div>`;
    },
  };
})();
