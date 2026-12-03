(() => {
  let theme = 'system';
  try { theme = localStorage.getItem('eyili:theme') || 'system'; }
  catch { /* Use system appearance when storage is unavailable. */ }
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
