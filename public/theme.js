// Run before the stylesheet so a saved theme or page style never flashes on the first paint.
// Styles: Normal (the default, no data-style), Varsity and Halloween. The two patch styles also carry data-patches,
// which the shared stitched rules in varsity.css key on. The old toggle saved "varsity" or "classic" under the same
// key; "classic" (and any other value) is read, and saved again, as "normal".
(() => {
  const STYLE_KEY = 'pulsar-style', STYLES = ['normal', 'varsity', 'halloween'], root = document.documentElement;
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const normalize = value => (STYLES.includes(value) ? value : ['on', 'true'].includes(value) ? 'varsity' : 'normal');
  const META = { normal: { light: '#f6f5fb', dark: '#0b0d14' }, varsity: { light: '#f6f5fb', dark: '#0b0d14' }, halloween: { light: '#f7ecd8', dark: '#150b21' } };
  const get = () => normalize(root.dataset.style);
  const paintMeta = () => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = META[get()][root.dataset.theme === 'dark' ? 'dark' : 'light'];
  };
  const apply = style => {
    if (style === 'normal') { delete root.dataset.style; delete root.dataset.patches; }
    else { root.dataset.style = style; root.dataset.patches = ''; }
    paintMeta();
    return style;
  };

  let theme = read('pulsar-theme');
  if (!['light', 'dark'].includes(theme)) theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  root.dataset.theme = theme;
  const saved = read(STYLE_KEY), style = normalize(saved);
  apply(style);
  if (saved !== null && saved !== style) write(STYLE_KEY, style);

  window.pulsarStyle = {
    key: STYLE_KEY,
    styles: STYLES.slice(),
    normalize,
    get,
    paintMeta,
    set(value) { const next = apply(normalize(value)); write(STYLE_KEY, next); return next; }
  };
})();
