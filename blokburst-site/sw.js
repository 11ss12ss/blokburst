// Blokburst app helper: makes the site installable and lets it open fast.
// It only ever touches files served from Blokburst itself. Anything from another site
// (the 3D engine, the Lua runtime, Supabase, fonts) and all live game data go straight to
// the network, untouched, so nothing here can get in the way of them loading.
const VERSION = 'bb-v2';
const SHELL = ['/welcome', '/login', '/signup', '/css/auth.css', '/css/welcome.css', '/js/auth.js', '/js/welcome.js', '/js/app.js', '/icons/icon-192.png', '/manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const OFFLINE = '<!DOCTYPE html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Blokburst</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d12;color:#e8eaf0;font:16px system-ui,sans-serif;text-align:center"><div><h1 style="font-size:22px">You\'re offline</h1><p style="color:#9aa1b2">Blokburst needs the internet to play. Check your connection and try again.</p><button onclick="location.reload()" style="height:42px;padding:0 18px;border:0;border-radius:10px;background:#4f7cff;color:#fff;font:600 15px system-ui">Try again</button></div>';
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Only handle our own files. Never touch another site's resources or live data.
  if (url.origin !== location.origin) return;
  if (url.pathname === '/js/config.js') return; // always fresh
  // Navigations: try the network first, fall back to a cached page, then an offline notice.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))));
    return;
  }
  // Our own static files: serve from cache if present, and refresh in the background.
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req);
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
