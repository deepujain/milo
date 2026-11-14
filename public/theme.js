// Run before the stylesheet so a saved theme or page style never flashes on the first paint.
// Styles: Normal (the default, no data-style), Aura, Crayon and Sketchbook (also data-orbit, for orbit's themes) and Game. Retired values saved under the same key
// ("varsity", "classic", "halloween" out of season, "record" now that Record is a button, the old on and off toggle) are read, and saved again, as "normal".
(() => {
  const STYLE_KEY = 'warpspeed-style', STYLES = ['normal', 'aura', 'crayon', 'sketchbook', 'game'], root = document.documentElement;
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const normalize = value => (STYLES.includes(value) ? value : 'normal');
  const META = { normal: { light: '#f6f5fb', dark: '#0b0d14' }, halloween: { light: '#f7ecd8', dark: '#150b21' }, aura: { light: '#f4f4f6', dark: '#111113' }, crayon: { light: '#fbf6ea', dark: '#1c3a2f' }, sketchbook: { light: '#faf5e8', dark: '#1b2230' }, game: { light: '#f1eeff', dark: '#120e24' } };
  const get = () => normalize(root.dataset.style);
  // orbit's SKETCHBOOK_FONTS, fetched only once Sketchbook is chosen, so the other styles make no font request.
  const SKETCHBOOK_FONTS = 'https://fonts.googleapis.com/css2?family=Archivo+Black&family=Caveat+Brush&family=Kalam:wght@400;700&display=swap';
  const sketchbookFonts = () => {
    if (typeof document === 'undefined' || !document.head || document.getElementById('sketchbook-fonts')) return;
    const link = document.createElement('link');
    link.id = 'sketchbook-fonts'; link.rel = 'stylesheet'; link.href = SKETCHBOOK_FONTS;
    document.head.appendChild(link);
  };
  const paintMeta = () => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = META[get()][root.dataset.theme === 'dark' ? 'dark' : 'light'];
  };
  const apply = style => {
    if (style === 'normal') delete root.dataset.style;
    else root.dataset.style = style;
    if (style === 'crayon' || style === 'aura' || style === 'sketchbook') root.dataset.orbit = style;
    else delete root.dataset.orbit;
    if (style === 'sketchbook') sketchbookFonts();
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
