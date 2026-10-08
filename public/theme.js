// Run before the stylesheet so a saved theme or page style never flashes on the first paint.
// Styles: Normal (the default, no data-style), Halloween and Iso glow. Only Halloween carries data-patches, which the stitched
// rules in patches.css key on. Retired values saved under the same key ("varsity", "classic", the old on and off
// toggle) are read, and saved again, as "normal".
(() => {
  const STYLE_KEY = 'pulsar-style', STYLES = ['normal', 'halloween', 'iso-glow'], root = document.documentElement;
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const normalize = value => (STYLES.includes(value) ? value : 'normal');
  const META = { normal: { light: '#f6f5fb', dark: '#0b0d14' }, halloween: { light: '#f7ecd8', dark: '#150b21' }, 'iso-glow': { light: '#efede7', dark: '#0e0f11' } };
  const get = () => normalize(root.dataset.style);
  const paintMeta = () => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = META[get()][root.dataset.theme === 'dark' ? 'dark' : 'light'];
  };
  const apply = style => {
    if (style === 'normal') { delete root.dataset.style; delete root.dataset.patches; }
    else {
      root.dataset.style = style;
      if (style === 'halloween') root.dataset.patches = ''; else delete root.dataset.patches;
    }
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
