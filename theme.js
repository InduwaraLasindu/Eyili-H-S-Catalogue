(() => {
  let theme = 'system';
  try { theme = localStorage.getItem('eyili:theme') || 'system'; }
  catch { /* Use system appearance when storage is unavailable. */ }
  const darkSystem = theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = theme === 'amoled' ? 'amoled' : theme === 'dark' || darkSystem ? 'dark' : 'light';
})();
