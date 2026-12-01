/* Blokburst <-> Supabase adapter.
   The game was written against a small document database, a user API and live rooms.
   This file provides the same API on top of Supabase, so the game code stays the same. */
(function () {
  const C = window.BB_CONFIG || {};
  const configured = /^https:\/\//.test(C.SUPABASE_URL || '') && (C.SUPABASE_ANON_KEY || '').length > 20;
  const sb = configured && window.supabase ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    realtime: { params: { eventsPerSecond: 20 }, worker: true }
  }) : null;
  window.BB_SB = sb;
  const clone = o => o === undefined ? o : JSON.parse(JSON.stringify(o));
  const err = (e, fallback) => { const x = new Error((e && e.message) || fallback || 'Request failed'); x.code = e && (e.code === '42501' ? 'permission-denied' : e.code) || 'unavailable'; x.raw = e; return x };

  // ---------- session ----------
  let session = null;
  const ready = (async () => {
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    session = data.session;
    sb.auth.onAuthStateChange((ev, s) => {
      session = s;
      if (ev === 'SIGNED_OUT') location.replace('/welcome');
    });
    if (!session) { location.replace(location.hash || location.pathname !== '/' ? '/login?next=' + encodeURIComponent(location.pathname + location.hash) : '/welcome'); return null }
    // Two-factor sign-in: a password-only session is not enough when the player turned it on.
    try { const { data: lv } = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); if (lv && lv.nextLevel === 'aal2' && lv.currentLevel !== 'aal2') { location.replace('/login?mfa=1&next=' + encodeURIComponent(location.pathname + location.hash)); return null } } catch (e) { }
    return session;
  })();
  const uid = () => session && session.user && session.user.id;
  const meta = () => (session && session.user && session.user.user_metadata) || {};
  let ageLocal = false; try { ageLocal = !!localStorage.getItem('bb_age_ok') } catch (e) {}

  // Site-only hooks the game checks for.
  window.BB_SITE = {
    get email() { return session && session.user && session.user.email || '' },
    get ageOk() { return !!(meta().age_ok || ageLocal) },
    async signOut() { try { await sb.auth.signOut() } catch (e) {} location.replace('/welcome') },
    async leaveProject(path) { const { error } = await sb.rpc('leave_project', { p: path }); if (error) throw error; return true },
    // Party voice: a private channel. The database only lets current members of that party join it.
    voice(topic, h) {
      let ch = null, closed = false;
      (async () => {
        await ready; if (!session || closed) return;
        try { if (sb.realtime && sb.realtime.setAuth) await sb.realtime.setAuth(session.access_token) } catch (e) { }
        if (closed) return;
        ch = sb.channel('voice:' + topic, { config: { private: true, presence: { key: uid() }, broadcast: { self: false, ack: false } } });
        ch.on('broadcast', { event: 'sig' }, ({ payload }) => { if (payload && payload.to === uid() && h.onSig) h.onSig(payload) });
        ch.on('presence', { event: 'sync' }, () => { if (h.onPeers) h.onPeers(Object.keys(ch.presenceState())) });
        ch.subscribe(async (st, err) => { if (h.onStatus) h.onStatus(st, err); if (st === 'SUBSCRIBED') { try { await ch.track({ at: Date.now() }) } catch (e) { } } });
      })();
      return {
        send(p) { if (ch && !closed) ch.send({ type: 'broadcast', event: 'sig', payload: { ...p, from: uid() } }) },
        close() { closed = true; if (ch) { const c = ch; ch = null; try { c.untrack() } catch (e) { } sb.removeChannel(c) } }
      };
    },
    async mfaStatus() { try { const { data } = await sb.auth.mfa.listFactors(); const f = (data && data.totp || []).find(x => x.status === 'verified'); return f ? { on: true, id: f.id } : { on: false } } catch (e) { return { on: false, error: true } } },
    async mfaEnroll() {
      try { const { data: old } = await sb.auth.mfa.listFactors(); for (const f of (old && old.all || [])) if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id }) } catch (e) { }
      const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Blokburst ' + Date.now().toString(36) });
      if (error) throw error; return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret } },
    async mfaVerify(factorId, code) { const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: String(code).replace(/\D/g, '') }); if (error) throw error; return true },
    async mfaOff(factorId) { const { error } = await sb.auth.mfa.unenroll({ factorId }); if (error) throw error; return true },
    async deleteLogin() { try { const r = await sb.functions.invoke('delete-account', { method: 'POST' }); return !r.error } catch (e) { return false } }
  };

  // ---------- documents ----------
  const listeners = new Map(); // coll -> {cache: Map(path->data), subs: Set, channel, loaded}
  function snap(path, data) {
    const exists = data !== undefined && data !== null;
    return { id: path.split('/').pop(), exists, data: () => exists ? clone(data) : undefined, metadata: { fromCache: false, hasPendingWrites: false } };
  }
  async function fetchDoc(path) {
    const { data, error } = await sb.from('docs').select('data').eq('path', path).maybeSingle();
    if (error) throw err(error);
    return data ? data.data : undefined;
  }
  async function fetchColl(coll) {
    const out = new Map(); const page = 1000;
    for (let from = 0; ; from += page) {
      const { data, error } = await sb.from('docs').select('path,data').eq('coll', coll).order('path').range(from, from + page - 1);
      if (error) throw err(error);
      for (const r of data) out.set(r.path, r.data);
      if (data.length < page) break;
    }
    return out;
  }
  function emit(coll) {
    const L = listeners.get(coll); if (!L || !L.loaded) return;
    for (const s of L.subs) {
      try {
        if (s.path) s.cb(snap(s.path, L.cache.get(s.path)));
        else { const docs = [...L.cache.entries()].map(([p, d]) => snap(p, d)); s.cb({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: {} }) }
      } catch (e) { console.error(e) }
    }
  }
  function local(path, data) { const L = listeners.get(path.split('/')[0]); if (!L || !L.loaded) return; if (data === undefined) L.cache.delete(path); else L.cache.set(path, clone(data)); emit(L.coll) }
  async function refetch(coll, path) {
    const L = listeners.get(coll); if (!L) return;
    try { if (path) { const d = await fetchDoc(path); if (d === undefined) L.cache.delete(path); else L.cache.set(path, d) } else { L.cache = await fetchColl(coll) } L.loaded = true; emit(coll) } catch (e) { }
  }
  function watch(coll, sub) {
    let L = listeners.get(coll);
    if (!L) {
      L = { coll, cache: new Map(), subs: new Set(), loaded: false, live: false };
      listeners.set(coll, L);
      ready.then(() => {
        if (!session) return;
        refetch(coll);
        L.channel = sb.channel('docs:' + coll).on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: 'coll=eq.' + coll }, p => {
          const row = p.new && p.new.path ? p.new : null; const path = (row && row.path) || (p.old && p.old.path);
          if (p.eventType === 'DELETE') { if (path) { L.cache.delete(path); emit(coll) } else refetch(coll); return }
          if (row && row.data !== undefined) { L.cache.set(row.path, row.data); emit(coll) } else if (path) refetch(coll, path); else refetch(coll);
        }).subscribe(st => { L.live = st === 'SUBSCRIBED'; if (L.live) refetch(coll) });
        // Safety net if live updates drop: refresh now and then.
        L.poll = setInterval(() => { if (!L.live || document.visibilityState === 'visible' && Math.random() < .2) refetch(coll) }, 15000);
      });
    }
    L.subs.add(sub); if (L.loaded) setTimeout(() => emit(coll), 0);
    return () => { L.subs.delete(sub) };
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') listeners.forEach((L, c) => refetch(c)) });

  function doc(path) {
    const coll = path.split('/')[0];
    return {
      id: path.split('/').pop(), path,
      async get() { await ready; return snap(path, await fetchDoc(path)) },
      async set(d) {
        await ready;
        // Update first (works for shared docs like team projects), insert only when the doc is new.
        const up = await sb.from('docs').update({ data: d }, { count: 'exact' }).eq('path', path);
        if (up.error) throw err(up.error);
        if (!up.count) { const ins = await sb.from('docs').insert({ path, data: d }); if (ins.error) throw err(ins.error) }
        local(path, d);
      },
      async update(d) {
        await ready; const cur = await fetchDoc(path); if (cur === undefined) throw err({ code: 'not-found', message: 'Document does not exist' });
        const next = { ...cur, ...d }; const { error } = await sb.from('docs').update({ data: next }).eq('path', path);
        if (error) throw err(error); local(path, next);
      },
      async delete() { await ready; const { error } = await sb.from('docs').delete().eq('path', path); if (error) throw err(error); local(path, undefined) },
      // Used for claiming usernames: succeeds if nobody else owns this name.
      async acquire() { await ready; const cur = await fetchDoc(path); return { acquired: !cur || !cur.owner || cur.owner === uid() } },
      onSnapshot(cb, onErr) { return watch(coll, { path, cb, onErr }) },
      collection(p) { return collection(path + '/' + p) }
    };
  }
  function collection(coll) {
    return {
      path: coll,
      doc: id => doc(coll + '/' + (id || Math.random().toString(36).slice(2))),
      async get() { await ready; const m = await fetchColl(coll); return { docs: [...m.entries()].map(([p, d]) => snap(p, d)) } },
      onSnapshot(cb, onErr) { return watch(coll, { cb, onErr }) }
    };
  }
  const db = { doc, collection };

  // ---------- user ----------
  let staffP = null;
  const staff = () => staffP || (staffP = ready.then(async () => {
    if (!session) return { staff: false, owner: false };
    const [a, b] = await Promise.all([sb.rpc('is_staff'), sb.rpc('is_owner')]);
    return { staff: !!a.data, owner: !!b.data };
  }).catch(() => ({ staff: false, owner: false })));
  const user = {
    async id() { await ready; return uid() || null },
    async can() { await ready; return !!session },
    async canEdit() { return (await staff()).staff },
    async isOwner() { return (await staff()).owner }
  };

  // ---------- live rooms (lobby + one per game) ----------
  const myPeer = Math.random().toString(36).slice(2, 10);
  const leaving = new Map(); // room name -> promise that resolves when the old channel is gone
  const RT = window.BB_RT = { rooms: {}, last: '' };
  // Ping: how long a tiny request to the database takes, measured every 5 seconds while a game is open.
  setInterval(async () => {
    if (!sb || !session || document.hidden || !Object.values(RT.rooms).includes('connected')) return;
    const t0 = performance.now();
    try { await sb.from('docs').select('path').eq('path', 'mod/state').limit(1); RT.ping = Math.round(performance.now() - t0) } catch (e) { }
  }, 5000);
  function makeRoom(name, throttle, fast) {
    let ch = null, joined = false, closed = false, state = {}, lastSent = 0, timer = null, retryT = null, subs = new Set(), peers = new Map(), tries = 0;
    const latest = new Map(); // peer -> newest position data from broadcast
    let lastTrack = 0, sweepT = null;
    const view = () => [...peers.values()];
    const status = s => { RT.rooms[name] = s; RT.last = name + ': ' + s };
    let resolveOpen; const open = new Promise(r => resolveOpen = r); setTimeout(() => resolveOpen(), 10000);
    function onSync() {
      const st = ch.presenceState(); const next = new Map();
      for (const [key, metas] of Object.entries(st)) { const m = metas[metas.length - 1] || {}; const b = latest.get(key); next.set(key, { peer: key, by: m.by, isMe: key === myPeer, sameTab: key === myPeer, kind: 'viewer', guest: false, presence: b ? b.p : (m.p || {}), updatedAt: b ? b.t : (m.t || Date.now()) }) }
      // Presence can briefly drop someone while they re-announce. Keep anyone still sending positions.
      const nowT = Date.now();
      for (const [k, old] of peers) if (!next.has(k)) { const b = latest.get(k); if (b && nowT - b.got < 3000) next.set(k, { ...old, presence: b.p, updatedAt: b.t }) }
      for (const [k, b] of latest) if (!next.has(k)) { if (nowT - b.got < 3000) next.set(k, { peer: k, by: b.by, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: b.p, updatedAt: b.t }); else latest.delete(k) }
      // Someone whose positions stopped long ago (closed or sleeping tab) is treated as gone.
      if (fast) for (const [k, b] of latest) if (k !== myPeer && nowT - b.got > 10000) { next.delete(k); latest.delete(k) }
      const j = [...next.values()].filter(p => !peers.has(p.peer)), l = [...peers.values()].filter(p => !next.has(p.peer));
      const u = [...next.values()].filter(p => peers.has(p.peer));
      peers = next; const ev = { peers: view(), joined: j, left: l, updated: u };
      subs.forEach(f => { try { f(ev) } catch (e) { console.error(e) } });
    }
    let watchT = null;
    async function connect() {
      await ready; if (!session || closed) return;
      if (leaving.has(name)) { try { await leaving.get(name) } catch (e) { } }
      if (closed) return;
      status('connecting');
      const mine = sb.channel('room:' + name, { config: { presence: { key: myPeer }, broadcast: { self: false, ack: false } } });
      ch = mine;
      mine.on('presence', { event: 'sync' }, () => { if (ch === mine) onSync() });
      if (fast) mine.on('broadcast', { event: 'pos' }, ({ payload }) => {
        if (ch !== mine || !payload || !payload.k || payload.k === myPeer) return;
        latest.set(payload.k, { p: payload.p || {}, t: payload.t || Date.now(), by: payload.by, got: Date.now() });
        const cur = peers.get(payload.k);
        if (!cur) { onSync(); return }
        cur.presence = payload.p || {}; cur.updatedAt = payload.t || Date.now();
        const ev = { peers: view(), joined: [], left: [], updated: [cur] };
        subs.forEach(f => { try { f(ev) } catch (e) { console.error(e) } });
      });
      mine.subscribe(async (s, err) => {
        if (closed || ch !== mine) return; // ignore signals from an old connection
        if (s === 'SUBSCRIBED') {
          joined = true; tries = 0; clearTimeout(watchT); status('connected'); await send(true); resolveOpen();
          if (fast && !sweepT) sweepT = setInterval(() => { if (ch && !closed) onSync() }, 1500); return
        }
        joined = false;
        status(s.toLowerCase().replace('_', ' ') + (err && err.message ? ' (' + err.message + ')' : ''));
        console.warn('Blokburst live connection', name, s, err || '');
        // The library retries errors and timeouts by itself. Rebuild only if it stays down.
        const hard = s === 'CLOSED';
        clearTimeout(watchT);
        watchT = setTimeout(() => { if (!closed && ch === mine && !joined) rebuild(mine) }, hard ? 1000 : 12000);
      });
    }
    async function rebuild(old) {
      if (closed || ch !== old) return;
      ch = null; status('reconnecting');
      try { await sb.removeChannel(old) } catch (e) { }
      await new Promise(r => setTimeout(r, Math.min(10000, 800 * Math.pow(2, tries++))));
      if (!closed && !ch) connect();
    }
    // Coming back to the tab: make sure we're connected.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !closed && ch && !joined) rebuild(ch) });
    connect();
    async function send(force) {
      if (!ch || !joined || closed) return;
      const now = Date.now();
      // Fewer updates per second when more players are in the room, to stay inside the free plan's message limit.
      const gap = fast ? Math.max(throttle, peers.size * 55) : throttle;
      if (!force && gap && now - lastSent < gap) { if (!timer) timer = setTimeout(() => { timer = null; send(false) }, gap - (now - lastSent)); return }
      lastSent = now;
      try {
        if (fast) {
          ch.send({ type: 'broadcast', event: 'pos', payload: { k: myPeer, by: uid(), p: state, t: now } });
          // Presence only needs refreshing now and then (who is here, last known spot).
          if (force || now - lastTrack > 20000) { lastTrack = now; await ch.track({ by: uid(), p: state, t: now }) }
        } else await ch.track({ by: uid(), p: state, t: now });
      } catch (e) { }
    }
    return {
      name,
      async presence(patch) { state = { ...state, ...patch }; await open; return send(false) },
      onPeers(f) { subs.add(f); if (peers.size) setTimeout(() => f({ peers: view(), joined: [], left: [], updated: [] }), 0); return () => subs.delete(f) },
      peers: () => view(),
      async leave() {
        closed = true; clearTimeout(timer); clearTimeout(retryT); clearTimeout(watchT); clearInterval(sweepT); subs.clear(); status('left');
        const c = ch; ch = null; if (!c) return;
        const p = (async () => { try { await c.untrack() } catch (e) { } try { await sb.removeChannel(c) } catch (e) { } })();
        leaving.set(name, p); await p; if (leaving.get(name) === p) leaving.delete(name);
      },
      async emit() { }, on: () => () => { }
    };
  }
  let lobby = null;
  const room = () => { if (!lobby) { lobby = makeRoom('lobby', 2000); lobby.join = async n => makeRoom(n, 110, true) } return lobby };

  // ---------- downloads ----------
  const downloads = {
    async save({ filename, data }) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = filename || 'download';
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1000);
    }
  };

  window.claude = {
    async use(name) {
      if (!sb) return null;
      await ready; if (!session) return null;
      return name === 'db' ? db : name === 'user' ? user : name === 'room' ? room() : name === 'downloads' ? downloads : null;
    }
  };
})();
