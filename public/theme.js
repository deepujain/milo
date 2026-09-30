// Run before the stylesheet so a saved theme never flashes the opposite palette.
(() => {
  let theme;
  try { theme = localStorage.getItem('pulsar-theme'); } catch {}
  if (!['light', 'dark'].includes(theme)) theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  try { if (localStorage.getItem('pulsar-style') === 'varsity') document.documentElement.dataset.style = 'varsity'; } catch {}
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#0b0e14' : '#f4f6fa';
})();
