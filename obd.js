// Motor OBD-II: habla con un adaptador ELM327 y traduce las respuestas.
// Solo lee datos. La única escritura es borrar códigos (modo 04), y la interfaz pide confirmación.
const OBD = (() => {
  // Señales estándar SAE J1979. f recibe los bytes de datos.
  const PIDS = {
    rpm:   {pid:'0C', n:2, name:'Revoluciones', u:'rpm', f:(a,b)=>(a*256+b)/4, fast:1},
    speed: {pid:'0D', n:1, name:'Velocidad', u:'km/h', f:a=>a, fast:1},
    ect:   {pid:'05', n:1, name:'Refrigerante', u:'°C', f:a=>a-40},
    volt:  {pid:'42', n:2, name:'Voltaje', u:'V', f:(a,b)=>{ const x = (a*256+b)/1000; return x > 5 ? x : null; }, d:1},
    oil:   {pid:'5C', n:1, name:'Aceite motor', u:'°C', f:a=>a-40},
    load:  {pid:'04', n:1, name:'Carga del motor', u:'%', f:a=>a*100/255},
    tps:   {pid:'11', n:1, name:'Mariposa', u:'%', f:a=>a*100/255},
    stft1: {pid:'06', n:1, name:'Ajuste corto, banco 1', u:'%', f:a=>a/1.28-100, d:1},
    ltft1: {pid:'07', n:1, name:'Ajuste largo, banco 1', u:'%', f:a=>a/1.28-100, d:1},
    stft2: {pid:'08', n:1, name:'Ajuste corto, banco 2', u:'%', f:a=>a/1.28-100, d:1},
    ltft2: {pid:'09', n:1, name:'Ajuste largo, banco 2', u:'%', f:a=>a/1.28-100, d:1},
    map:   {pid:'0B', n:1, name:'Presión del múltiple', u:'kPa', f:a=>a},
    iat:   {pid:'0F', n:1, name:'Aire de admisión', u:'°C', f:a=>a-40},
    maf:   {pid:'10', n:2, name:'Flujo de aire', u:'g/s', f:(a,b)=>(a*256+b)/100, d:1, fast:1},
    adv:   {pid:'0E', n:1, name:'Avance de encendido', u:'°', f:a=>a/2-64, d:1},
    fuel:  {pid:'2F', n:1, name:'Nivel de combustible', u:'%', f:a=>a*100/255},
    rail:  {pid:'23', n:2, name:'Presión del riel', u:'kPa', f:(a,b)=>(a*256+b)*10},
    baro:  {pid:'33', n:1, name:'Presión barométrica', u:'kPa', f:a=>a},
    fs:    {pid:'03', n:1, name:'Estado de mezcla', u:'', f:a=>a, fast:1},
    frate: {pid:'5E', n:2, name:'Consumo del motor', u:'L/h', f:(a,b)=>(a*256+b)/20, d:1, fast:1},
    lam:   {pid:'44', n:2, name:'Mezcla pedida', u:'λ', f:(a,b)=>(a*256+b)/32768, d:2},
    eth:   {pid:'52', n:1, name:'Etanol', u:'%', f:a=>a*100/255},
    odo:   {pid:'A6', n:4, name:'Odómetro', u:'km', f:(a,b,c,d)=>(a*16777216+b*65536+c*256+d)/10},
    dist:  {pid:'31', n:2, name:'Distancia desde borrado', u:'km', f:(a,b)=>a*256+b},
  };
  // Señales propias de GM. No están en la norma: si el módulo no responde, no se muestran.
  const GM = {
    tft:  {cmd:'221940', hdr:'7E2', n:1, name:'Transmisión', u:'°C', f:a=>a-40, exp:1},
    oilp: {cmd:'221470', hdr:'7E0', n:1, name:'Presión de aceite', u:'kPa', f:a=>a*0.578*6.895, exp:1},
  };
  const FOTO = ['speed', 'rpm', 'load', 'ect', 'tps', 'map', 'maf', 'iat', 'stft1', 'ltft1', 'stft2', 'ltft2', 'volt', 'fuel'];
  const hex = s => s.match(/../g).map(x => parseInt(x, 16));

  // Agrupa las líneas CAN (con encabezado) por módulo y rearma mensajes ISO-TP de varias tramas.
  function frames(text) {
    const out = {};
    for (let l of text.split(/[\r\n]+/)) {
      l = l.replace(/\s/g, '').toUpperCase();
      if (!/^7E[89A-F]([0-9A-F]{2})+$/.test(l)) continue;
      const id = l.slice(0, 3), b = hex(l.slice(3)), t = b[0] >> 4, list = out[id] ||= [];
      if (t === 0) { const n = b[0] & 15; if (b.length > n) list.push({len:n, data:b.slice(1, 1 + n), done:true}); }
      else if (t === 1) list.push({len:(b[0] & 15) * 256 + b[1], data:b.slice(2), next:1});
      else if (t === 2) {
        const m = list.find(x => !x.done && x.next === (b[0] & 15));
        if (m) { m.data.push(...b.slice(1)); m.next = (m.next + 1) & 15;
          if (m.data.length >= m.len) { m.data.length = m.len; m.done = true; } }
      }
    }
    for (const id in out) { out[id] = out[id].filter(m => m.done).map(m => m.data); if (!out[id].length) delete out[id]; }
    return out;
  }
  const dtc = (a, b) => 'PCBU'[a >> 6] + ((a >> 4) & 3) + (a & 15).toString(16).toUpperCase() + b.toString(16).toUpperCase().padStart(2, '0');
  function dtcs(text, sid) {
    const r = [];
    for (const [id, msgs] of Object.entries(frames(text))) for (const m of msgs) {
      if (m[0] !== sid) continue;
      for (let i = 2; i + 1 < m.length && i < 2 + m[1] * 2; i += 2)
        if (m[i] || m[i + 1]) r.push({code:dtc(m[i], m[i + 1]), ecu:id});
    }
    return r;
  }
  function readiness(text) {
    const m = (frames(text)['7E8'] || []).find(x => x[0] === 0x41 && x[1] === 1);
    if (!m || m.length < 6) return null;
    const [A, B, C, D] = m.slice(2), t = [];
    ['Fallas de encendido', 'Sistema de combustible', 'Componentes'].forEach((n, i) => { if (B >> i & 1) t.push({n, ok:!(B >> (i + 4) & 1)}); });
    ['Catalizador', 'Catalizador calentado', 'Vapores (EVAP)', 'Aire secundario', null, 'Sensores de oxígeno', 'Calentadores de O2', 'EGR / VVT']
      .forEach((n, i) => { if (n && C >> i & 1) t.push({n, ok:!(D >> i & 1)}); });
    return {mil:!!(A & 128), count:A & 127, tests:t};
  }

  // Modo 06 en CAN: 46 y luego bloques de 9 bytes: monitor, prueba, unidad, valor, mínimo, máximo. Con bit alto en la unidad, los números llevan signo.
  function pruebas(text) {
    const R = [];
    for (const m of frames(text)['7E8'] || []) if (m[0] === 0x46) for (let i = 1; i + 8 < m.length; i += 9) {
      const n = j => { const x = m[i + j] * 256 + m[i + j + 1]; return m[i + 2] & 128 && x > 32767 ? x - 65536 : x; };
      R.push({mid:m[i], tid:m[i + 1], u:m[i + 2], v:n(3), min:n(5), max:n(7)});
    }
    return R;
  }
  // Cuánto del límite usa una prueba, en %. 100 es el límite. null: aún no se ha hecho o no se puede expresar así.
  function usa(p) {
    const s = p.u & 128, lo = p.min > (s ? -32768 : 0), hi = p.max < (s ? 32767 : 65535);
    if ((!p.v && !p.min && !p.max) || (!lo && !hi)) return null;
    const ok = p.v >= p.min && p.v <= p.max;
    if (hi && (!lo || p.min <= 0)) return p.max > 0 ? {ok, pct:Math.max(0, p.v / p.max * 100)} : {ok, pct:null};
    if (!hi) return p.min > 0 ? {ok, pct:p.v > 0 ? p.min / p.v * 100 : null} : {ok, pct:null};
    const c = (p.min + p.max) / 2; return {ok, pct:p.max > p.min ? Math.abs(p.v - c) / (p.max - c) * 100 : null};
  }

  // Cola de comandos: el ELM327 solo atiende uno a la vez y termina cada respuesta con '>'.
  class Link {
    constructor(io) { this.io = io; this.buf = ''; this.q = Promise.resolve(); this.hdr = ''; this.wait = null; this.closed = false; this.bad = {}; }
    onData(s) {
      this.buf += s.replace(/\0/g, '');
      const i = this.buf.indexOf('>');
      if (i >= 0) { const r = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); this.wait?.(r); }
    }
    cmd(c, ms = 4000) {
      const run = () => new Promise((ok, no) => {
        if (this.closed) return no(Error('Sin conexión'));
        this.buf = '';
        const t = setTimeout(() => { this.wait = null; no(Error('El adaptador no respondió')); }, ms);
        this.wait = r => { clearTimeout(t); this.wait = null; ok(r.trim()); };
        Promise.resolve(this.io.send(c + '\r')).catch(e => { clearTimeout(t); this.wait = null; no(e); });
      });
      return this.q = this.q.catch(() => {}).then(run);
    }
    async to(h) { if (this.hdr !== h) { await this.cmd('ATSH' + h); this.hdr = h; } }
    async init() {
      const id = await this.cmd('ATZ', 6000).catch(() => this.cmd('ATI'));
      for (const c of ['ATE0', 'ATL0', 'ATS0', 'ATH1', 'ATAT1', 'ATSP6']) await this.cmd(c);
      await this.to('7DF');
      const r = await this.cmd('0100', 12000);
      if (!frames(r)['7E8']) throw Error('El adaptador funciona, pero el motor no contesta. Pon el encendido en ON y vuelve a intentar.');
      this.sup = new Set();
      for (const base of [0, 32, 64, 96, 128, 160]) {
        const t = base ? await this.cmd('01' + base.toString(16).padStart(2, '0')) : r;
        const m = (frames(t)['7E8'] || []).find(x => x[0] === 0x41 && x[1] === base);
        if (!m) break;
        for (let i = 0; i < 32; i++) if (m[2 + (i >> 3)] >> (7 - (i & 7)) & 1) this.sup.add((base + i + 1).toString(16).toUpperCase().padStart(2, '0'));
        if (!(m[5] & 1)) break;
      }
      return (id.match(/ELM.*|STN.*|OBD.*/i) || [id])[0].trim();
    }
    has(k) { return PIDS[k] ? this.sup.has(PIDS[k].pid) : !((this.bad[k] || 0) > 2); }
    async read(k) {
      const p = PIDS[k], g = GM[k];
      if (!this.has(k)) return null;
      if (p) {
        await this.to('7DF');
        const m = (frames(await this.cmd('01' + p.pid))['7E8'] || []).find(x => x[0] === 0x41 && x[1] === parseInt(p.pid, 16));
        return m && m.length >= 2 + p.n ? p.f(...m.slice(2)) : null;
      }
      await this.to(g.hdr);
      const id = g.hdr === '7E2' ? '7EA' : '7E8';
      const m = (frames(await this.cmd(g.cmd))[id] || []).find(x => x[0] === 0x62);
      if (!m || m.length < 4 || !m[3]) { this.bad[k] = (this.bad[k] || 0) + 1; return null; }
      this.bad[k] = 0; return g.f(m[3]);
    }
    // Fallas por cilindro (monitores A2 a A9) y catalizadores (21 y 22), según la tabla de modo 06 de GM. null si el vehículo no los entrega.
    async monitores() {
      await this.to('7DF'); const S = new Set(), h = n => n.toString(16).toUpperCase().padStart(2, '0');
      for (const b of [0, 32, 64, 96, 128, 160]) {
        const m = (frames(await this.cmd('06' + h(b)))['7E8'] || []).find(x => x[0] === 0x46 && x[1] === b); if (!m) break;
        for (let i = 0; i < 32; i++) if (m[2 + (i >> 3)] >> (7 - (i & 7)) & 1) S.add(b + i + 1);
        if (!(m[5] & 1)) break;
      }
      const mis = {}, cat = [];
      for (let c = 1; c <= 8; c++) if (S.has(0xA1 + c)) { const P = pruebas(await this.cmd('06' + h(0xA1 + c))).filter(p => p.mid === 0xA1 + c), g = t => P.find(p => p.tid === t)?.v; if (g(12) != null || g(11) != null) mis[c] = {n:g(12) ?? null, avg:g(11) ?? null}; }
      for (const b of [1, 2]) if (S.has(0x20 + b)) { const P = pruebas(await this.cmd('06' + h(0x20 + b))).filter(p => p.mid === 0x20 + b).map(usa).filter(Boolean); if (P.length) cat.push({b, ...P.sort((x, y) => x.ok - y.ok || (y.pct ?? -1) - (x.pct ?? -1))[0]}); }
      return Object.keys(mis).length || cat.length ? {mis, cat} : null;
    }
    // Foto que guarda la computadora cuando se registra un código (modo 02, cuadro 0). null si no hay.
    async momento() {
      await this.to('7DF'); const lee = async p => (frames(await this.cmd('02' + p + '00'))['7E8'] || []).find(x => x[0] === 0x42 && x[1] === parseInt(p, 16))?.slice(3);
      const c = await lee('02'); if (!c || c.length < 2 || !(c[0] || c[1])) return null;
      const v = {}; for (const k of FOTO) { if (!this.has(k)) continue; const p = PIDS[k], m = await lee(p.pid); if (m && m.length >= p.n) { const x = p.f(...m); if (x != null) v[k] = +x.toFixed(2); } }
      return {code:dtc(c[0], c[1]), v};
    }
    // Voltaje que ve el adaptador en el puerto. No depende de la computadora, así que sirve durante el arranque.
    async voltios() { const m = (await this.cmd('ATRV', 1500)).match(/(\d{1,2}\.\d+)\s*V?/i); return m ? +m[1] : null; }
    // paso(i, estado, texto) avisa qué se está leyendo; keys: señales para la foto de valores.
    async scan(paso = () => {}, keys = []) {
      const MOD = {'7E8':'motor', '7E9':'motor 2', '7EA':'transmisión'}, mods = new Set(), step = async (i, f, txt) => { paso(i, 'leyendo'); try { const r = await f(); paso(i, 'listo', txt(r)); return r; } catch (e) { paso(i, 'error', e.message); throw e; } };
      const lista = L => L.length ? [...new Set(L.map(x => x.code))].join(', ') : 'ninguno';
      const get = async (c, sid) => {
        const r = await this.cmd(c, 8000);
        if (/NO ?DATA/i.test(r)) return [];
        const f = frames(r), ids = Object.keys(f).filter(id => f[id].some(m => m[0] === sid));
        if (!ids.length) throw Error('Lectura incompleta de códigos (' + c + '). Repite el escaneo.');
        ids.forEach(id => mods.add(MOD[id] || 'módulo ' + id));
        return dtcs(r, sid);
      };
      const stored = await step(0, async () => { await this.to('7DF'); return get('03', 0x43); }, lista), pending = await step(1, () => get('07', 0x47), lista), permanent = await step(2, () => get('0A', 0x4A), lista);
      const ready = await step(3, async () => readiness(await this.cmd('0101')), r => r ? `Check Engine ${r.mil ? 'encendida' : 'apagada'}, ${r.tests.filter(t => t.ok).length} de ${r.tests.length} pruebas completas` : 'sin respuesta');
      const vin = await step(4, async () => { const vm = (frames(await this.cmd('0902', 8000))['7E8'] || []).find(x => x[0] === 0x49 && x[1] === 2); return vm ? String.fromCharCode(...vm.slice(3)).replace(/[^A-Z0-9]/g, '') : ''; }, v => v ? 'leído' : 'sin respuesta');
      const v = {}, use = keys.filter(k => this.has(k)); let n = 0;
      for (const k of use) {
        paso(5, 'leyendo', `${(PIDS[k] || GM[k]).name}, ${++n} de ${use.length}`);
        try { const x = await this.read(k); if (x != null && Number.isFinite(x)) v[k] = +x.toFixed(2); } catch (e) { if (this.closed) { paso(5, 'error', e.message); throw e; } }
      }
      if (keys.length) paso(5, 'listo', `${Object.keys(v).length} valores`);
      // Extras: si no responden, el escaneo sigue valiendo.
      const extra = async (i, f, txt) => { paso(i, 'leyendo'); try { const r = await f(); paso(i, 'listo', r ? txt(r) : 'la camioneta no lo entregó'); return r; } catch (e) { paso(i, 'error', e.message); if (this.closed) throw e; return null; } };
      const mon = await extra(6, () => this.monitores(), r => [Object.keys(r.mis).length && `${Object.keys(r.mis).length} cilindros`, r.cat.length && `${r.cat.length} ${r.cat.length > 1 ? 'catalizadores' : 'catalizador'}`].filter(Boolean).join(' y '));
      const foto = stored.length + pending.length + permanent.length ? await extra(7, () => this.momento(), r => 'guardado con ' + r.code) : (paso(7, 'listo', 'sin códigos, no hay nada que mostrar'), null);
      return {stored, pending, permanent, ready, vin, mon, foto, vals:v, mods:[...mods]};
    }
    async clear() { await this.to('7DF'); const r = await this.cmd('04', 8000); return Object.values(frames(r)).flat().some(m => m[0] === 0x44); }
  }
  return {PIDS, GM, Link, frames, dtcs, readiness, pruebas, usa, FOTO};
})();
if (typeof module !== 'undefined') module.exports = OBD;
