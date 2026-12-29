// La huella de la Tahoe: guarda cómo está en momentos repetibles y avisa cuando un valor se aparta de SU normal, aunque siga en rango.
const Huella = (() => {
  const U = {...(typeof Comparar !== 'undefined' ? Comparar : require('./comparar.js')).U, ltft1:3, ltft2:3, b:.3, min:.5, alt:.4};
  const E = {
    frio:{t:'Recién encendida, fría', k:['volt', 'oilp', 'rpm'], esp:5, dur:40},
    ral:{t:'Ralentí, caliente', k:['volt', 'rpm', 'map', 'load', 'maf', 'tps', 'ltft1', 'ltft2', 'oilp', 'rail', 'ect', 'oil', 'tft'], esp:20, dur:75},
    mar:{t:'En marcha, velocidad pareja', k:['volt', 'ltft1', 'ltft2', 'ect', 'oil', 'tft'], esp:15, dur:60},
    arr:{t:'Prueba de arranque', k:['b', 'min', 'alt']},
  };
  const REC = 3, MIN = 8, BASE = 12, POR = 60;
  function fase(v) {
    if (!(v.rpm > 400) || v.ect == null || v.speed == null) return null;
    if (v.speed < 1) return v.ect < 50 ? 'frio' : v.ect >= 85 && v.rpm < 1100 ? 'ral' : null;
    return v.ect >= 85 && v.speed >= 50 && v.speed <= 115 && v.rpm < 2600 ? 'mar' : null;
  }
  // Una captura por conexión y por momento. Devuelve {e, v} cuando junta lo suficiente.
  class Captura {
    constructor() { this.hecho = {}; this.e = null; }
    toma(k, x, v, t) {
      if (v.rpm == null || v.speed == null || v.ect == null) return null; // una lectura perdida no borra lo juntado
      const e = fase(v);
      if (e !== this.e || (e === 'mar' && Math.abs(v.speed - this.v0) > 10)) { this.e = e; this.t0 = t; this.v0 = v.speed; this.s = {}; }
      if (!e || this.hecho[e] || x == null || t - this.t0 < E[e].esp * 1000 || !E[e].k.includes(k)) return null;
      const a = this.s[k] ||= [0, 0]; a[0] += x; a[1]++;
      if (t - this.t0 < E[e].dur * 1000 || !(this.s.volt?.[1] >= 3)) return null;
      this.hecho[e] = true; return {e, v:Object.fromEntries(Object.entries(this.s).filter(([, [, n]]) => n >= 2).map(([k, [s, n]]) => [k, +(s / n).toFixed(2)]))};
    }
  }
  const med = L => { const s = [...L].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  // L: registros {at, e, v}. desde: {'ral-volt': fecha} a partir de la cual se aprende de nuevo.
  function analiza(L, desde = {}) {
    const R = [];
    for (const e in E) for (const k of E[e].k) {
      const A = L.filter(r => r.e === e && Number.isFinite(r.v?.[k]) && r.at > (desde[`${e}-${k}`] || 0)).sort((a, b) => a.at - b.at); if (!A.length) continue;
      const x = A.map(r => r.v[k]), ult = x.at(-1), r = {e, k, n:A.length, ult, at:A.at(-1).at};
      if (A.length < MIN) { R.push({...r, c:'n'}); continue; }
      const base = x.slice(0, Math.min(BASE, x.length - REC)), m = med(base), tol = Math.max(U[k], 3 * 1.4826 * med(base.map(y => Math.abs(y - m)))), rec = x.slice(-REC), d = med(rec) - m, s = Math.sign(d), lejos = y => (y - m) * s >= tol * .7;
      const cambio = Math.abs(d) >= tol && rec.every(lejos) && A.at(-1).at - A.at(-REC).at >= 864e5; let i = A.length - 1; while (i > 0 && lejos(x[i - 1])) i--;
      R.push({...r, m, tol, ahora:med(rec), c:cambio ? 'a' : 'v', ...(cambio ? {d:s > 0 ? 'high' : 'low', de:A[i].at} : {})});
    }
    return R;
  }
  // Agrega sin repetir el mismo momento en media hora y conserva los más recientes, más los primeros, que son la referencia.
  function guarda(M, id, r) {
    if (Object.values(M).some(x => x.e === r.e && r.e !== 'arr' && Math.abs(r.at - x.at) < 18e5)) return null;
    const L = Object.entries({...M, [id]:r}).sort((a, b) => a[1].at - b[1].at), n = {}, tot = {}; for (const [, x] of L) tot[x.e] = (tot[x.e] || 0) + 1;
    return Object.fromEntries(L.filter(([, x]) => { const i = n[x.e] = (n[x.e] || 0) + 1; return tot[x.e] <= POR || i <= BASE || i > tot[x.e] - (POR - BASE); }));
  }
  return {E, U, MIN, fase, Captura, analiza, guarda};
})();
if (typeof module !== 'undefined') module.exports = Huella;
