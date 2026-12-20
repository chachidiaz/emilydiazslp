/* Play Lab on your own server.
   Everything is saved on this device first, so the app keeps working with no service. Each change
   also goes on a waiting list, and the list is sent to api.php as soon as the server answers again
   (when service returns, when you come back to the app, and every few seconds while it is open).
   The app talks to window.playSync.db, which looks like the database it used before: documents in
   collections ("plays/abc", "calls/xyz"), with listeners that hear about every change. */
(function () {
  'use strict';
  const API = 'api.php', LS = 'ffpl.srv', LS_KEY = 'ffpl.key';
  const clone = o => JSON.parse(JSON.stringify(o));

  /* docs: what this device believes, { 'plays/abc': { v: {...}, t: 1700000000000 } }.
     out: changes the server has not confirmed yet, { 'plays/abc': { v: {...} or null for a delete, t } }.
     rev: the last change number received from the server. epoch: which server database that was. */
  const blank = () => ({ epoch: '', rev: 0, docs: {}, out: {} });
  function read() {
    try { const o = JSON.parse(localStorage.getItem(LS)); if (o && typeof o === 'object' && o.docs && o.out) return o; } catch (_) {}
    return blank();
  }
  let S = read(), storageOk = true;
  /* Re-reads before every change so two open tabs do not overwrite each other. */
  function mutate(fn) {
    S = read(); fn(S);
    try { localStorage.setItem(LS, JSON.stringify(S)); storageOk = true; } catch (_) { storageOk = false; }
    return storageOk;
  }
  const getKey = () => { try { return localStorage.getItem(LS_KEY) || ''; } catch (_) { return ''; } };

  /* ---------- the database the app sees ---------- */
  const subs = {};
  const collOf = k => k.slice(0, k.indexOf('/'));
  const snapOf = coll => ({
    metadata: { fromCache: false },
    docs: Object.keys(S.docs).filter(k => k.startsWith(coll + '/')).map(k => ({ id: k.slice(coll.length + 1), data: () => clone(S.docs[k].v) })),
  });
  function emit(colls) { for (const c of new Set(colls)) for (const cb of subs[c] || []) { try { cb(snapOf(c)); } catch (_) {} } }
  function change(path, v) {
    const ok = mutate(s => {
      const t = Math.max(Date.now(), ((s.out[path] || s.docs[path] || {}).t || 0) + 1);
      if (v === null) delete s.docs[path]; else s.docs[path] = { v, t };
      s.out[path] = { v, t };
    });
    emit([collOf(path)]); tell(); kick();
    return ok ? Promise.resolve() : Promise.reject(new Error('storage'));
  }
  const db = {
    doc: path => ({
      set: body => change(path, clone(body)),
      delete: () => change(path, null),
      get: () => Promise.resolve({ exists: !!S.docs[path], data: () => (S.docs[path] ? clone(S.docs[path].v) : undefined), metadata: { fromCache: false } }),
    }),
    collection: coll => ({
      onSnapshot(cb) {
        (subs[coll] = subs[coll] || new Set()).add(cb);
        setTimeout(() => { if (subs[coll].has(cb)) cb(snapOf(coll)); }, 0);
        return () => subs[coll].delete(cb);
      },
    }),
  };

  /* ---------- talking to the server ---------- */
  let mode = getKey() ? 'waiting' : 'unpaired', busy = false, again = false, fails = 0, last = 0, timer = 0;
  function status() {
    const keys = Object.keys(S.out);
    return { mode, waiting: keys.length, waitingCalls: keys.filter(k => k.startsWith('calls/')).length, last, storageOk };
  }
  function tell() { window.dispatchEvent(new CustomEvent('playsync', { detail: status() })); }
  function setMode(m) { mode = m; tell(); }
  function later(ms) { clearTimeout(timer); timer = setTimeout(sync, ms); }
  function kick() { later(400); }

  function apply(j, sent) {
    const touched = [];
    mutate(s => {
      if (j.epoch !== s.epoch) {
        /* A different server database than last time (it was rebuilt): send it everything this device has. */
        if (s.epoch) for (const k in s.docs) if (!s.out[k]) s.out[k] = { v: s.docs[k].v, t: s.docs[k].t };
        s.epoch = j.epoch;
      }
      for (const op of sent) { const o = s.out[op.k]; if (o && o.t === op.t) delete s.out[op.k]; }
      for (const c of j.changes || []) {
        if (s.out[c.k]) continue;   // changed here again since; that newer change is still on the waiting list
        if (c.v === null) delete s.docs[c.k]; else s.docs[c.k] = { v: c.v, t: c.t };
        touched.push(collOf(c.k));
      }
      s.rev = j.rev;
    });
    emit(touched);
  }

  async function sync() {
    clearTimeout(timer);
    if (busy) { again = true; return; }
    const key = getKey();
    if (!key) { setMode('unpaired'); return; }
    busy = true;
    S = read();
    /* A batch per request: at most 200 changes and about 1.5 MB, the rest follow straight after. */
    const sent = []; let bytes = 0;
    for (const k of Object.keys(S.out)) {
      const op = { k, v: S.out[k].v, t: S.out[k].t }; bytes += JSON.stringify(op).length;
      if (sent.length && (sent.length >= 200 || bytes > 1500000)) break;
      sent.push(op);
    }
    if (sent.length) setMode('syncing');
    const ctl = new AbortController(), stop = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(API + '?a=sync', {
        method: 'POST', cache: 'no-store', credentials: 'same-origin', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', 'X-Playlab-Key': key },
        body: JSON.stringify({ epoch: S.epoch, since: S.rev, ops: sent }),
      });
      if (r.status === 401) { try { localStorage.removeItem(LS_KEY); } catch (_) {} setMode('unpaired'); return; }
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      if (!j || typeof j.rev !== 'number' || typeof j.epoch !== 'string') throw new Error('bad answer');
      apply(j, sent);
      fails = 0; last = Date.now(); setMode('ok');
      if (Object.keys(S.out).length) again = true;
    } catch (_) {
      fails++; setMode('offline');
    } finally {
      clearTimeout(stop); busy = false;
      if (again) { again = false; later(50); }
      else later(mode === 'offline' ? Math.min(60000, 4000 * Math.pow(2, Math.min(fails, 4) - 1)) : Object.keys(S.out).length ? 5000 : 60000);
    }
  }

  window.addEventListener('online', () => sync());
  window.addEventListener('offline', () => { if (mode !== 'unpaired') setMode('offline'); });
  window.addEventListener('pageshow', () => sync());
  window.addEventListener('focus', () => sync());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  /* Another tab of the app on this device saved something, or connect.php stored this device's key. */
  window.addEventListener('storage', e => {
    if (e.key === LS) { S = read(); emit(['plays', 'sequences', 'calls', 'settings']); tell(); }
    if (e.key === LS_KEY) sync();
  });

  window.playSync = { db, status, syncNow: sync, connect() { location.href = 'connect.php'; } };
  setTimeout(sync, 0);
})();
