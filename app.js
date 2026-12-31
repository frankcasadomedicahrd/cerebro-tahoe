{
const VER = new URL(document.currentScript?.src || 'x:').searchParams.get('v'); // solo en la copia pública, la pone sellar.sh
const $ = i => document.getElementById(i);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mem = {}; // respaldo si el navegador no permite guardar
let touched = () => {};
const store = {
  get(k, d) { try { const v = localStorage.getItem('tahoe.' + k); if (v != null) return JSON.parse(v) ?? d; } catch {} return k in mem ? JSON.parse(mem[k]) ?? d : d; },
  raw(k, v) { const s = JSON.stringify(v); try { localStorage.setItem('tahoe.' + k, s); delete mem[k]; } catch { mem[k] = s; } },
  set(k, v) { this.raw(k, v); touched(k); }
};
const URG = {r:'Detente y revisa', a:'Atender pronto', v:'Puede esperar'};
const grp = o => o <= 1 ? 'Toca ahora' : o < 2 ? 'Pronto' : o < 3 ? 'Más adelante' : 'Solo en uso severo';
const li = a => a.map(x => `<li>${esc(ut(x))}</li>`).join('');
let link = null, demoOn = false, vals = {}, last = null, imperial = store.get('imp', false), session = 0;

// Un solo dueño del adaptador a la vez: el escaneo no se mezcla con la lectura en vivo.
let chain = Promise.resolve();
const lock = f => { const p = chain.catch(() => {}).then(f); chain = p; return p; };

// Todo se guarda en km, °C, kPa y galones. Estas funciones solo cambian lo que se ve y lo que se escribe.
const conv = (v, u) => imperial ? Unidades.conv(v, u) : [v, u];
const ut = t => imperial ? Unidades.texto(t) : t;
const disp = km => Math.round(imperial ? km / Fuel.KMI : km);
const od = km => disp(+km).toLocaleString('es-DO') + (imperial ? ' mi' : ' km');
// Lo escrito a km. Si no se tocó, conserva el valor original para no perder kilómetros al redondear.
const kmIn = (v, orig) => orig && disp(orig) === v ? orig : imperial ? Math.round(v * Fuel.KMI) : v;
const dec = (n, u, d) => n.toFixed(u === 'psi' && Math.abs(n) < 100 ? 1 : d);
const SIG = {...OBD.PIDS, ...OBD.GM};
const DIALS = [['rpm', 0, 6000, 5500], ['speed', 0, 200, 999], ['ect', 40, 130, 110], ['volt', 10, 16, 15.5]];
const TILES = ['oil', 'tft', 'oilp', 'load', 'tps', 'ltft1', 'ltft2', 'stft1', 'stft2', 'map', 'iat', 'maf', 'adv', 'rail', 'baro', 'fuel', 'dist'];

function show(k) {
  const v = vals[k], s = SIG[k]; if (v == null) return ['–', conv(0, s.u)[1]];
  const [n, u] = conv(v, s.u); return [dec(n, u, s.d ?? 0), u];
}
const arco = (a, b, r) => { const pt = f => { const g = (-225 + 270 * f) * Math.PI / 180; return `${(100 + r * Math.cos(g)).toFixed(1)} ${(100 + r * Math.sin(g)).toFixed(1)}`; }; return `M${pt(a)}A${r} ${r} 0 ${b - a > .667 ? 1 : 0} 1 ${pt(b)}`; };
function dial([k, lo, hi, red]) {
  const rf = (red - lo) / (hi - lo); let t = '';
  for (let i = 0; i <= 10; i++) t += `<path d="M100 ${i % 5 ? 21 : 26}V14" stroke="var(--dink)" stroke-width="${i % 5 ? 1.5 : 3}" transform="rotate(${-135 + 27 * i} 100 100)"/>`;
  return `<svg viewBox="0 0 200 200" role="img"><circle cx="100" cy="100" r="98" fill="var(--dial)"/><path class="va" pathLength="100" d="${arco(0, 1, 92)}"/>${rf < 1 ? `<path d="${arco(rf, 1, 92)}" fill="none" stroke="#c4161c" stroke-width="6"/>` : ''}${t}<g class="aguja"><path d="M100 100V30" stroke="#d3161d" stroke-width="5" stroke-linecap="round"/></g><circle cx="100" cy="100" r="9" fill="var(--dink)"/><g text-anchor="middle" fill="var(--dink)"><text x="100" y="146" font-size="36" class="num"></text><text x="100" y="163" font-size="14"></text><text x="100" y="183" font-size="14">${SIG[k].name}</text></g></svg>`;
}
function agujas() {
  const D = $('dials'); if (D.hidden) { D.innerHTML = ''; return; }
  if (!D.children.length) { D.innerHTML = DIALS.map(d => `<div class="dial">${dial(d)}</div>`).join(''); D.getBoundingClientRect(); } // parte de cero y sube hasta el valor
  DIALS.forEach(([k, lo, hi], i) => { const v = vals[k], f = v == null ? 0 : Math.min(1, Math.max(0, (v - lo) / (hi - lo))), [n, u] = show(k), e = D.children[i].firstChild, T = e.querySelectorAll('text'); e.setAttribute('aria-label', `${SIG[k].name}: ${n} ${u}`); T[0].textContent = n; T[1].textContent = u; e.querySelector('.aguja').style.transform = `rotate(${(-135 + 270 * f).toFixed(1)}deg)`; e.querySelector('.va').style.strokeDasharray = `${(f * 100).toFixed(1)} 200`; });
}
function paint() {
  $('dials').hidden = $('vivo').hidden = !link; agujas();
  $('tiles').innerHTML = TILES.filter(k => !link || link.has(k)).map(k => { const [n, u] = show(k); return `<div class="tile"><span>${SIG[k].name}${SIG[k].exp ? ' (GM)' : ''}</span><div class="num">${n} <small>${u}</small></div></div>`; }).join('');
  if (!$('v-consumo').hidden) eco();
  if (!$('v-avanzado').hidden) experto();
  if (!$('v-tablero').hidden) inicio();
  coach();
  const A = link ? firmes('B', Brain.live(asienta(vals))).filter(a => a.u !== 'v') : [], h = A.map(a => `<div class="alert ${a.u}"><div class="wrap"><b>${a.t}</b>${a.d}</div></div>`).join('');
  if (link && !demoOn) suena([...A, ...hall(vals)]);
  if ($('alerts').innerHTML !== h) $('alerts').innerHTML = h; // evita repetir el aviso a lectores de pantalla
}
const cx = t => { $('connect').textContent = t; $('connect2').textContent = t === 'Conectar' ? 'Conectar el adaptador' : t; };
function state(msg) { $('vi-prev').hidden = !!link;
  $('status').textContent = msg || 'Sin conectar'; if (link && !document.body.classList.contains('on') && actual() === 'tablero') scrollTo(0, 0); document.body.classList.toggle('on', !!link); cx(link ? 'Desconectar' : 'Conectar'); $('connect').disabled = false;
  $('start').hidden = !!link; $('otro').hidden = !Transports.puedeVolver(); $('simbar').hidden = !(link && demoOn);
}
function toast(m) { const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = m; document.body.append(d); setTimeout(() => d.remove(), 5000); }

let steps = [], stepAt = 0, busyIo = null;
const step = t => { steps.push(((Date.now() - stepAt) / 1000).toFixed(1) + ' s  ' + t); $('startmsg').textContent = t + '…'; if (visPend) $('vi-msg').textContent = t + '…'; diag(); };
function diag(err) {
  if (err) steps.push(((Date.now() - stepAt) / 1000).toFixed(1) + ' s  FALLO: ' + err);
  $('diag').hidden = !steps.length; $('diagout').textContent = steps.join('\n'); touched.diag?.(steps.join('\n'));
}
async function start(io, demo) {
  disconnect(); const me = ++session; busyIo = io; cx('Cancelar');
  steps = []; stepAt = Date.now(); if (demo) diag(); else { let top = false; try { top = window.top === window; } catch {} steps.push(`Versión: ${VER || 'privada'}`, `Navegador: ${navigator.userAgent}`, `Página ${top ? 'principal' : 'dentro de otra'}; Bluetooth: ${navigator.bluetooth ? Object.getOwnPropertyNames(Object.getPrototypeOf(navigator.bluetooth)).concat(Object.keys(navigator.bluetooth)).join(' ').slice(0, 200) : 'no'}`); } $('status').textContent = 'Conectando…'; $('startmsg').textContent = 'Conectando. Puede tardar unos segundos.';
  const l = new OBD.Link(io);
  try {
    await io.open(s => l.onData(s), m => { if (session === me) { disconnect(); if (demo || !volver()) intro(m || 'Se perdió la conexión.'); } });
    const id = await l.init();
    if (session !== me) { io.close(); return; }
    busyIo = null; if (!demo) { step('Conectado: ' + id); const g = Transports.elegido(); if (g) store.set('ble', g); }
    link = l; demoOn = demo; vals = {}; seen = {}; dur = {}; leida = {}; hist = {}; fase = null; tocado = {}; ultPito = 0; capta = new Huella.Captura(); vela(); last = null; nivS = sube = null; golpe = null; renderScan(); openTrip(); state(demo ? 'Demostración' : 'Conectado'); paint(); if (!demo) readOdo(l); loop(l); if (visPend) { visPend = false; if (!demo) visita(); }
  } catch (e) { l.closed = true; try { io.close(); } catch {} if (session === me) { busyIo = null; if (!demo) diag(e.message); state(); intro(e.message); } }
}
function disconnect() { session++; if (link && !demoOn) flush(); if (link) { link.closed = true; link.io.close(); } link = null; duerme(); nivS = sube = null; vals = {}; if (demoOn) { last = null; renderScan(); } demoOn = false; openTrip(); state(); paint(); }
async function loop(l) {
  const slow = [...DIALS.map(d => d[0]), ...TILES, 'lam', 'eth'].filter(k => !SIG[k].fast); let i = 0, fails = 0;
  while (link === l) {
    const ks = ['rpm', 'speed', l.has('frate') ? 'frate' : 'maf', 'fs', slow[i++ % slow.length]];
    for (const k of ks) {
      if (link !== l) return;
      try { const v = await lock(() => link === l ? l.read(k) : null); if (link !== l) return; if (k === 'rpm' && v >= 300 !== vals.rpm >= 300) for (const x of ['oilp', 'volt', 'map', 'maf', 'rail', 'load', 'tps']) { vals[x] = null; delete hist[x]; } vals[k] = v; toma(k, v); fails = 0; }
      catch (e) { vals[k] = null; if (++fails > 5 && link === l) { const d = demoOn; disconnect(); if (d || !volver()) intro('El adaptador dejó de responder. Vuelve a conectar.'); return; } }
    }
    track(); vistos(); paint(); await new Promise(r => setTimeout(r, 60));
  }
}
const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let visPend = false;
function intro(m) {
  if (visPend && m) { $('vi-msg').textContent = m; if (!pend) visPend = false; }
  $('startmsg').textContent = m || (Transports.isAndroidApp() ? 'Enchufa el adaptador bajo el volante, pon el encendido en ON y pulsa Conectar.'
    : apple ? Transports.hasWebBt() ? 'Enchufa el adaptador bajo el volante, pon el encendido en ON y pulsa Conectar. Debe ser Bluetooth LE.' : 'Safari no permite leer el adaptador. Prueba a abrir esta página en Bluefy, un navegador gratuito con Bluetooth. Todo lo demás funciona aquí.' : Transports.hasWebBt() ? 'Esta versión web puede no tener permiso para usar Bluetooth. La app Android se conecta directo al adaptador.' : 'Este navegador no puede usar Bluetooth. La guía funciona completa; para datos en vivo usa la app Android.');
}

/* Conexión */
function dialog(h) { $('dlgbody').innerHTML = h; if (!$('dlg').open) $('dlg').showModal(); }
const closeBtn = '<button class="small" data-x>Cerrar</button>';
$('dlg').addEventListener('click', e => { if (e.target.closest('[data-x]')) $('dlg').close(); });
$('dlg').addEventListener('close', () => { if (Transports.isAndroidApp()) Native.stopScan(); });
$('connect2').hidden = !(Transports.isAndroidApp() || Transports.hasWebBt()); if ($('connect2').hidden) document.querySelector('.cards').after($('start')); // sin Bluetooth aquí, primero el estado
$('connect2').onclick = () => $('connect').click();
// Si la conexión se cae sin que la cortes, vuelve al mismo adaptador. En segundo plano iPhone detiene la página: se intenta al regresar.
let ausente = false, pend = false, intentos = 0, tVuelve = 0, volviendo = false;
const REINTENTO = {max:6, ms:4000}, dejar = () => { pend = ausente = false; intentos = 0; clearTimeout(tVuelve); };
function volver() {
  if (Transports.isAndroidApp() || !Transports.puedeVolver()) return false;
  pend = true; if (volviendo) return true; clearTimeout(tVuelve);
  if (document.hidden) { intro('Conexión en pausa. Se reconecta al volver a esta pantalla.'); return true; }
  if (intentos >= REINTENTO.max) { dejar(); ausente = true; intro('No encontré tu adaptador. Comprueba que esté enchufado y el vehículo encendido. Lo busco otra vez cuando vuelvas a esta pantalla, o pulsa Conectar.'); return true; }
  intentos++; volviendo = true; (async () => {
    try { await start(Transports.webBluetooth(step, 1, true), false); } finally { volviendo = false; }
    if (link) { dejar(); toast(sonOn() && !listo ? 'Conectado. Toca la pantalla una vez para activar los pitidos.' : 'Conexión recuperada.'); } else if (pend) { if (!document.hidden) intro('No conectó. Reintentando…'); tVuelve = setTimeout(volver, REINTENTO.ms); }
  })(); return true;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !link && !busyIo) { if (pend) { intentos = 0; volver(); } else if (ausente) solo(); } });
// Al abrir la app busca el mismo adaptador, sin lista. Tres intentos: si el vehículo está apagado, no insiste.
async function solo() { const g = store.get('ble', null); if (!g || Transports.isAndroidApp() || !Transports.hasWebBt() || document.hidden) return; if (await Transports.recuerda(g) && !link && !busyIo) { intentos = REINTENTO.max - 3; volver(); } else state(); }
$('otro').onclick = () => { dejar(); if (busyIo) $('connect').onclick(); start(Transports.webBluetooth(step), false); };
$('connect').onclick = () => {
  dejar();
  if (busyIo) { const io = busyIo; busyIo = null; session++; try { io.close(); } catch {} diag('cancelado'); state(); return intro('Conexión cancelada.'); }
  if (link) { disconnect(); return intro(); }
  if (!Transports.isAndroidApp()) { if (Transports.hasWebBt()) return start(Transports.webBluetooth(step, 1, Transports.puedeVolver()), false); if (apple) return dialog('<h2>Datos en vivo en iPhone y iPad</h2><p>Safari no permite que las páginas usen Bluetooth. Instala <b>Bluefy</b>, gratis en la App Store, y abre esta página ahí. El adaptador debe ser Bluetooth LE: los de Wi-Fi y Bluetooth clásico no funcionan desde una página web.</p>' + closeBtn); return dialog('<h2>Falta la app Android</h2><p>Este navegador no puede hablar con el adaptador. Instala el archivo <b>CerebroTahoe.apk</b> en un teléfono Android, o prueba la demostración.</p>' + closeBtn); }
  dialog('<h2>Elige tu adaptador</h2><div class="list"><button class="small" data-c="spp">Bluetooth clásico<br><small>El más común. Empareja antes en Ajustes, PIN 1234 o 0000</small></button><button class="small" data-c="ble">Bluetooth LE<br><small>Adaptadores 4.0 o compatibles con iPhone</small></button><button class="small" data-c="wifi">Wi-Fi<br><small>Conéctate antes a la red del adaptador</small></button></div>' + closeBtn);
};
$('dlgbody').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.c === 'wifi') return dialog(`<h2>Adaptador Wi-Fi</h2><label for="ip">Dirección y puerto</label><input id="ip" value="${esc(store.get('ip', '192.168.0.10:35000'))}"><p><button data-ip>Conectar</button></p>` + closeBtn);
  if ('ip' in b.dataset) { const v = $('ip').value.trim(); if (!/^[\w.-]+:\d{1,5}$/.test(v)) return toast('Escribe la dirección así: 192.168.0.10:35000'); store.set('ip', v); $('dlg').close(); return start(Transports.android('wifi', v), false); }
  if (b.dataset.c) { dialog('<h2>Buscando…</h2><p id="hint"></p><div class="list" id="devs"></div>' + closeBtn); $('hint').textContent = b.dataset.c === 'spp' ? 'Dispositivos emparejados con este teléfono:' : 'Acerca el teléfono al adaptador.'; found = new Set(); window.__dev = addDev(b.dataset.c); window.__devmsg = m => { if ($('hint')) $('hint').textContent = m; }; return Native.devices(b.dataset.c); }
  if (b.dataset.addr) { const {t, addr} = b.dataset; $('dlg').close(); start(Transports.android(t, addr), false); }
});
let found = new Set();
const addDev = t => (name, addr) => { if (found.has(addr) || !$('devs')) return; found.add(addr); const b = document.createElement('button'); b.className = 'small'; b.dataset.t = t; b.dataset.addr = addr; b.textContent = (name || 'Sin nombre') + ' · ' + addr; $('devs').append(b); };
$('demo').onclick = () => start(Transports.demo(), true);
// Lectura completa en texto: datos en vivo, escaneo y detalle de la conexión. Nunca incluye el VIN.
function reading() {
  const live = Object.keys(SIG).filter(k => vals[k] != null).map(k => `${SIG[k].name}: ${show(k).join(' ')}`);
  return [`Lectura Tahoe LTZ${demoOn ? ' (DATOS SIMULADOS)' : ''} · ${new Date().toLocaleString('es-DO')}`, live.length ? live.join('\n') : 'Sin datos en vivo.', last ? report() : 'Sin escaneo de códigos.', steps.length ? 'Conexión:\n' + steps.join('\n') : ''].filter(Boolean).join('\n\n');
}
$('snap').onclick = () => copyText(reading(), 'Valores copiados, sin tu VIN. Pégalos en tu chat con Claude.');
$('diagcopy').onclick = () => copyText(steps.join('\n'), 'Detalle copiado.');
// Cambia toda la app a la vez, también lo que esté a medio escribir en un odómetro.
function unidades(nuevo) {
  const pend = ['f-odo', 'r-km', 'r-next', 'ac-km', 'ac-next'].map(i => [i, +$(i).value ? kmIn(+$(i).value) : 0]); imperial = nuevo;
  pend.forEach(([i, km]) => { if (km) $(i).value = disp(km); });
  const b = $('units'); b.setAttribute('aria-label', imperial ? 'Unidades: millas. Cambiar a kilómetros' : 'Unidades: kilómetros. Cambiar a millas'); [...b.children].forEach((x, i) => x.classList.toggle('on', !!i === imperial));
  document.querySelectorAll('.uo').forEach(x => { x.textContent = imperial ? 'mi' : 'km'; }); pOdo();
  $('tune').innerHTML = KB.tune.map(t => `<div class="item"><h3>${t.t}</h3><p>${ut(t.d)}</p></div>`).join('');
  $('specs').innerHTML = '<tbody>' + KB.specs.map(s => `<tr><td>${s[0]}</td><td>${ut(s[1])}</td></tr>`).join('') + '</tbody>';
  $('ecotips').innerHTML = KB.eco.map(e => `<div class="item"><h3>${e[0]}</h3><p>${ut(e[1])}</p><p class="note">${e[2]}</p></div>`).join('');
  $('umb').value = store.get('umb', 25); symptoms(); maint(); repUi(); escUi(); gasUi(); fillsUi(); tripsUi(); cmpUi(); huellaUi(); if (last) renderScan(); $('code').oninput({target:$('code')}); if (mixD.lo || mixD.hi) mixUi(); mRe(); paint();
}
$('units').onclick = () => { store.set('imp', !imperial); unidades(!imperial); };

/* Escáner */
function codeCard(c, tag, open) {
  const k = Brain.code(c);
  return `<details class="item" ${open ? 'open' : ''}><summary><h3>${esc(c)} · ${esc(k.t)}</h3><span class="tag ${k.known ? k.u : ''}">${k.known ? URG[k.u] : 'Sin ficha'}</span></summary>${tag ? `<p class="note">${tag}</p>` : ''}${k.c.length ? `<b>Causas probables</b><ul>${li(k.c)}</ul>` : ''}<b>Qué hacer</b><ol>${li(k.p)}</ol></details>`;
}
function renderScan() {
  $('clear').hidden = $('copy').hidden = $('ask').hidden = !last; if (!conIA()) $('ask').hidden = true; if (!last) { $('scanout').innerHTML = ''; return; }
  const m = {}; for (const [n, L] of [['Guardado', last.stored], ['Pendiente', last.pending], ['Permanente', last.permanent]]) for (const x of L) (m[x.code] ||= new Set()).add(n);
  const cs = Object.keys(m), r = last.ready, v = last.vin && Brain.vin(last.vin), inc = r ? r.tests.filter(t => !t.ok) : [];
  $('scanmsg').textContent = `${last.demo ? 'Simulado. ' : ''}${cs.length ? cs.length + (cs.length === 1 ? ' código' : ' códigos') : 'Sin códigos de motor ni transmisión'}${r ? ' · Check Engine ' + (r.mil ? 'encendida' : 'apagada') : ''}. Este escaneo no lee bolsas de aire ni todos los códigos de ABS.`;
  $('scanout').innerHTML = Brain.summary(last).map(b => `<div class="brain"><h3>${esc(b.t)}</h3><p>${esc(b.d)}</p></div>`).join('') + cs.map((c, i) => codeCard(c, [...m[c]].join(', '), !i)).join('')
    + (r ? `<div class="item"><h3>Prueba de emisiones</h3><p>${inc.length ? 'Faltan por completar: ' + inc.map(t => t.n).join(', ') + '. Maneja unos días en ciudad y carretera.' : 'Todos los monitores están completos.'}</p></div>` : '')
    + extrasUi(extras(last)) + (last.mon ? '' : '<p class="note">Fallas por cilindro y catalizadores: la Tahoe o el adaptador no los entregó.</p>')
    + (v ? `<div class="item"><h3>VIN</h3><p>${esc(last.vin)}<br>${v}</p></div>` : '');
}
const PASOS = ['Códigos guardados', 'Códigos pendientes', 'Códigos permanentes', 'Luz Check Engine y pruebas de emisiones', 'Identificación del vehículo', 'Valores en vivo', 'Fallas por cilindro y catalizadores', 'Momento en que saltó el código'];
async function escanea(nota, paso) {
  const l = link, s = await lock(() => l.scan(paso, [...Experto.ORDEN, 'speed'])); if (link !== l) return null;
  last = {...s, demo:demoOn, at:new Date().toLocaleString('es-DO')};
  if (!demoOn) { const f = L => [...new Set(L.map(x => x.code))], x = extras(s); guardaEsc(Date.now().toString(36), {d:ahora(new Date()), c:{s:f(s.stored), p:f(s.pending), m:f(s.permanent)}, ...(s.ready ? {mil:s.ready.mil, inc:s.ready.tests.filter(t => !t.ok).map(t => t.n)} : {}), v:s.vals, ...(x ? {x} : {}), ...(odo() ? {km:odo()} : {}), ...(nota ? {n:nota} : {})}); }
  return s;
}
// Lo nuevo del escaneo, en corto, para el historial: fallas por cilindro, catalizadores y foto de la falla.
const extras = s => s.mon || s.foto ? {...(s.mon ? {m:Object.fromEntries(Object.entries(s.mon.mis).map(([c, r]) => [c, [r.n, r.avg]])), k:s.mon.cat.map(c => [c.b, c.pct == null ? null : Math.round(c.pct), c.ok])} : {}), ...(s.foto ? {f:s.foto} : {})} : null;
const LADOB = b => b === 1 ? 'conductor' : 'pasajero';
// Umbrales orientativos: GM no publica cuántas fallas sueltas son normales.
function cilindros(m) {
  const L = Object.entries(m || {}).map(([c, [n, avg]]) => ({c:+c, n:n ?? avg ?? 0})); if (!L.length) return null;
  const T = L.reduce((s, x) => s + x.n, 0), top = [...L].sort((a, b) => b.n - a.n)[0], otros = L.length > 1 ? (T - top.n) / (L.length - 1) : 0;
  if (top.n >= 20 && top.n >= 3 * (otros + 1)) return {L, c:'a', t:`Las fallas se concentran en el cilindro ${top.c}`, d:`${top.n} fallas, contra ${T - top.n} entre todos los demás. Está del lado del ${LADOB(top.c % 2 ? 1 : 2)}, el n.º ${Math.ceil(top.c / 2)} desde el frente.${[1, 4, 6, 7].includes(top.c) ? ' Es de los que se apagan para ahorrar (AFM).' : ''} Pasa su bobina y su cable a otro cilindro y escanea otra vez: si la falla se muda, esa pieza es la mala.`};
  if (T >= 100) return {L, c:'a', t:'Hay fallas repartidas en varios cilindros', d:'Cuando no es uno solo, piensa en algo común: gasolina, una entrada de aire o bujías gastadas.'};
  return {L, c:'v', t:T ? 'Pocas fallas, repartidas' : 'Ningún cilindro falló', d:T ? 'Unas pocas fallas sueltas son normales. Vigila si un cilindro empieza a separarse de los demás.' : 'Es la cuenta de este recorrido o del último.'};
}
const catal = k => (k || []).map(([b, pct, ok]) => ({b, pct, ok, c:!ok || pct >= 90 ? 'a' : 'v', t:!ok ? 'No pasó la prueba' : pct == null ? 'Pasó la prueba' : pct >= 90 ? 'Pasó, muy cerca del límite' : pct >= 70 ? 'Pasó, con margen corto' : 'Pasó con margen'}));
function extrasUi(x) {
  if (!x) return ''; const C = cilindros(x.m), K = catal(x.k), f = x.f, v = f?.v || {}, max = C ? Math.max(1, ...C.L.map(r => r.n)) : 1;
  return (f ? `<div class="item"><h3>Qué pasaba cuando saltó ${esc(f.code)}</h3><p>${[v.speed != null && (v.speed < 1 ? 'La Tahoe estaba parada' : `Ibas a ${num(v.speed, 'speed')}`), v.rpm != null && `el motor a ${num(v.rpm, 'rpm')}`, v.ect != null && (v.ect < 70 ? `todavía frío, a ${num(v.ect, 'ect')}` : `caliente, a ${num(v.ect, 'ect')}`), v.load != null && (v.load > 65 ? 'con mucha carga' : v.load < 25 ? 'casi sin carga' : 'con carga media')].filter(Boolean).join(', ')}.</p><details><summary>Todos los datos de ese momento</summary><table class="hv"><tbody>${Object.keys(v).filter(k => SIG[k]).map(k => `<tr><td>${SIG[k].name}</td><td>${num(v[k], k)}</td></tr>`).join('')}</tbody></table></details><p class="note">Repite esas condiciones para que la falla vuelva a salir en el taller.</p></div>` : '')
    + (C ? `<div class="item"><div class="row"><h3>${C.t}</h3><span class="tag ${C.c}">${C.c === 'a' ? 'Revisar' : 'Bien'}</span></div><p>${C.d}</p><div class="cil">${C.L.map(r => `<span>Cilindro ${r.c}</span><div class="uso"><i class="${C.c === 'a' && r.n === max ? 'a' : ''}" style="width:${r.n / Math.max(max, 20) * 100}%"></i></div><span>${r.n}</span>`).join('')}</div></div>` : '')
    + (K.length ? `<div class="item"><h3>Catalizadores</h3>${K.map(k => `<p><b>Banco ${k.b}, lado del ${LADOB(k.b)}:</b> <span class="tag ${k.c}">${k.t}</span>${k.pct != null ? ` Va por el ${Math.min(k.pct, 999)}% del límite.` : ''}</p>`).join('')}<p class="note">Es la última prueba que hizo la computadora. Al llegar a 100% prende el Check Engine con P0420 o P0430.</p></div>` : '');
}
async function doScan(nota) {
  if (!link) return toast('Conecta primero el adaptador.');
  const l = link, b = $('scan'), P = PASOS.map(() => ['espera', '']), pinta = () => { $('pasos').innerHTML = PASOS.map((t, i) => `<li class="${P[i][0]}"><b>${t}</b><span>${esc(P[i][1] || {espera:'en espera', leyendo:'leyendo…'}[P[i][0]] || '')}</span></li>`).join(''); };
  b.disabled = true; $('scanout').innerHTML = ''; $('pasos').hidden = false; pinta(); $('scanmsg').textContent = 'Escaneando. No apagues el encendido.';
  try {
    const s = await escanea(nota, (i, e, t) => { P[i] = [e, t || '']; pinta(); }); if (!s) return;
    renderScan(); $('scanmsg').textContent += (s.mods.length ? ` Respondió: ${s.mods.join(' y ')}.` : '') + (demoOn ? ' Los escaneos simulados no se guardan.' : ' Guardado en el historial.');
  }
  catch (e) { last = null; renderScan(); $('scanmsg').textContent = `El escaneo no terminó: ${e.message}`; }
  finally { b.disabled = false; }
}
/* Historial de escaneos: fecha, códigos y valores. Nunca guarda el VIN. */
const ahora = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const escs = () => Object.entries(store.get('esc', {})).sort((a, b) => b[1].d.localeCompare(a[1].d));
function guardaEsc(id, r) { store.set('esc', Object.fromEntries(Object.entries({...store.get('esc', {}), [id]:r}).sort((a, b) => b[1].d.localeCompare(a[1].d)).slice(0, 100))); escUi(); }
const todos = c => [...new Set([...c.s, ...c.p, ...c.m])];
const fechaH = d => `${dia(d.slice(0, 10))}, ${d.slice(11, 16)}`;
function escUi() {
  const L = escs(), open = new Set([...document.querySelectorAll('#eschist details[open]')].map(x => x.dataset.e));
  $('escsum').textContent = L.length ? `${L.length} ${L.length === 1 ? 'registro' : 'registros'}. Cada uno se compara con el anterior.` : 'Aquí quedará cada escaneo con su fecha, sus códigos y los valores que leyó.';
  $('eschist').innerHTML = L.map(([id, r], i) => {
    const C = r.c && todos(r.c), ant = r.c && L.slice(i + 1).find(x => x[1].c)?.[1], A = ant ? todos(ant.c) : [], prev = L[i + 1]?.[1].v || {}, nue = ant ? C.filter(c => !A.includes(c)) : [], fue = ant ? A.filter(c => !C.includes(c)) : [], v = r.v || {}, K = Experto.ORDEN.filter(k => v[k] != null), fuera = K.filter(k => 'ar'.includes(Experto.juicio(k, v).c));
    const tipo = (t, c) => c.length ? `<p><b>${t}:</b> ${c.map(x => esc(x) + ` (${Brain.code(x).t})`).join(', ')}</p>` : '';
    return `<details class="item" data-e="${esc(id)}"${open.has(id) ? ' open' : ''}><summary><div class="sg"><div class="row"><h3>${esc(fechaH(r.d))}</h3><span class="tag ${C ? C.length ? 'a' : 'v' : 'n'}">${C ? C.length ? C.length + (C.length === 1 ? ' código' : ' códigos') : 'Sin códigos' : 'Solo valores'}</span></div><p>${[r.n && esc(r.n), nue.length && 'Nuevos: ' + esc(nue.join(', ')), fue.length && 'Ya no salen: ' + esc(fue.join(', ')), K.length && (fuera.length ? `${fuera.length} fuera de rango: ${fuera.map(k => SIG[k].name.toLowerCase()).join('; ')}` : 'Valores sin alarmas')].filter(Boolean).join('. ')}</p></div></summary>
    ${r.c ? tipo('Guardados', r.c.s) + tipo('Pendientes', r.c.p) + tipo('Permanentes', r.c.m) : '<p>Lectura de valores, sin escaneo de códigos.</p>'}${r.mil != null ? `<p>Check Engine ${r.mil ? 'encendida' : 'apagada'}.${r.inc?.length ? ' Pruebas incompletas: ' + esc(r.inc.join(', ')) + '.' : ''}</p>` : ''}${r.km ? `<p>Odómetro: ${od(r.km)}</p>` : ''}${extrasUi(r.x)}
    ${K.length ? `<table class="hv"><thead><tr><th>Motor: ${Experto.EST[Experto.estado(v)]}</th><th>Valor</th><th>Antes</th></tr></thead><tbody>${K.map(k => { const j = Experto.juicio(k, v); return `<tr><td>${SIG[k].name}</td><td><span class="tag ${j.c === 'n' ? '' : j.c}" title="${j.t}">${num(v[k], k)}</span></td><td>${prev[k] != null ? num(prev[k], k) : '–'}</td></tr>`; }).join('')}</tbody></table>` : ''}
    <div class="actions"><button class="small" data-escq="${esc(id)}">Quitar</button></div></details>`; }).join('');
}
$('eschist').onclick = e => { const b = e.target, id = b.dataset.escq; if (!id) return; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Toca otra vez para quitar'; return; } const L = store.get('esc', {}); delete L[id]; store.set('esc', L); escUi(); };
$('scan').onclick = () => doScan();
$('clear').onclick = () => { if (!link) return toast('Conecta primero el adaptador.'); dialog('<h2>¿Borrar los códigos?</h2><p>Hazlo con el encendido en ON y el motor apagado. Copia antes el informe.</p><p>Borrar no repara nada: apaga la luz, elimina los datos que ayudan a diagnosticar y reinicia los monitores de emisiones. Si la falla sigue, el código volverá.</p><p class="actions"><button id="yes">Borrar</button>' + closeBtn + '</p>');
  $('yes').onclick = async () => { $('dlg').close(); const l = link; if (!l) return;
    try { const ok = await lock(async () => { const rpm = await l.read('rpm'); if (!demoOn && rpm !== 0) throw Error(rpm == null ? 'No pude confirmar que el motor esté apagado. No borré nada.' : 'Apaga el motor y deja el encendido en ON. No borré nada.'); return l.clear(); }); if (ok && !demoOn && link === l) { vals.dist = 0; ancla(); }
      toast(ok ? 'Códigos borrados. Escaneando de nuevo.' : 'El vehículo no confirmó el borrado.'); doScan(ok ? 'Después de borrar códigos' : ''); } catch (e) { toast(e.message); } }; };
const extrasTxt = x => !x ? [] : [x.m && Object.keys(x.m).length ? 'Fallas por cilindro (este recorrido, promedio de 10): ' + Object.entries(x.m).map(([c, [n, a]]) => `${c}: ${n ?? '–'}, ${a ?? '–'}`).join('; ') : '', x.k?.length ? 'Catalizadores: ' + catal(x.k).map(k => `banco ${k.b} ${k.t.toLowerCase()}${k.pct != null ? ` (${k.pct}% del límite)` : ''}`).join('; ') : '', x.f ? `Cuando saltó ${x.f.code}: ` + Object.keys(x.f.v).filter(k => SIG[k]).map(k => `${SIG[k].name} ${num(x.f.v[k], k)}`).join('; ') : ''].filter(Boolean);
function report() {
  const f = L => L.map(x => `${x.code} (${Brain.code(x.code).t})`).join('; ') || 'ninguno';
  return [`Informe Tahoe LTZ${last.demo ? ' (DATOS SIMULADOS)' : ''} · ${last.at}`, 'Vehículo: Chevrolet Tahoe 2016 4x4 5.3L L83', odo() ? `Odómetro: ${od(odo())}` : '', `Guardados: ${f(last.stored)}`, `Pendientes: ${f(last.pending)}`, `Permanentes: ${f(last.permanent)}`, ...extrasTxt(extras(last)),
    'Datos en vivo: ' + (Object.keys(SIG).filter(k => vals[k] != null).map(k => `${SIG[k].name} ${show(k).join(' ')}`).join('; ') || 'sin datos'), 'Ayúdame a encontrar la causa más probable y el orden de las pruebas.'].filter(Boolean).join('\n');
}
$('copy').onclick = () => copyText(report(), 'Informe copiado. No incluye tu VIN.');
async function copyText(t, ok) { try { if (Transports.isAndroidApp()) Native.copy(t); else await navigator.clipboard.writeText(t); toast(ok); } catch { dialog('<h2>Copia el texto</h2><p id="rep" style="white-space:pre-wrap;user-select:all"></p>' + closeBtn); $('rep').textContent = t; } }
$('code').oninput = e => { const c = e.target.value.trim().toUpperCase(); $('codeout').innerHTML = /^[PCBU][0-3][0-9A-F]{3}$/.test(c) ? codeCard(c, '', true) : c.length === 5 ? '<p>Ese código no tiene un formato válido.</p>' : ''; };
$('bat').onclick = async () => {
  if (!link) return toast('Conecta primero el adaptador.'); const l = link;
  try {
    const [v, r] = await lock(async () => [await l.read('volt'), await l.read('rpm')]);
    if (v == null || r == null) throw Error('El vehículo no dio el voltaje. Repite la prueba.');
    const m = r > 400 ? (v < 12.2 ? 'No está cargando: revisa alternador, banda y cables.' : v > 15.5 ? 'Carga demasiado alta: revisa el alternador.' : 'La carga es normal. GM varía el voltaje a propósito para ahorrar combustible.')
      : (v >= 12.5 ? 'Batería bien cargada.' : v >= 12.2 ? 'Carga media. Recárgala y repite.' : 'Batería baja. Recárgala; si no retiene, cámbiala.') + ' Con luces y pantalla encendidas la lectura baja un poco.';
    $('batout').innerHTML = `<div class="brain"><h3>${v.toFixed(1)} V, motor ${r > 400 ? 'encendido' : 'apagado'}</h3><p>${m}</p></div>`;
  } catch (e) { toast(e.message); }
};

// Arranque: el adaptador mide el voltaje del puerto mientras das a la llave. Se corrige con lo que dice la computadora antes de arrancar.
let probando = false;
$('arr').onclick = async () => {
  if (probando) return; if (!link) return toast('Conecta primero el adaptador.'); if (demoOn) return toast('La prueba de arranque necesita la Tahoe de verdad.');
  const l = link, di = (t, d, c) => { $('batout').innerHTML = `<div class="brain">${c ? `<span class="tag ${c}">${{v:'Bien', a:'Vigilar', r:'Débil'}[c]}</span>` : ''}<h3>${t}</h3><p>${d}</p></div>`; }, pausa = ms => new Promise(r => setTimeout(r, ms)); probando = true;
  try {
    const R = await lock(async () => {
      const rpm = await l.read('rpm'); if (rpm == null || rpm > 0) throw Error(rpm ? 'Apaga el motor, deja el encendido en ON y toca otra vez.' : 'No pude confirmar que el motor esté apagado.');
      const ecu = await l.read('volt'), B = []; di('Preparando…', 'No arranques todavía.'); for (let i = 0; i < 5; i++) { const x = await l.voltios(); if (x) B.push(x); }
      if (B.length < 3) throw Error('Este adaptador no mide el voltaje del puerto. Usa "Medir ahora".');
      const b0 = B.reduce((s, x) => s + x, 0) / B.length, aj = ecu && Math.abs(ecu - b0) < 1.5 ? ecu - b0 : 0, b = b0 + aj; let min = b, t1 = 0, mudo = 0; const M = [], fin = Date.now() + ESPARR.max;
      di('Arranca ahora', 'Enciende la Tahoe normalmente y déjala en ralentí. No aceleres.');
      while (Date.now() < (t1 ? t1 + ESPARR.sube : fin)) {
        if (link !== l) throw Error('Se perdió la conexión durante la prueba.'); let x = null; try { x = await l.voltios(); } catch { mudo++; if (mudo > 6) throw Error('El adaptador dejó de responder al arrancar. Vuelve a conectar y repite.'); }
        if (x > 5) { x += aj; if (!t1 && (x < b - .4 || x > b + .5)) { t1 = Date.now(); di('Midiendo la recuperación…', 'Déjala en ralentí unos segundos.'); } if (t1) { min = Math.min(min, x); M.push([Date.now(), x]); } } await pausa(20);
      }
      if (!t1) throw Error('No noté el arranque. Repite la prueba y enciende cuando lo diga.');
      const F = M.filter(m => m[0] > t1 + ESPARR.sube * .6).map(m => m[1]); if (!F.length) throw Error('Faltaron lecturas después de arrancar. Repite.');
      const r2 = await l.read('rpm').catch(() => null); if (!(r2 > 400)) throw Error('El motor no quedó encendido. Repite la prueba.'); // sin arranque no hay recuperación que juzgar
      return {b:+b.toFixed(2), min:+min.toFixed(2), alt:+Math.max(...F).toFixed(2), vio:min < b - .4};
    });
    const j = R.alt < 12.4 ? ['r', 'El alternador no está subiendo la carga', 'Con el motor encendido debe pasar de 13 V. Revisa banda, alternador y bornes antes de salir lejos.'] : R.alt < 13 ? ['a', 'La carga subió poco', 'Lo normal después de arrancar es pasar de 13 V. GM a veces la baja para ahorrar: repite otro día antes de cambiar nada.'] : !R.vio ? ['', 'Encendió, pero no alcancé a ver la caída', 'El arranque fue más rápido que el adaptador. La carga sí se recuperó.'] : R.min < 9.6 ? ['r', 'La batería cae demasiado al arrancar', 'Bajar de 9.6 V apunta a batería débil o bornes flojos o sucios. Limpia los bornes, cárgala y repite.'] : R.min < 10.2 || R.b < 12.2 ? ['a', 'La batería aguanta, pero sin mucho margen', 'Cárgala por completo y repite otro día en frío. Si sigue igual, piensa en cambiarla.'] : ['v', 'Batería y alternador responden bien', 'Repite cada mes: la app compara y te avisa si empieza a caer.'];
    di(j[1], `En reposo ${R.b.toFixed(1)} V, al arrancar bajó a ${R.vio ? R.min.toFixed(1) + ' V' : 'un valor que no alcancé a ver'}, y encendida llegó a ${R.alt.toFixed(1)} V. ${j[2]}</p><p class="note">Es una prueba orientativa: el adaptador toma pocas muestras por segundo y puede perder el punto más bajo. Una prueba de carga en taller lo confirma.`, j[0]);
    huellaMas({e:'arr', v:{b:R.b, ...(R.vio ? {min:R.min} : {}), alt:R.alt}});
  } catch (e) { di('No se completó la prueba', esc(e.message)); } finally { probando = false; }
};
const ESPARR = {max:45000, sube:12000};

/* Huella: cómo está siempre esta Tahoe, y qué se está apartando */
let capta = new Huella.Captura();
const HN = {b:'Batería en reposo', min:'Caída al arrancar', alt:'Carga del alternador'}, hn = k => HN[k] || SIG[k].name, hv = (x, k) => num(x, HN[k] ? 'volt' : k);
const huellaR = () => Huella.analiza(Object.values(store.get('hue', {})), store.get('hui', {}));
function huellaMas(r) { const M = Huella.guarda(store.get('hue', {}), Date.now().toString(36), {at:Date.now(), ...r, ...(odo() ? {km:Math.floor(odo())} : {})}); if (M) { store.set('hue', M); huellaUi(); } }
const cambios = () => huellaR().filter(r => r.c === 'a');
const cambioT = r => `${hn(r.k)}: siempre da ${hv(r.m, r.k)} y ahora ${hv(r.ahora, r.k)}`;
// Línea de un valor en el tiempo sobre la franja de su normal.
function linea(r, M) {
  const P = M.filter(x => x.e === r.e && Number.isFinite(x.v?.[r.k])).sort((a, b) => a.at - b.at).slice(-20).map(x => x.v[r.k]); if (P.length < 3) return '';
  const B = r.m == null ? [] : [r.m - r.tol, r.m + r.tol], lo = Math.min(...P, ...B), hi = Math.max(...P, ...B), y = v => (hi > lo ? 25 - (v - lo) / (hi - lo) * 22 : 14).toFixed(1);
  return `<svg class="lin" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">${B.length ? `<rect width="100" y="${y(B[1])}" height="${(y(B[0]) - y(B[1])).toFixed(1)}"/>` : ''}<polyline class="${r.c === 'a' ? 'a' : ''}" points="${P.map((v, i) => `${(i / (P.length - 1) * 100).toFixed(1)},${y(v)}`).join(' ')}"/></svg>`;
}
function huellaUi() {
  const R = huellaR(), A = R.filter(r => r.c === 'a'), n = Math.max(0, ...R.map(r => r.n)), M = Object.values(store.get('hue', {}));
  pon('huella', `<p>Cada vez que conectas, la app guarda sola cómo está la Tahoe recién encendida, en ralentí caliente y en marcha. Así aprende tu normal y avisa si algo se aparta, aunque siga en rango.</p>`
    + A.map(r => { const s = Experto.S[r.k]?.[r.d]?.[1]?.[0]; return `<div class="brain"><span class="tag a">Cambió</span><h3>${cambioT(r)}</h3><p>${Huella.E[r.e].t}. Desde el ${dia(ahora(new Date(r.de)).slice(0, 10))}.${s ? ' ' + esc(ut(s)) : ''}</p><button class="small" data-hnor="${r.e}-${r.k}">Ya lo revisé: este es el nuevo normal</button></div>`; }).join('')
    + (!M.length ? '<p class="brain">Todavía no hay registros. Conéctate y deja la Tahoe un par de minutos en ralentí, ya caliente.</p>' : n < Huella.MIN ? `<p class="brain">Aprendiendo tu normal: ${n} de ${Huella.MIN} registros. Se guarda uno por conexión.</p>` : A.length ? '' : '<p class="brain">Todo sigue como siempre en esta Tahoe.</p>')
    + Object.entries(Huella.E).map(([e, x]) => { const L = R.filter(r => r.e === e); return L.length ? `<details class="sec" data-hu="${e}"${document.querySelector(`#huella [data-hu=${e}]`)?.open ? ' open' : ''}><summary><h2>${x.t}</h2><span class="tag">${Math.max(...L.map(r => r.n))}</span></summary><table class="hv"><thead><tr><th>Valor</th><th>Tu normal</th><th>Último</th></tr></thead><tbody>${L.map(r => `<tr><td>${hn(r.k)}${linea(r, M)}</td><td>${r.m == null ? 'aprendiendo' : hv(r.m, r.k)}</td><td><span class="tag ${r.c === 'a' ? 'a' : ''}">${hv(r.ult, r.k)}</span></td></tr>`).join('')}</tbody></table></details>` : ''; }).join(''));
}
$('huella').onclick = e => { const k = e.target.dataset.hnor; if (!k) return; store.set('hui', {...store.get('hui', {}), [k]:Date.now()}); huellaUi(); paint(); toast('Listo. Aprendo el nuevo normal desde hoy.'); };

/* Puesta al día y lista para revisar a mano */
const MANO = [['Gomas', 'Presión según la etiqueta de la puerta, sin cortes ni bultos. También la de repuesto.'], ['Aceite', 'Varilla entre las dos marcas, con el motor apagado unos minutos.'], ['Refrigerante', 'Nivel del tanque en su marca. Ábrelo solo en frío.'], ['Frenos', 'Pedal firme, sin chirrido ni vibración al frenar suave.'], ['Luces', 'Altas, bajas, frenos, direccionales y reversa.'], ['Debajo', 'Sin charcos ni goteo fresco donde estuvo parada.'], ['Brazos superiores delanteros', 'Sin grietas ni ruedas inclinadas. Algunas Tahoe 2016 tienen el recall 16V256 por esa soldadura: si no sabes si la tuya está incluida, confírmalo con tu chasis.'], ['A bordo', 'Gato, llave de ruedas, triángulos, cables, agua y papeles.']];
$('vi-mano').innerHTML = MANO.map(([t, d], i) => `<label class="check"><input type="checkbox" data-mano="${i}"><span><b>${t}.</b> ${d}</span></label>`).join('');
const manoN = () => { const n = document.querySelectorAll('[data-mano]:checked').length; $('vi-n').textContent = n === MANO.length ? 'Todo revisado.' : `Llevas ${n} de ${MANO.length}.`; }; $('vi-mano').onchange = manoN; manoN();
function reglasViaje(s) {
  const v = s.vals, R = [], e = Experto.estado(v), f = L => [...new Set(L.map(x => x.code))], S = f(s.stored), P = f(s.pending).filter(c => !S.includes(c)), nom = c => `${c}, ${Brain.code(c).t}`;
  const grave = S.filter(c => Brain.code(c).u === 'r' || (/^P030[0-8]$/.test(c) && s.ready?.mil));
  R.push(grave.length ? ['r', 'Códigos', `${grave.map(nom).join('; ')}. Repáralo antes: en carretera puede dañar más piezas.`] : S.length ? ['a', 'Códigos', S.map(nom).join('; ') + '.'] : P.length ? ['a', 'Códigos', `Pendiente: ${P.map(nom).join('; ')}. Todavía no es falla confirmada.`] : ['v', 'Códigos', 'Sin códigos de motor ni transmisión.']);
  const juzga = (t, K) => { const L = K.filter(k => v[k] != null).map(k => ({k, j:Experto.juicio(k, v)})); if (!L.length) return R.push(['n', t, 'La Tahoe no entregó este dato.']); const M = L.filter(x => 'ar'.includes(x.j.c)), txt = L.map(x => `${SIG[x.k].name} ${num(v[x.k], x.k)}`).join(', ');
    R.push(M.length ? [M.some(x => x.j.c === 'r') ? 'r' : 'a', t, `${txt}. ${Experto.S[M[0].k][M[0].j.d][0]}.`] : [L.some(x => x.j.c === 'v') ? 'v' : 'n', t, txt + (L.some(x => x.j.c === 'v') ? '.' : '. Se juzga con el motor caliente.')]); };
  juzga('Temperaturas', ['ect', 'oil', 'tft']); juzga('Presión de aceite', ['oilp']); juzga('Batería y alternador', ['volt']); juzga('Mezcla de gasolina', ['ltft1', 'ltft2']);
  const x = extras(s), C = cilindros(x?.m), K = catal(x?.k); if (C) R.push([C.c, 'Cilindros', C.t + '.']); if (K.length) R.push([K.some(k => k.c === 'a') ? 'a' : 'v', 'Catalizadores', K.map(k => `Banco ${k.b}: ${k.t.toLowerCase()}`).join('; ') + '.']);
  const a = autonomia(); R.push(!a ? ['n', 'Gasolina', 'Sin nivel del tanque.'] : a.km <= 0 ? ['a', 'Gasolina', `Queda ${Math.round(a.p)}% del tanque: echa antes de salir.`] : ['v', 'Gasolina', `${Math.round(a.p)}%. Unos ${od(a.km)} hasta ${ESCALA[a.u]} de tanque.`]);
  const log = store.get('log', {}), V = odo() ? KB.maint.filter(m => due(m, log[m.id]).o === 0).map(m => m.t.toLowerCase()) : []; R.push(!odo() ? ['n', 'Servicio', 'Falta el odómetro.'] : V.length ? ['a', 'Servicio', `Vencido: ${V.join('; ')}.`] : ['v', 'Servicio', 'Nada vencido de lo que tienes anotado.']);
  if (!demoOn) { const H = cambios(); if (H.length) R.push(['a', 'La huella de tu Tahoe', H.map(cambioT).join('; ') + '.']); }
  return {R, frio:e === 'cold'};
}
// Puesta al día: una conexión corta para sumar km, leer la gasolina y revisar el motor.
function ponKm(o) { store.set('odo', o); store.set('frac', 0); acc.km = 0; pOdo(); $('odo').onchange(); maint(); aceiteUi(); }
function visKm() {
  if (demoOn) return ''; const h = store.get('hueco', null), f = store.get('fills', [])[0], n = nivel(), de = kmv && dia(ahora(new Date(kmv.at)).slice(0, 10));
  return `<div class="brain" id="vi-km"><h3>${!odo() ? 'Escribe tu odómetro' : kmv?.km >= 1 ? `Recorriste ${od(kmv.km)} desde el ${de}` : kmv?.km != null ? `Sin kilómetros nuevos desde el ${de}` : 'Confirma tu odómetro'}</h3>
    <p>${kmv?.re ? 'El contador de la Tahoe se reinició, por un borrado de códigos o de batería, y esta vez no pude sumar. ' : vals.dist == null ? 'La Tahoe no entregó su contador de distancia esta vez. ' : ''}${kmv?.km != null ? 'Compara con el tablero y corrige si no coincide.' : 'Copia el número del tablero.' + (vals.dist != null ? ' Desde ahora la app suma sola lo que recorras, aunque no la lleves abierta.' : '')}</p>
    <label for="vi-odo">Odómetro (${imperial ? 'mi' : 'km'})</label><input id="vi-odo" type="number" inputmode="numeric" min="0" max="999999" value="${odo() ? disp(odo()) : ''}">
    <p><b>${n ? `Tanque al ${Math.round(n.p)}%, unos ${f1(n.p / 100 * Fuel.TANK)} galones.` : 'La Tahoe no entregó el nivel del tanque.'}</b> ${h ? 'Recorriste más de lo que da un tanque, así que echaste gasolina más de una vez.' : f?.est && reciente(f) ? `El sensor notó que echaste unos ${f1(f.gal)}.` : ''}</p>
    <label for="vi-gal">${h ? 'Total de galones que echaste desde la última vez, si lo sabes' : 'Galones que echaste, si tienes el recibo'}</label><input id="vi-gal" type="number" inputmode="decimal" min="0" step="0.01">
    <div class="actions"><button id="vi-ok">Guardar</button></div></div>`;
}
$('vi-out').addEventListener('click', e => {
  if (e.target.id !== 'vi-ok') return; const o = kmIn(+$('vi-odo').value || 0, odo()), g = +$('vi-gal').value; if (!(o > 0)) return toast('Escribe el odómetro del tablero.');
  if (o !== odo()) { ponKm(o); const n = store.get('niv', null); if (n && nivS != null) store.set('niv', {...n, odo:o}); }
  if (g > 0) { const F = store.get('fills', []), a = JSON.stringify(F); totalV = !!store.get('hueco', null); $('f-gal').value = g; $('f-odo').value = F[0]?.est && reciente(F[0]) ? disp(o) : ''; try { $('fill').onclick(); } finally { totalV = false; } if (JSON.stringify(store.get('fills', [])) === a) return; $('vi-gal').value = ''; } else toast('Guardado.');
  paint();
});
async function visita() {
  const k = kmIn(+$('vi-pre').value || 0, odo()); if (k > 0) ponKm(k); $('vi-pre').value = '';
  if (!link) { if (!Transports.isAndroidApp() && !Transports.hasWebBt()) return $('connect').onclick(); if (busyIo) return; visPend = true; $('vi-msg').textContent = 'Conectando…'; return $('connect').onclick(); }
  const b = $('vi-go'), l = link, M = t => { $('vi-msg').textContent = t; }, lee = async () => { if (demoOn) return; const x = await lock(() => link === l ? l.read('fuel') : null).catch(() => null); if (x != null && link === l) { vals.fuel = x; sensor(x, Date.now()); } }; if (b.disabled) return;
  b.disabled = true; $('vi-out').innerHTML = '';
  try {
    M('Leyendo kilómetros y gasolina…'); for (let i = 0; i < 60 && link === l && vals.rpm == null; i++) await new Promise(r => setTimeout(r, 200));
    if (link !== l) return M('Se perdió la conexión. Toca el botón otra vez.'); if (vals.speed > 0 && !demoOn) return M('Hazlo estacionado.'); await lee();
    const asienta = async () => { await lee(); if (sube && Date.now() - sube.at < sube.t && !demoOn) { M('Midiendo el nivel del tanque…'); await new Promise(r => setTimeout(r, sube.t - Date.now() + sube.at + 50)); await lee(); } };
    if (!(vals.rpm > 400)) { await asienta(); if (link !== l) return M('Se perdió la conexión. Toca el botón otra vez.'); $('vi-out').innerHTML = visKm(); return M('Kilómetros y gasolina listos. Para revisar el motor, enciéndelo y toca el botón otra vez.'); }
    const s = await escanea('Puesta al día', (i, e, t) => { if (e === 'leyendo') M(`${i + 1} de ${PASOS.length}: ${PASOS[i]}${t ? '. ' + t : ''}…`); }); if (!s) return M('Se perdió la conexión. Toca el botón otra vez.');
    await asienta();
    renderScan(); const {R, frio} = reglasViaje(s), o = {r:0, a:1, n:2, v:3}, p = R.some(r => r[0] === 'r') ? 'r' : R.some(r => r[0] === 'a') ? 'a' : 'v', n = R.filter(r => r[0] === 'a').length;
    M(demoOn ? 'Datos simulados. No se guardó.' : 'Listo y guardado. Si puedes, deja la Tahoe un par de minutos más en ralentí: así la app aprende cómo es su normal.');
    $('vi-out').innerHTML = visKm() + `<div class="brain"><span class="tag ${p}">${{r:'Rojo', a:'Amarillo', v:'Verde'}[p]}</span><h3>${{r:'Atiende esto antes de manejar lejos', a:n === 1 ? 'Hay un punto por revisar' : `Hay ${n} puntos por revisar`, v:'La app no encontró alarmas'}[p]}</h3>${frio ? '<p>El motor aún está frío: repite cuando esté caliente para juzgarlo todo.</p>' : ''}</div>`
      + R.sort((x, y) => o[x[0]] - o[y[0]]).map(([c, t, d]) => `<div class="item"><div class="row"><h3>${t}</h3><span class="tag ${c}">${{r:'Grave', a:'Revisar', v:'Bien', n:'Sin juzgar'}[c]}</span></div><p>${esc(ut(d))}</p></div>`).join('');
  } catch (e) { M(`La revisión no terminó: ${e.message}`); } finally { b.disabled = false; }
}
$('vi-go').onclick = visita;

/* Síntomas */
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function symptoms() {
  const w = norm($('q').value).split(/\s+/).map(x => ({goma:'llanta', gomas:'llanta', guia:'volante', tapon:'trafico'}[x] || x)).filter(x => x.length > 2).map(x => x.length > 5 ? x.slice(0, 5) : x);
  const L = KB.symptoms.map(s => ({s, n:w.filter(x => norm(s.k + ' ' + s.t + ' ' + s.w + ' ' + s.p.join(' ')).includes(x)).length + 3 * w.filter(x => norm(s.k + ' ' + s.t).includes(x)).length})).filter(x => !w.length || x.n).sort((a, b) => b.n - a.n);
  $('sym').innerHTML = L.map(({s}, i) => `<details class="item" ${w.length && !i ? 'open' : ''}><summary><h3>${ut(s.t)}</h3><span class="tag ${s.u}">${URG[s.u]}</span></summary><p>${ut(s.w)}</p><ol>${li(s.p)}</ol>${s.b ? `<p class="note">Fuente: ${s.b.replace('B:', 'boletín GM').replace('N:', 'NHTSA')}</p>` : ''}</details>`).join('') || '<p>No encontré ese síntoma. Prueba con otra palabra o haz un escaneo.</p>';
}
$('q').oninput = symptoms;
/* Mantenimiento */
const odo = () => +store.get('odo', 0) || 0, pOdo = () => { $('odo').value = odo() ? disp(odo()) : ''; };
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
// Cambios de aceite del motor que hay en el historial, el más nuevo primero.
const aceites = () => reps().filter(([, r]) => /aceite/i.test(r.t) && !/transmis|transfer|diferencial|direcci|caja/i.test(r.t.replace(/filtro[^,.]*/gi, '')));
// En el aceite manda lo que llegue antes: el intervalo de GM o el próximo cambio que anotó el taller.
function topeKm(m, log) { const gm = log.km + m.km, n = m.id === 'aceite' && aceites().find(([, r]) => r.d === log.d)?.[1].next; return n > log.km ? Math.min(gm, n) : gm; }
function due(m, log) {
  if (m.sev && store.get('use', 's') !== 's') return {o:3, t:'Solo en uso severo', c:''};
  if (!log) { // sin historial: se supone la pieza original de 2016
    const n = Math.floor(odo() / m.km); if (!odo()) return {o:1, t:'Sin registro', c:'a'};
    if (n) return {o:.6, t:`Tocaba a los ${ut((n * m.km).toLocaleString('es-DO') + ' km')}`, c:'a'};
    if (m.y && new Date().getFullYear() - 2016 >= m.y) return {o:.7, t:'Toca por edad', c:'a'};
    const left = m.km - odo(); return {o:left < 5000 ? 1.5 : 2, t:'Faltan ' + od(left), c:left < 5000 ? 'a' : 'v'};
  }
  if (!log.km && !m.y) return {o:2, t:'Hecho, falta el kilometraje', c:'v'};
  const left = odo() && log.km ? topeKm(m, log) - odo() : null;
  let days = null; if (m.y) { const [Y, M, D] = log.d.split('-').map(Number); days = Math.round((new Date(Y + m.y, M - 1, D) - Date.now()) / 864e5); }
  if ((left != null && left <= 0) || (days != null && days <= 0)) return {o:0, t:'Vencido', c:'r'};
  const s = [left != null && od(left), days != null && (days > 60 ? Math.round(days / 30) + ' meses' : days + ' días')].filter(Boolean).join(' o ');
  return {o:(left != null && left < 1500) || (days != null && days < 45) ? 1.5 : 2, t:s ? 'Faltan ' + s : 'Escribe el odómetro', c:(left != null && left < 1500) || (days != null && days < 45) ? 'a' : 'v'};
}
function maint() {
  $('odonote').textContent = odo() ? 'Mientras manejas con la app conectada, el odómetro avanza solo. Corrígelo cuando difiera del tablero.' : 'Escribe el odómetro para saber qué piezas tocan.';
  const log = store.get('log', {}), open = new Set([...document.querySelectorAll('#maint .item[open]')].map(d => d.dataset.id)), GR = [...document.querySelectorAll('#maint .sec')], gAb = g => { const d = GR.find(x => x.dataset.g === g); return d ? d.open : g === 'Toca ahora' || g === 'Pronto'; };
  $('maint').innerHTML = KB.maint.map(m => ({m, s:due(m, log[m.id])})).sort((a, b) => a.s.o - b.s.o).map(({m, s}, i, A) => (g => i && grp(A[i - 1].s.o) === g ? '' : `${i ? '</details>' : ''}<details class="sec" data-g="${g}"${gAb(g) ? ' open' : ''}><summary><h2>${g}</h2><span class="tag">${A.filter(x => grp(x.s.o) === g).length}</span></summary>`)(grp(s.o)) + `<details class="item" data-id="${m.id}" ${open.has(m.id) ? 'open' : ''}><summary><h3>${m.t}</h3><span class="tag ${s.c}">${s.t}</span></summary>
    <p>${ut(m.d)}</p><p class="note">${m.wear ? 'Por desgaste, orientativo: ' : ''}Cada ${ut(m.km.toLocaleString('es-DO') + ' km')}${imperial ? ' aprox.' : ''}${m.y ? ` o ${m.y} ${m.y > 1 ? 'años' : 'año'}` : ''}${log[m.id] ? `. Último: ${esc(log[m.id].d)}${log[m.id].km ? `, ${od(log[m.id].km)}` : ', kilometraje sin anotar'}` : '. Sin registro: supongo que es la pieza original'}</p><ol>${li(m.how)}</ol>
    <div class="done"><div><label for="d-${m.id}">Fecha del servicio</label><input type="date" id="d-${m.id}" value="${today()}" max="${today()}"></div><div><label for="k-${m.id}">Odómetro (${imperial ? 'mi' : 'km'})</label><input type="number" inputmode="numeric" min="0" id="k-${m.id}" value="${odo() ? disp(odo()) : ''}"></div><button class="small" data-done="${m.id}">Registrar servicio</button>${log[m.id] ? `<button class="small" data-undo="${m.id}">Quitar registro</button>` : ''}</div></details>`).join('') + '</details>';
}
$('maint').onclick = e => {
  const {done, undo} = e.target.dataset, log = store.get('log', {}); if (!done && !undo) return;
  if (undo) delete log[undo];
  else { const d = $('d-' + done).value, km = kmIn(+$('k-' + done).value, odo()); if (!d || !(km > 0)) return toast('Completa la fecha y el odómetro.'); log[done] = {d, km};
    // Cada servicio queda en el historial aunque luego se repita.
    store.set('rep', {...store.get('rep', {}), [`s-${done}-${d}`]:{d, km, t:KB.maint.find(m => m.id === done).t}}); repUi(); toast('Guardado en Servicio y en el Historial.'); if (km > odo()) { store.set('odo', km); pOdo(); } }
  store.set('log', log); maint(); aceiteUi();
};
$('odo').oninput = e => { store.set('odo', Math.max(0, kmIn(+e.target.value || 0))); store.set('frac', 0); maint(); aceiteUi(); };
$('odo').onchange = () => { if (link) { if (!demoOn && nivS != null && !sube) guardaNivel(nivS); return ancla(); } const b = store.get('kmb', null); if (b) store.set('kmb', odo() < Math.floor(b.o) ? null : {...b, man:Date.now()}); }; // corregido hacia abajo sin conexión: la referencia anterior ya no sirve
const reps = () => Object.entries(store.get('rep', {})).sort((a, b) => b[1].d.localeCompare(a[1].d));
const dia = d => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).toLocaleDateString('es-DO', {day:'numeric', month:'short', year:'numeric'}); };
let editing = null;
const RF = ['t', 'd', 'km', 'cost', 'who', 'until', 'next', 'note'];
function repUi() {
  const L = reps(), sum = l => l.reduce((s, [, r]) => s + (+r.cost || 0), 0), years = [...new Set(L.map(([, r]) => r.d.slice(0, 4)))];
  $('reps').innerHTML = years.map(y => { const Y = L.filter(([, r]) => r.d.startsWith(y)); return `<div class="row grp"><h3>${esc(y)}</h3>${sum(Y) ? `<span>${rd(sum(Y))}</span>` : ''}</div>` + Y.map(([id, r]) => `<div class="item"><div class="row"><h3>${esc(r.t)}</h3>${r.cost ? `<span class="tag">${rd(+r.cost)}</span>` : ''}</div><p>${esc(dia(r.d))} · ${r.km ? od(r.km) : '<span class="tag a">falta el kilometraje</span>'}${r.who ? ' · ' + esc(r.who) : ''}</p>${r.note ? `<p>${esc(ut(r.note))}</p>` : ''}${r.until ? `<p class="note">${r.until >= today() ? 'Garantía hasta el' : 'Garantía vencida el'} ${esc(dia(r.until))}</p>` : ''}<div class="actions"><button class="small" data-ed="${esc(id)}">Editar</button><button class="small" data-rep="${esc(id)}">Quitar</button></div></div>`).join(''); }).join('') || '<p>Todavía no hay trabajos en esta página. Agrégalos arriba, o cópialos desde tu página privada y pégalos aquí.</p>';
  $('repsum').textContent = L.length ? `${L.length} ${L.length === 1 ? 'trabajo' : 'trabajos'}${sum(L) ? `, ${rd(sum(L))} en total` : ''}.` : '';  ultimosUi(); aceiteUi();
}
function ultimosUi() {
  const L = reps(); $('ultimos').innerHTML = L.length ? L.slice(0, 3).map(([, r]) => `<div class="item"><div class="row"><h3>${esc(r.t)}</h3>${r.cost ? `<span class="tag">${rd(+r.cost)}</span>` : ''}</div><p>${esc(dia(r.d))}${r.km ? ` · ${od(r.km)}` : ''}${r.who ? ' · ' + esc(r.who) : ''}</p></div>`).join('') + (L.length > 3 ? `<p class="note">Y ${L.length - 3} más en el historial.</p>` : '') : '<p>Todavía no hay trabajos en este dispositivo. Pega tu historial o agrégalos a mano.</p>';
}
function aceiteUi() {
  const A = aceites(), g = store.get('log', {}).aceite, r0 = A[0]?.[1], U = g && (!r0 || g.d >= r0.d) ? g : r0, m = KB.maint.find(x => x.id === 'aceite');
  let h = '<div class="brain"><h3>Todavía no hay cambios de aceite</h3><p>Anota el último para saber cuándo toca el próximo.</p></div>';
  if (U) {
    const s = due(m, U), t = U.km && topeKm(m, U), left = t && odo() ? t - odo() : null, us = left != null ? Math.max(0, odo() - U.km) : null, R = !demoOn && ritmo(), [Y, M, D] = U.d.split('-').map(Number), an = new Date(Y + 1, M - 1, D), f = left > 0 && R ? new Date(Math.min(an, Date.now() + left / R * 864e5)) : an, fac = r0?.d === U.d && r0.next;
    h = `<div class="brain"><span class="tag ${s.c}">${{r:'Vencido', a:'Toca pronto', v:'Al día'}[s.c]}</span><h3>${s.c === 'r' ? 'Cambia el aceite ya' : left != null ? `Te quedan ${od(left)}` : 'Falta el kilometraje del último cambio'}</h3>
      ${left != null ? `<div class="uso" role="img" aria-label="${Math.round(Math.min(1, us / (t - U.km)) * 100)}% del intervalo usado"><i class="${s.c}" style="width:${Math.min(100, us / (t - U.km) * 100)}%"></i></div><p>Llevas ${od(us)} con este aceite. Próximo cambio a los <b>${od(t)}</b> o el ${an.toLocaleDateString('es-DO', {day:'numeric', month:'long', year:'numeric'})}, lo que llegue primero.${s.c !== 'r' ? ` A tu ritmo sería hacia ${f.toLocaleDateString('es-DO', {month:'long', year:'numeric'})}.` : ''}</p>` : ''}
      <p class="note">${fac ? `${t === fac ? 'Según la factura del taller' : 'Intervalo de GM'}. El máximo de GM serían ${od(U.km + m.km)}, o antes si lo pide el tablero.` : `Intervalo de GM: ${od(m.km)} o un año, o antes si lo pide el tablero.`}</p></div>`;
  }
  $('ac-top').innerHTML = h;
  const K = A.filter(([, r]) => r.km), c = A.reduce((s, [, r]) => s + (+r.cost || 0), 0);
  $('ac-sum').textContent = A.length ? `${A.length} ${A.length === 1 ? 'cambio' : 'cambios'}${c ? `, ${rd(c)} en total` : ''}${K.length > 1 ? `. En promedio cada ${od((K[0][1].km - K[K.length - 1][1].km) / (K.length - 1))}` : ''}.` : '';
  $('ac-list').innerHTML = A.map(([id, r]) => { const p = r.km && K[K.findIndex(x => x[0] === id) + 1]?.[1]; return `<div class="item"><div class="row"><h3>${esc(dia(r.d))}</h3>${r.cost ? `<span class="tag">${rd(+r.cost)}</span>` : ''}</div><p><b>${r.km ? od(r.km) : 'Falta el kilometraje'}</b>${p ? ` · ${od(r.km - p.km)} después del anterior` : ''}</p>${r.who ? `<p>${esc(r.who)}</p>` : ''}<p>${esc(ut(r.t))}</p>${r.note ? `<p class="note">${esc(ut(r.note))}</p>` : ''}<div class="actions"><button class="small" data-aced="${esc(id)}">Editar</button></div></div>`; }).join('');
  $('ac-spec').innerHTML = `<p>${ut(m.d)}</p><ol>${li(m.how)}</ol><div class="actions">${piezaBtn('varilla')}</div>`;
}
$('ac-list').onclick = e => { const id = e.target.dataset.aced; if (!id) return; repForm(id); abrir = 'r-form'; location.hash = '#historial'; };
$('ac-d').max = $('ac-d').value = today();
$('ac-add').onclick = () => {
  const v = k => $('ac-' + k).value.trim(), d = v('d'), km = kmIn(+v('km')), nx = kmIn(+v('next')); if (!d || !(km > 0)) return toast('Completa la fecha y el odómetro.');
  if (nx && nx <= km) return toast('El próximo cambio debe ser mayor que el odómetro.');
  const id = 's-aceite-' + d, r = {d, km, t:'Cambio de aceite y filtro', ...(nx ? {next:nx} : {}), ...(+v('cost') > 0 ? {cost:+v('cost')} : {}), ...(v('who') ? {who:v('who')} : {}), ...(v('note') ? {note:v('note')} : {})}, L = store.get('log', {});
  store.set('rep', {...store.get('rep', {}), [id]:r}); if (!L.aceite || d >= L.aceite.d) store.set('log', {...L, aceite:{d, km}}); if (km > odo()) { store.set('odo', km); store.set('frac', 0); pOdo(); }
  ['km', 'next', 'cost', 'who', 'note'].forEach(k => { $('ac-' + k).value = ''; }); $('ac-form').open = false; repUi(); maint(); toast('Cambio de aceite guardado.'); scrollTo(0, 0);
};
function repForm(id) { editing = id; const r = id ? store.get('rep', {})[id] : {d:today()}; RF.forEach(k => { $('r-' + k).value = (k === 'km' || k === 'next') && r[k] ? disp(r[k]) : r[k] ?? ''; }); $('r-cancel').hidden = !id; $('r-form').querySelector('h3').textContent = id ? 'Editar trabajo' : 'Agregar un trabajo'; $('r-form').open = !!id; if (id) $('r-form').scrollIntoView({block:'start'}); }
$('reps').onclick = e => {
  const {rep, ed} = e.target.dataset; if (ed) return repForm(ed);
  if (!rep) return; if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Toca otra vez para quitar'; return; } const L = store.get('rep', {}); delete L[rep]; store.set('rep', L); repUi();
};
$('r-d').max = today(); $('r-d').value = today(); $('r-cancel').onclick = () => repForm(null);
$('r-add').onclick = () => {
  const r = {}; for (const k of RF) { const v = $('r-' + k).value.trim(); if (['km', 'cost', 'next'].includes(k)) { if (+v > 0) r[k] = k === 'cost' ? +v : kmIn(+v, store.get('rep', {})[editing]?.[k]); } else if (v) r[k] = v; }
  if (!r.d || !r.t) return toast('Completa la fecha y qué se hizo.');
  store.set('rep', {...store.get('rep', {}), [editing || Date.now().toString(36)]:r}); repForm(null); repUi(); toast('Guardado en el historial.');
};
$('h-copy').onclick = () => copyText('HISTORIAL-TAHOE ' + JSON.stringify({rep:store.get('rep', {}), log:store.get('log', {}), esc:store.get('esc', {}), cmp:store.get('cmp', {}), hue:store.get('hue', {}), hui:store.get('hui', {}), odo:odo(), fills:store.get('fills', []), trips:viajes(), ...(store.get('niv', null) ? {niv:store.get('niv', null)} : {})}), 'Historial copiado.');
$('s-paste').onclick = $('h-paste').onclick = () => dialog('<h2>Pegar historial</h2><p>Incluye mantenimiento y escaneos.</p><label for="h-txt">Texto copiado</label><textarea id="h-txt" rows="5"></textarea><p class="actions"><button data-hp>Agregar</button>' + closeBtn + '</p>');
// Solo números y códigos: lo pegado nunca entra como texto libre.
function limpiaX(x) {
  if (!x || typeof x !== 'object') return {}; const n = y => Number.isFinite(y) ? y : null, R = {};
  if (x.m && typeof x.m === 'object') R.m = Object.fromEntries(Object.entries(x.m).filter(([c, a]) => /^[1-8]$/.test(c) && Array.isArray(a)).map(([c, a]) => [c, [n(a[0]), n(a[1])]]));
  if (Array.isArray(x.k)) R.k = x.k.filter(a => Array.isArray(a) && [1, 2].includes(a[0])).slice(0, 2).map(a => [a[0], n(a[1]), !!a[2]]);
  if (x.f && /^[PCBU][0-9A-F]{4}$/.test(x.f.code)) R.f = {code:x.f.code, v:Object.fromEntries(Object.entries(x.f.v || {}).filter(([k, y]) => OBD.FOTO.includes(k) && Number.isFinite(y)))};
  return Object.keys(R).length ? {x:R} : {};
}
$('dlgbody').addEventListener('click', e => {
  if (!('hp' in e.target.dataset)) return;
  try {
    const o = JSON.parse($('h-txt').value.trim().replace(/^HISTORIAL-TAHOE\s*/, '')), day = /^\d{4}-\d\d-\d\d$/, R = {}, G0 = {}, txt = (x, n) => String(x).slice(0, n);
    for (const [id, r] of Object.entries(o.rep || {})) if (/^[\w-]{1,60}$/.test(id) && r && day.test(r.d) && r.t) { R[id] = {d:r.d, t:txt(r.t, 200)}; for (const k of ['km', 'cost', 'next']) if (+r[k] > 0) R[id][k] = +r[k]; if (r.who) R[id].who = txt(r.who, 80); if (r.note) R[id].note = txt(r.note, 600); if (day.test(r.until)) R[id].until = r.until; }
    for (const m of KB.maint) { const g = o.log?.[m.id]; if (g && day.test(g.d)) G0[m.id] = {d:g.d, ...(+g.km > 0 ? {km:+g.km} : {})}; }
    const E0 = {}, cod = L => (Array.isArray(L) ? L : []).filter(c => /^[PCBU][0-9A-F]{4}$/.test(c)).slice(0, 40);
    for (const [id, r] of Object.entries(o.esc || {}).slice(0, 100)) if (/^[\w-]{1,60}$/.test(id) && r && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(r.d)) E0[id] = {d:r.d, c:r.c ? {s:cod(r.c.s), p:cod(r.c.p), m:cod(r.c.m)} : null, ...(typeof r.mil === 'boolean' ? {mil:r.mil} : {}), ...(Array.isArray(r.inc) ? {inc:r.inc.slice(0, 12).map(x => txt(x, 40))} : {}), v:Object.fromEntries(Object.entries(r.v || {}).filter(([k, x]) => (Experto.S[k] || k === 'speed') && Number.isFinite(x))), ...limpiaX(r.x), ...(+r.km > 0 ? {km:+r.km} : {}), ...(r.n ? {n:txt(r.n, 80)} : {})};
    const num0 = (r, K) => Object.fromEntries(K.filter(k => Number.isFinite(r[k])).map(k => [k, r[k]])), une = (k, L, id) => { const M = new Map([...L, ...store.get(k, [])].map(x => [x[id], x])); if (L.length) store.set(k, [...M.values()].sort((a, b) => b[id] - a[id]).slice(0, 60)); };
    const F1 = (Array.isArray(o.fills) ? o.fills : []).slice(0, 60).filter(f => f && day.test(f.d) && f.odo > 0 && f.gal > 0 && f.gal <= 60 && f.price > 0).map(f => ({d:f.d, ...num0(f, ['odo', 'gal', 'price', 'niv']), ...(f.src === 's' ? {src:'s'} : {}), ...(f.est && !f.m ? {est:1} : {}), ...(f.pend ? {pend:1} : {}), ...(f.corte ? {corte:1} : {})}));
    const T1 = (Array.isArray(o.trips) ? o.trips : []).slice(0, 60).filter(t => t && t.at > 0 && t.km > 0 && t.L >= 0).map(t => ({...num0(t, ['at', 'km', 'L', 'idle', 's', 'idleS', 'idleL', 'fastS', 'over', 'hard', 'brake', 'ect0', 'odo']), ...(t.r ? {r:txt(t.r, 40)} : {})}));
    const C0 = {}, mide = L => (Array.isArray(L) ? L : []).filter(m => m && m.at > 0 && m.v).slice(0, 6).map(m => ({at:+m.at, v:Object.fromEntries(Object.entries(m.v).filter(([k, x]) => SIG[k] && Number.isFinite(x))), ...(+m.km > 0 ? {km:+m.km} : {})}));
    for (const [id, c] of Object.entries(o.cmp || {}).slice(0, 40)) if (/^[\w-]{1,60}$/.test(id) && c?.n && c.at > 0) C0[id] = {n:txt(c.n, 80), at:+c.at, a:mide(c.a), b:mide(c.b)};
    const H0 = {}, Q0 = {}; for (const [id, h] of Object.entries(o.hue || {}).slice(0, 300)) if (/^[\w-]{1,60}$/.test(id) && h?.at > 0 && Huella.E[h.e]) H0[id] = {at:+h.at, e:h.e, v:Object.fromEntries(Object.entries(h.v || {}).filter(([k, x]) => Huella.E[h.e].k.includes(k) && Number.isFinite(x))), ...(+h.km > 0 ? {km:+h.km} : {})};
    for (const e in Huella.E) for (const k of Huella.E[e].k) if (o.hui?.[`${e}-${k}`] > 0) Q0[`${e}-${k}`] = +o.hui[`${e}-${k}`];
    if (![R, G0, E0, F1, T1, C0, H0].some(x => Object.keys(x).length)) throw 0;
    une('fills', F1, 'odo'); une('trips', T1, 'at'); if (o.niv?.p >= 0 && o.niv.p <= 100 && o.niv.at > (store.get('niv', null)?.at || 0)) store.set('niv', num0(o.niv, ['p', 'at', 'odo'])); fillsUi(); tripsUi();
    if (Object.keys(H0).length) store.set('hue', {...H0, ...store.get('hue', {})}); if (Object.keys(Q0).length) store.set('hui', {...Q0, ...store.get('hui', {})}); huellaUi();
    store.set('esc', {...E0, ...store.get('esc', {})}); escUi(); { const L = {...store.get('cmp', {})}; for (const id in C0) { const x = L[id], M = l => [...new Map([...C0[id][l], ...(x?.[l] || [])].map(m => [m.at, m])).values()].sort((p, q) => p.at - q.at).slice(-6); L[id] = {...C0[id], a:M('a'), b:M('b')}; } if (Object.keys(C0).length) store.set('cmp', L); cmpUi(); }
    { const L = store.get('rep', {}); for (const id in L) R[id] = {...R[id], ...L[id]}; store.set('rep', R); } { const L = {...store.get('log', {})}; for (const k in G0) if (!L[k] || G0[k].d > L[k].d) L[k] = G0[k]; store.set('log', L); } // gana el servicio más reciente
    if (+o.odo > odo()) { store.set('odo', +o.odo); pOdo(); }
    $('dlg').close(); repUi(); maint(); toast('Historial agregado.');
  } catch { toast('Ese texto no es un historial copiado de esta app.'); }
});
$('use').value = store.get('use', 's'); $('use').onchange = e => { store.set('use', e.target.value); maint(); };

/* Ficha */
$('vin').textContent = KB.vin; $('vin-copy').onclick = () => copyText(KB.vin, 'Chasis copiado.');
/* Manual completo cargado desde un archivo */
function cargaUi() { $('m-carga').hidden = Taller.hay() && !Taller.mia(); $('m-quita').hidden = !Taller.mia(); $('m-est').textContent = Taller.mia() ? 'Manual cargado en este teléfono.' : ''; }
$('m-file').onchange = async e => { const f = e.target.files[0]; if (!f) return; $('m-est').textContent = 'Cargando el manual…'; try { await Taller.instala(f); cargaUi(); chips(); toast('Manual completo listo. Busca una pieza.'); } catch (x) { $('m-est').textContent = Taller.mia() ? 'Lo puedes usar ahora, pero el teléfono no dejó guardarlo. Habrá que cargarlo otra vez.' : 'Ese archivo no es el manual de esta app.'; } e.target.value = ''; };
$('m-quita').onclick = async () => { await Taller.quita(); cargaUi(); toast('Manual quitado de este teléfono.'); };
$('recalls').innerHTML = KB.recalls.map(r => `<div class="item"><div class="row"><h3>${r.t}</h3><span class="tag ${r.u}">${r.n}</span></div><p>${r.d}</p></div>`).join('');
$('fuses').innerHTML = KB.fuses.map(([t, L]) => `<details class="item"><summary><h3>${t}</h3></summary><table><tbody>${L.map(f => `<tr><td>${f[0]}</td><td>${f[1]}</td></tr>`).join('')}</tbody></table></details>`).join('');
$('links').innerHTML = KB.links.map(l => `<li><a href="${l[1]}" target="_blank" rel="noopener">${l[0]}</a><br><span class="note">${l[2]}</span></li>`).join('');

/* Consumo */
let trip = new Fuel.Trip(), savedAt = 0;
const G = Fuel.GAL, cal = () => demoOn ? 1 : store.get('cal', 1);
const f1 = (x, d = 1) => x.toLocaleString('es-DO', {minimumFractionDigits:d, maximumFractionDigits:d}), rd = x => 'RD$' + f1(x, 0);
const eu = () => imperial ? 'mpg' : 'km/gal', ev = kml => kml * G / (imperial ? Fuel.KMI : 1);
const dist = km => imperial ? f1(km / Fuel.KMI) + ' mi' : f1(km) + ' km';
const gas = () => ({kind:'premium', price:Fuel.GAS.premium, at:Fuel.GAS.at, ...store.get('gas', {})});
const cost = L => L / G * gas().price;

function openTrip() {
  if (demoOn) { trip = new Fuel.Trip(Fuel.sample()); return; }
  const t = store.get('trip', null);
  if (t && Date.now() - (t.end || t.at) < 18e5) trip = new Fuel.Trip(t);
  else { if (t) archive(t); trip = new Fuel.Trip(); if (t) saveTrip(); }
  tripsUi();
}
// Viaje medido, ya corregido con la calibración y con lo necesario para volver a dar consejos.
const medido = t => { const c = store.get('cal', 1), n = (x, d) => +(+x || 0).toFixed(d); return {at:t.at, km:n(t.km, 2), L:n(t.L * c, 3), idle:n(t.idleS, 0), s:n(t.s, 0), idleS:n(t.idleS, 0), idleL:n(t.idleL * c, 3), fastS:n(t.fastS, 0), over:n(t.over, 0), hard:t.hard, brake:t.brake, ect0:t.ect0, ...(odo() ? {odo:odo()} : {})}; };
function archive(t) { if (t.km > 0.5) store.set('trips', [medido(t), ...store.get('trips', [])].slice(0, 60)); }
function saveTrip() { savedAt = Date.now(); store.set('trip', {...trip.d, end:trip.d.s ? trip.d.end || Date.now() : Date.now()}); }
function track() {
  sensor(vals.fuel, Date.now()); if (vals.dist != null && vals.dist !== anclado) ancla();
  const r = trip.add(Date.now(), vals); if (!r || demoOn) return;
  trip.d.end = Date.now();
  // El odómetro avanza con lo que mide la app hasta que escribas el del tablero.
  acc.km += r.km; acc.L += r.L;
  if (Date.now() - savedAt > 10000) flush();
}
const acc = {km:0, L:0};
function guardaNivel(p, at = Date.now()) { const a = store.get('niv', null); if (!a || Math.abs(a.p - p) >= 1 || a.odo !== odo()) store.set('niv', {p:Math.round(p * 10) / 10, at, odo:odo()}); }
function flush() {
  const k = store.get('tank', {km:0, L:0}); store.set('tank', {km:k.km + acc.km, L:k.L + acc.L});
  if (odo()) { const o = odo() + store.get('frac', 0) + acc.km; store.set('odo', Math.floor(o)); store.set('frac', o % 1); if (document.activeElement !== $('odo')) pOdo(); }
  if (nivS != null && !sube && link && !demoOn) guardaNivel(nivS);
  acc.km = acc.L = 0; saveTrip();
}
// La computadora cuenta los km desde el último borrado de códigos aunque la app esté cerrada. Entre dos conexiones, esa diferencia es lo recorrido.
// kmb: {d: ese contador, o: odómetro en ese momento, at}. kmv: lo que se encontró al conectar esta vez.
let anclado = null, kmv = null;
function ancla() { if (demoOn || !link || vals.dist == null || !odo()) return; anclado = vals.dist; store.set('kmb', {d:anclado, o:Math.round((odo() + store.get('frac', 0) + acc.km) * 100) / 100, at:Date.now()}); }
async function readOdo(l) {
  anclado = kmv = null; try {
    const [v, d, f] = await lock(async () => [await l.read('odo').catch(() => null), await l.read('dist').catch(() => null), await l.read('fuel').catch(() => null)]); if (link !== l) return;
    if (v > 0) { store.set('odo', Math.floor(v)); store.set('frac', 0); }
    if (d != null) {
      vals.dist = d; const b = store.get('kmb', null), o = odo() + store.get('frac', 0);
      if (b && o) { const x = d - b.d, dias = (Date.now() - b.at) / 864e5; if (x < 0 || x > 1500 * (dias + 1)) kmv = {re:1, at:b.at}; else { kmv = {km:x, at:b.at}; if (!(v > 0) && b.o + x > o && !(Date.now() - b.man < 216e5)) { store.set('odo', Math.floor(b.o + x)); store.set('frac', (b.o + x) % 1); } } }
      ancla();
    }
    pOdo(); maint(); aceiteUi(); if (f != null) { vals.fuel = f; sensor(f, Date.now()); } // después de los km: el nivel se guarda con ese odómetro
  } catch {}
}

const dueMap = () => { const log = store.get('log', {}); return Object.fromEntries(KB.maint.map(m => [m.id, due(m, log[m.id]).o <= 1])); };
const codesNow = () => last ? [...new Set([...last.stored, ...last.pending].map(x => x.code))] : [];
const advice = () => Fuel.advise(trip.d, {codes:codesNow(), due:dueMap(), f:cal()});
const realEco = () => { const F = store.get('fills', []).slice(0, 6), i = F.findIndex(f => f.corte), r = Fuel.bomba(i < 0 ? F : F.slice(0, i + 1)); return r && !r.raro && r.err < .3 ? r : null; };
/* Tanque: nivel, autonomía y ritmo de uso */
// nivS: nivel suavizado. sube: lectura en observación antes de decidir si echaste gasolina; mientras tanto no se guarda el nivel.
let nivS = null, sube = null, nivMin = 0, nuevoS = false, idle0 = 0, golpe = null;
function sensor(fu, now) {
  if (!(fu > 0)) return;
  if (nivS == null) { const raw = store.get('niv', null), a = nivel(); nuevoS = !raw; nivS = nivMin = fu; sube = demoOn ? null : {de:a ? a.p : null, m:a ? 8 + .35 * (raw.p - a.p) : 0, mas:a?.x < -5, at:now, t:2e4}; return; }
  nivS += (fu - nivS) * (Math.abs(fu - nivS) > 15 ? .2 : .02); if (demoOn) return; // se mueve con la gasolina: se suaviza
  if (sube) { if (now - sube.at >= sube.t) { const s = sube; sube = null; nivMin = nivS; const n = store.get('fills', [])[0]; leido(s); guardaNivel(nivS); if (s.t === 2e4 && !$('vi-go').disabled && n === store.get('fills', [])[0]) toast(`Tanque al ${Math.round(nivS)}%${odo() ? `, guardado con ${od(odo())}` : ''}.`); } }
  else { nivMin = Math.min(nivMin, nivS); if (nivS - nivMin > 12) sube = {de:nivMin, m:8, at:now, t:6e4}; }
}
const reciente = f => !!f && Date.now() - new Date(f.d + 'T12:00') < 3.5 * 864e5;
const calibra = (f, z) => { if (!z || !f.tk || f.corte || [f, z].some(x => x.est || x.pend)) return null; const x = Fuel.bomba([f, z]); return x && !x.raro && x.err < .1 ? Fuel.calibrate(f.odo - z.odo, x.gal * G, f.tk) : null; };
function guardaF(F) { store.set('fills', F.slice(0, 40)); const f = calibra(F[0], F[1]); if (f) store.set('cal', f); fillsUi(); maint(); gasUi(); paint(); return f; }
// El sensor ya se estabilizó: completa el tanqueo que esperaba el nivel, o anota solo el que falta.
function leido(s) {
  flush(); const F = store.get('fills', []), f = F[0], dp = s.de == null ? 0 : nivS - s.de;
  if (f?.pend && reciente(f)) {
    const p = Math.min(100, nivS + Math.max(0, odo() - f.odo) / base().kml / G / Fuel.TANK * 100);
    if (f.niv != null && p < f.niv - f.gal / Fuel.TANK * 50) return; // el sensor todavía no refleja lo que echaste
    const {pend, ...r} = f; guardaF([{...r, niv:Math.round(p * 10) / 10, src:'s'}, ...F.slice(1)]); return;
  }
  // Se recorrió más de lo que da un tanque: hubo gasolina que la app no vio. No se inventa; se pregunta el total.
  if (s.mas && odo()) { store.set('hueco', {at:Date.now()}); store.set('subio', Date.now()); return; }
  if (dp <= s.m || !odo()) return;
  const g = Math.round(dp / 100 * Fuel.TANK * 10) / 10, o = Math.floor(odo()), n = {d:today(), odo:o, gal:g, price:gas().price, niv:Math.round(nivS * 10) / 10, src:'s', est:1, tk:store.get('tank', {km:0, L:0}), ...corta()};
  // Sin kilómetros nuevos se suma al anterior: son dos paradas en el mismo punto.
  guardaF(f && o <= f.odo ? [{...n, odo:f.odo, gal:f.gal + g, m:f}, ...F.slice(1)] : [n, ...F]);
  store.set('tank', {km:0, L:0}); store.set('subio', Date.now()); toast(`Anoté unos ${f1(g)} galones según el sensor.`);
}
// Marca que antes de este tanqueo faltan galones por anotar: el consumo no se calcula a través de ese hueco.
function corta() { if (!store.get('hueco', null)) return {}; store.set('hueco', null); return totalV ? {} : {corte:1}; }
let totalV = false;
const viajes = () => store.get('trips', []), ESCALA = {100:'lleno', 87.5:'7/8', 75:'3/4', 62.5:'5/8', 50:'1/2', 37.5:'3/8', 25:'1/4', 12.5:'1/8'};
function base() { // con qué consumo se calcula la autonomía, del más confiable al menos
  if (demoOn) return {kml:Fuel.eco(trip.d.km, trip.d.L) || Fuel.kml(16), t:'este viaje simulado'};
  const r = realEco(), V = viajes().slice(0, 15), km = V.reduce((s, t) => s + t.km, 0), L = V.reduce((s, t) => s + t.L, 0);
  if (r && r.err < .15) return {kml:r.kml, t:'tu promedio en la bomba'};
  if (km > 30 && L > 0) return {kml:km / L, t:`tus últimos ${V.length} viajes medidos`};
  return r ? {kml:r.kml, t:'tus primeros tanqueos, todavía aproximado'} : {kml:Fuel.kml(Fuel.EPA.city), t:'la cifra oficial en ciudad, hasta medir la tuya'};
}
function nivel() {
  if (link && nivS != null) return {p:nivS, vivo:true};
  const n = store.get('niv', null); if (!n || demoOn) return null;
  const x = n.p - Math.max(0, n.odo && odo() ? odo() - n.odo : 0) / base().kml / G / Fuel.TANK * 100; return {p:Math.max(0, x), x, at:n.at};
}
function ritmo() {
  const ms = d => new Date(d.slice(0, 10) + 'T12:00').getTime();
  return Fuel.uso([...store.get('fills', []).map(f => ({t:ms(f.d), km:f.odo})), ...Object.values(store.get('log', {})).filter(x => x.km).map(x => ({t:ms(x.d), km:x.km})), ...reps().filter(([, r]) => r.km).map(([, r]) => ({t:ms(r.d), km:r.km})), ...escs().filter(([, r]) => r.km).map(([, r]) => ({t:ms(r.d), km:r.km})), ...viajes().filter(t => t.odo).map(t => ({t:t.at, km:t.odo}))]);
}
function autonomia() {
  const n = nivel(); if (!n) return null; const b = base(), u = +store.get('umb', 25), k = p => Math.max(0, p) / 100 * Fuel.TANK * G * b.kml, r = demoOn ? null : ritmo(), km = k(n.p - u);
  return {...n, b, u, gal:n.p / 100 * Fuel.TANK, km, total:k(n.p), r, dias:r ? km / r : null};
}
function rutas() {
  const M = {}; for (const t of viajes()) if (t.r) (M[t.r] ||= []).push(t);
  return Object.entries(M).map(([r, V]) => { const km = V.reduce((s, t) => s + t.km, 0), L = V.reduce((s, t) => s + t.L, 0); return {r, n:V.length, km:km / V.length, L:L / V.length, kml:km / L}; }).filter(x => x.L > 0).sort((a, b) => b.n - a.n);
}
const HAB = [[/sin moverte/, 'Menos tiempo parado con el motor encendido'], [/^Ibas/, 'No pasar de 97 km/h en tramos rápidos'], [/acelerones/, 'Acelerar y frenar más suave'], [/corto/, 'Juntar varias vueltas en una sola salida']];
const cuando = d => d > 60 ? 'dentro de más de dos meses' : d < 1 ? 'hoy' : 'alrededor del ' + new Date(Date.now() + d * 864e5).toLocaleDateString('es-DO', {weekday:'long', day:'numeric', month:'long'});
const pon = (id, h) => { if ($(id).dataset.h !== h) { $(id).dataset.h = h; $(id).innerHTML = h; } };
function tanqueUi() {
  const a = autonomia(), R = demoOn ? [] : rutas();
  pon('tanque', !a ? '<p>Conecta el adaptador en el carro: el nivel del tanque se lee solo.</p>' : `<div class="brain"><span class="tag ${a.km <= 0 ? 'a' : 'v'}">${Math.round(a.p)}% · ${f1(a.gal)} galones</span><h3>${a.km <= 0 ? `Ya bajó de ${ESCALA[a.u]} de tanque: echa gasolina` : `Te quedan unos ${od(a.km)} hasta ${ESCALA[a.u]} de tanque`}</h3>
    <div class="uso tanq" role="img" aria-label="Tanque al ${Math.round(a.p)}%. Marca de aviso en ${ESCALA[a.u]}"><i class="${a.km <= 0 ? 'a' : ''}" style="width:${Math.round(a.p)}%"></i><s style="left:${a.u}%"></s></div>
    ${a.r && a.km > 0 ? `<p>Andas unos ${od(a.r)} al día: te tocaría echar ${cuando(a.dias)}.</p>` : a.km > 0 && !demoOn ? '<p>Para darte una fecha necesito el odómetro en dos días separados por una semana o más.</p>' : ''}
    <p>Hasta vaciarlo serían unos ${od(a.total)}. No llegues ahí: la gasolina también enfría la bomba.</p>${a.km > 0 ? R.slice(0, 3).map(r => `<p>${esc(r.r)}: te alcanza para ${Math.floor(a.gal * (a.p - a.u) / a.p * G * r.kml / r.km)} viajes.</p>`).join('') : ''}
    <p class="note">${a.vivo ? 'Nivel leído del sensor.' : `Último nivel conocido, ${dia(ahora(new Date(a.at)).slice(0, 10))}, menos lo recorrido.`} Calculado con ${a.b.t}: ${f1(ev(a.b.kml))} ${eu()}.</p></div>`);
  const V = [...(trip.d.km > 1 ? [demoOn ? trip.d : medido(trip.d)] : []), ...(demoOn ? [] : viajes().filter(t => t.s))].slice(0, 10), km = V.reduce((s, t) => s + t.km, 0), L = V.reduce((s, t) => s + t.L, 0), e = Fuel.evitable(V), kml = km / L, tq = Fuel.TANK * G, H = V.flatMap(t => Fuel.habitos(t)), Q = HAB.map(([q, t]) => [t, H.filter(h => q.test(h.t)).reduce((s, h) => s + h.n, 0) / L]).filter(x => x[1] >= .01).sort((a, b) => b[1] - a[1]);
  pon('sigue', !(L > 0) ? '' : e < .03 ? `<div class="brain"><span class="tag v">Vas bien</span><h3>${f1(ev(kml))} ${eu()}: tu forma de manejar casi no desperdicia gasolina</h3></div>`
    : `<div class="brain"><span class="tag a">Si sigues así</span><h3>${f1(ev(kml))} ${eu()}: un tanque te rinde unos ${od(tq * kml)}</h3><ul>${Q.map(([t, x]) => `<li>${ut(t)}: hasta ${rd(cost(tq * x))} por tanque</li>`).join('')}</ul><p>Si corriges eso llegarías hasta ${f1(ev(kml / (1 - e)))} ${eu()} y ${od(tq * kml / (1 - e))}. Ahorro máximo: ${rd(cost(tq * e))} por tanque.</p><p class="note">Según ${V.length === 1 ? 'este viaje' : `tus últimos ${V.length} viajes`}. En tapones, parte del tiempo parado no se puede evitar.</p></div>`);
  const u = demoOn ? null : store.get('fills', [])[0], h = u?.est && reciente(u) ? `El sensor notó que echaste unos ${f1(u.gal - (u.m?.gal || 0))} galones. Ya quedó anotado. Si tienes el recibo, escribe abajo los galones exactos.` : ''; $('f-hint').hidden = !h; $('f-hint').textContent = h;
}
// Aviso corto mientras se maneja, solo con lo que pasa ahora.
function coach() {
  const v = vals.speed, r = Fuel.rate(vals), now = Date.now(); let t = '';
  if (!link || v == null || !(vals.rpm > 400)) idle0 = 0; else {
    if (v >= 1) idle0 = 0; else idle0 ||= now;
    const g = trip.d.hard + '|' + trip.d.brake; if (!golpe) golpe = {g, at:0}; else if (golpe.g !== g) golpe = {g, at:now, t:+g.split('|')[0] > +golpe.g.split('|')[0] ? 'Acelerón. Pisa más suave: así gastas menos.' : 'Frenazo. Suelta antes el acelerador y deja que ruede.'};
    if (idle0 && now - idle0 > 12e4) { const m = (now - idle0) / 6e4; t = `Llevas ${Math.floor(m)} min parado${r ? `: ${rd(cost(r * cal() * m / 60))} de gasolina` : ''}. Si vas a esperar estacionado, apaga el motor.`; }
    else if (now - golpe.at < 8000) t = golpe.t;
    else if (v > 101) t = ut(`Vas a ${Math.round(v)} km/h. A 97 km/h gastarías cerca de ${Math.round(Math.min(40, (v - 97) / 8 * 7))}% menos.`);
    else if (r === 0 && v > 10) t = 'Bien: ruedas sin gastar gasolina.';
  }
  $('coach').hidden = !t || !['tablero', 'consumo'].includes(actual()); if ($('coach').textContent !== t) $('coach').textContent = t;
}
function eco() {
  const r0 = Fuel.rate(vals), r = r0 == null ? null : r0 * cal(), v = vals.speed, d = trip.d, t = Fuel.eco(d.km, d.L * cal()), real = demoOn ? null : realEco();
  const now = !link || r == null || v == null ? ['–', eu()] : r === 0 && v > 10 ? ['0', 'sin inyectar'] : v < 5 ? [f1(r / G, 2), 'gal/h parado'] : [f1(Math.min(ev(v / r), 199), 0), eu()];
  const cell = (n, a, b) => `<div><span>${n}</span><div class="num">${a}</div><small>${b}</small></div>`;
  $('eco').innerHTML = (link ? cell('Ahora', ...now) : '') + (link || t ? cell('Este viaje', t ? f1(ev(t)) : '–', eu()) : '') + cell('En la bomba', real ? f1(ev(real.kml)) : '–', real ? `${eu()}${real.err >= .05 ? ` ±${Math.round(real.err * 100)}%` : ''}, ${real.n} ${real.n > 1 ? 'tanqueos' : 'tanqueo'}` : 'faltan tanqueos');
  const best = t || real?.kml, lo = ev(4.5), hi = ev(12), px = k => Math.min(100, Math.max(0, (ev(k) - lo) / (hi - lo) * 100)), E = Fuel.EPA, c = Fuel.kml(E.city), h = Fuel.kml(E.hwy);
  pon('ecobar', `<div class="bar" role="img" aria-label="Referencia oficial: ${f1(ev(c), 0)} en ciudad a ${f1(ev(h), 0)} en carretera ${eu()}"><i style="left:${px(c)}%;width:${px(h) - px(c)}%"></i>${best ? `<b style="left:${px(best)}%"></b>` : ''}</div><p>Oficial EPA para tu modelo: ${f1(ev(c), 0)} ${eu()} en ciudad y ${f1(ev(h), 0)} en carretera.${best ? ' La marca es tu ' + (t ? 'viaje' : 'promedio en la bomba') + '.' : ''}</p>`);
  $('econote').textContent = d.km > 0.3 ? `${dist(d.km)} en ${Math.round(d.s / 60)} min · ${f1(d.L * cal() / G, 2)} galones · ${rd(cost(d.L * cal()))}${t && !imperial ? ` · ${f1(100 / t)} L/100 km` : ''}${Math.abs(cal() - 1) > .001 ? ' · corregido con tus tanqueos' : ' · estimado, sin calibrar'}` : 'No hace falta manejar con la app abierta: tu consumo sale de los kilómetros y los galones entre un tanqueo y otro.';
  if (link && l0(link) === false) $('econote').textContent = 'Tu vehículo no entrega el flujo de aire, así que no puedo medir el consumo en vivo. Usa los tanqueos.';
  tanqueUi();
  const A = advice(), hb = A.map(a => `<div class="item"><div class="row"><h3>${esc(ut(a.t))}</h3>${a.n > 0.02 && a.n < 500 ? `<span class="tag a">aprox. ${rd(cost(a.n))}</span>` : ''}</div><p>${esc(ut(a.d))}</p><p class="note">${esc(ut(a.src))}</p></div>`).join('') || `<p>${d.km > 1 ? 'Nada que corregir en este viaje.' : 'Los consejos aparecen cuando la app mide al menos un viaje.'}</p>`;
  if ($('advice').innerHTML !== hb) $('advice').innerHTML = hb;
}
const l0 = l => l.has('maf') || l.has('frate');
function gasUi() {
  const g = gas(); $('gas').value = g.kind; if (document.activeElement !== $('price')) $('price').value = g.price; $('f-odo').placeholder = odo() ? disp(odo()) : '';
  const [y, m, d] = g.at.split('-').map(Number), old = Date.now() - new Date(y, m - 1, d) > 7 * 864e5;
  $('gasnote').innerHTML = (g.kind === 'regular' ? 'La regular queda por debajo del octanaje que pide el manual. Usa premium. ' : '') + `Precio del ${new Date(y, m - 1, d).toLocaleDateString('es-DO', {day:'numeric', month:'long', year:'numeric'})}${old ? ', ya puede haber cambiado' : ''}. Cambia cada sábado: <a href="https://combustibles.do/" target="_blank" rel="noopener">ver el vigente</a>.`;
}
$('gas').onchange = e => { store.set('gas', {...gas(), kind:e.target.value, price:Fuel.GAS[e.target.value], at:Fuel.GAS.at}); gasUi(); paint(); };
$('price').onchange = e => { const p = +e.target.value; if (p > 0) store.set('gas', {...gas(), price:p, at:today()}); gasUi(); paint(); };
$('fill').onclick = () => {
  if (demoOn) return toast('Sal de la demostración para guardar un tanqueo real.');
  flush(); const g = +$('f-gal').value, F = store.get('fills', []), c = F[0]?.est && reciente(F[0]) ? F[0] : null, ov = +$('f-odo').value, o = ov ? kmIn(ov) : c ? c.odo : Math.floor(odo());
  const tope = totalV ? 60 : 28; if (!(g > 0 && g <= tope)) return toast(`Escribe los galones del recibo (hasta ${tope}).`);
  if (!(o > 0)) return toast('Escribe el odómetro del tablero.');
  let nf, R; // c: tanqueo que anotó el sensor y ahora se completa con el recibo
  if (c) { const {est, m, ...x} = c, junto = m && o <= m.odo; R = m && !junto ? [m, ...F.slice(1)] : F.slice(1); nf = {...x, odo:junto ? m.odo : o, gal:junto ? m.gal + g : g, price:gas().price}; }
  else {
    const n = nivel(), ya = nivS != null && !sube && nuevoS || Date.now() - store.get('subio', 0) < 864e5; // el nivel conocido ya incluye esta gasolina
    R = F; nf = {d:today(), odo:o, gal:g, price:gas().price, tk:store.get('tank', {km:0, L:0}), ...(ya && n ? {niv:Math.round(n.p * 10) / 10, src:'s'} : {...(n ? {niv:Math.round(Math.min(100, n.p + g / Fuel.TANK * 100) * 10) / 10} : {}), pend:1})};
  }
  if (R[0] && nf.odo <= R[0].odo) return toast(ov ? 'El odómetro debe ser mayor que el del tanqueo anterior.' : 'Escribe el odómetro del tablero: no ha cambiado desde el tanqueo anterior.');
  if (!c) { Object.assign(nf, corta()); store.set('tank', {km:0, L:0}); if (nf.niv != null) store.set('niv', {p:nf.niv, at:Date.now(), odo:o}); nuevoS = false; }
  store.set('subio', 0);
  if (ov) { store.set('odo', o); store.set('frac', 0); pOdo(); const n = store.get('niv', null); if (n && c) store.set('niv', {...n, odo:o}); }
  $('f-gal').value = $('f-odo').value = ''; const f = guardaF([nf, ...R]);
  toast(f ? 'Guardado. La medición quedó corregida con este tanque.' : nf.pend ? 'Guardado. Leeré el nivel al conectar.' : 'Tanqueo guardado.');
};
// Barras de consumo: de los viajes medidos si los hay; si no, de un tanqueo a otro, que no necesita la app abierta.
function consumoG() {
  const T = viajes().filter(t => t.L > 0 && t.km > 1).slice(0, 8), F = store.get('fills', []), Q = F.flatMap((x, i) => { const c = F[i + 1] && !x.corte && Fuel.bomba([x, F[i + 1]]); return c && !c.raro && c.err <= .3 ? [{k:c.kml, d:new Date(x.d + 'T12:00')}] : []; }).slice(0, 8);
  const B = (T.length > 1 ? T.map(t => ({k:t.km / t.L, d:new Date(t.at)})) : Q).reverse(), mx = Math.max(...B.map(b => b.k));
  pon('viajesg', B.length < 2 ? '' : `<h3>Tus últimos ${B.length} ${T.length > 1 ? 'viajes' : 'tanqueos'}, en ${eu()}</h3><div class="cols">${B.map(({k, d}) => `<div><span>${f1(ev(k))}</span><div><i style="height:${(k / mx * 100).toFixed(1)}%"></i></div><small>${d.getDate()}/${d.getMonth() + 1}</small></div>`).join('')}</div>`);
}
function fillsUi() {
  const F = store.get('fills', []);
  $('fills').innerHTML = F.length ? `<table><tbody>${F.slice(0, 8).map((x, i) => { const p = F[i + 1], c = p && !x.corte && Fuel.bomba([x, p]); return `<tr><td>${esc(x.d)}<br>${od(x.odo)}</td><td>${x.est ? `Unos ${f1(x.gal)} gal, según el sensor` : `${f1(x.gal, 2)} gal`} · ${rd(x.gal * x.price)}<br>${x.pend ? 'El nivel se lee al conectar' : `Quedó en ${ESCALA[x.niv ?? 100] || Math.round(x.niv) + '%'}`}${!c ? '' : c.raro ? '<br>Algo no cuadra: revisa el odómetro o si faltó anotar un tanqueo.' : c.err > .3 ? '<br>Muy poca gasolina gastada para calcular este tramo solo.' : `<br><b>${f1(ev(c.kml))} ${eu()}</b>${c.err >= .05 ? ` ±${Math.round(c.err * 100)}%` : ''}`}</td></tr>`; }).join('')}</tbody></table><button class="small" id="unfill">Quitar el último</button>` : '';
  consumoG(); if (F.length) $('unfill').onclick = () => { store.set('fills', store.get('fills', []).slice(1)); fillsUi(); paint(); };
}
$('umb').onchange = e => { store.set('umb', +e.target.value); paint(); };
$('newtrip').onclick = () => { if (demoOn) return toast('En la demostración no se guardan viajes.'); flush(); archive(trip.d); trip = new Fuel.Trip(); saveTrip(); tripsUi(); paint(); };
function tripsUi() {
  const T = viajes(), R = rutas(), open = new Set([...document.querySelectorAll('#trips details[open]')].map(x => x.dataset.t));
  consumoG(); $('misviajes').hidden = !T.length;
  $('rutas').innerHTML = R.length ? '<h3>Tus rutas</h3><table><tbody>' + R.map(r => `<tr><td>${esc(r.r)}<br>${r.n} ${r.n > 1 ? 'viajes' : 'viaje'} de ${dist(r.km)}</td><td><b>${f1(ev(r.kml))} ${eu()}</b><br>${rd(cost(r.L))} por viaje</td></tr>`).join('') + '</tbody></table>' : '';
  $('trips').innerHTML = T.length ? T.slice(0, 15).map(t => {
    const k = t.L > 0 ? t.km / t.L : 0, m = R.find(r => r.r === t.r), H = t.s ? Fuel.habitos(t) : [], x = m && m.n > 1 && k ? (k / m.kml - 1) * 100 : null, C = R.filter(r => r.r !== t.r).sort((a, b) => Math.abs(a.km - t.km) - Math.abs(b.km - t.km)).slice(0, 3);
    return `<details class="item" data-t="${t.at}"${open.has(t.at + '') ? ' open' : ''}><summary><div class="sg"><div class="row"><h3>${t.r ? esc(t.r) : dist(t.km)}</h3><span class="tag">${k ? f1(ev(k)) : '–'} ${eu()}</span></div><p>${new Date(t.at).toLocaleDateString('es-DO', {weekday:'short', day:'numeric', month:'short'})}${t.r ? ' · ' + dist(t.km) : ''} · ${rd(cost(t.L))}</p></div></summary>
      ${x != null && Math.abs(x) >= 3 ? `<p>${Math.abs(Math.round(x))}% ${x > 0 ? 'mejor' : 'peor'} que tu promedio en esta ruta.</p>` : ''}${t.s ? `<p>${Math.round(t.s / 60)} min, ${Math.round(t.idle / 60)} parado, ${t.hard} acelerones y ${t.brake} frenazos.</p>` : `<p>${Math.round(t.idle / 60)} min parado.</p>`}
      ${H.length ? `<b>La próxima vez en este trayecto</b><ul>${H.map(a => `<li>${esc(ut(a.t))}: hasta ${rd(cost(a.n))}. ${esc(ut(a.d))}</li>`).join('')}</ul>` : t.s ? '<p>Buen manejo: nada que corregir.</p>' : ''}
      <label for="n-${t.at}">Nombre de la ruta</label><div class="row"><input id="n-${t.at}" maxlength="40" value="${esc(t.r || '')}" style="flex:1"><button class="small" data-nom="${t.at}">Guardar</button></div>${C.length ? `<div class="actions" style="margin-top:8px">${C.map(r => `<button class="small" data-nom="${t.at}" data-r="${esc(r.r)}">${esc(r.r)}</button>`).join('')}</div>` : ''}</details>`; }).join('') : '<p class="note">Todavía no hay viajes. Conecta el adaptador y maneja: cada viaje se cierra solo tras 30 minutos sin conexión.</p>';
}
$('trips').onclick = e => { const {nom, r} = e.target.dataset; if (!nom) return; const v = (r ?? $('n-' + nom).value).trim().slice(0, 40); store.set('trips', viajes().map(t => { if (t.at + '' !== nom) return t; const {r:_, ...q} = t; return v ? {...q, r:v} : q; })); tripsUi(); paint(); };
$('parts').onclick = async () => {
  const log = store.get('log', {}), L = KB.maint.map(m => ({m, s:due(m, log[m.id])})).filter(x => x.s.o < 2).sort((a, b) => a.s.o - b.s.o);
  const t = [`Chevrolet Tahoe 2016 4x4 5.3L L83${odo() ? `, ${od(odo())}` : ''}`, ...L.map(({m, s}) => `- ${m.t}: ${s.t}. ${ut(m.d)}`)].join('\n');
  copyText(t, 'Lista copiada.');
};

/* Claude */
let chat = store.get('chat', []), run = null;
const SYS = Asistente.system(KB) + `

Manual y diagramas:
- Con cada pregunta pueden llegar páginas del manual del propietario 2016. Consúltalas primero y cita la página impresa así: [pág. 375]. La app convierte esa cita en un botón y muestra el dibujo de la página. Cita solo páginas que recibiste o que salen en la lista de piezas.
- Si preguntan dónde está una pieza, inserta su diagrama en una línea aparte: [figura: motor/purga]. Usa solo los valores de figura de la lista. No dibujes con texto.
- El manual del propietario no es el de taller. Si algo no está ahí, dilo y marca lo que añadas como conocimiento general.
- Explica los procedimientos en pasos numerados, con herramientas y riesgos.

Piezas:
${Taller.guia()}

Rangos de referencia (mínimo y máximo, motor caliente; O = orientativo):
${Experto.ORDEN.map(k => { const s = Experto.S[k]; return `${SIG[k].name}: ${Object.entries(s.r).filter(([e, r]) => r && (e === 'idle' || e === 'hi')).map(([e, r]) => `${Experto.EST[e]} ${r[0]} a ${r[1]} ${SIG[k].u}`).join('; ')} (${s.src})`; }).join('\n')}`;
function context() {
  const log = store.get('log', {}), F = store.get('fills', []), A = advice(), real = demoOn ? null : realEco(), c = L => L.map(x => x.code).join(', ') || 'ninguno';
  return [demoOn ? 'DATOS SIMULADOS DE DEMOSTRACIÓN' : '', 'Fecha: ' + today(), 'Unidades que usa ahora: ' + (imperial ? 'millas, mph, °F, psi y mpg. Responde en ellas.' : 'km, km/h, °C, kPa y km por galón. Responde en ellas.'), odo() ? `Odómetro: ${od(odo())}` : 'Odómetro: no registrado', 'Uso: ' + (store.get('use', 's') === 's' ? 'severo' : 'normal'), 'Gasolina: ' + gas().kind + `, RD$${gas().price} por galón`,
    last ? `Escaneo (${last.demo ? 'simulado, ' : ''}${last.at}): guardados ${c(last.stored)}; pendientes ${c(last.pending)}; permanentes ${c(last.permanent)}; Check Engine ${last.ready ? last.ready.mil ? 'encendida' : 'apagada' : 'sin dato'}` : 'Escaneo: no se ha hecho',
    escs().length ? 'Historial de escaneos, del más nuevo al más viejo:\n' + escs().slice(0, 6).map(([, r]) => `${r.d}: ${r.c ? 'códigos ' + (todos(r.c).join(', ') || 'ninguno') : 'solo valores'}; ${Object.entries(r.v || {}).map(([k, x]) => `${SIG[k].name} ${num(x, k)}`).join(', ')}`).join('\n') : '',
    !link && lect ? `Lectura pegada (${lect.at}):\n${lect.txt}` : '', Object.keys(V0()).length ? 'Análisis de la app: ' + (Experto.hallazgos(V0()).map(h => `${h.t}. ${h.d}`).join(' ') || 'nada fuera de rango') : '',
    link ? 'En vivo: ' + Object.keys(SIG).filter(k => vals[k] != null).map(k => `${SIG[k].name} ${show(k).join(' ')}`).join('; ') : 'En vivo: sin conexión',
    (a => a ? `Tanque: ${Math.round(a.p)}%, ${f1(a.gal)} galones; ${od(a.km)} hasta su nivel de tanqueo (${ESCALA[a.u]}), ${od(a.total)} hasta vaciar${a.r ? `; recorre ${od(a.r)} al día` : ''}. Nunca deja vaciar el tanque.` : '')(autonomia()),
    rutas().length ? 'Rutas: ' + rutas().map(r => `${r.r}: ${r.n} viajes de ${dist(r.km)}, ${f1(ev(r.kml))} ${eu()}`).join('; ') : '',
    trip.d.km > .5 ? `Viaje: ${dist(trip.d.km)}, ${f1(trip.d.L * cal() / G, 2)} galones, ${Math.round(trip.d.idleS / 60)} min parado, ${trip.d.hard} acelerones, ${trip.d.brake} frenazos. Consejos de la app: ${A.map(a => a.t).join('; ') || 'ninguno'}` : '',
    real ? `Consumo real en la bomba: ${f1(ev(real.kml))} ${eu()} en ${real.n} tanques` : F.length ? '' : 'Consumo real: sin tanqueos registrados',
    'Servicios: ' + KB.maint.map(m => `${m.t}: ${due(m, log[m.id]).t}${log[m.id] ? ` (último ${log[m.id].d}, ${log[m.id].km ? od(log[m.id].km) : 'odómetro sin anotar'})` : ' (sin registro)'}`).join('; '),
    reps().length ? 'Reparaciones hechas: ' + reps().map(([, r]) => `${r.d} ${r.t}${r.note ? ` (${r.note})` : ''}${r.until ? `, garantía hasta ${r.until}` : ''}`).join('; ') : ''].filter(Boolean).join('\n');
}
const IDEAS = ['¿Qué debo reparar primero?', '¿Por qué gasto tanta gasolina?', '¿Qué piezas compro según mi odómetro?'];
// Convierte las citas de Claude en páginas del manual y diagramas.
function rich(t) {
  const pg = new Set();
  return Asistente.html(t).replace(/\[p[áa]gs?\.?\s*([\d,\sy]+)\]/gi, (_, l) => l.match(/\d+/g).map(n => { pg.add(+n); return pageBtn(+n); }).join(' ')).replace(/\[figura:\s*(\w+)(?:\/([\w+]+))?\]/gi, (_, n, h) => Taller.fig(n, h?.split('+')))
    + (Taller.hay() ? [...pg].filter(Taller.tieneFig).slice(0, 2).map(lamina).join('') : '');
}
function bubble(m, i) { return m.role === 'user' ? `<div class="me">${esc(m.show)}</div>` : `<div class="ai">${rich(m.content)}${(m.src || []).length ? `<p class="note">Fuentes: ${m.src.slice(0, 8).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join(' · ')}</p>` : ''}${m.note ? `<p class="note">${esc(m.note)}</p>` : ''}</div>`; }
function aiUi() {
  const k = Asistente.mode(), can = k === 'clave' || k === 'cuenta';
  $('chat').innerHTML = chat.map(bubble).join(''); $('ai-box').hidden = !can; $('ai-ideas').hidden = !!chat.length; $('ai-new').hidden = !chat.length;
  $('ai-ideas').innerHTML = IDEAS.map(t => `<button class="small" data-idea>${t}</button>`).join('');
  const share = Transports.isAndroidApp() ? '<button class="small" data-ai="share">Abrir en la app de Claude</button>' : '';
  $('ai-setup').innerHTML = k === 'clave' ? `<p>Claude ve tu odómetro, códigos, consumo y servicios en cada pregunta.</p><div class="actions">${share}<button class="small" data-ai="drop">Quitar mi clave</button></div>`
    : k === 'cuenta' ? '<p>Usa tu cuenta de Claude: la primera vez te pedirá permiso. Aquí Claude ve lo que hayas guardado en esta página, no los datos en vivo de la camioneta.</p>'
    : k === 'no' ? ''
    : `<div class="item"><h3>Con tu cuenta de Claude</h3><p>Envía los datos de la camioneta a la app de Claude, donde ya tienes tu sesión. Cuenta dentro de los límites de tu plan, sin cargo aparte.</p><button data-ai="share">Abrir en la app de Claude</button></div>
      <div class="item"><h3>Dentro de esta app</h3><p>Necesita una clave API, que se crea en <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">platform.claude.com</a>. Se paga por uso, aparte de tu plan de Claude. Ponle un límite de gasto a la cuenta.</p><label for="ai-key">Clave API</label><input id="ai-key" type="password" autocomplete="off" placeholder="sk-ant-…"><p class="actions"><button class="small" data-ai="key">Guardar clave</button></p><p class="note">Se guarda cifrada en este teléfono y solo se envía a Anthropic.</p></div>`;
  $('ai-note').textContent = can ? 'Al preguntar se envían a Anthropic tu pregunta y esos datos, sin tu VIN. Claude puede equivocarse: confirma antes de tocar frenos, dirección o combustible.' : '';
}
$('ai-setup').onclick = e => {
  const a = e.target.dataset.ai; if (!a) return;
  if (a === 'share') Native.share(`Ayúdame con mi Chevrolet Tahoe 2016 4x4 5.3L L83 en Santo Domingo, República Dominicana. Dime qué reparar primero y por qué.\n\n${context()}`);
  if (a === 'drop') { Native.clearKey(); aiUi(); toast('Clave eliminada de este teléfono.'); }
  if (a === 'key') { const v = $('ai-key').value.trim(); if (!/^sk-ant-[\w-]{20,}$/.test(v)) return toast('La clave empieza con sk-ant-. Cópiala completa.'); $('ai-key').value = ''; toast(Native.setKey(v) ? 'Clave guardada.' : 'El teléfono no pudo guardar la clave de forma segura.'); aiUi(); }
};
$('ai-ideas').onclick = e => { if ('idea' in e.target.dataset) { $('ai-q').value = e.target.textContent; send(); } };
async function send() {
  if (run) { run.abort(); return; }
  const q = $('ai-q').value.trim(); if (!q) return toast('Escribe tu pregunta.');
  const mine = run = new AbortController(), msg = {role:'user', show:q, content:`<datos_del_vehiculo>\n${context()}\n</datos_del_vehiculo>\n\n${q}`}, hist = [...chat, msg];
  $('ai-q').value = ''; $('ai-go').textContent = 'Detener'; $('ai-ideas').hidden = true;
  $('chat').innerHTML = hist.map(bubble).join('') + '<div class="ai" id="live"><p class="note">Pensando…</p></div>'; const live = $('live'); live.scrollIntoView({block:'nearest'});
  try {
    await Taller.cargar(); // las páginas del manual viajan solo con esta pregunta, no se guardan en el chat
    const prev = chat.filter(m => m.role === 'user').pop()?.show || '', pp = Taller.buscar(q.split(/\s+/).length < 5 ? q + ' ' + prev : q, 5).map(x => `<pagina n="${x.n}"${x.fig ? ' con_dibujo="si"' : ''}>\n${x.t.slice(0, 2600)}\n</pagina>`).join('\n');
    const envio = [...hist.slice(0, -1), {role:'user', content:(pp ? `<manual_del_propietario>\n${pp}\n</manual_del_propietario>\n\n` : '') + msg.content}];
    const r = await Asistente.ask(SYS, envio, {web:$('ai-web').checked, signal:mine.signal, onUpdate:r => { if (run === mine) live.innerHTML = rich(r.text) + (r.busy || !r.text ? `<p class="note">${r.busy || 'Pensando…'}</p>` : ''); }});
    if (run !== mine) return;
    if (!r.text) { $('ai-q').value = q; if (!mine.signal.aborted) toast(r.note() || 'Claude no devolvió texto.'); }
    else { const c = r.cost(), note = [mine.signal.aborted ? 'Detenida por ti.' : r.note(), c ? `Costo aproximado: US$${c.toFixed(3)}` : ''].filter(Boolean).join(' '); chat = [...hist, {role:'assistant', content:r.text, src:r.sources, note}].slice(-20); store.set('chat', chat); }
  } catch (e) { if (run === mine) { $('ai-q').value = q; toast(e.message); } }
  finally { if (run === mine) { run = null; $('ai-go').textContent = 'Preguntar'; aiUi(); } }
}
$('ai-go').onclick = send;
$('ai-new').onclick = () => { const r = run; run = null; r?.abort(); chat = []; store.set('chat', chat); $('ai-go').textContent = 'Preguntar'; aiUi(); };
$('ask').onclick = () => { location.hash = '#claude'; $('ai-q').value = 'Explícame estos códigos: causa más probable y qué pruebas hago primero.'; };

/* Modo avanzado */
// En vivo, un aviso sale si el problema se mantiene y se va cuando el valor lleva un rato bien. Los urgentes salen al instante.
let dur = {}; const ESPERA = {a:30, r:10, fuera:10};
function firmes(n, L) {
  if (!link || demoOn) return L; const D = dur[n] ||= {}, t = Date.now(), s = x => (t - x) / 1000;
  for (const h of L) { const id = h.c + h.t; D[id] = {de:D[id]?.de ?? t, ult:t, h, ok:D[id]?.ok}; const d = D[id]; if (h.ya || s(d.de) >= ESPERA[h.c]) d.ok = true; }
  for (const id in D) if (s(D[id].ult) >= ESPERA.fuera) delete D[id];
  return Object.values(D).filter(d => d.ok).map(d => d.h).sort((a, b) => (b.c === 'r') - (a.c === 'r'));
}
// Al soltar el acelerador, lo que se juzga en ralentí espera a que el motor se asiente y a una lectura nueva. Un valor de peligro no espera.
const ASENTAR = ['rpm', 'map', 'load', 'tps', 'maf', 'rail', 'lam', 'stft1', 'stft2']; let leida = {}, fase = null, CALMA = 15;
function reposo() { const e = Experto.estado(vals); if (fase?.e !== e) fase = {e, t:Date.now()}; return fase; }
function espera(k) {
  if (!link || demoOn || !ASENTAR.includes(k)) return false; const f = reposo(); if (f.e !== 'idle' && f.e !== 'hi') return false;
  return (Date.now() - f.t < CALMA * 1000 || !(leida[k] >= f.t + CALMA * 333)) && Experto.juicio(k, vals).c !== 'r';
}
// Valores que se mueven solos: en vivo se juzga su promedio reciente, no cada lectura. El peligro pide dos lecturas seguidas.
const MOVIL = ['stft1', 'stft2', 'ltft1', 'ltft2', 'lam', 'volt', 'rail', 'maf', 'map', 'load', 'fuel']; let hist = {}, VENT = 45;
const malo = j => j.c === 'a' || j.c === 'r';
function media(k) { // null si todavía no hay lecturas para saberlo
  const f = reposo(), t0 = ASENTAR.includes(k) && (f.e === 'idle' || f.e === 'hi') ? f.t + CALMA * 333 : 0, T = (hist[k] || []).filter(h => h.t >= t0 && h.t >= Date.now() - VENT * 4000), n = T.filter(h => h.t >= Date.now() - VENT * 1000).length, L = T.slice(-Math.max(3, n)); // con un adaptador lento, las 3 últimas
  return L.length >= 3 && L.at(-1).t - L[0].t >= VENT * 400 ? L.reduce((s, h) => s + h.x, 0) / L.length : null;
}
function valor(k, v) { // lo que se debe juzgar ahora; null: todavía no se sabe
  const x = v[k]; if (x == null || !link || demoOn) return x; if (k !== 'rpm' && espera(k)) return null; if (!VENT || !MOVIL.includes(k)) return x;
  const de = y => Experto.juicio(k, {...v, [k]:y}), L = hist[k] || []; if (L.length > 1 && L.slice(-2).every(h => de(h.x).c === 'r')) return x;
  const m = media(k); return m != null ? m : malo(de(x)) ? null : x;
}
const asienta = v => link && !demoOn ? Object.fromEntries(Object.entries(v).map(([k]) => [k, valor(k, v)])) : v;
// Pitidos: uno por aviso nuevo; en peligro, tres, y se repiten mientras siga. El navegador solo deja sonar después de un toque.
let audio = null, tocado = {}, ultPito = 0, despierta = null; const sonOn = () => store.get('son', true);
function abreAudio() { try { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; audio ||= new C(); if (audio.state !== 'running') audio.resume()?.catch?.(() => {}); } catch {} }
// En iPhone el modo silencio calla el sonido generado (Web Audio), pero no un reproductor. Ese va primero; el generado queda de respaldo.
let repro = null, pistas = null, listo = false, ultSon = '';
function onda(n) { // WAV con n pitidos; 0 es silencio, para pedir permiso con el toque
  const R = 22050, paso = .36, N = Math.round(R * (n ? n * paso + .1 : .1)), b = new DataView(new ArrayBuffer(44 + N * 2)), w = (o, t) => [...t].forEach((c, k) => b.setUint8(o + k, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + N * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, R, true); b.setUint32(28, R * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, N * 2, true);
  for (let k = 0; k < N; k++) { const t = k / R, u = t % paso, on = n && t < n * paso && u < .27, f = n > 1 ? 1500 : 1000, x = on ? Math.sign(Math.sin(2 * Math.PI * f * t)) * Math.min(1, u / .005, (.27 - u) / .005) * .85 : 0; b.setInt16(44 + k * 2, x * 32767, true); }
  return URL.createObjectURL(new Blob([b], {type:'audio/wav'}));
}
function toca(c) { // '' pide permiso, 'a' aviso, 'r' peligro
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  if (!repro) { repro = new Audio(); repro.setAttribute('playsinline', ''); pistas = {'':onda(0), a:onda(1), r:onda(3)}; }
  repro.dataset.c = c; repro.src = pistas[c]; return Promise.resolve(repro.play());
}
async function pita(c) {
  try { navigator.vibrate?.(c === 'r' ? [250, 120, 250, 120, 250] : 200); } catch {}
  abreAudio(); try { await toca(c); listo = true; ultSon = 'reproductor'; return true; } catch (e) { ultSon = e?.name || 'error'; }
  if (!audio) return false; await Promise.race([Promise.resolve(audio.resume?.()).catch(() => {}), new Promise(r => setTimeout(r, 400))]); if (audio.state !== 'running') { ultSon += ', audio ' + audio.state; return false; }
  for (let i = 0; i < (c === 'r' ? 3 : 1); i++) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + .05 + i * .36; o.type = 'square'; o.frequency.value = c === 'r' ? 1500 : 1000; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.8, t + .02); g.gain.setValueAtTime(.8, t + .24); g.gain.exponentialRampToValueAtTime(.0001, t + .27); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .3); }
  ultSon += ', respaldo'; return true;
}
function suena(L) {
  if (!sonOn() || !L.length) return; const t = Date.now(), R = L.some(h => h.c === 'r'), nuevo = L.filter(h => !(t - tocado[h.c + h.t] < 6e5)), rojo = nuevo.some(h => h.c === 'r');
  if (R ? !rojo && t - ultPito < 2e4 : !nuevo.length || t - ultPito < 5000) return;
  for (const h of L) tocado[h.c + h.t] ||= 0; for (const h of nuevo) tocado[h.c + h.t] = t; ultPito = t; pita(R ? 'r' : 'a');
}
const sonUi = () => document.querySelectorAll('[data-son]').forEach(b => { b.textContent = sonOn() ? 'Pitido de alertas: sí' : 'Pitido de alertas: no'; b.setAttribute('aria-pressed', sonOn()); });
document.querySelectorAll('[data-son]').forEach(b => b.onclick = () => { store.set('son', !sonOn()); sonUi(); if (sonOn()) prueba(); });
async function prueba() { toast(await pita('r') ? 'Sonando ahora: tres pitidos. Si no los oyes, sube el volumen con los botones mientras suena y revisa que el sonido no esté saliendo por el Bluetooth de la camioneta.' : `El navegador no dejó sonar (${ultSon}). Pásale este mensaje a Claude.`); }
document.querySelectorAll('[data-pru]').forEach(b => b.onclick = prueba); sonUi();
document.addEventListener('click', e => { if (!sonOn()) return; if (audio?.state !== 'running') abreAudio(); if (!listo && !e.target.closest?.('[data-son],[data-pru]')) toca('').then(() => { listo = true; }, () => {}); }, true);
const tenue = x => { try { navigator.bluetooth?.setScreenDimEnabled?.(x); } catch {} }; // propio de Bluefy
async function vela() { if (link && !document.hidden) tenue(false); try { if (link && !document.hidden && !despierta) { despierta = await navigator.wakeLock?.request('screen') || null; despierta?.addEventListener('release', () => { despierta = null; }); if (!link) duerme(); } } catch {} } // pantalla encendida mientras haya conexión
function duerme() { tenue(true); try { despierta?.release(); } catch {} despierta = null; }
document.addEventListener('visibilitychange', vela);
const hall = v => firmes('H', Experto.hallazgos(asienta(v)).filter(h => h.k !== 'rpm' || !espera('rpm')));
function juz(k, v) { if (v[k] != null && espera(k)) return {c:'n', t:'Estabilizando'}; const x = valor(k, v); if (v[k] != null && x == null) return {c:'n', t:'Observando'}; const j = Experto.juicio(k, {...v, [k]:x}), mal = malo(j), F = firmes('j' + k, mal ? [{...j, ya:Experto.urge(k, j.c)}] : []); return F[0] && link && !demoOn ? F[0] : mal && link && !demoOn ? {c:'v', tol:1, t:'Momentáneo'} : !mal && x !== v[k] && malo(Experto.juicio(k, v)) ? {c:'v', tol:1, t:'Variación normal'} : j; }
let seen = {}, lect = store.get('lect', null), mixD = {}, xBuilt = '';
// Sin conexión manda la última lectura guardada, la misma que resume Inicio; la recién pegada se ve hasta cerrar.
let pegada = false; const ultL = () => escs().find(([, r]) => Object.keys(r.v || {}).length)?.[1], usaL = () => !!lect && (pegada || !ultL());
const V0 = () => link ? vals : usaL() ? lect.vals : ultL()?.v || {};
function vistos() { for (const k in Experto.S) { const x = vals[k]; if (x != null) { const s = seen[k] ||= [x, x]; if (x < s[0]) s[0] = x; if (x > s[1]) s[1] = x; } juz(k, vals); } hall(vals); }
const num = (x, k) => { const [n, u] = conv(x, SIG[k].u); return dec(n, u, k === 'lam' ? 2 : SIG[k].d ?? 0) + (u ? ' ' + u : ''); };
const piezaBtn = id => { const p = Taller.P.find(x => x.id === id); return p ? `<button class="small" data-pieza="${id}">Ver: ${p.t}</button>` : ''; };
const pageBtn = n => n >= 0 && n < Taller.total() ? `<button class="small pg" data-pg="${n}">Manual, pág. ${n}</button>` : `pág. ${n}`;
const lamina = n => `<button class="lam" data-pg="${n}" aria-label="Ampliar la página ${n} del manual"><img data-hoja="${n}" alt="Página ${n} del manual del propietario" width="943" height="624"></button>`;
function filas() { // se arma una vez; luego solo cambian los números, para no cerrar lo que tengas abierto
  $('x-rows').innerHTML = Experto.GRUPOS.map(g => `<details class="sec gru" data-g="${g}"><summary><h2>${g}</h2><span class="tag"></span></summary>` + Experto.ORDEN.filter(k => Experto.S[k].g === g).map(k => { const s = Experto.S[k], R = Object.entries(s.r).filter(([, r]) => r), same = R.length > 2 && R.every(([, r]) => r + '' === R[0][1] + '');
    return `<details class="item sig" data-k="${k}"><summary><div class="sg"><div class="row"><h3>${SIG[k].name}</h3><span class="tag"></span></div><div class="row"><span class="num"></span><span class="rng"></span></div><div class="gauge" aria-hidden="true"><i></i><b hidden></b></div></div></summary>
    <p class="msg"></p><ul class="lims">${(same ? [['', R[0][1]]] : R).map(([e, r]) => `<li>${e ? Experto.EST[e][0].toUpperCase() + Experto.EST[e].slice(1) + ': ' : 'Normal: '}mínimo ${num(r[0], k)}, máximo ${num(r[1], k)}</li>`).join('')}${(Array.isArray(s.tol) ? [['', s.tol]] : Object.entries(s.tol || {})).map(([e, m]) => `<li>Tolerable, sin aviso${e ? ` (${Experto.EST[e]})` : ''}: ${m[0] == null ? `hasta ${num(m[1], k)}` : m[1] == null ? `desde ${num(m[0], k)}` : `${num(m[0], k)} a ${num(m[1], k)}`}</li>`).join('')}${s.peligro ? `<li>Peligro: ${[s.peligro[0] != null && num(s.peligro[0], k) + ' o menos', s.peligro[1] != null && num(s.peligro[1], k) + ' o más'].filter(Boolean).join('; ')}</li>` : ''}<li class="visto"></li></ul>${s.nota ? `<p>${ut(s.nota)}</p>` : ''}
    ${['low', 'high'].map(d => s[d][1].length ? `<p><b>Si está ${d === 'low' ? 'bajo' : 'alto'}</b></p><ul>${li(s[d][1])}</ul>` : '').join('')}<div class="actions">${s.part ? piezaBtn(s.part) : ''}${s.page ? pageBtn(s.page) : ''}</div><p class="note">Fuente del rango: ${Experto.SRC[s.src]}.</p></details>`; }).join('') + '</details>').join('');
  xBuilt = String(imperial);
}
function experto() {
  if (xBuilt !== String(imperial)) filas();
  const v = V0(), e = Experto.estado(v), H = hall(v), n = {v:0, a:0, r:0, n:0, t:0};
  document.querySelectorAll('.sig').forEach(el => {
    const k = el.dataset.k, s = Experto.S[k], x = v[k], j = juz(k, v), r = Experto.rango(k, v) || s.r.idle || Object.values(s.r).find(Boolean), q = c => el.querySelector(c), pc = y => Math.min(100, Math.max(0, (y - s.esc[0]) / (s.esc[1] - s.esc[0]) * 100));
    if (x != null) n[j.tol ? 't' : j.c]++; q('.tag').textContent = j.t; q('.tag').className = 'tag ' + j.c; q('.num').textContent = x == null ? '–' : num(x, k);
    q('.rng').textContent = `Normal: ${num(r[0], k)} a ${num(r[1], k)}`; q('.gauge i').style.cssText = `left:${pc(r[0])}%;width:${pc(r[1]) - pc(r[0])}%`;
    const b = q('.gauge b'); b.hidden = x == null; if (x != null) { b.style.left = pc(x) + '%'; b.className = j.c; }
    q('.msg').textContent = j.d ? s[j.d][0] + '.' : ''; q('.visto').textContent = link && seen[k] ? `En esta conexión: de ${num(seen[k][0], k)} a ${num(seen[k][1], k)}${!demoOn && MOVIL.includes(k) && media(k) != null ? `. Promedio reciente: ${num(media(k), k)}` : ''}` : ''; q('.visto').hidden = !q('.visto').textContent;
  });
  document.querySelectorAll('.gru').forEach(d => { // resumen de cada grupo sin tener que abrirlo
    const c = Experto.ORDEN.filter(k => Experto.S[k].g === d.dataset.g && v[k] != null).map(k => juz(k, v).c), f = c.filter(x => x === 'a' || x === 'r').length, t = d.querySelector('summary .tag');
    t.textContent = f ? `${f} fuera` : c.includes('v') ? 'Bien' : c.length ? 'Sin juzgar' : 'Sin datos'; t.className = 'tag ' + (c.includes('r') ? 'r' : f ? 'a' : c.includes('v') ? 'v' : 'n');
  });
  const has = e !== 'no', top = H[0];
  $('x-state').textContent = has ? `Motor: ${Experto.EST[e]}` : 'Sin conexión';
  $('x-top').textContent = !has ? 'Conecta el adaptador o pega una lectura' : top ? top.t : e === 'cold' ? 'Todavía calentando' : n.t ? 'Nada que atender ahora' : 'Todo lo medido está en rango';
  $('x-sub').textContent = !has ? 'Mientras tanto, abajo tienes el mínimo y el máximo de cada valor.' : [top?.d, `${n.v} dentro, ${n.t ? n.t + (n.t > 1 ? ' tolerables, ' : ' tolerable, ') : ''}${n.a + n.r} fuera, ${n.n} sin juzgar.`, e === 'cold' ? ut('Los rangos de mezcla y ralentí se juzgan desde 80 °C.') : ''].filter(Boolean).join(' ');
  const act = (top?.haz || []).join('|') + top?.part + imperial; if ($('x-do').dataset.s !== act) { $('x-do').dataset.s = act; $('x-do').innerHTML = li(top?.haz || []); $('x-act').innerHTML = top?.part ? piezaBtn(top.part).replace('small', 'ghost') : ''; }
  const more = H.slice(1).map(h => `<div class="brain"><span class="tag ${h.c}">${h.c === 'r' ? 'Peligro' : 'Fuera de rango'}</span><h3>${esc(h.t)}</h3>${h.d ? `<p>${esc(h.d)}</p>` : ''}${h.part ? piezaBtn(h.part) : ''}</div>`).join(''); if ($('x-more').dataset.s !== more) { $('x-more').dataset.s = more; $('x-more').innerHTML = more; }
  $('x-src').textContent = link ? (demoOn ? 'Datos simulados.' : 'En vivo.') : usaL() ? `Lectura pegada: ${lect.at || 'sin fecha'}. No es en vivo.` : ultL() ? `Lectura del ${fechaH(ultL().d)}. No es en vivo.` : ''; $('x-clear').hidden = !usaL();
  $('x-copy').hidden = e === 'no' && !Object.keys(v).length; $('x-copy').textContent = link ? 'Copiar valores en vivo' : 'Copiar estos valores';
}
async function medir(which, btn) {
  if (!link) return toast('Conecta el adaptador primero.'); const l = link, S1 = ['ltft1', 'stft1', 'ltft2', 'stft2'], sum = [0, 0, 0, 0], txt = btn.textContent; let n = 0;
  const bad = () => vals.ect == null || vals.ect < 80 ? ut('El motor debe pasar de 80 °C.') : vals.speed > 0 ? 'Hazlo estacionado.' : which === 'lo' ? vals.rpm > 1000 || vals.rpm < 400 ? 'Deja el motor en ralentí.' : '' : vals.rpm < 2200 || vals.rpm > 2900 ? 'Sostén cerca de 2,500 rpm.' : '';
  let m = bad(); if (m) return toast(m);
  $('x-lo').disabled = $('x-hi').disabled = true;
  try {
    for (let i = 0; i < 10 && !m; i++) { btn.textContent = `Midiendo, ${10 - i} s`; await new Promise(r => setTimeout(r, 1000)); if (link !== l) { m = 'Se perdió la conexión.'; break; } m = bad(); if (!m && i > 3) { const x = S1.map(k => vals[k]); if (x.every(y => y != null)) { x.forEach((y, j) => { sum[j] += y; }); n++; } } }
    if (m || !n) return toast(m || 'La camioneta no dio los ajustes de mezcla.');
    mixD[which] = Object.fromEntries(S1.map((k, j) => [k, sum[j] / n])); if (demoOn) mixD.demo = 1; mixUi();
  } finally { btn.textContent = txt; $('x-lo').disabled = $('x-hi').disabled = false; }
}
function mixUi() {
  const r = mixD.lo && mixD.hi && Experto.mezcla(mixD.lo, mixD.hi);
  $('x-mix').innerHTML = r ? `<div class="brain"><span class="tag ${r.c}">${mixD.demo ? 'Simulado' : 'Resultado'}</span><h3>${r.t}</h3><p>${r.d}</p><ul>${li(r.haz)}</ul>${r.part ? piezaBtn(r.part) : ''}</div>` : `<p>Listo. Falta medir ${mixD.lo ? 'a 2,500 rpm' : 'en ralentí'}.</p>`;
}
$('x-lo').onclick = e => medir('lo', e.target); $('x-hi').onclick = e => medir('hi', e.target);
$('x-paste').onclick = () => { const r = Experto.leer($('x-txt').value, SIG); if (!r) return toast('No reconozco esa lectura. Cópiala con el botón Copiar valores en vivo, en Inicio.'); lect = r; pegada = true; store.raw('lect', r);
  const f = r.at.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d\d)(?::\d\d)?\s*([ap])?)?/i), p2 = x => String(x).padStart(2, '0'), h = f && (+(f[4] || 0) % (f[6] ? 12 : 24)) + (/p/i.test(f[6] || '') ? 12 : 0), d = f ? `${f[3]}-${p2(f[2])}-${p2(f[1])}T${p2(h)}:${f[5] || '00'}` : ahora(new Date());
  if (!/SIMULAD/i.test(r.txt)) guardaEsc('l-' + d.replace(/\D/g, ''), {d, c:r.c, v:Object.fromEntries(Object.entries(r.vals).filter(([k]) => Experto.S[k] || k === 'speed')), n:'Lectura pegada'}); if (r.vals.fuel > 0 && !/SIMULAD/i.test(r.txt)) { const t = new Date(d).getTime(); if (t > (store.get('niv', null)?.at || 0)) guardaNivel(r.vals.fuel, t); } $('x-txt').value = ''; experto(); scrollTo(0, 0); if (link) toast('Guardada. Se mostrará al desconectar.'); };
$('x-clear').onclick = () => { lect = null; store.raw('lect', null); experto(); };

/* Copiar y comparar */
// Claude solo aparece donde de verdad se le puede preguntar.
let iaLista = false; const conIA = () => Asistente.mode() !== 'no' || (!iaLista && !!window.claude?.use);
const askBtn = () => `<button data-askm>${conIA() ? 'Preguntarle a Claude' : 'Copiar pregunta y valores'}</button>`;
$('x-copy').onclick = () => {
  if (link) return copyText(reading(), 'Valores en vivo copiados, sin tu VIN.');
  const v = V0(), u = usaL() ? null : ultL(); copyText([`Lectura Tahoe LTZ · ${u ? fechaH(u.d) : lect?.at || ''}`, 'Guardada, no en vivo.', ...Object.keys(SIG).filter(k => v[k] != null).map(k => `${SIG[k].name}: ${num(v[k], k)}`), u?.km ? `Odómetro: ${od(u.km)}` : ''].filter(Boolean).join('\n'), 'Última lectura copiada.');
};
$('x-cmp').onclick = () => { location.hash = '#comparar'; };
let med = null, MED = 60; // medición en curso: junta cada valor que llega y al final guarda el promedio
function toma(k, v) { if (link && !demoOn && v != null) { const r = capta.toma(k, v, vals, Date.now()); if (r) huellaMas(r); } if (v != null) { const t = leida[k] = Date.now(); if (MOVIL.includes(k)) { const L = hist[k] ||= []; L.push({t, x:v}); while (L.length > 3 && L[0].t < t - VENT * 1000) L.shift(); } } reposo(); if (med && v != null && k !== 'fs') { const s = med.s[k] ||= [0, 0]; s[0] += v; s[1]++; } }
const LADO = {a:'antes', b:'después'}, cmps = () => Object.entries(store.get('cmp', {})).sort((x, y) => y[1].at - x[1].at);
const guardaC = (id, c) => { const L = {...store.get('cmp', {})}; if (c) L[id] = c; else delete L[id]; store.set('cmp', L); cmpUi(); };
const malC = () => vals.speed > 0 ? 'Hazlo estacionado.' : vals.rpm == null || vals.rpm < 400 || vals.rpm > 1000 ? 'Deja el motor encendido, en ralentí.' : vals.ect == null || vals.ect < 80 ? ut('El motor debe pasar de 80 °C.') : '';
async function medirC(id, l) {
  if (med) return toast('Ya hay una medición en curso.'); if (!link) return toast('Conecta el adaptador primero.'); if (demoOn) return toast('En la demostración no se guardan mediciones.');
  let m = malC(); if (m) return toast(m); const L = link, mio = med = {s:{}}, p = $('c-prog'); p.hidden = false; p.scrollIntoView({block:'nearest'});
  try {
    for (let i = MED; i > 0 && !m; i--) { p.textContent = `Midiendo ${LADO[l]}: faltan ${i} segundos. No aceleres.`; await new Promise(r => setTimeout(r, 1000)); m = link !== L ? 'Se perdió la conexión.' : malC(); }
    const v = Object.fromEntries(Object.entries(mio.s).map(([k, [t, n]]) => [k, +(t / n).toFixed(2)])), c = store.get('cmp', {})[id];
    if (m || !c || v.rpm == null || v.ect == null) return toast(m ? m + ' No guardé la medición.' : 'La camioneta no dio suficientes datos.');
    guardaC(id, {...c, [l]:[...c[l], {at:Date.now(), v, ...(odo() ? {km:Math.floor(odo())} : {})}].slice(-6)}); toast(`Medición de ${LADO[l]} guardada.`);
  } finally { med = null; p.hidden = true; }
}
const valC = (x, u) => (u === 'ltft1' && x > 0 ? '+' : '') + num(x, u), fechaC = m => fechaH(ahora(new Date(m.at)));
function textoC(c) {
  const lista = L => L.map(m => fechaC(m) + (m.km ? `, ${od(m.km)}` : '')).join('; ') || 'sin medir', T = c.a.length && c.b.length, a = Comparar.medias(c.a), b = Comparar.medias(c.b), g = T ? Comparar.consumo(viajes(), c.a, c.b) : null;
  return [`Antes y después · ${c.n}`, 'Chevrolet Tahoe 2016 5.3L. Promedios en ralentí.', `Antes: ${lista(c.a)}`, `Después: ${lista(c.b)}`, '', ...(T ? Comparar.filas(c.a, c.b, Experto).filter(f => /^mix/.test(f.k)).map(f => `${f.n}: ${valC(f.a, f.u)} → ${valC(f.b, f.u)} (${f.t})`) : []),
    ...Object.keys(SIG).filter(k => a[k] != null || b[k] != null).map(k => `${SIG[k].name}: ${a[k] != null ? num(a[k], k) : '–'} → ${b[k] != null ? num(b[k], k) : '–'}`), g && !g.falta ? `Consumo en viajes: ${f1(ev(g.a.kml))} → ${f1(ev(g.b.kml))} ${eu()} (${g.t})` : '', ...(T ? Comparar.avisos(c.a, c.b, Experto).map(x => 'Ojo: ' + x) : [])].filter((x, i) => x || i === 4).join('\n');
}
function cmpUi() {
  const L = cmps(), E = escs().filter(([, r]) => r.v && r.v.rpm != null && r.v.ect != null).slice(0, 20), ab = new Set([...document.querySelectorAll('#c-list details[open]')].map(d => d.dataset.c)), nuevo = !$('c-list').children.length;
  $('c-list').innerHTML = L.map(([id, c], i) => {
    const T = c.a.length && c.b.length, R = T ? Comparar.filas(c.a, c.b, Experto) : [], W = T ? Comparar.avisos(c.a, c.b, Experto) : [], g = T ? Comparar.consumo(viajes(), c.a, c.b) : null, pocas = c.a.length < 3 || c.b.length < 3;
    const X = [...R, ...(g && !g.falta ? [{n:'Consumo en tus viajes', g, c:g.c, t:g.t}] : [])], orden = {v:0, a:0, n:1, i:2}, nom = f => (f.n || SIG[f.k].name), si = X.filter(f => f.c === 'v'), no = X.filter(f => f.c === 'a');
    const h = !T ? c.a.length ? 'Falta medir después' : c.b.length ? 'Falta medir antes' : 'Empieza midiendo antes' : W.length ? 'No son comparables todavía' : si.length || no.length ? [si.length && `Mejoró: ${si.map(f => nom(f).split(',')[0] + (/^mix/.test(f.k) ? nom(f).match(/ banco \d/)[0] : '')).join(', ').toLowerCase()}`, no.length && `Empeoró: ${no.map(f => nom(f).split(',')[0] + (/^mix/.test(f.k) ? nom(f).match(/ banco \d/)[0] : '')).join(', ').toLowerCase()}`].filter(Boolean).join('. ') : 'Sin mejora ni daño que se note';
    return `<details class="item" data-c="${esc(id)}"${ab.has(id) || nuevo && !i ? ' open' : ''}><summary><div class="sg"><h3>${esc(c.n)}</h3><p>${c.a.length} antes, ${c.b.length} después. ${h}.</p></div></summary>
      ${W.length ? `<div class="brain"><span class="tag a">Repite la medición</span><ul>${li(W)}</ul></div>` : T && pocas ? '<p class="note">Todavía es un indicio, no una prueba. Con 3 mediciones de cada lado se distingue el efecto de la variación normal.</p>' : ''}
      ${T ? `<table class="hv cmp"><thead><tr><th>Valor</th><th>Antes</th><th>Después</th></tr></thead><tbody>${X.sort((x, y) => orden[x.c] - orden[y.c]).map(f => `<tr><td>${esc(nom(f))}<br><span class="tag ${f.c === 'i' || W.length ? 'n' : f.c}">${W.length && f.c !== 'i' ? 'Cambió' : f.t}</span></td><td>${f.g ? `${f1(ev(g.a.kml))} ${eu()}` : valC(f.a, f.u)}</td><td>${f.g ? `${f1(ev(g.b.kml))} ${eu()}` : valC(f.b, f.u)}</td></tr>`).join('')}</tbody></table>${g?.falta ? `<p class="note">Consumo: faltan viajes medidos. Necesito ${dist(30)} de cada lado; llevas ${dist(g.a.km)} antes y ${dist(g.b.km)} después.</p>` : ''}` : ''}
      ${['a', 'b'].map(l => c[l].length ? `<p class="note"><b>${l === 'a' ? 'Antes' : 'Después'}:</b> ${c[l].map(m => esc(fechaC(m)) + (m.km ? `, ${od(m.km)}` : '')).join('; ')}. <button class="small" data-cz="${l}">Quitar la última</button></p>` : '').join('')}
      <div class="actions"><button data-cm="a">Medir antes</button><button data-cm="b">Medir después</button></div>
      ${E.length ? `<label for="cs-${esc(id)}">O usa una lectura guardada</label><select id="cs-${esc(id)}">${E.map(([k, r]) => `<option value="${esc(k)}">${esc(fechaH(r.d))}${r.n ? ' · ' + esc(r.n) : ''}</option>`).join('')}</select><div class="actions"><button class="small" data-cu="a">Usar como antes</button><button class="small" data-cu="b">Usar como después</button></div>` : ''}
      <div class="actions">${c.a.length || c.b.length ? '<button class="small" data-cc>Copiar antes y después</button>' : ''}<button class="small" data-cq>Quitar</button></div></details>`; }).join('');
}
$('c-list').onclick = e => {
  const b = e.target.closest('button'), id = b?.closest('[data-c]')?.dataset.c, c = id && store.get('cmp', {})[id]; if (!c) return; const D = b.dataset;
  if (D.cm) return medirC(id, D.cm); if ('cc' in D) return copyText(textoC(c), 'Antes y después copiado. Pégalo en tu chat con Claude.');
  if (D.cz) return guardaC(id, {...c, [D.cz]:c[D.cz].slice(0, -1)});
  if ('cq' in D) { if (!D.sure) { D.sure = 1; b.textContent = 'Toca otra vez para quitar'; return; } return guardaC(id, null); }
  if (D.cu) { const r = store.get('esc', {})[$('cs-' + id).value]; if (!r) return; const at = new Date(r.d).getTime(); if ([...c.a, ...c.b].some(m => m.at === at)) return toast('Esa lectura ya está en la comparación.'); guardaC(id, {...c, [D.cu]:[...c[D.cu], {at, v:Object.fromEntries(Object.entries(r.v).filter(([k]) => SIG[k])), ...(r.km ? {km:r.km} : {})}].sort((x, y) => x.at - y.at).slice(-6)}); }
};
$('c-ideas').onclick = e => { if (e.target.matches('button')) $('c-n').value = e.target.textContent; };
$('c-add').onclick = () => { const n = $('c-n').value.trim(); if (!n) return toast('Escribe qué vas a probar.'); const id = Date.now().toString(36); guardaC(id, {n, at:Date.now(), a:[], b:[]}); $('c-n').value = ''; $('c-form').open = false; const d = document.querySelector(`#c-list [data-c="${id}"]`); d.open = true; d.scrollIntoView({block:'nearest'}); };

/* Manual */
const PDF = KB.links.find(l => /Manual del propietario/.test(l[0]))[1];
function pieza(p) {
  return `<article class="item"><h3>${p.t}</h3>${p.f ? Taller.fig(...p.f) : ''}<p>${ut(p.w)}</p>${p.h.length ? `<ol>${li(p.h)}</ol>` : ''}${p.f2 ? Taller.fig(...p.f2) : ''}${Taller.hay() ? p.p.filter(Taller.tieneFig).slice(0, 3).map(lamina).join('') : ''}<div class="actions">${p.p.map(pageBtn).join('')}</div>${p.g ? '<p class="note">El manual del propietario no explica esta pieza. Es conocimiento general de este motor: confírmalo con el manual de taller.</p>' : ''}</article>`;
}
let mq = 0, mRe = () => {}; // mRe repinta el último resultado al cambiar de unidades
async function buscar(q) {
  const mine = ++mq; mRe = () => buscar(q); $('m-out').innerHTML = '<p class="note">Buscando…</p>'; await Taller.cargar(); if (mine !== mq) return;
  const P = Taller.piezas(q), L = Taller.buscar(q, 6);
  $('m-out').innerHTML = P.map(pieza).join('') + (L.length ? `<h2>En el manual</h2>` + L.map(x => `<div class="item"><p>${esc(Taller.trozo(x.t, q))}…</p>${pageBtn(x.n)}</div>`).join('') : '')
    + (P.length || L.length ? '' : '<p>No lo encontré. Prueba con el nombre de la pieza.</p>') + `<div class="actions">${askBtn()}</div>` + (Taller.hay() ? '' : `<p class="note">Aquí ves la guía de piezas. Para ver el manual por páginas, cárgalo abajo o abre el <a href="${PDF}" target="_blank" rel="noopener">PDF</a>.</p>`);
}
function chips() { $('m-chips').innerHTML = ['compartimiento', 'purga', 'varilla', 'transmision', 'filtro', 'bujias', 'o2', 'fusibles', 'gato'].map(id => `<button class="small" data-pieza="${id}">${Taller.P.find(p => p.id === id).t}</button>`).join(''); }
async function verPieza(id) { const p = Taller.P.find(x => x.id === id); if (!p) return; $('m-q').value = p.t; location.hash = '#manual'; const mine = ++mq; await Taller.cargar(); if (mine === mq) (mRe = () => { $('m-out').innerHTML = pieza(p) + `<div class="actions">${askBtn()}</div>`; })(); }
async function verPagina(n) {
  await Taller.cargar();
  if (!Taller.hay()) return dialog(`<h2>Manual, página ${n}</h2><p>Abre el PDF y ve a la página ${n + 1} del archivo, que es la ${n} impresa.</p><p><a href="${PDF}#page=${n + 1}" target="_blank" rel="noopener">Abrir el manual</a></p>` + closeBtn);
  dialog(`<h2>Manual, página ${n}</h2><div class="hoja" tabindex="0"><img data-hoja="${n}" alt="Página ${n} del manual del propietario" width="943" height="624"></div><div class="actions">${n > 0 ? `<button class="small" data-pg="${n - 1}">Anterior</button>` : ''}${n + 1 < Taller.total() ? `<button class="small" data-pg="${n + 1}">Siguiente</button>` : ''}${closeBtn}</div>`); $('dlg').classList.add('ancho');
}
$('dlg').addEventListener('close', () => $('dlg').classList.remove('ancho'));
new MutationObserver(() => document.querySelectorAll('img[data-hoja]').forEach(i => { const n = i.dataset.hoja; i.removeAttribute('data-hoja'); Taller.lamina(+n).then(u => { i.src = u; }, () => { i.alt = `No se pudo cargar la página ${n}. Revisa tu conexión y vuelve a abrirla.`; }); })).observe(document.body, {childList:true, subtree:true});
$('m-form').onsubmit = e => { e.preventDefault(); const q = $('m-q').value.trim(); if (q) { $('m-q').blur(); buscar(q); } };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pieza],[data-pg],[data-askm]'); if (!b) return;
  if (b.dataset.pieza) return verPieza(b.dataset.pieza); if (b.dataset.pg) return verPagina(+b.dataset.pg);
  const q = `¿Dónde está y cómo se hace: ${$('m-q').value.trim()}? Consulta el manual y muéstrame el diagrama.`;
  if (['clave', 'cuenta'].includes(Asistente.mode())) { location.hash = '#claude'; $('ai-q').value = q; } else copyText(q + '\n\n' + reading(), 'Pregunta y lectura copiadas. Pégalas en tu chat con Claude.');
});

/* Sincronización */
const SYNC = {wait:'Sincronizando con tu cuenta…', busy:'Guardando en tu cuenta…', ok:'Sincronizado entre tus dispositivos.', slow:'Sin respuesta de tu cuenta. Los cambios quedan aquí y se enviarán al reconectar.', off:'Sin sincronizar. Los datos quedan solo en este dispositivo.'};
if (window.claude?.use) touched = Sync.start({store, claude:window.claude, onState:s => { $('sync').textContent = SYNC[s]; }, onData() {
  if (store.get('imp', false) !== imperial) unidades(!imperial);
  if (document.activeElement !== $('odo')) pOdo();
  $('use').value = store.get('use', 's');
  repUi(); escUi(); if (!run) { chat = store.get('chat', []); aiUi(); }
  if (!$('maint').contains(document.activeElement)) maint();
  $('umb').value = store.get('umb', 25); repUi(); gasUi(); fillsUi(); tripsUi(); cmpUi(); huellaUi(); paint();
}});

/* Inicio: el estado de la camioneta en tres respuestas */
function tarjeta(id, c, tag, t, s, href) {
  const e = $(id), q = x => e.querySelector(':scope > ' + x) || e.querySelector(':scope > .cl ' + x); if (e.dataset.h === [c, tag, t, s] + '') return; e.dataset.h = [c, tag, t, s] + '';
  q('b').textContent = t; q('.cs').textContent = s; q('.tag').textContent = tag; q('.tag').className = 'tag ' + c; if (href) e.href = href;
}
// Aro de una tarjeta: null lo quita. El color dice si hay que atenderlo.
function aro(id, p, c, t) {
  const e = $(id).querySelector('.aro'); e.hidden = p == null; if (p == null) return; const q = Math.round(Math.min(100, Math.max(0, p)));
  if (!e.firstChild) { e.innerHTML = '<svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="31"/><circle class="va" pathLength="100" cx="36" cy="36" r="31"/></svg><b></b><small></small>'; e.getBoundingClientRect(); }
  e.className = 'aro ' + c; e.querySelector('.va').style.strokeDasharray = `${q} 200`; e.querySelector('b').textContent = q + '%'; e.querySelector('small').textContent = t;
}
function vidaAceite() { const g = store.get('log', {}).aceite, r = aceites()[0]?.[1], U = g && (!r || g.d >= r.d) ? g : r, m = KB.maint.find(x => x.id === 'aceite'); if (!U?.km || !odo()) return null; const s = due(m, U), t = topeKm(m, U); return s.c === 'r' ? {p:0, c:'r'} : {p:(t - Math.max(U.km, odo())) / (t - U.km) * 100, c:s.c}; }
function puntos(v) {
  const L = Experto.ORDEN.filter(k => v[k] != null).map(k => juz(k, v)).filter(j => j.c !== 'n' || j.tol).map(j => j.tol ? 't' : j.c).sort((a, b) => 'rat v'.indexOf(a) - 'rat v'.indexOf(b)), f = L.filter(c => c === 'a' || c === 'r').length;
  pon('i-pts', L.length ? `<span class="pts" aria-hidden="true">${L.map((c, i) => `<i class="${c}" style="--i:${i}"></i>`).join('')}</span><span class="cs">${f ? `${f} de ${L.length} valores fuera de rango` : `${L.length} valores medidos, ninguno para atender`}</span>` : '');
}
function inicio() {
  const E = escs(), u = ultL(), sc = E.find(([, r]) => r.c)?.[1], v = link ? vals : u?.v || {}, e = Experto.estado(v), H = hall(v)[0]; puntos(v);
  const C = demoOn ? codesNow() : sc ? todos(sc.c) : [], de = link ? demoOn ? 'Datos simulados' : 'En vivo' : u ? `Lectura del ${fechaH(u.d)}` : '';
  if (H?.c === 'r') tarjeta('i-motor', 'r', 'Peligro', H.t, de, '#avanzado');
  else if (C.length) tarjeta('i-motor', 'a', 'Revisar', C.length === 1 ? `Código ${C[0]}` : `${C.length} códigos de falla`, demoOn ? 'Datos simulados' : `Escaneo del ${fechaH(sc.d)}`, '#escaner');
  else if (H) tarjeta('i-motor', 'a', 'Revisar', H.t, de, '#avanzado');
  else if (e === 'no') tarjeta('i-motor', 'n', '', link ? 'Leyendo el motor…' : 'Todavía sin lecturas', link ? '' : 'Conecta el adaptador para saber cómo está.', '#avanzado');
  else if (e === 'off' || e === 'cold') tarjeta('i-motor', 'n', '', e === 'off' ? 'Motor apagado' : 'Todavía calentando', de, '#avanzado');
  else if (!demoOn && cambios().length) tarjeta('i-motor', 'a', 'Cambió', cambioT(cambios()[0]), 'Sigue en rango, pero no es lo normal en tu Tahoe.', '#comparar');
  else tarjeta('i-motor', 'v', 'Bien', 'Nada que atender ahora', de, '#avanzado');
  const a = autonomia();
  if (!a) tarjeta('i-gas', 'n', '', 'Falta el nivel del tanque', 'Conecta el adaptador: se lee solo.');
  else tarjeta('i-gas', a.km <= 0 ? 'a' : 'v', Math.round(a.p) + '%', a.km <= 0 ? 'Echa gasolina' : `Quedan unos ${od(a.km)}`, a.km <= 0 ? `Ya bajó de ${ESCALA[a.u]} de tanque.` : `Hasta ${ESCALA[a.u]} de tanque.${a.r ? ` Te toca ${cuando(a.dias)}.` : ''}`);
  aro('i-gas', a ? a.p : null, a?.km <= 0 ? 'a' : 'v', 'tanque'); const va = vidaAceite(); aro('i-serv', va && va.p, va?.c, 'aceite');
  const log = store.get('log', {}), M = KB.maint.map(m => ({m, s:due(m, log[m.id])})).sort((x, y) => x.s.o - y.s.o), T = M.filter(x => x.s.o <= 1), V = T.filter(x => x.s.o === 0), n = M[0];
  if (!odo()) tarjeta('i-serv', 'n', '', 'Falta el odómetro', 'Escríbelo para saber qué piezas tocan.');
  else if (V.length) tarjeta('i-serv', 'r', 'Vencido', V[0].m.t, `${T.length > 1 ? `Y ${T.length - 1} más por atender. ` : ''}Vas por ${od(odo())}.`);
  else if (T.length) tarjeta('i-serv', 'a', 'Revisar', `${T.length} ${T.length === 1 ? 'pieza' : 'piezas'} sin registro de cambio`, `Primero: ${T[0].m.t.toLowerCase()}. Vas por ${od(odo())}.`);
  else tarjeta('i-serv', 'v', 'Al día', n.m.t, `Lo próximo. ${n.s.t}. Vas por ${od(odo())}.`);
}

/* Secciones: cinco abajo y, dentro de algunas, sus partes arriba */
const SEC = [['Tahoe LTZ', {tablero:'Estado', viaje:'Poner al día'}], ['Revisar', {avanzado:'Valores', escaner:'Códigos', sintomas:'Síntomas', comparar:'Comparar'}], ['Gasolina', {consumo:'Gasolina'}], ['Servicio', {mantenimiento:'Qué toca', aceite:'Aceite', historial:'Historial'}], ['Ayuda', {manual:'Manual', claude:'Claude', ficha:'Ficha'}]];
const V = SEC.flatMap(s => Object.keys(s[1]));
function actual() { const h = location.hash.slice(1); return h === 'claude' && !conIA() ? 'manual' : V.includes(h) ? h : 'tablero'; }
function route() {
  const h = actual(), i = SEC.findIndex(s => h in s[1]), P = Object.entries(SEC[i][1]).filter(([v]) => v !== 'claude' || conIA()); V.forEach(v => { $('v-' + v).hidden = v !== h; }); document.body.dataset.v = h;
  $('titulo').textContent = SEC[i][0];
  [...$('tabs').children].forEach((a, k) => k === i ? a.setAttribute('aria-current', P.length > 1 ? 'true' : 'page') : a.removeAttribute('aria-current'));
  $('sub').hidden = P.length < 2; pon('sub', P.map(([v, t]) => `<a href="#${v}">${t}</a>`).join('')); [...$('sub').children].forEach((a, k) => P[k][0] === h ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
let abrir = null; // lo que un atajo de Inicio debe dejar abierto al llegar
$('v-tablero').addEventListener('click', e => { const a = e.target.closest('[data-abre]'); if (a) abrir = a.dataset.abre; });
addEventListener('hashchange', () => { route(); if (actual() === 'aceite') aceiteUi(); if (actual() === 'comparar') { cmpUi(); huellaUi(); } if (actual() === 'manual') Taller.cargar().then(cargaUi); scrollTo(0, 0); paint(); if (abrir) { const d = $(abrir); abrir = null; d.open = true; d.scrollIntoView({block:'start'}); } });
navigator.storage?.persist?.().catch(() => {}); // pide al navegador no borrar lo guardado
// Copia pública: si hay una versión más nueva, la carga; conectado, solo avisa.
async function alDia() {
  if (!VER) return; try { const v = await Promise.race([fetch('version.txt?t=' + Date.now(), {cache:'no-store'}).then(r => r.text()).then(t => t.trim()), new Promise(r => setTimeout(() => r(''), 4000))]); if (!/^[0-9a-f]{8}$/.test(v) || v === VER || sessionStorage.vista === v) return;
    if (link || busyIo) return toast('Hay una versión nueva. Se carga la próxima vez que abras la app.'); sessionStorage.vista = v; location.replace(location.pathname + '?v=' + v + location.hash); await new Promise(() => {}); } catch {}
}
chips(); openTrip(); route(); intro(); state(); unidades(imperial); aiUi(); cmpUi(); Asistente.ready.then(() => { iaLista = true; aiUi(); route(); if (last) renderScan(); });
if (actual() === 'manual') Taller.cargar().then(cargaUi);
alDia().then(solo);
}
