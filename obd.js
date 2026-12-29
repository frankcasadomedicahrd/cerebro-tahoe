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
      return {stored, pending, permanent, ready, vin, vals:v, mods:[...mods]};
    }
    async clear() { await this.to('7DF'); const r = await this.cmd('04', 8000); return Object.values(frames(r)).flat().some(m => m[0] === 0x44); }
  }
  return {PIDS, GM, Link, frames, dtcs, readiness};
})();
if (typeof module !== 'undefined') module.exports = OBD;
