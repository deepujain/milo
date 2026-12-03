// Run before the stylesheet so a saved theme or page style never flashes on the first paint.
// Styles: Normal (the default, no data-style), Aura, Nebula and Crayon (also data-orbit, for orbit's themes) and Game. Retired values saved under the same key
// ("varsity", "classic", "sketchbook", "halloween" out of season, "record" now that Record is a button, the old on and off toggle) are read, and saved again, as "normal".
(() => {
  const STYLE_KEY = 'starfighter-style', STYLES = ['normal', 'aura', 'nebula', 'crayon', 'game'], ORBIT = ['aura', 'nebula', 'crayon'], root = document.documentElement;
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const normalize = value => (STYLES.includes(value) ? value : 'normal');
  const META = { normal: { light: '#f6f5fb', dark: '#0b0d14' }, halloween: { light: '#f7ecd8', dark: '#150b21' }, aura: { light: '#f4f4f6', dark: '#111113' }, nebula: { light: '#dde5ff', dark: '#0a0f2c' }, crayon: { light: '#fbf6ea', dark: '#1c3a2f' }, game: { light: '#f1eeff', dark: '#120e24' } };
  const get = () => normalize(root.dataset.style);
  const paintMeta = () => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = META[get()][root.dataset.theme === 'dark' ? 'dark' : 'light'];
  };
  const apply = style => {
    if (style === 'normal') delete root.dataset.style;
    else root.dataset.style = style;
    if (ORBIT.includes(style)) root.dataset.orbit = style;
    else delete root.dataset.orbit;
    paintMeta();
    return style;
  };

  // Auto follows the time of day: light from 7 AM to 7 PM local time, dark otherwise.
  const byClock = () => { const h = new Date().getHours(); return h >= 7 && h < 19 ? 'light' : 'dark'; };
  let mode = read('starfighter-theme');
  if (!['light', 'dark', 'auto'].includes(mode)) mode = 'auto';
  root.dataset.themeMode = mode;
  root.dataset.theme = mode === 'auto' ? byClock() : mode;
  window.starfighterTheme = { byClock };
  if (typeof setInterval === 'function') setInterval(() => {
    if (root.dataset.themeMode !== 'auto' || root.dataset.theme === byClock()) return;
    root.dataset.theme = byClock();
    paintMeta();
    window.dispatchEvent?.(new Event('starfighter-theme'));
  }, 60000);
  const saved = read(STYLE_KEY), style = normalize(saved);
  apply(style);
  if (saved !== null && saved !== style) write(STYLE_KEY, style);

  window.starfighterStyle = {
    key: STYLE_KEY,
    styles: STYLES.slice(),
    normalize,
    get,
    paintMeta,
    set(value) { const next = apply(normalize(value)); write(STYLE_KEY, next); return next; }
  };
})();
