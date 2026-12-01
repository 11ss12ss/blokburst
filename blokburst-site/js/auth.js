/* Shared code for the sign-up, log-in and reset pages. */
(function () {
  const C = window.BB_CONFIG || {};
  const ok = /^https:\/\//.test(C.SUPABASE_URL || '') && (C.SUPABASE_ANON_KEY || '').length > 20;
  const sb = ok && window.supabase ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true } }) : null;
  const $ = s => document.querySelector(s);
  const AGE_KEY = 'blokburst_age_block', MIN_AGE = 13;
  const next = () => { const n = new URLSearchParams(location.search).get('next') || '/'; return /^\/(?!\/)/.test(n) ? n : '/' };
  function show(el, text, kind) { el.className = 'msg show ' + (kind || 'err'); el.innerHTML = text }
  function hide(el) { el.className = 'msg' }
  function busy(btn, on, label) { btn.disabled = on; if (on) { btn.dataset.l = btn.innerHTML; btn.innerHTML = '<span class="spin"></span>' + (label || '') } else if (btn.dataset.l) btn.innerHTML = btn.dataset.l }
  function friendly(e) {
    const m = String((e && (e.message || e.error_description)) || e || '').toLowerCase();
    if (/invalid login|invalid credentials/.test(m)) return 'That email and password don\'t match. Check them and try again.';
    if (/not confirmed/.test(m)) return 'confirm';
    if (/already registered|already been registered|user already exists/.test(m)) return 'An account with this email already exists. <a href="/login">Log in instead</a>.';
    if (/email rate limit|over_email_send_rate/.test(m)) return 'Blokburst has sent too many emails in the last hour. Please try again a bit later.';
    const wait = m.match(/after (\d+) seconds?/); if (wait) return 'Please wait ' + wait[1] + ' seconds before trying again.';
    if (/rate|too many|security purposes/.test(m)) return 'Too many tries. Wait a minute, then try again.';
    if (/password should be|weak|at least/.test(m)) return 'Choose a stronger password: at least 8 characters, mixing letters and numbers.';
    if (/provider is not enabled|unsupported provider/.test(m)) return 'Google sign-in isn\'t turned on yet. Use email and password for now.';
    if (/network|fetch/.test(m)) return 'Can\'t reach Blokburst. Check your connection and try again.';
    return 'Something went wrong. Please try again.' + (m ? ' (' + m.slice(0, 80) + ')' : '');
  }
  function strength(p) { let s = 0; if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[a-z]/i.test(p) && /\d/.test(p)) s++; if (/[^a-z0-9]/i.test(p)) s++; return p ? Math.max(1, s) : 0 }
  function pwToggle() { document.querySelectorAll('.pw button').forEach(b => b.onclick = () => { const i = b.previousElementSibling; const sh = i.type === 'password'; i.type = sh ? 'text' : 'password'; b.textContent = sh ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', sh) }) }
  function setupNotice() { if (sb) return false; const c = $('.card'); const d = document.createElement('div'); d.className = 'setup'; d.innerHTML = '<b>Almost ready.</b> This site isn\'t connected to its database yet. Add your Supabase URL and anon key to <code>js/config.js</code>.'; c.insertBefore(d, c.children[1]); document.querySelectorAll('button').forEach(b => b.disabled = true); return true }
  function age(m, y) { const n = new Date(); return n.getFullYear() - y - (m > n.getMonth() + 1 ? 1 : 0) }
  const ageBlocked = () => { try { return !!localStorage.getItem(AGE_KEY) } catch (e) { return false } };
  function fillBirth() {
    const ms = $('#month'), ys = $('#year'); if (!ms) return;
    ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].forEach((n, i) => ms.add(new Option(n, i + 1)));
    const y = new Date().getFullYear(); for (let i = 0; i < 100; i++) ys.add(new Option(y - i, y - i));
  }
  async function google(btn, msg) {
    busy(btn, true);
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + next() } });
    if (error) { busy(btn, false); show(msg, friendly(error)) }
  }
  window.BBAuth = { sb, $, show, hide, busy, friendly, strength, pwToggle, setupNotice, age, ageBlocked, fillBirth, next, google, AGE_KEY, MIN_AGE, googleOn: !!C.GOOGLE_LOGIN };
  async function needsCode() { try { const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); return !!(data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') } catch (e) { return false } }
  window.BBAuth.needsCode = needsCode;
  // Already signed in? Skip straight to the game (not on the reset page), unless a two-factor code is still needed.
  if (sb && !document.body.dataset.stay) sb.auth.getSession().then(async ({ data }) => { if (!data.session) return; if (await needsCode()) { window.BB_NEED_CODE = true; if (window.BBShowCode) window.BBShowCode(); return } location.replace(next()) });
})();
