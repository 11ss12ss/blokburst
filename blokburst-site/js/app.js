// Registers the app helper and handles "Install app".
(function () {
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || local)) {
    // When a newer app helper takes over (e.g. after an update), reload once so the page it serves is current.
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
  let deferred = null;
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const subs = new Set(); const fire = () => subs.forEach(f => { try { f() } catch (e) { } });
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; fire() });
  window.addEventListener('appinstalled', () => { deferred = null; fire() });
  window.BB_INSTALL = {
    installed: standalone,
    // 'prompt' = we can show the browser's install box, 'ios' = show Share > Add to Home Screen steps, 'menu' = use the browser menu.
    mode() { if (standalone()) return 'installed'; if (deferred) return 'prompt'; if (ios) return 'ios'; return 'menu' },
    async install() {
      if (deferred) { deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null; fire(); return r && r.outcome === 'accepted' }
      return false;
    },
    onChange(f) { subs.add(f); return () => subs.delete(f) }
  };
})();
