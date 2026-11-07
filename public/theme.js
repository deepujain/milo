// Run before the stylesheet so a saved theme or page style never flashes on the first paint.
// Styles: Normal (the default, no data-style), Crayon (also data-orbit="crayon", for orbit's theme) and Game. Retired values saved under the same key
// ("varsity", "classic", "halloween" out of season, "record" now that Record is a button, the old on and off toggle) are read, and saved again, as "normal".
// Settings saved under the name from before the rename (kokoro-*, kokoro.*) move to warpspeed-*, warpspeed.* first.
(() => {
  try {
    for (const key of Object.keys(localStorage)) {
      const now = key.replace(/^kokoro(?=[-.])/, 'warpspeed');
      if (now !== key) { if (localStorage.getItem(now) === null) localStorage.setItem(now, localStorage.getItem(key)); localStorage.removeItem(key); }
    }
  } catch {}
})();
(() => {
  const STYLE_KEY = 'warpspeed-style', STYLES = ['normal', 'crayon', 'game'], root = document.documentElement;
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const normalize = value => (STYLES.includes(value) ? value : 'normal');
  const META = { normal: { light: '#f6f5fb', dark: '#0b0d14' }, halloween: { light: '#f7ecd8', dark: '#150b21' }, crayon: { light: '#fbf6ea', dark: '#1c3a2f' }, game: { light: '#f1eeff', dark: '#120e24' } };
  const get = () => normalize(root.dataset.style);
  const paintMeta = () => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = META[get()][root.dataset.theme === 'dark' ? 'dark' : 'light'];
  };
  const apply = style => {
    if (style === 'normal') delete root.dataset.style;
    else root.dataset.style = style;
    if (style === 'crayon') root.dataset.orbit = 'crayon';
    else delete root.dataset.orbit;
    paintMeta();
    return style;
  };

  // Auto follows the time of day: light from 7 AM to 7 PM local time, dark otherwise.
  const byClock = () => { const h = new Date().getHours(); return h >= 7 && h < 19 ? 'light' : 'dark'; };
  let mode = read('warpspeed-theme');
  if (!['light', 'dark', 'auto'].includes(mode)) mode = 'auto';
  root.dataset.themeMode = mode;
  root.dataset.theme = mode === 'auto' ? byClock() : mode;
  window.warpspeedTheme = { byClock };
  if (typeof setInterval === 'function') setInterval(() => {
    if (root.dataset.themeMode !== 'auto' || root.dataset.theme === byClock()) return;
    root.dataset.theme = byClock();
    paintMeta();
    window.dispatchEvent?.(new Event('warpspeed-theme'));
  }, 60000);
  const saved = read(STYLE_KEY), style = normalize(saved);
  apply(style);
  if (saved !== null && saved !== style) write(STYLE_KEY, style);

  window.warpspeedStyle = {
    key: STYLE_KEY,
    styles: STYLES.slice(),
    normalize,
    get,
    paintMeta,
    set(value) { const next = apply(normalize(value)); write(STYLE_KEY, next); return next; }
  };
})();
