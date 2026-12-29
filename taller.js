// Dónde está cada pieza, diagramas propios y búsqueda en el manual del propietario.
const Taller = (() => {
  // Vista de frente a la camioneta, como la lámina de la pág. 366: a la izquierda queda el lado del pasajero.
  const M = {
    bateria:['Batería','<rect x="26" y="88" width="68" height="46" rx="4"/>',60,80], refrigerante:['Tanque de refrigerante','<circle cx="78" cy="166" r="13"/>',78,152],
    filtro:['Filtro de aire','<rect x="18" y="196" width="78" height="66" rx="4"/>',57,190], maf:['Sensor MAF','<rect x="100" y="216" width="16" height="26" rx="2"/>',108,210],
    transmision:['Varilla de transmisión','<circle cx="112" cy="104" r="8"/>',112,90], admision:['Múltiple de admisión','<rect x="172" y="76" width="56" height="118" rx="10"/>',200,70],
    cuerpo:['Cuerpo de aceleración','<circle cx="200" cy="212" r="15"/>',200,244], purga:['Válvula de purga','<rect x="219" y="200" width="20" height="13" rx="3"/>',262,226],
    bombaalta:['Bomba de alta, debajo del múltiple','<rect x="184" y="112" width="32" height="36" rx="4" stroke-dasharray="4 3"/>',200,64], b2:['Banco 2, pasajero','<rect x="126" y="80" width="38" height="122" rx="6"/>',145,72], b1:['Banco 1, conductor','<rect x="236" y="80" width="38" height="122" rx="6"/>',255,72],
    tapaaceite:['Tapón de aceite','<circle cx="286" cy="152" r="9"/>',300,176], varilla:['Varilla de aceite','<circle cx="292" cy="118" r="7"/>',300,104], frenos:['Líquido de frenos','<rect x="308" y="84" width="32" height="42" rx="6"/>',324,78],
    fusibles:['Fusibles','<rect x="334" y="136" width="50" height="50" rx="4"/>',352,202], lavavidrios:['Lavavidrios','<circle cx="326" cy="250" r="9"/>',326,236],
  };
  const fr = (svg, cap, lab) => `<figure><svg viewBox="0 0 400 ${svg[0]}" role="img" aria-label="${lab}">${svg[1]}</svg><figcaption>${cap}</figcaption></figure>`;
  const tx = (x, y, t, o = '') => `<text x="${x}" y="${y}" text-anchor="middle" font-size="12" fill="currentColor" ${o}>${t}</text>`;
  function motor(hi) {
    const on = [].concat(hi || []), order = Object.entries(M).sort((a, b) => on.includes(a[0]) - on.includes(b[0]));
    let s = '<path d="M8 50Q200 14 392 50V278Q200 300 8 278Z" fill="none" stroke="currentColor" opacity=".45"/><path d="M96 230H186" stroke="currentColor" stroke-width="20" opacity=".13"/>';
    s += order.map(([k, [, d]]) => on.includes(k) ? `<g fill="var(--org)" fill-opacity=".45" stroke="var(--org)" stroke-width="3">${d}</g>` : `<g fill="currentColor" fill-opacity=".06" stroke="currentColor" stroke-opacity=".6">${d}</g>`).join('');
    for (let i = 0; i < 4; i++) s += tx(145, 191 - i * 28, 2 + i * 2) + tx(255, 191 - i * 28, 1 + i * 2);
    s += on.filter(k => M[k]).map(k => tx(Math.min(318, Math.max(82, M[k][2])), M[k][3], M[k][0], 'font-weight="700" style="paint-order:stroke" stroke="var(--bg)" stroke-width="4"')).join('');
    return fr([330, s + tx(66, 312, 'Lado del pasajero') + tx(334, 312, 'Lado del conductor') + tx(200, 312, '▼ Frente')], 'Esquema aproximado visto de pie frente a la camioneta. Los números son los cilindros.', 'Compartimiento del motor' + (on.length ? ': ' + on.map(k => M[k]?.[0]).join(', ') : ''));
  }
  function escape(hi) {
    const on = [].concat(hi || []), c = k => on.includes(k) ? 'fill="var(--org)" fill-opacity=".5" stroke="var(--org)" stroke-width="3"' : 'fill="currentColor" fill-opacity=".06" stroke="currentColor"';
    const row = (y, b, n, l) => tx(46, y + 4, 'Banco ' + b) + tx(46, y + 20, l) + `<path d="M84 ${y}H290L320 105" fill="none" stroke="currentColor" stroke-width="8" opacity=".25"/><circle cx="120" cy="${y}" r="9" ${c('s1')}/><rect x="152" y="${y - 16}" width="72" height="32" rx="14" ${c('cat')}/><circle cx="256" cy="${y}" r="9" ${c('s2')}/>` + tx(120, y - 18, 'Sensor 1') + tx(188, y + 4, 'Catalizador') + tx(256, y - 18, 'Sensor 2');
    return fr([200, row(55, 1, 0, 'conductor') + row(150, 2, 0, 'pasajero') + '<path d="M320 105H392" stroke="currentColor" stroke-width="10" opacity=".25"/>' + tx(352, 92, 'Al silenciador')], 'El sensor 1 ajusta la mezcla. El sensor 2 vigila el catalizador. Algunas versiones llevan un tercer catalizador que aquí no se dibuja.', 'Escape con sensores de oxígeno y catalizadores');
  }
  function purga() {
    const box = (x, t, u, h) => `<rect x="${x}" y="50" width="78" height="50" rx="6" ${h ? 'fill="var(--org)" fill-opacity=".5" stroke="var(--org)" stroke-width="3"' : 'fill="currentColor" fill-opacity=".06" stroke="currentColor"'}/>` + tx(x + 39, 72, t) + tx(x + 39, 88, u);
    const ar = x => `<path d="M${x} 75h20" stroke="currentColor" stroke-width="2"/><path d="M${x + 26} 75l-8-5v10z" fill="currentColor"/>`;
    return fr([140, box(4, 'Tanque', 'vapores') + ar(83) + box(110, 'Cánister', 'los guarda') + ar(189) + box(216, 'Válvula', 'de purga', 1) + ar(295) + box(322 - 4, 'Múltiple', 'los quema') + tx(255, 34, 'Aquí se traba', 'font-weight="700"') + tx(200, 126, 'Si no cierra, siempre entran vapores: mezcla rica en ralentí.')], 'Recorrido de los vapores de gasolina (sistema EVAP).', 'La válvula de purga controla los vapores que van del cánister al múltiple');
  }
  const FIG = {motor, escape, purga};
  const fig = (n, hi) => FIG[n] ? FIG[n](hi) : '';

  // p: páginas impresas del manual. Sin página: no lo cubre el manual del propietario (g: conocimiento general).
  const P = [
    {id:'compartimiento', t:'Vista general del motor', s:'cofre capo bonete compartimiento donde esta todo', w:'La lámina del manual numera batería, líquidos, filtro, varillas y fusibles.', h:[], p:[366, 367], f:['motor']},
    {id:'cofre', t:'Abrir el cofre', s:'cofre capo bonete abrir palanca', w:'La palanca está dentro de la cabina, y el seguro bajo el borde del cofre, cerca del centro.', h:['Jala la palanca interior.','Empuja el seguro a la derecha y levanta.'], p:[364, 365]},
    {id:'varilla', t:'Varilla y nivel de aceite del motor', s:'aceite motor nivel medir varilla revisar', w:'Lado del conductor, junto al motor. El mango es un aro.', h:['Terreno nivelado. Apaga el motor y espera unos minutos.','Limpia la varilla, métela hasta el fondo y léela con la punta hacia abajo.','Debe quedar en la zona cruzada. Si está debajo, agrega 1 L y repite.','Si está por encima o huele a gasolina, no la manejes y haz revisar el motor.'], p:[368, 366], f:['motor','varilla']},
    {id:'tapaaceite', t:'Dónde se echa el aceite', s:'tapon llenar echar agregar aceite motor', w:'Lado del conductor, delante de la varilla.', h:['Usa 0W-20 con sello dexos1.','No pases de la zona cruzada de la varilla.'], p:[367, 369], f:['motor','tapaaceite']},
    {id:'vidaaceite', t:'Reiniciar la vida del aceite', s:'reset resetear reiniciar vida aceite mensaje cambiar pronto', w:'Se hace en el tablero después de cada cambio.', h:['Sigue los pasos de la página 371.'], p:[370, 371]},
    {id:'transmision', t:'Varilla y nivel de la transmisión', s:'transmision caja liquido atf nivel varilla', w:'Atrás del compartimiento, lado del pasajero.', h:['Mide con la transmisión entre 71 y 93 °C: míralo en Revisar.','Limpia la varilla, métela, espera tres segundos y léela por ambos lados.','Debe quedar en la banda HOT. Usa solo DEXRON-VI.'], p:[372, 373, 374], f:['motor','transmision']},
    {id:'filtro', t:'Filtro de aire del motor', s:'filtro aire motor cambiar depurador', w:'Caja negra delante, lado del pasajero.', h:['Motor apagado. Afloja la abrazadera del ducto.','Desconecta el conector eléctrico de la tapa.','Quita los cuatro tornillos, levanta la tapa y saca el filtro.','No lo limpies con agua ni aire comprimido.'], p:[375], f:['motor','filtro']},
    {id:'maf', t:'Sensor de flujo de aire (MAF)', s:'maf sensor flujo masa aire limpiar', w:'En la salida de la caja del filtro de aire, lado del pasajero. Es el conector que el manual manda a soltar para abrir la caja.', h:['Motor apagado. Desconecta y saca el sensor.','Rocíalo solo con limpiador para MAF. No lo toques.','Déjalo secar por completo antes de instalarlo.'], p:[375], g:1, f:['motor','maf']},
    {id:'purga', t:'Válvula de purga EVAP', s:'purga evap vapores solenoide canister gasolina olor mezcla rica', w:'Arriba del motor, junto al cuerpo de aceleración, hacia el lado del conductor.', h:['Motor en ralentí. Suelta de la válvula la manguera que viene del cánister.','Desenchufa el conector: sin corriente debe quedar cerrada.','Pon el dedo en la toma: si succiona, no cierra y hay que cambiarla.','Conecta todo otra vez. La prueba puede dejar un código; no lo confundas con la falla.','Lejos de llamas: son vapores de gasolina.'], p:[], g:1, f:['motor','purga'], f2:['purga']},
    {id:'cuerpo', t:'Cuerpo de aceleración', s:'mariposa throttle cuerpo aceleracion limpiar ralenti', w:'Delante del múltiple de admisión, al final del ducto de aire.', h:['Límpialo con el motor apagado y un paño con limpiador para cuerpo de aceleración.','No empujes la mariposa con los dedos: es electrónica.','El ralentí puede variar unos minutos después.'], p:[], g:1, f:['motor','cuerpo']},
    {id:'admision', t:'Múltiple de admisión y sus juntas', s:'multiple admision manifold junta vacio fuga', w:'La pieza grande sobre el motor, entre los dos bancos.', h:['Una fuga aquí deja la mezcla pobre: ajustes positivos.','Busca silbidos en ralentí. El taller lo confirma con máquina de humo.'], p:[], g:1, f:['motor','admision']},
    {id:'bombaalta', t:'Bomba de alta presión', s:'bomba gasolina combustible alta presion', w:'Debajo del múltiple de admisión. Hay que desmontarlo para llegar.', h:['Trabajo de taller: la línea trabaja a presión muy alta.','Señal de falla interna: el aceite sube de nivel y huele a gasolina.'], p:[], g:1, f:['motor','bombaalta']},
    {id:'inyectores', t:'Inyectores', s:'inyector inyectores gotea combustible', w:'En las culatas, debajo del múltiple, uno por cilindro.', h:['Trabajo de taller. Pide prueba de goteo antes de cambiarlos.'], p:[], g:1, f:['motor',['b1','b2']]},
    {id:'bujias', t:'Bujías y bobinas', s:'bujia bujias bobina bobinas cable encendido cilindro cilindros numero', w:'A los lados del motor, una por cilindro. Impares del lado del conductor, pares del lado del pasajero, contando desde el frente.', h:['Trabaja con el motor frío.','Para probar una bobina, cámbiala con la de otro cilindro y mira si la falla se muda.','Separación: 0.95 a 1.10 mm.'], p:[477], f:['motor',['b1','b2']]},
    {id:'o2', t:'Sensores de oxígeno', s:'sensor sensores oxigeno o2 lambda banco', w:'En el escape. El sensor 1 va antes del catalizador y el 2 después, uno por banco.', h:['Banco 1 es el lado del conductor; banco 2, el del pasajero.','No cambies el sensor solo porque la mezcla esté rica: muchas veces dice la verdad.'], p:[], g:1, f:['escape',['s1','s2']]},
    {id:'escape', t:'Catalizadores y escape', s:'catalizador catalizadores escape multiple fuga mufler', w:'Debajo de la camioneta, después de los múltiples de escape.', h:['Con el motor frío, busca hollín y escucha un tic-tic junto al múltiple.','Los tornillos del múltiple de escape se rompen con frecuencia en este motor.'], p:[], g:1, f:['escape','cat']},
    {id:'refrigerante', t:'Tanque de refrigerante', s:'refrigerante coolant anticongelante agua radiador tanque nivel', w:'Lado del pasajero, detrás de la caja del filtro.', h:['Revisa solo en frío. Nunca abras el tapón caliente.','Usa DEX-COOL 50/50 con agua limpia.'], p:[378, 379], f:['motor','refrigerante']},
    {id:'frenos', t:'Líquido de frenos', s:'liquido freno frenos deposito', w:'Atrás del compartimiento, lado del conductor.', h:['El nivel va entre MIN y MAX.','Si bajó, revisa pastillas y fugas antes de agregar. Usa DOT 3.'], p:[384, 385], f:['motor','frenos']},
    {id:'bateria', t:'Batería', s:'bateria bornes corriente', w:'Lado del pasajero, atrás.', h:['La terminal positiva está bajo una tapa roja.'], p:[386, 449], f:['motor','bateria']},
    {id:'cables', t:'Pasar corriente con cables', s:'cables corriente arrancar encender bateria muerta jumper puente', w:'Usa el positivo de la batería y el punto negativo remoto que marca la lámina.', h:['Sigue el orden exacto del manual. Un cable mal puesto daña módulos.'], p:[447, 448, 449, 450], f:['motor','bateria']},
    {id:'fusibles', t:'Fusibles', s:'fusible fusibles rele breaker caja', w:'Una caja bajo el cofre, lado del conductor, y dos en los extremos del tablero. Hay otra atrás.', h:['Cambia un fusible solo por otro del mismo amperaje.'], p:[399, 400, 403, 405, 407], f:['motor','fusibles']},
    {id:'lavavidrios', t:'Agua del lavavidrios', s:'lavavidrios limpiaparabrisas agua deposito', w:'Delante, lado del conductor.', h:[], p:[382], f:['motor','lavavidrios']},
    {id:'plumas', t:'Cambiar las plumas del limpiaparabrisas', s:'pluma plumas escobilla escobillas limpiavidrio limpiaparabrisas wiper', w:'Delanteras de 55 cm, trasera de 33 cm.', h:['Levanta el brazo y el seguro del centro.','Jala la pluma hacia abajo para soltarla del gancho.','No dejes caer el brazo sin pluma: rompe el cristal.'], p:[392]},
    {id:'faros', t:'Cambiar focos', s:'foco focos bombillo bombilla luz luces faro faros halogeno niebla direccional reversa', w:'Los delanteros se cambian desde el cofre. El faro del pasajero lo manda al taller.', h:['No toques el cristal del foco halógeno con los dedos.'], p:[394, 395, 396, 397, 398]},
    {id:'gato', t:'Gato, repuesta y cambio de goma', s:'goma gomas llanta repuesta refaccion gato cambiar pinchada', w:'La llanta de repuesto va debajo, atrás. Se baja con la manija por un orificio en la defensa.', h:['Terreno firme, freno puesto y ruedas calzadas.','Tuercas a 190 N·m, en cruz.'], p:[435, 436, 437, 438, 439, 440, 441, 442]},
    {id:'presion', t:'Presión de las gomas', s:'goma gomas llanta presion aire psi inflar', w:'La presión correcta está en la etiqueta de la puerta del conductor.', h:['Mide en frío.'], p:[417, 418]},
    {id:'transfer', t:'Caja de transferencia y diferenciales', s:'transferencia transfer diferencial eje 4x4 aceite tapon', w:'Debajo de la camioneta. El manual marca los tapones de llenado y vaciado.', h:['Nivel al borde inferior del tapón de llenado de la caja de transferencia.','Diferencial delantero 75W-90, trasero 75W-85.'], p:[387, 388]},
    {id:'obd', t:'Conector OBD', s:'obd conector escaner dlc puerto adaptador', w:'Debajo del tablero, lado del conductor.', h:['El adaptador debe entrar sin forzarlo.'], p:[171, 360]},
    {id:'checkengine', t:'Luz Check Engine', s:'check engine luz revisar motor testigo mil', w:'En el tablero de instrumentos.', h:['Fija: escanea pronto. Parpadeando: reduce la velocidad y detente.'], p:[169, 170, 171]},
  ];
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const STOP = new Set('que como donde esta estan cual cuales para por con sin del los las una uno unos hay mis tahoe camioneta vehiculo pieza parte hacer hago puedo debo cambiar cambio cambia muestrame quiero ver diagrama manual'.split(' '));
  const SIN = {goma:'llanta', gomas:'llanta', bonete:'cofre', capo:'cofre', guia:'volante', bombillo:'foco', bombilla:'foco', bombillos:'foco', escobilla:'pluma', escobillas:'pluma', wiper:'pluma', limpiavidrio:'limpiaparabrisas', coolant:'refrigerante', anticongelante:'refrigerante', breaker:'fusible', repuesta:'refaccion', gasolina:'combustible', baul:'puerta trasera', parquear:'estacionar', parqueo:'estacionamiento', mufler:'escape', celular:'telefono'};
  const words = q => norm(q).split(/[^a-z0-9]+/).filter(x => (x.length > 2 || /\d/.test(x)) && !STOP.has(x));
  const st = w => w.length > 5 ? w.slice(0, Math.max(5, w.length - 2)) : w;
  function piezas(q) {
    const W = words(q).map(st); if (!W.length) return [];
    return P.map(x => { const T = norm(x.t).split(/\W+/), K = x.s.split(' '); return {x, n:W.reduce((n, w) => n + (T.some(t => t.startsWith(w)) ? 3 : K.some(t => t.startsWith(w)) ? 2 : 0), 0)}; }).filter(r => r.n).sort((a, b) => b.n - a.n).filter((r, i, A) => r.n >= A[0].n * .6).slice(0, 3).map(r => r.x);
  }
  // Manual completo: solo existe en la página privada (manual.js). Aquí se busca por página.
  let man = null, idx = null, cargando = null;
  function cargar() {
    return cargando ||= new Promise(ok => { if (typeof document === 'undefined') return ok(false); const s = document.createElement('script'); s.src = 'manual.js'; s.onload = () => { usar(window.MANUAL); ok(!!man); }; s.onerror = () => guardado().then(ok); document.head.append(s); });
  }
  // Manual cargado por el dueño desde un archivo: 4 bytes con el largo del índice, el índice {m, p:{página:[inicio, largo]}} y las láminas webp.
  let caja = null; const base = (modo, f) => new Promise((ok, no) => { const r = indexedDB.open('manual', 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction('a', modo), q = f(t.objectStore('a')); t.oncomplete = () => { r.result.close(); ok(q?.result); }; t.onerror = t.onabort = () => { r.result.close(); no(t.error || Error('sin espacio')); }; }; });
  async function abre(buf) {
    const n = new DataView(buf).getUint32(0), ini = 4 + n; if (n > 2e7 || ini > buf.byteLength) throw Error('no es el manual'); const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    if (!Array.isArray(j.m?.p) || !Array.isArray(j.m?.fig) || !j.p) throw Error('no es el manual'); caja = {buf, ini, p:j.p}; usar(j.m); return true;
  }
  const guardado = async () => { try { const b = await base('readonly', s => s.get('m')); return b ? await abre(b) : false; } catch { return false; } };
  async function instala(file) { const b = await file.arrayBuffer(); await abre(b); await base('readwrite', s => s.put(b, 'm')); }
  async function quita() { await base('readwrite', s => s.delete('m')); caja = man = idx = null; }
  // Las láminas vienen de 10 en 10 en p/N.js y se piden al mostrarlas.
  const paq = {};
  function lamina(n) { if (caja) { const q = caja.p[n]; return q ? Promise.resolve(URL.createObjectURL(new Blob([new Uint8Array(caja.buf, caja.ini + q[0], q[1])], {type:'image/webp'}))) : Promise.reject(Error('sin lámina')); } const k = Math.floor(n / 10); return (paq[k] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = `p/${k}.js`; s.onload = ok; s.onerror = () => { delete paq[k]; no(Error('sin lámina')); }; document.head.append(s); })).then(() => 'data:image/webp;base64,' + window.PAG[n]); }
  function usar(m) { if (!m) return; man = m; idx = m.p.map(t => { const c = {}; let n = 0; for (const w of norm(t).split(/[^a-z0-9]+/)) if (w.length > 2) { const k = st(SIN[w] || w); c[k] = (c[k] || 0) + 1; n++; } return {c, n, toc:(t.match(/\. \. \./g) || []).length > 5}; }); }
  function buscar(q, max = 6) {
    if (!man) return [];
    const W = [...new Set(words(q).flatMap(w => (SIN[w] || w).split(' ')).map(st))]; if (!W.length) return [];
    const N = idx.length, avg = 260, df = W.map(w => idx.filter(d => d.c[w]).length), sc = new Map(), bump = (i, x) => sc.set(i, (sc.get(i) || 0) + x);
    idx.forEach((d, i) => { if (i < 5 || i > 493) return; let s = 0; W.forEach((w, j) => { const f = d.c[w]; if (f) s += Math.log(1 + (N - df[j] + .5) / (df[j] + .5)) * f * 2.2 / (f + 1.2 * (.25 + .75 * d.n / avg)); }); if (s) bump(i, d.toc ? s * .2 : s); });
    piezas(q).forEach((x, r) => x.p.forEach((n, i) => bump(n, (r ? 2 : 6) - i * .4)));
    return [...sc].sort((a, b) => b[1] - a[1]).slice(0, max).map(([n]) => ({n, t:man.p[n], fig:man.fig.includes(n)}));
  }
  function trozo(t, q) { const W = words(q).map(w => st(SIN[w] || w)), L = t.split('\n'), s = L.map((l, i) => W.filter(w => norm(l).includes(w)).length), i = Math.max(0, s.indexOf(Math.max(...s))); return L.slice(i, i + 5).join(' ').slice(0, 220); }
  const guia = () => P.map(x => `${x.t}: ${x.w} ${x.h.join(' ')}${x.p.length ? ` [págs. ${x.p.join(', ')}]` : ' (no está en el manual del propietario)'}${x.f ? ` figura=${x.f[0]}${x.f[1] ? '/' + [].concat(x.f[1]).join('+') : ''}` : ''}`).join('\n');
  return {P, fig, FIG, M, piezas, buscar, trozo, cargar, usar, lamina, instala, quita, mia:() => !!caja, hay:() => !!man, tieneFig:n => !!man?.fig.includes(n), total:() => man?.p.length || 517, guia};
})();
if (typeof module !== 'undefined') module.exports = Taller;
