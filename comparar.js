// Antes y después: compara mediciones hechas en ralentí para saber si un servicio o un producto cambió algo.
const Comparar = (() => {
  // Cambio mínimo que cuenta: por debajo, el valor se mueve solo de una lectura a otra.
  const U = {rpm:40, ect:6, oil:6, tft:10, oilp:20, volt:.4, load:3, tps:2, map:3, iat:8, maf:.6, frate:.3, rail:600, adv:4};
  const MIX = [['mix1', 'Mezcla, banco 1 (corto + largo)', 'stft1', 'ltft1'], ['mix2', 'Mezcla, banco 2 (corto + largo)', 'stft2', 'ltft2']], UM = 4;
  const junta = L => { const R = {}; for (const m of L) for (const k in m.v) (R[k] ||= []).push(m.v[k]); return R; };
  const med = L => L.reduce((s, x) => s + x, 0) / L.length, ancho = L => Math.max(...L) - Math.min(...L);
  const medias = L => Object.fromEntries(Object.entries(junta(L)).map(([k, x]) => [k, med(x)]));
  const suma = (L, s, l) => L.map(m => m.v).filter(v => v[s] != null && v[l] != null).map(v => v[s] + v[l]);

  // A y B: mediciones [{v:{señal:valor}}]. c: v mejoró, a empeoró, n cambió sin ser mejor ni peor, i igual.
  function filas(A, B, E) {
    const a = junta(A), b = junta(B), va = medias(A), vb = medias(B), R = [];
    for (const [k, t, s, l] of MIX) {
      const x = suma(A, s, l), y = suma(B, s, l); if (!x.length || !y.length) continue;
      const p = med(x), q = med(y), igual = Math.abs(q - p) < Math.max(UM, ancho(x), ancho(y)), d = Math.abs(q) - Math.abs(p);
      R.push({k, n:t, u:'ltft1', a:p, b:q, ...(igual || Math.abs(d) < 1 ? {c:'i', t:'Igual'} : d < 0 ? {c:'v', t:'Mejor, más cerca de 0'} : {c:'a', t:'Peor, más lejos de 0'})});
    }
    for (const k in U) {
      if (!a[k] || !b[k]) continue; const p = va[k], q = vb[k], d = q - p;
      const j = v => E.juicio(k, v).c, bien = c => c === 'v', mal = c => c === 'a' || c === 'r', x = j(va), y = j(vb);
      R.push({k, u:k, a:p, b:q, ...(Math.abs(d) < Math.max(U[k], ancho(a[k]), ancho(b[k])) ? {c:'i', t:'Igual'} : mal(x) && bien(y) ? {c:'v', t:'Entró en rango'} : bien(x) && mal(y) ? {c:'a', t:'Salió de rango'} : {c:'n', t:d > 0 ? 'Subió' : 'Bajó'})});
    }
    return R;
  }
  // Razones por las que las dos mediciones no son comparables.
  function avisos(A, B, E) {
    const a = medias(A), b = medias(B), R = [], lejos = (k, n) => a[k] != null && b[k] != null && Math.abs(a[k] - b[k]) > n;
    if (E.estado(a) !== 'idle' || E.estado(b) !== 'idle') R.push('Las dos deben hacerse en ralentí y con el motor caliente.');
    if (lejos('ect', 8)) R.push('El motor no estaba a la misma temperatura.');
    if (lejos('rpm', 100)) R.push('Las revoluciones eran distintas: quizá el aire estaba encendido en una sola.');
    if (lejos('iat', 12)) R.push('El aire de entrada estaba a otra temperatura.');
    return R;
  }
  // Consumo de los viajes hasta la última medición de antes y desde la primera de después.
  function consumo(T, A, B) {
    const fin = Math.max(...A.map(m => m.at)), ini = Math.min(...B.map(m => m.at)), s = L => { const km = L.reduce((x, t) => x + t.km, 0), l = L.reduce((x, t) => x + t.L, 0); return {km, kml:l > 0 ? km / l : 0}; };
    if (!(ini > fin)) return null; const a = s(T.filter(t => t.at <= fin && t.at > fin - 60 * 864e5)), b = s(T.filter(t => t.at >= ini));
    if (!(a.km >= 30 && b.km >= 30 && a.kml && b.kml)) return {a, b, falta:true};
    const d = b.kml / a.kml - 1; return {a, b, d, ...(Math.abs(d) < .05 ? {c:'i', t:'Igual'} : d > 0 ? {c:'v', t:'Rinde más'} : {c:'a', t:'Rinde menos'})};
  }
  return {U, filas, avisos, consumo, medias};
})();
if (typeof module !== 'undefined') module.exports = Comparar;
