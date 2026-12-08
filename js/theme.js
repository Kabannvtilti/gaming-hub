(() => {
  const key = 'gaming-hub-theme';
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  const preference = window.matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  root.classList.toggle('dark', saved === 'dark' || (saved !== 'light' && preference.matches));
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('theme-toggle');
    function update() {
      const dark = root.classList.contains('dark');
      button.setAttribute('aria-pressed', String(dark));
      button.firstElementChild.textContent = dark ? '☾' : '☀';
    }
    button.hidden = false;
    update();
    button.addEventListener('click', () => {
      root.classList.toggle('dark');
      try { localStorage.setItem(key, root.classList.contains('dark') ? 'dark' : 'light'); } catch {}
      update();
    });
  });
})();
