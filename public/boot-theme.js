(function () {
  try {
    var raw = localStorage.getItem('anywhere_door_boot_v1');
    if (!raw) return;
    var boot = JSON.parse(raw);
    var root = document.documentElement;
    if (boot.themeMode === 'dark' || boot.themeMode === 'light') {
      root.dataset.theme = boot.themeMode;
      root.style.colorScheme = boot.themeMode;
    }
    if (boot.canvasBg) {
      root.style.backgroundColor = boot.canvasBg;
    }
    if (boot.accent) root.style.setProperty('--accent', boot.accent);
    if (boot.accentSoft) root.style.setProperty('--accent-soft', boot.accentSoft);
    if (boot.accentDarker) root.style.setProperty('--accent-darker', boot.accentDarker);
  } catch (e) {
    // ignore corrupted boot cache
  }
})();
