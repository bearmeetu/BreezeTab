(function () {
  try {
    var raw = localStorage.getItem('breezetab');
    if (raw) {
      var saved = JSON.parse(raw);
      var theme = saved.theme || 'dark';
      if (theme === 'auto') {
        theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
      }
      document.documentElement.setAttribute('data-theme', theme);
    }
  } catch(e) {}
})();
