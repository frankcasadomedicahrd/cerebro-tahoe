// Sincroniza los datos guardados entre los dispositivos del dueño, en la página de claude.ai.
// Cada servicio y cada tanqueo es un documento aparte, para que dos dispositivos no se pisen.
const Sync = (() => {
  const ONE = ['odo', 'use', 'imp', 'gas', 'cal', 'chat', 'niv', 'umb', 'hui'];
  const j = JSON.stringify, MAPS = ['log', 'rep', 'esc', 'cmp', 'hue'], tracked = k => ONE.includes(k) || MAPS.includes(k) || k === 'fills';

  function split(store) {
    const o = {};
    for (const k of ONE) { const v = store.get(k, null); if (v != null) o[k] = j(v); }
    for (const m of MAPS) for (const [id, v] of Object.entries(store.get(m, {}))) o[m + '-' + id] = j(v);
    for (const f of store.get('fills', [])) o['fill-' + f.odo] = j(f);
    return o;
  }
  function put(store, id, json) {
    const v = JSON.parse(json), m = id.slice(0, 3);
    if (id[3] === '-' && MAPS.includes(m)) { const L = {...store.get(m, {})}; if (v) L[id.slice(4)] = v; else delete L[id.slice(4)]; store.raw(m, L); }
    else if (id.startsWith('fill-')) { const F = store.get('fills', []).filter(f => 'fill-' + f.odo !== id); if (v) F.push(v); store.raw('fills', F.sort((a, b) => b.odo - a.odo)); }
    else if (ONE.includes(id)) { store.raw(id, v); if (id === 'odo') store.raw('frac', 0); }
  }
  // Primera vez que un dispositivo con datos propios se une: se conserva lo más reciente.
  function join(id, l, r) {
    if (l === 'null') return r; if (r === 'null') return l;
    const a = JSON.parse(l), b = JSON.parse(r);
    if (id === 'odo') return a > b ? l : r;
    if (id.startsWith('log-')) return a.d > b.d ? l : r;
    if (id === 'niv') return a.at > b.at ? l : r;
    if (id === 'gas') return a.at > b.at ? l : r;
    if (id === 'chat') return j([...b, ...a].slice(-20));
    return r;
  }
  // l: valor local, r: valor en la cuenta (undefined si no existe), b: último valor en que ambos coincidieron.
  function decide(id, l = 'null', r, b) {
    if (r === undefined || l === r || r === b) return l;
    return b === undefined ? join(id, l, r) : l === b ? r : l;
  }

  function start({store, claude, onData, onState}) {
    let col = null, log = null, base = {}, ready = false, busy = false, dead = false, timer = 0;
    const keep = uid => store.raw('sync', {uid, base});
    let uid = null;
    const off = () => { dead = true; onState('off'); };
    async function pump() {
      clearTimeout(timer); if (!ready || busy || dead) return;
      busy = true;
      try {
        for (;;) {
          const L = split(store), id = [...new Set([...Object.keys(L), ...Object.keys(base)])].find(i => (L[i] ?? 'null') !== (base[i] ?? 'null'));
          if (!id) break;
          onState('busy'); const v = L[id] ?? 'null';
          await col.doc(id).set({v}); base[id] = v; keep(uid);
        }
        onState('ok');
      } catch (e) {
        if (e?.code === 'unavailable' || e?.code === 'resource_exhausted') { onState('wait'); timer = setTimeout(pump, 15000); } else off();
      } finally { busy = false; }
    }
    function snap(s) {
      if (s.metadata.fromCache || s.metadata.hasPendingWrites || busy) return;
      const L = split(store), R = {}, changed = [];
      for (const d of s.docs) { const v = d.data()?.v; if (typeof v === 'string') try { JSON.parse(v); R[d.id] = v; } catch {} }
      for (const id of new Set([...Object.keys(L), ...Object.keys(R)])) {
        const v = decide(id, L[id], R[id], base[id]);
        if (v !== (L[id] ?? 'null')) { put(store, id, v); changed.push(id); }
        if (R[id] === undefined) delete base[id]; else base[id] = R[id];
      }
      keep(uid); ready = true; if (changed.length) onData(changed); pump();
    }
    (async () => {
      const wait = setTimeout(() => !ready && !dead && onState('slow'), 10000);
      try {
        onState('wait');
        const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); uid = await user?.id();
        if (!db || !uid) return off();
        const s = store.get('sync', null); if (s?.uid === uid) base = s.base;
        col = db.collection('data/users/' + uid); log = db.doc('data/users/' + uid + '/diag/conexion/ultima'); col.onSnapshot(snap, off);
      } catch { off(); } finally { if (dead) clearTimeout(wait); }
    })();
    addEventListener('visibilitychange', () => document.hidden && pump());
    // Bitácora de conexión, aparte de los datos sincronizados.
    let note = null, noting = false;
    const flushNote = async () => { if (noting || !log) return; noting = true; while (note != null) { const v = note; note = null; try { await log.set({v, at:new Date().toISOString()}); } catch {} } noting = false; };
    const hook = k => { if (tracked(k) && ready && !dead) { clearTimeout(timer); timer = setTimeout(pump, 800); } };
    hook.diag = t => { note = t; flushNote(); };
    return hook;
  }
  return {start, split, put, decide};
})();
if (typeof module !== 'undefined') module.exports = Sync;
