// Google Analytics (GA4) with Consent Mode v2 — analytics cookies load only after the visitor agrees.
// A small banner lets anyone accept or decline, and the choice can be changed anytime. Audience is 13+,
// so ad personalization and cross-site (Google Signals) data are off.
(function () {
  var id = window.BB_CONFIG && window.BB_CONFIG.GA_ID;
  if (!id || !/^G-[A-Z0-9]{4,}$/.test(id)) return;
  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  window.gtag = gtag;
  var choice = null;
  try { choice = localStorage.getItem('bb_consent'); } catch (e) {}
  // Consent defaults: everything denied until the visitor agrees (EU/UK compliant).
  gtag('consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    analytics_storage: choice === 'granted' ? 'granted' : 'denied',
    wait_for_update: 500
  });
  gtag('js', new Date());
  gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });
  var sc = document.createElement('script'); sc.async = true;
  sc.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
  document.head.appendChild(sc);

  function apply(v) {
    try { localStorage.setItem('bb_consent', v); } catch (e) {}
    gtag('consent', 'update', { analytics_storage: v === 'granted' ? 'granted' : 'denied' });
  }
  function banner() {
    if (document.getElementById('bb-consent')) return;
    if (!document.getElementById('bb-consent-css')) {
      var st = document.createElement('style'); st.id = 'bb-consent-css';
      st.textContent = '#bb-consent{position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483000;max-width:560px;margin:0 auto;background:#12151c;color:#e8eaf0;border:1px solid #2a2f3a;border-radius:12px;padding:14px 16px;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 12px 30px -10px rgba(0,0,0,.6)}#bb-consent p{margin:0 0 10px}#bb-consent a{color:#6ea8ff}#bb-consent .row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}#bb-consent button{border:0;border-radius:8px;padding:8px 16px;font:600 14px system-ui,sans-serif;cursor:pointer}#bb-consent .no{background:#272c36;color:#e8eaf0}#bb-consent .yes{background:#2f7357;color:#fff}';
      document.head.appendChild(st);
    }
    var d = document.createElement('div'); d.id = 'bb-consent';
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Cookie choices');
    d.innerHTML = '<p>Blokburst uses cookies for basic analytics to see what to improve. No ads and no cross-site tracking, and you can change this anytime. <a href="/legal#privacy">Privacy&nbsp;Policy</a></p><div class="row"><button class="no" type="button">Decline</button><button class="yes" type="button">Accept</button></div>';
    document.body.appendChild(d);
    d.querySelector('.yes').onclick = function () { apply('granted'); d.remove(); };
    d.querySelector('.no').onclick = function () { apply('denied'); d.remove(); };
  }
  // Any page can reopen the choice (e.g. a "Cookie settings" footer link).
  window.BB_cookieSettings = function () { try { localStorage.removeItem('bb_consent'); } catch (e) {} banner(); };
  if (choice !== 'granted' && choice !== 'denied') {
    if (document.body) banner(); else window.addEventListener('DOMContentLoaded', banner);
  }
})();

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
