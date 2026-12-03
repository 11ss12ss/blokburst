// Public welcome page: shows a few popular games to visitors who aren't logged in yet.
(function () {
  const C = window.BB_CONFIG || {};
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
  // Install button: only shown when the browser can install, or on iPhone/iPad with steps.
  const ga = $('getApp');
  const showGA = () => { const m = window.BB_INSTALL && BB_INSTALL.mode(); ga.hidden = !(m === 'prompt' || m === 'ios') };
  window.addEventListener('load', () => { if (window.BB_INSTALL) { showGA(); BB_INSTALL.onChange(showGA) } });
  ga.onclick = async () => { if (BB_INSTALL.mode() === 'ios') alert('To install Blokburst: tap the Share button in Safari, then choose "Add to Home Screen".'); else await BB_INSTALL.install() };
  var cs = document.getElementById('cookieSettings');
  if (cs) cs.onclick = function (e) { e.preventDefault(); if (window.BB_cookieSettings) BB_cookieSettings(); else location.href = '/legal#privacy'; };
  $('yr').textContent = '© ' + new Date().getFullYear() + ' Blokburst';

  // A small block scene for the studio preview, drawn with plain shapes.
  const iso = $('iso');
  const COLORS = ['#4f7cff', '#34c78a', '#f5b942', '#e2e6ef', '#8a6a4a', '#ef5a6f', '#5bc0de'];
  const blocks = [];
  for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) blocks.push([x, 0, z, (x + z) % 2 ? '#3f8f5f' : '#459a66']);
  [[1, 1, 1, 3], [1, 2, 1, 3], [1, 1, 2, 3], [4, 1, 4, 4], [4, 1, 3, 4], [4, 2, 4, 4], [4, 3, 4, 0], [2, 1, 4, 2], [3, 1, 1, 5], [3, 2, 1, 6]].forEach(([x, y, z, c]) => blocks.push([x, y, z, COLORS[c]]));
  blocks.sort((a, b) => (a[0] + a[2]) - (b[0] + b[2]) || a[1] - b[1]);
  const W = 40, ox = 46, oy = 70;
  const left = iso.clientWidth / 2 - W / 2 - (6 - 6) * W / 4;
  for (const [x, y, z, col] of blocks) {
    const d = document.createElement('div'); d.className = 'cube';
    d.style.left = (left + (x - z) * W / 2) + 'px';
    d.style.top = (oy + (x + z) * W / 4 - y * W / 2 + 10) + 'px';
    d.innerHTML = `<div class="l" style="background:${col}"></div><div class="r" style="background:${col}"></div><div class="t" style="background:${col}"></div>`;
    iso.appendChild(d);
  }

  if (!window.supabase || !C.SUPABASE_URL) { $('games-grid').innerHTML = '<div class="g-empty">Log in to see what players are building.</div>'; return }
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
  // Already signed in? Go straight to the game.
  sb.auth.getSession().then(({ data }) => { if (data && data.session) location.replace('/') }).catch(() => {});

  sb.rpc('public_showcase').then(({ data, error }) => {
    if (error || !data) throw error || new Error('none');
    const games = Array.isArray(data.games) ? data.games : [];
    if (data.players > 0) {
      $('stPlayers').textContent = fmt(+data.players || 0); $('stGames').textContent = fmt(+data.games_total || 0); $('stOnline').textContent = fmt(+data.online || 0);
      $('stats').hidden = false;
    }
    $('games-grid').innerHTML = games.length ? games.map(g => {
      const thumb = typeof g.thumb === 'string' && g.thumb.startsWith('data:image/jpeg;base64,') ? g.thumb : '';
      const next = encodeURIComponent('/#w-' + String(g.id).replace(/[^\w-]/g, ''));
      const meta = [`@${esc(g.creator)}`];
      if (g.likes > 0) meta.push(`<span class="up">${fmt(g.likes)} likes</span>`);
      meta.push(`${fmt(g.players || 0)} ${g.players === 1 ? 'player' : 'players'}`);
      return `<a class="game" href="/login?next=${next}"><div class="th"${thumb ? ` style="background-image:url('${thumb}')"` : ''}>${thumb ? '' : `<span class="ph">${esc(String(g.title || '?').trim().charAt(0).toUpperCase())}</span>`}<span class="gen">${esc(g.genre || 'Game')}</span></div>
        <div class="bd"><h3>${esc(g.title)}</h3><small>${meta.join(' · ')}</small></div></a>`;
    }).join('') : '<div class="g-empty">No games published yet. Be the first to make one.</div>';
  }).catch(() => { $('games-grid').innerHTML = '<div class="g-empty">Log in to see what players are building.</div>' });
})();
