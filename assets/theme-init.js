/* via54Lab OS Theme Bootstrap — default Light, persisted in localStorage['via54_theme'] */
(function () {
  try {
    var saved = localStorage.getItem('via54_theme');
    var theme = saved === 'dark' || saved === 'light' ? saved : 'light';
    document.documentElement.setAttribute('data-theme', theme);
  } catch (err) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
