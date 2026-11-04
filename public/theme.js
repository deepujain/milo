// Run before the stylesheet so a saved theme or page style never flashes on the first paint.
// Styles: Normal (the default, no data-style), Crayon (also data-playskin="crayon", for playskin's theme), Game and Record (Normal's look). Retired values saved under the same key
// ("varsity", "classic", "halloween" out of season, the old on and off toggle) are read, and saved again, as "normal".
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
  const STYLE_KEY = 'warpspeed-style', STYLES = ['normal', 'crayon', 'game', 'record'], root = document.documentElement;
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const normalize = value => (STYLES.includes(value) ? value : 'normal');
  const META = { normal: { light: '#f6f5fb', dark: '#0b0d14' }, halloween: { light: '#f7ecd8', dark: '#150b21' }, crayon: { light: '#fbf6ea', dark: '#1c3a2f' }, game: { light: '#f1eeff', dark: '#120e24' }, record: { light: '#f6f5fb', dark: '#0b0d14' } };
  const get = () => normalize(root.dataset.style);
  const paintMeta = () => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = META[get()][root.dataset.theme === 'dark' ? 'dark' : 'light'];
  };
  const apply = style => {
    if (style === 'normal') delete root.dataset.style;
    else root.dataset.style = style;
    if (style === 'crayon') root.dataset.playskin = 'crayon';
    else delete root.dataset.playskin;
    paintMeta();
    return style;
  };

  let theme = read('warpspeed-theme');
  if (!['light', 'dark'].includes(theme)) theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  root.dataset.theme = theme;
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
