// Modo avanzado: rangos de referencia por estado del motor, veredicto de cada señal y qué revisar.
// src: M manual del propietario, G especificación o boletín de GM, O orientativo (práctica de diagnóstico, no de GM).
const Experto = (() => {
  const SRC = {M:'Manual del propietario', G:'Dato de GM', O:'Orientativo, no es un límite de GM'};
  const EST = {off:'motor apagado', cold:'calentando', idle:'ralentí, caliente', hi:'acelerado estacionado, caliente', drive:'en marcha', no:'sin datos'};
  function estado(v) {
    if (v.rpm == null) return 'no'; if (v.rpm < 300) return 'off';
    if (v.ect != null && v.ect < 80) return 'cold';
    if (v.speed > 3) return 'drive'; return v.rpm < 1100 ? 'idle' : v.rpm > 1800 && v.rpm < 3200 ? 'hi' : 'drive';
  }
  const all = (min, max, o) => ({off:null, cold:null, idle:[min, max], hi:[min, max], drive:[min, max], ...o});
  // r: [mínimo, máximo] normal por estado; peligro: [bajo, alto]; esc: extremos de la barra
  const S = {
    ect:{g:'Enfriamiento', src:'O', r:all(85, 110), tol:[80, null], peligro:[null, 118], esc:[20, 130], nota:'Calentando no se juzga. Tras 15 minutos de marcha debe pasar de 85 °C.', page:165,
      low:['El motor no llega a su temperatura', ['Si sigue baja después de 15 minutos manejando, sospecha del termostato abierto. Sube el consumo.']],
      high:['El motor va demasiado caliente', ['Baja la carga y apaga el aire. Si sigue subiendo, detente y apaga el motor.','En frío, revisa el nivel del tanque de compensación.','Comprueba que los dos ventiladores enciendan.']], part:'refrigerante'},
    oil:{g:'Enfriamiento', src:'O', r:all(75, 125), tol:[40, 135], peligro:[null, 140], esc:[20, 150], low:['Aceite aún frío',['Es normal en trayectos cortos. Si siempre es así, el aceite se ensucia antes.']], high:['Aceite demasiado caliente',['Baja la carga y revisa el nivel cuando te detengas.']], part:'varilla'},
    tft:{g:'Transmisión', src:'M', r:all(71, 93), tol:[null, 110], peligro:[null, 125], esc:[20, 140], page:373, nota:'El manual da 71 a 93 °C como temperatura normal de operación. En tapones o subidas puede pasar un poco de 93 °C sin que haya daño.',
      low:['Transmisión fría todavía',['Normal al inicio. El nivel exacto se mide entre 71 y 93 °C.']],
      high:['Transmisión por encima de lo normal',['Entre 93 y 110 °C: vigila, es común en tapones.','Más de 110 °C: baja la velocidad o la carga y deja que enfríe.','Si se repite, revisa nivel, enfriador y válvula térmica.']], part:'transmision'},
    volt:{g:'Eléctrico', src:'G', r:{off:[12.2, 13], cold:[12.2, 15.5], idle:[12.2, 15.5], hi:[12.2, 15.5], drive:[12.2, 15.5]}, peligro:[11, 16], tol:[12, 15.7], esc:[10, 17], page:166, nota:'GM varía la carga a propósito entre unos 11.5 y 15.5 V. Una baja breve es normal; sostenida bajo 12.2 V no.',
      low:['Voltaje bajo',['Con motor encendido: revisa banda, alternador y bornes.','Con motor apagado: carga la batería y repite la prueba de batería en Códigos.']], high:['Voltaje alto',['Puede dañar módulos. Haz revisar el alternador.']], part:'bateria'},
    oilp:{g:'Motor', src:'G', r:{off:null, cold:null, idle:[100, 550], hi:[207, 550], drive:[100, 550]}, peligro:[70, null], tol:[null, 600], esc:[0, 700], page:165, nota:'Mínimos de GM en caliente: 152 kPa a 1,000 rpm; 207 kPa a 2,000 rpm; 228 kPa a 4,000 rpm. En ralentí, bajo 1,000 rpm, el límite es orientativo.',
      low:['Presión de aceite baja',['Confirma con el indicador del tablero. Si coincide, apaga el motor.','Revisa el nivel con la varilla.','Si el nivel está bien, no la manejes hasta medir la presión con manómetro.']], high:['Presión de aceite alta',['Común con aceite frío. En caliente, confirma que sea 0W-20 y revisa el sensor.']], part:'varilla'},
    rpm:{g:'Motor', src:'O', r:{idle:[480, 800]}, tol:[450, 950], esc:[0, 6000], low:['Ralentí bajo o inestable',['Limpia el cuerpo de aceleración y busca códigos P0300 a P0308.']], high:['Ralentí alto',['Con el aire encendido sube un poco. Si no, busca una entrada de aire o una purga abierta.']], part:'cuerpo'},
    map:{g:'Motor', src:'O', r:{idle:[25, 45]}, tol:[22, 50], esc:[10, 110], nota:'En ralentí mide el vacío del múltiple. Al acelerar sube hasta cerca de la presión barométrica.', low:['Vacío mayor de lo normal',['Repite en ralentí, sin cargas.']], high:['Poco vacío en ralentí',['Apaga el aire y repite.','Si sigue alto: fuga de vacío, falla de encendido, compresión baja o escape tapado.']], part:'admision'},
    load:{g:'Motor', src:'O', r:{idle:[12, 35]}, tol:[8, 45], esc:[0, 100], low:['Carga baja',['Repite en ralentí estable.']], high:['Carga alta para ralentí',['Apaga aire y luces y repite. Compara con la presión del múltiple.']]},
    tps:{g:'Motor', src:'O', r:{idle:[8, 25]}, tol:[5, 30], esc:[0, 100], nota:'La mariposa es electrónica: en ralentí no marca cero.', low:['Mariposa muy cerrada',['Busca códigos P2101 o P2135.']], high:['Mariposa abierta en ralentí',['El cuerpo de aceleración puede estar sucio.']], part:'cuerpo'},
    iat:{g:'Motor', src:'O', r:all(10, 65), tol:[5, 75], esc:[0, 100], low:['Aire muy frío para el clima',['Revisa el conector del sensor MAF, que incluye esta lectura.']], high:['Aire de admisión muy caliente',['Normal parado al sol. En marcha debe bajar cerca de la temperatura exterior.','Comprueba que la caja del filtro esté bien cerrada.']], part:'maf'},
    baro:{g:'Motor', src:'O', r:{off:[85, 104], cold:[85, 104], idle:[85, 104], hi:[85, 104], drive:[85, 104]}, esc:[70, 110], tol:[83, 106], nota:'En Santo Domingo, casi al nivel del mar, ronda 100 kPa. En Constanza baja a unos 88 kPa.', low:['Barométrica baja',['Si estás en la costa, el sensor lee mal.']], high:['Barométrica alta',['El sensor lee mal.']]},
    maf:{g:'Combustible', src:'O', r:{idle:[4, 9], hi:[15, 32]}, tol:{idle:[3.5, 11], hi:[13, 36]}, esc:[0, 60], nota:'Depende de las revoluciones: úsalo solo en ralentí o a 2,500 rpm estacionado.', low:['Entra menos aire medido de lo esperado',['Limpia el MAF con su limpiador especial.','Revisa el ducto entre filtro y motor: aire que entra después del sensor no se mide.']], high:['Mide más aire de lo esperado',['Apaga el aire acondicionado y repite.','Limpia el MAF: si exagera el aire, el motor echa gasolina de más.']], part:'maf'},
    rail:{g:'Combustible', src:'O', r:{idle:[3400, 5500], hi:[3400, 16000], drive:[3400, 17500]}, peligro:[2000, 19000], tol:{idle:[3000, 6500], hi:[3000, 17000], drive:[3000, 18000]}, esc:[0, 20000], low:['Presión de inyección baja',['Busca P0087. Revisa primero la bomba del tanque y luego la de alta presión.']], high:['Presión de inyección alta',['En ralentí caliente puede enriquecer la mezcla. Revisa la válvula de la bomba de alta presión.']], part:'bombaalta'},
    lam:{g:'Combustible', src:'O', r:{idle:[.97, 1.03]}, tol:[.93, 1.07], esc:[.7, 1.3], nota:'Es la mezcla que pide la computadora: 1.00 es la ideal. Al acelerar a fondo baja a propósito.', low:['La computadora pide mezcla rica',['Normal al acelerar o calentando.']], high:['La computadora pide mezcla pobre',['Normal al soltar el acelerador.']]},
    fuel:{g:'Combustible', src:'O', r:{off:[15, 100], cold:[15, 100], idle:[15, 100], hi:[15, 100], drive:[15, 100]}, esc:[0, 100], low:['Poca gasolina',['No la dejes bajar de un cuarto: el combustible enfría la bomba.']], high:['Tanque lleno',[]]},
    eth:{g:'Combustible', src:'O', r:{off:[0, 15], cold:[0, 15], idle:[0, 15], hi:[0, 15], drive:[0, 15]}, esc:[0, 100], low:['',[]], high:['Mucho etanol estimado',['Si no usas E85, la computadora puede estar confundiendo una mezcla rica o pobre con alcohol.']]},
  };
  for (const [i, lado] of [[1, 'conductor'], [2, 'pasajero']]) {
    const both = {g:'Combustible', src:'O', esc:[-30, 30], r:all(-10, 10), tol:[-15, 15], part:'purga', nota:`Banco ${i}: lado del ${lado}. Negativo: la computadora quita gasolina. Positivo: agrega. Entre 10 y 15 % la computadora lo compensa: obsérvalo, sin urgencia. Es un criterio práctico, no un límite de GM.`};
    S['ltft' + i] = {...both, peligro:[-20, 20], low:[`Sobra gasolina en el banco ${i}`,['Haz la prueba de mezcla de abajo: dice hacia dónde buscar.','Revisa que el aceite no huela a gasolina.','Prueba la válvula de purga.']], high:[`Falta gasolina o entra aire, banco ${i}`,['Busca una fuga de vacío o de escape de ese lado.','Limpia el MAF.','Si pasa en los dos bancos, mide la presión de combustible.']]};
    S['stft' + i] = {...both, tol:[-20, 20], nota:`Banco ${i}: lado del ${lado}. Se mueve todo el tiempo; solo importa si se queda lejos de 0.`, low:['Está quitando gasolina ahora',['Este valor se mueve todo el tiempo. Importa si se queda ahí.']], high:['Está agregando gasolina ahora',['Este valor se mueve todo el tiempo. Importa si se queda ahí.']]};
  }
  const ORDEN = ['ltft1','ltft2','stft1','stft2','maf','rail','lam','fuel','eth','ect','oil','rpm','oilp','map','load','tps','iat','baro','tft','volt'];
  const GRUPOS = ['Combustible','Enfriamiento','Motor','Transmisión','Eléctrico'];

  function rango(k, v) {
    const s = S[k]; if (!s) return null; const e = estado(v); let r = s.r[e] || null;
    if (r && k === 'oilp' && v.rpm >= 1000) { const x = Math.min(4000, v.rpm), m = x < 2000 ? 152 + (x - 1000) * .055 : 207 + (x - 2000) * .0105; r = [Math.round(m), r[1]]; }
    return r;
  }
  // c: v dentro, a fuera, r peligro, n sin juicio. tol: fuera de lo normal pero tolerable, se muestra sin avisar
  const tolera = (k, e) => { const m = S[k].tol; return Array.isArray(m) ? m : m?.[e]; };
  // Calor y presión de aceite peligrosa avisan al instante; lo demás espera a mantenerse.
  const urge = (k, c) => ['ect', 'oil', 'tft'].includes(k) || (k === 'oilp' && c === 'r');
  function juicio(k, v) {
    const s = S[k], x = v[k]; if (!s || x == null) return {c:'n', t:'Sin dato'};
    const [pl, ph] = s.peligro || [], e = estado(v), r = rango(k, v);
    const run = e !== 'off' && e !== 'no';
    if (ph != null && x >= ph) return {c:'r', d:'high', t:'Peligro, alto'};
    if (pl != null && x <= pl && (r || k !== 'oilp') && run) return {c:'r', d:'low', t:'Peligro, bajo'};
    if (!r) return {c:'n', t:e === 'cold' ? 'Calentando' : e === 'off' ? 'Motor apagado' : 'Mídelo en ralentí'};
    if (k === 'tft' && x < r[0]) return {c:'n', t:'Calentando'};
    const m = tolera(k, e); // null en un lado: ahí no hay margen, manda el límite normal
    if (m && (x < r[0] ? m[0] != null && x >= m[0] : x > r[1] && m[1] != null && x <= m[1])) return {c:'v', tol:1, t:'Tolerable, observar'};
    if (x < r[0]) return {c:'a', d:'low', t:'Fuera, bajo'}; if (x > r[1]) return {c:'a', d:'high', t:'Fuera, alto'};
    return {c:'v', t:'Dentro'};
  }
  const MIX = {
    rico:'Sobra gasolina en los dos bancos', pobre:'Falta gasolina o entra aire en los dos bancos'
  };
  // Hallazgos que cruzan varias señales, el más importante primero.
  function hallazgos(v) {
    const H = [], add = (c, t, d, haz, part, ya, k) => H.push({c, t, d, haz:haz || [], part, ya, k});
    for (const k of ORDEN) { const j = juicio(k, v); if ((j.c === 'r' || j.c === 'a') && !/tft\d|eth/.test(k)) { const [t, haz] = S[k][j.d]; add(j.c, t, '', haz, S[k].part, urge(k, j.c), k); } }
    if (v.fs === 8 || v.fs === 16) add('a', v.fs === 8 ? 'La computadora no controla la mezcla' : 'Un sensor de oxígeno falla', 'Escanea: debe haber un código de sensor o de mezcla.', [], 'o2');
    const L = [v.ltft1, v.ltft2], n = x => (x > 0 ? '+' : '') + x.toFixed(1) + ' %';
    if (L.every(x => x != null) && !['off', 'no'].includes(estado(v))) {
      const [a, b] = L, txt = `Conductor ${n(a)}, pasajero ${n(b)}.`, bad = L.some(x => Math.abs(x) > S.ltft1.tol[1]), c = L.some(x => Math.abs(x) >= 20) ? 'r' : 'a';
      if (bad && a < -5 && b < -5) add(c, MIX.rico, txt + ' Una causa común pesa más que un sensor de un solo lado.', ['Haz la prueba de mezcla para separar purga o goteo de un error del MAF o de presión.','Revisa la varilla: nivel alto u olor a gasolina apunta a la bomba de alta o a un inyector.','Prueba la válvula de purga antes de comprar piezas.'], 'purga');
      else if (bad && a > 5 && b > 5) add(c, MIX.pobre, txt, ['Limpia el MAF y revisa el ducto de aire.','Busca fugas de vacío en el múltiple.','Mide la presión de combustible.'], 'maf');
      else if (bad) { const i = Math.abs(a) > Math.abs(b) ? 1 : 2, x = L[i - 1]; add(c, `Mezcla ${x < 0 ? 'rica' : 'pobre'} solo en el banco ${i}`, txt, x < 0 ? ['Sospecha un inyector que gotea o el sensor de oxígeno delantero de ese lado.'] : ['Busca una fuga de escape o de vacío de ese lado: tornillos rotos del múltiple son comunes en este motor.'], x < 0 ? 'inyectores' : 'escape'); }
      else if (Math.abs(a - b) > 10) add('a', 'Los dos bancos no se parecen', txt + ' Lo normal es menos de 10 puntos de diferencia.', ['Repite en caliente. Si sigue, compara los sensores de oxígeno delanteros.'], 'o2');
    }
    if (estado(v) === 'idle' && v.maf && v.map) { // aire calculado por revoluciones y presión, llenado de 55 a 95 %
      const t = 5.328 * v.rpm / 120 * v.map / (0.287 * ((v.iat ?? 40) + 273)), q = v.maf / t;
      if (q > 1.1) add('a', 'El MAF mide más aire del que cabe', `Mide ${v.maf.toFixed(1)} g/s; por revoluciones y presión caben unos ${t.toFixed(1)}.`, ['Limpia el MAF y repite.'], 'maf');
    }
    const w = {r:0, a:1}; return H.sort((x, y) => w[x.c] - w[y.c] || (Object.values(MIX).includes(y.t) - Object.values(MIX).includes(x.t)));
  }
  // Prueba de mezcla: promedio en ralentí contra 2,500 rpm.
  function mezcla(lo, hi) {
    const m = o => (o.ltft1 + o.stft1 + o.ltft2 + o.stft2) / 2, a = m(lo), b = m(hi); // corto + largo, promedio de los dos bancos
    const f = x => (x > 0 ? '+' : '') + x.toFixed(1) + ' %', t = `Ralentí ${f(a)}, 2,500 rpm ${f(b)} (promedio de los dos bancos).`;
    if (Math.abs(a) <= 10 && Math.abs(b) <= 10) return {c:'v', t:'Mezcla dentro de lo normal', d:t, haz:[]};
    if (a < -10 && b > a / 2) return {c:'a', t:'Rica en ralentí y mejora al acelerar', d:t + ' Apunta a algo que entra en cantidad fija.', haz:['Válvula de purga que no cierra.','Inyector que gotea.','Gasolina en el aceite: sus vapores entran por el PCV.'], part:'purga'};
    if (a < 0 && b < -10) return {c:'a', t:'Rica en ralentí y al acelerar', d:t + ' Apunta a una medición equivocada o a demasiada presión.', haz:['MAF sucio o que mide de más.','Presión de combustible alta.','Sensores de oxígeno delanteros.'], part:'maf'};
    if (a > 10 && b < a / 2) return {c:'a', t:'Pobre en ralentí y mejora al acelerar', d:t + ' Apunta a una fuga de vacío.', haz:['Juntas del múltiple de admisión.','Mangueras de vacío y PCV.'], part:'admision'};
    if (b > 10) return {c:'a', t:'Pobre al acelerar', d:t + ' Apunta a falta de combustible o a un MAF sucio.', haz:['Limpia el MAF.','Mide la presión de la bomba del tanque.'], part:'maf'};
    return {c:'a', t:'Mezcla fuera de lo normal, sin patrón claro', d:t, haz:['Repite la prueba con el motor a más de 85 °C.']};
  }
  const TXT = {'°F':x => (x - 32) / 1.8, mph:x => x * 1.609344, psi:x => x * 6.895, mi:x => x * 1.609344};
  // Lee el texto de "Copiar lectura".
  function leer(txt, SIG) {
    const v = {}, by = Object.fromEntries(Object.entries(SIG).map(([k, s]) => [s.name.toLowerCase(), k]));
    for (const l of txt.split('\n')) { const m = l.trim().match(/^([^:]{3,40}):\s*([-−–]?\d[\d.,]*)\s*(\S*)/); const k = m && by[m[1].toLowerCase()]; if (k) { const x = parseFloat(m[2].replace(/[−–]/, '-').replace(/,/g, '')); if (Number.isFinite(x)) v[k] = TXT[m[3]] ? TXT[m[3]](x) : x; } }
    const g = n => (txt.match(new RegExp('^' + n + ': (.*)$', 'm')) || [])[1], cod = s => [...new Set((s || '').match(/\b[PCBU][0-9A-F]{4}\b/g) || [])], c = g('Guardados') == null ? null : {s:cod(g('Guardados')), p:cod(g('Pendientes')), m:cod(g('Permanentes'))};
    return Object.keys(v).length >= 3 ? {vals:v, c, at:(txt.match(/·\s*([^\n]+)/) || [])[1]?.slice(0, 40) || '', txt:txt.split(/\n\s*Conexión:/)[0].slice(0, 3000)} : null;
  }
  return {urge, S, SRC, EST, ORDEN, GRUPOS, estado, rango, juicio, hallazgos, mezcla, leer};
})();
if (typeof module !== 'undefined') module.exports = Experto;
