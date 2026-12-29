// Consumo: calcula litros a partir del flujo de aire (MAF) o del consumo que reporta el motor, y aconseja con lo medido.
const Fuel = (() => {
  const LBH = 3.78541, KMI = 1.609344;
  const EPA = {city:16, comb:18, hwy:22};                 // mpg, guía EPA 2016, Tahoe K1500 4WD 5.3L
  const kml = mpg => mpg * KMI / LBH;

  // Litros por hora en este instante. null si faltan señales: nunca se inventa un valor.
  function rate(v) {
    if (!(v.rpm > 0)) return v.rpm === 0 ? 0 : null;
    if (v.frate != null) return v.frate;
    if (v.maf == null) return null;
    // Estado 4 = lazo abierto por carga alta O corte por desaceleración. Con poco aire por vuelta es corte: no se inyecta.
    if (v.fs === 4 && v.speed > 10 && v.maf * 60 / v.rpm < 0.9) return 0;
    const e = Math.min(1, Math.max(0, (v.eth || 0) / 100)), afr = 14.7 - 5.7 * e, dens = 745 + 44 * e;
    const lam = v.lam > 0.6 && v.lam < 1.4 ? v.lam : 1;
    return v.maf / (afr * lam) * 3600 / dens;
  }
  const blank = () => ({km:0, L:0, s:0, idleS:0, idleL:0, fastS:0, over:0, hard:0, brake:0, tft:0, tn:0, ect0:null, ectMax:null, at:Date.now()});
  class Trip {
    constructor(d) { this.d = {...blank(), ...d}; this.p = null; this.q = null; }
    // Integra entre dos muestras seguidas. Un hueco de más de 5 s no se cuenta: mejor perderlo que suponerlo.
    add(t, v) {
      const r = rate(v), d = this.d, p = this.p; if (r == null || v.speed == null) { this.p = null; return null; }
      this.p = {t, r, v:v.speed}; const dt = p ? (t - p.t) / 1000 : 0, out = {km:0, L:0};
      if (dt > 0 && dt <= 5) {
        out.km = (p.v + v.speed) / 2 * dt / 3600; out.L = (p.r + r) / 2 * dt / 3600;
        d.km += out.km; d.L += out.L; d.s += dt;
        if (v.speed < 1 && v.rpm > 400) { d.idleS += dt; d.idleL += out.L; }
        if (v.speed > 97) { d.fastS += dt; d.over += (v.speed - 97) * dt; }
        if (v.ect > 70 && v.ltft1 != null) { d.tft += (v.ltft1 + (v.ltft2 ?? v.ltft1)) / 2 * dt; d.tn += dt; }
      }
      if (v.ect != null) { d.ect0 ??= v.ect; d.ectMax = Math.max(d.ectMax ?? -40, v.ect); }
      // Acelerón o frenazo: cambio de más de 9 km/h por segundo, medido en ventanas de al menos 1 s
      if (!this.q || t - this.q.t > 5000) this.q = {t, v:v.speed};
      else if (t - this.q.t >= 1000) { const a = (v.speed - this.q.v) / ((t - this.q.t) / 1000); if (a > 9) d.hard++; if (a < -11) d.brake++; this.q = {t, v:v.speed}; }
      return out;
    }
  }
  const eco = (km, L) => km > 0.3 && L > 0 ? km / L : null;

  // Calibra contra la bomba solo si la app midió casi toda la distancia del tanque.
  function calibrate(odoKm, liters, tank) {
    if (!(odoKm >= 150) || !(tank.L > 0) || Math.abs(tank.km / odoKm - 1) > 0.1) return null;
    const f = liters / tank.L; return f > 0.7 && f < 1.4 ? f : null;
  }

  // d = viaje; x = {codes:[...], due:{id:true}, f:factor}. n ordena por litros perdidos; las fallas van primero.
  function advise(d, x) {
    const r = [], add = (n, u, t, txt, src) => r.push({n, u, t, d:txt, src}), L = d.L * x.f, m = d.s / 60;
    const bad = x.codes.filter(c => /^P(030\d|01[37]\d|0101|0106|0128|0087|0420|0430|0741)$/.test(c));
    if (bad.length) add(1e3, 'a', 'Repara primero ' + bad.join(', '), 'Son fallas que afectan la mezcla, el encendido, la temperatura o la transmisión. Ningún hábito compensa eso.', 'Manual, pág. 170: conducir con Check Engine encendida puede bajar el rendimiento');
    if (m > 15 && d.ectMax != null && d.ectMax < 80) add(900, 'a', 'El motor no llega a su temperatura', `En ${Math.round(m)} minutos no pasó de ${Math.round(d.ectMax)} °C. En frío inyecta más gasolina. Revisa nivel de refrigerante y termostato.`, 'Criterio técnico');
    if (d.tn > 120) { const a = d.tft / d.tn; if (Math.abs(a) > 15) add(800, 'a', a > 0 ? 'El motor compensa una mezcla pobre' : 'El motor compensa una mezcla rica', `Ajuste largo promedio de ${a.toFixed(1)}%. ${a > 0 ? 'Limpia el MAF y busca fugas de vacío.' : 'Revisa filtro de aire, purga EVAP e inyectores.'}`, 'Criterio técnico'); }
    if (d.idleS > 180 && d.idleL / d.L > 0.06) add(d.idleL * x.f, 'v', `${(d.idleL * x.f / LBH).toFixed(2)} galones gastados sin moverte`, `Es el ${Math.round(d.idleL / d.L * 100)}% del viaje, en ${Math.round(d.idleS / 60)} minutos parado. Apaga el motor en esperas largas, nunca en el tráfico.`, 'Manual, pág. 33');
    if (d.fastS > 60) { const o = d.over / d.fastS, pc = Math.min(40, o / 8 * 7), loss = L * d.fastS / d.s * pc / 100; add(loss, 'v', `Ibas a ${Math.round(97 + o)} km/h de promedio en tramos rápidos`, `Bajar a 97 km/h en esos tramos mejoraría el rendimiento cerca de ${Math.max(1, Math.round(pc))}%. Usa control de velocidad cuando el camino lo permita.`, 'EPA: cerca de 7% por cada 8 km/h arriba de 97 km/h; manual, pág. 33'); }
    if (d.hard + d.brake >= 4 && d.km > 1 && (d.hard + d.brake) / d.km > 0.15) add(L * 0.1, 'v', `${d.hard} acelerones y ${d.brake} frenazos`, 'Acelera de forma pausada y suelta el acelerador antes: al desacelerar, el motor corta la gasolina.', 'EPA: el manejo brusco cuesta 15 a 30% en carretera; manual, pág. 33');
    if (d.km > 0.5 && d.km < 6 && d.ect0 != null && d.ect0 < 45) add(L * 0.1, 'v', 'Viaje corto con motor frío', 'Combina varias vueltas en una sola salida.', 'Manual, pág. 33');
    for (const [id, t, txt] of [['llantas', 'Llantas: rotación y presión', 'Mide la presión en frío y ajústala a la etiqueta de la puerta.'], ['motor', 'Filtro de aire del motor', 'Revísalo. Pieza A3181C. En este motor, un filtro tapado quita sobre todo potencia.'], ['bujias', 'Bujías', 'Pieza 41-114, calibración 0.95 a 1.10 mm. Gastadas causan fallas de encendido y consumo.'], ['aceite', 'Aceite del motor', 'Usa dexos1 0W-20: uno más espeso aumenta el consumo.']])
      if (x.due[id]) add(0.001, 'a', t, txt + ' Regístralo en Servicio cuando lo hagas.', 'Servicio vencido o sin registro');
    return r.sort((a, b) => b.n - a.n);
  }
  /* Tanque y tanqueos parciales */
  const TANK = 98.4 / LBH;                                 // galones, manual del propietario
  const niv = f => f.niv ?? 100;                           // los tanqueos viejos se anotaban con el tanque lleno
  const duda = f => niv(f) === 100 ? .02 : f.src === 's' ? .03 : f.pend ? .07 : .05;
  // F: tanqueos, el más nuevo primero. Gastado = lo que echaste, más lo que bajó el nivel (o menos lo que subió).
  function bomba(F) {
    if (F.length < 2) return null; const a = F[0], z = F[F.length - 1], km = a.odo - z.odo;
    if ([a, z].some(f => f.pend && f.niv == null)) return null; // falta que el sensor diga el nivel
    const gal = F.slice(0, -1).reduce((s, x) => s + x.gal, 0) + (niv(z) - niv(a)) / 100 * TANK;
    if (!(km > 0) || !(gal > 0)) return {raro:true};
    const kml = km / (gal * LBH), err = Math.hypot(duda(a), duda(z), ...F.slice(0, -1).map(f => f.est ? .05 : 0)) * TANK / gal; // est: galones según el sensor
    return {kml, gal, km, err, n:F.length - 1, raro:kml < 1.7 || kml > 14};
  }
  // Kilómetros por día según las fechas en que se conoce el odómetro. P: [{t: ms, km}]
  function uso(P) {
    P = P.filter(p => p.t > 0 && p.km > 0).sort((a, b) => a.t - b.t || a.km - b.km); if (P.length < 2) return null;
    const z = P[P.length - 1], a = P.filter(p => z.t - p.t >= 7 * 864e5).pop(); if (!a || z.km <= a.km) return null;
    return (z.km - a.km) / ((z.t - a.t) / 864e5);
  }
  // Parte de la gasolina que se pudo ahorrar en estos viajes con otra forma de manejar.
  function evitable(V) {
    const L = V.reduce((s, d) => s + d.L, 0); if (!(L > 0)) return 0;
    return Math.min(.35, V.reduce((s, d) => s + habitos(d).reduce((q, a) => q + a.n, 0), 0) / L);
  }
  const habitos = d => advise({...blank(), ...d}, {codes:[], due:{}, f:1}).filter(a => a.n > .01 && a.n < 500);
  const sample = () => ({...blank(), km:18.4, L:2.92, s:2520, idleS:660, idleL:0.41, fastS:300, over:3300, hard:9, brake:6, tft:4.3 * 2300, tn:2300, ect0:34, ectMax:96});
  // Precios de la semana del 26 de diciembre de 2026 (MICM). El dueño los actualiza en la app.
  const GAS = {premium:362.10, regular:317.50, at:'2026-12-26'};
  return {TANK, bomba, uso, evitable, habitos, sample, GAS, rate, Trip, blank, eco, kml, EPA, calibrate, advise, KMI, GAL:LBH};
})();
if (typeof module !== 'undefined') module.exports = Fuel;
