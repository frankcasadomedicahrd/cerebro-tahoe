{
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
const li = a => a.map(x => `<li>${esc(x)}</li>`).join('');
let link = null, demoOn = false, vals = {}, last = null, imperial = store.get('imp', false), session = 0;

// Un solo dueño del adaptador a la vez: el escaneo no se mezcla con la lectura en vivo.
let chain = Promise.resolve();
const lock = f => { const p = chain.catch(() => {}).then(f); chain = p; return p; };

const conv = (v, u) => !imperial ? [v, u] : u === '°C' ? [v * 9 / 5 + 32, '°F'] : u === 'km/h' ? [v * 0.6214, 'mph'] : u === 'kPa' ? [v * 0.145, 'psi'] : u === 'km' ? [v * 0.6214, 'mi'] : [v, u];
const SIG = {...OBD.PIDS, ...OBD.GM};
const DIALS = [['rpm', 0, 6000, 5500], ['speed', 0, 200, 999], ['ect', 40, 130, 110], ['volt', 10, 16, 15.5]];
const TILES = ['oil', 'tft', 'oilp', 'load', 'tps', 'ltft1', 'ltft2', 'stft1', 'stft2', 'map', 'iat', 'maf', 'adv', 'rail', 'baro', 'fuel', 'dist'];

function show(k) {
  const v = vals[k], s = SIG[k]; if (v == null) return ['–', conv(0, s.u)[1]];
  const [n, u] = conv(v, s.u); return [n.toFixed(s.d ?? 0), u];
}
function dial([k, lo, hi, red]) {
  const v = vals[k], pt = (f, r) => { const a = (-225 + 270 * f) * Math.PI / 180; return [(100 + r * Math.cos(a)).toFixed(1), (100 + r * Math.sin(a)).toFixed(1)]; };
  const arc = (a, b, r) => `M${pt(a, r)}A${r} ${r} 0 ${b - a > .667 ? 1 : 0} 1 ${pt(b, r)}`;
  const f = v == null ? 0 : Math.min(1, Math.max(0, (v - lo) / (hi - lo))), rf = (red - lo) / (hi - lo);
  let t = ''; for (let i = 0; i <= 10; i++) t += `<path d="M${pt(i / 10, 88)}L${pt(i / 10, i % 5 ? 81 : 76)}" stroke="var(--dink)" stroke-width="${i % 5 ? 1.5 : 3}"/>`;
  const [n, u] = show(k), [x, y] = pt(f, 70);
  return `<svg viewBox="0 0 200 200" role="img" aria-label="${SIG[k].name}: ${n} ${u}"><circle cx="100" cy="100" r="98" fill="var(--dial)"/>${rf < 1 ? `<path d="${arc(rf, 1, 88)}" fill="none" stroke="#c4161c" stroke-width="6"/>` : ''}${t}<path d="M100 100L${x} ${y}" stroke="#d3161d" stroke-width="5" stroke-linecap="round"/><circle cx="100" cy="100" r="9" fill="var(--dink)"/><g text-anchor="middle" fill="var(--dink)"><text x="100" y="146" font-size="34" class="num">${n}</text><text x="100" y="163" font-size="14">${u}</text><text x="100" y="183" font-size="13">${SIG[k].name}</text></g></svg>`;
}
function paint() {
  $('dials').innerHTML = DIALS.map(d => `<div class="dial">${dial(d)}</div>`).join('');
  $('tiles').innerHTML = TILES.filter(k => !link || link.has(k)).map(k => { const [n, u] = show(k); return `<div class="tile"><span>${SIG[k].name}${SIG[k].exp ? ' (GM)' : ''}</span><div class="num">${n} <small>${u}</small></div></div>`; }).join('');
  $('units').textContent = imperial ? 'Cambiar a km y °C' : 'Cambiar a millas y °F';
  if (!$('v-consumo').hidden) eco();
  const h = link ? Brain.live(vals).filter(a => a.u !== 'v').map(a => `<div class="alert ${a.u}"><div class="wrap"><b>${a.t}</b>${a.d}</div></div>`).join('') : '';
  if ($('alerts').innerHTML !== h) $('alerts').innerHTML = h; // evita repetir el aviso a lectores de pantalla
}
function state(msg) {
  $('status').textContent = msg || '2016 · 4x4 · 5.3L V8'; $('connect').textContent = link ? 'Desconectar' : 'Conectar'; $('connect').disabled = false;
  $('start').hidden = !!link; $('simbar').hidden = !(link && demoOn);
}
function toast(m) { const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = m; document.body.append(d); setTimeout(() => d.remove(), 5000); }

let steps = [], stepAt = 0, busyIo = null;
const step = t => { steps.push(((Date.now() - stepAt) / 1000).toFixed(1) + ' s  ' + t); $('startmsg').textContent = t + '…'; diag(); };
function diag(err) {
  if (err) steps.push(((Date.now() - stepAt) / 1000).toFixed(1) + ' s  FALLO: ' + err);
  $('diag').hidden = !steps.length; $('diagout').textContent = steps.join('\n'); touched.diag?.(steps.join('\n'));
}
async function start(io, demo) {
  disconnect(); const me = ++session; busyIo = io; $('connect').textContent = 'Cancelar';
  steps = []; stepAt = Date.now(); if (demo) diag(); else { let top = false; try { top = window.top === window; } catch {} steps.push(`Navegador: ${navigator.userAgent}`, `Página ${top ? 'principal' : 'dentro de otra'}; Bluetooth: ${navigator.bluetooth ? Object.getOwnPropertyNames(Object.getPrototypeOf(navigator.bluetooth)).concat(Object.keys(navigator.bluetooth)).join(' ').slice(0, 200) : 'no'}`); } $('status').textContent = 'Conectando…'; $('startmsg').textContent = 'Conectando. Puede tardar unos segundos.';
  const l = new OBD.Link(io);
  try {
    await io.open(s => l.onData(s), m => { if (session === me) { disconnect(); intro(m || 'Se perdió la conexión.'); } });
    const id = await l.init();
    if (session !== me) { io.close(); return; }
    busyIo = null; if (!demo) step('Conectado: ' + id);
    link = l; demoOn = demo; vals = {}; last = null; renderScan(); openTrip(); state('Conectado · ' + id); paint(); if (!demo) readOdo(l); loop(l);
  } catch (e) { l.closed = true; try { io.close(); } catch {} if (session === me) { busyIo = null; if (!demo) diag(e.message); state(); intro(e.message); } }
}
function disconnect() { session++; if (link && !demoOn) flush(); if (link) { link.closed = true; link.io.close(); } link = null; vals = {}; if (demoOn) { last = null; renderScan(); } demoOn = false; openTrip(); state(); paint(); }
async function loop(l) {
  const slow = [...DIALS.map(d => d[0]), ...TILES, 'lam', 'eth'].filter(k => !SIG[k].fast); let i = 0, fails = 0;
  while (link === l) {
    const ks = ['rpm', 'speed', l.has('frate') ? 'frate' : 'maf', 'fs', slow[i++ % slow.length]];
    for (const k of ks) {
      if (link !== l) return;
      try { const v = await lock(() => link === l ? l.read(k) : null); if (link !== l) return; vals[k] = v; fails = 0; }
      catch (e) { vals[k] = null; if (++fails > 5 && link === l) { disconnect(); intro('El adaptador dejó de responder. Vuelve a conectar.'); return; } }
    }
    track(); paint(); await new Promise(r => setTimeout(r, 60));
  }
}
const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
function intro(m) {
  $('startmsg').textContent = m || (Transports.isAndroidApp() ? 'Enchufa el adaptador bajo el volante, pon el encendido en ON y pulsa Conectar.'
    : apple ? Transports.hasWebBt() ? 'Enchufa el adaptador bajo el volante, pon el encendido en ON y pulsa Conectar. Debe ser Bluetooth LE.' : 'Safari no permite leer el adaptador. Prueba a abrir esta página en Bluefy, un navegador gratuito con Bluetooth. Todo lo demás funciona aquí.' : Transports.hasWebBt() ? 'Esta versión web puede no tener permiso para usar Bluetooth. La app Android se conecta directo al adaptador.' : 'Este navegador no puede usar Bluetooth. La guía funciona completa; para datos en vivo usa la app Android.');
}

/* Conexión */
function dialog(h) { $('dlgbody').innerHTML = h; if (!$('dlg').open) $('dlg').showModal(); }
const closeBtn = '<button class="small" data-x>Cerrar</button>';
$('dlg').addEventListener('click', e => { if (e.target.closest('[data-x]')) $('dlg').close(); });
$('dlg').addEventListener('close', () => { if (Transports.isAndroidApp()) Native.stopScan(); });
$('connect').onclick = () => {
  if (busyIo) { const io = busyIo; busyIo = null; session++; try { io.close(); } catch {} diag('cancelado'); state(); return intro('Conexión cancelada.'); }
  if (link) { disconnect(); return intro(); }
  if (!Transports.isAndroidApp()) { if (Transports.hasWebBt()) return start(Transports.webBluetooth(step), false); if (apple) return dialog('<h2>Datos en vivo en iPhone y iPad</h2><p>Safari no permite que las páginas usen Bluetooth. Instala <b>Bluefy</b>, gratis en la App Store, y abre esta página ahí. El adaptador debe ser Bluetooth LE: los de Wi-Fi y Bluetooth clásico no funcionan desde una página web.</p>' + closeBtn); return dialog('<h2>Falta la app Android</h2><p>Este navegador no puede hablar con el adaptador. Instala el archivo <b>CerebroTahoe.apk</b> en un teléfono Android, o prueba la demostración.</p>' + closeBtn); }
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
  const live = Object.keys(SIG).filter(k => vals[k] != null).map(k => { const [n, u] = show(k); return `${SIG[k].name}: ${n} ${u}`; });
  return [`Lectura Cerebro Tahoe${demoOn ? ' (DATOS SIMULADOS)' : ''} · ${new Date().toLocaleString('es-DO')}`, live.length ? live.join('\n') : 'Sin datos en vivo.', last ? report() : 'Sin escaneo de códigos.', steps.length ? 'Conexión:\n' + steps.join('\n') : ''].filter(Boolean).join('\n\n');
}
$('snap').onclick = () => copyText(reading(), 'Lectura copiada, sin tu VIN. Pégala en el chat.');
$('diagcopy').onclick = () => copyText(steps.join('\n'), 'Detalle copiado.');
$('units').onclick = () => { imperial = !imperial; store.set('imp', imperial); fillsUi(); tripsUi(); paint(); };

/* Escáner */
function codeCard(c, tag, open) {
  const k = Brain.code(c);
  return `<details class="item" ${open ? 'open' : ''}><summary><h3>${esc(c)} · ${esc(k.t)}</h3><span class="tag ${k.known ? k.u : ''}">${k.known ? URG[k.u] : 'Sin ficha'}</span></summary>${tag ? `<p class="note">${tag}</p>` : ''}${k.c.length ? `<b>Causas probables</b><ul>${li(k.c)}</ul>` : ''}<b>Qué hacer</b><ol>${li(k.p)}</ol></details>`;
}
function renderScan() {
  $('clear').hidden = $('copy').hidden = $('ask').hidden = !last; if (!last) { $('scanout').innerHTML = ''; return; }
  const m = {}; for (const [n, L] of [['Guardado', last.stored], ['Pendiente', last.pending], ['Permanente', last.permanent]]) for (const x of L) (m[x.code] ||= new Set()).add(n);
  const cs = Object.keys(m), r = last.ready, v = last.vin && Brain.vin(last.vin), inc = r ? r.tests.filter(t => !t.ok) : [];
  $('scanmsg').textContent = `${last.demo ? 'Simulado. ' : ''}${cs.length ? cs.length + (cs.length === 1 ? ' código' : ' códigos') : 'Sin códigos de motor ni transmisión'}${r ? ' · Check Engine ' + (r.mil ? 'encendida' : 'apagada') : ''}. Este escaneo no lee bolsas de aire ni todos los códigos de ABS.`;
  $('scanout').innerHTML = Brain.summary(last).map(b => `<div class="brain"><h3>${esc(b.t)}</h3><p>${esc(b.d)}</p></div>`).join('') + cs.map((c, i) => codeCard(c, [...m[c]].join(', '), !i)).join('')
    + (r ? `<div class="item"><h3>Prueba de emisiones</h3><p>${inc.length ? 'Faltan por completar: ' + inc.map(t => t.n).join(', ') + '. Maneja unos días en ciudad y carretera.' : 'Todos los monitores están completos.'}</p></div>` : '')
    + (v ? `<div class="item"><h3>VIN</h3><p>${esc(last.vin)}<br>${v}</p></div>` : '');
}
async function doScan() {
  if (!link) return toast('Conecta primero el adaptador o abre la demostración.');
  const l = link, b = $('scan'); b.disabled = true; $('scanmsg').textContent = 'Leyendo módulos…';
  try { const s = await lock(() => l.scan()); if (link !== l) return; last = {...s, demo:demoOn, at:new Date().toLocaleString('es-DO')}; renderScan(); }
  catch (e) { last = null; renderScan(); $('scanmsg').textContent = e.message; }
  finally { b.disabled = false; }
}
$('scan').onclick = doScan;
$('clear').onclick = () => { if (!link) return toast('Conecta primero el adaptador.'); dialog('<h2>¿Borrar los códigos?</h2><p>Hazlo con el encendido en ON y el motor apagado. Copia antes el informe.</p><p>Borrar no repara nada: apaga la luz, elimina los datos que ayudan a diagnosticar y reinicia los monitores de emisiones. Si la falla sigue, el código volverá.</p><p class="actions"><button id="yes">Borrar</button>' + closeBtn + '</p>');
  $('yes').onclick = async () => { $('dlg').close(); const l = link; if (!l) return;
    try { const ok = await lock(async () => { const rpm = await l.read('rpm'); if (!demoOn && rpm !== 0) throw Error(rpm == null ? 'No pude confirmar que el motor esté apagado. No borré nada.' : 'Apaga el motor y deja el encendido en ON. No borré nada.'); return l.clear(); });
      toast(ok ? 'Códigos borrados. Escaneando de nuevo.' : 'El vehículo no confirmó el borrado.'); doScan(); } catch (e) { toast(e.message); } }; };
function report() {
  const f = L => L.map(x => `${x.code} (${Brain.code(x.code).t})`).join('; ') || 'ninguno';
  return [`Informe Cerebro Tahoe${last.demo ? ' (DATOS SIMULADOS)' : ''} · ${last.at}`, 'Vehículo: Chevrolet Tahoe 2016 4x4 5.3L L83', odo() ? `Odómetro: ${odo()} km` : '', `Guardados: ${f(last.stored)}`, `Pendientes: ${f(last.pending)}`, `Permanentes: ${f(last.permanent)}`,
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

/* Síntomas */
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function symptoms() {
  const w = norm($('q').value).split(/\s+/).map(x => ({goma:'llanta', gomas:'llanta', guia:'volante', tapon:'trafico'}[x] || x)).filter(x => x.length > 2).map(x => x.length > 5 ? x.slice(0, 5) : x);
  const L = KB.symptoms.map(s => ({s, n:w.filter(x => norm(s.k + ' ' + s.t + ' ' + s.w + ' ' + s.p.join(' ')).includes(x)).length + 3 * w.filter(x => norm(s.k + ' ' + s.t).includes(x)).length})).filter(x => !w.length || x.n).sort((a, b) => b.n - a.n);
  $('sym').innerHTML = L.map(({s}, i) => `<details class="item" ${w.length && !i ? 'open' : ''}><summary><h3>${s.t}</h3><span class="tag ${s.u}">${URG[s.u]}</span></summary><p>${s.w}</p><ol>${li(s.p)}</ol>${s.b ? `<p class="note">Fuente: ${s.b.replace('B:', 'boletín GM').replace('N:', 'NHTSA')}</p>` : ''}</details>`).join('') || '<p>No encontré ese síntoma. Prueba con otra palabra o haz un escaneo.</p>';
}
$('q').oninput = symptoms;
$('tune').innerHTML = KB.tune.map(t => `<div class="item"><h3>${t.t}</h3><p>${t.d}</p></div>`).join('');

/* Mantenimiento */
const odo = () => +store.get('odo', 0) || 0;
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
function due(m, log) {
  if (m.sev && store.get('use', 's') !== 's') return {o:3, t:'Solo en uso severo', c:''};
  if (!log) { // sin historial: se supone la pieza original de 2016
    const n = Math.floor(odo() / m.km); if (!odo()) return {o:1, t:'Sin registro', c:'a'};
    if (n) return {o:.6, t:`Tocaba a los ${(n * m.km).toLocaleString('es-DO')} km`, c:'a'};
    if (m.y && new Date().getFullYear() - 2016 >= m.y) return {o:.7, t:'Toca por edad', c:'a'};
    const left = m.km - odo(); return {o:left < 5000 ? 1.5 : 2, t:'Faltan ' + left.toLocaleString('es-DO') + ' km', c:left < 5000 ? 'a' : 'v'};
  }
  if (!log.km && !m.y) return {o:2, t:'Hecho, falta el kilometraje', c:'v'};
  const left = odo() && log.km ? log.km + m.km - odo() : null;
  let days = null; if (m.y) { const [Y, M, D] = log.d.split('-').map(Number); days = Math.round((new Date(Y + m.y, M - 1, D) - Date.now()) / 864e5); }
  if ((left != null && left <= 0) || (days != null && days <= 0)) return {o:0, t:'Vencido', c:'r'};
  const s = [left != null && left.toLocaleString('es-DO') + ' km', days != null && (days > 60 ? Math.round(days / 30) + ' meses' : days + ' días')].filter(Boolean).join(' o ');
  return {o:(left != null && left < 1500) || (days != null && days < 45) ? 1.5 : 2, t:s ? 'Faltan ' + s : 'Escribe el odómetro', c:(left != null && left < 1500) || (days != null && days < 45) ? 'a' : 'v'};
}
function maint() {
  $('odonote').textContent = odo() ? 'Mientras manejas con la app conectada, el odómetro avanza solo. Corrígelo cuando difiera del tablero.' : 'Escribe el odómetro para saber qué piezas tocan.';
  const log = store.get('log', {}), open = new Set([...document.querySelectorAll('#maint details[open]')].map(d => d.dataset.id));
  $('maint').innerHTML = KB.maint.map(m => ({m, s:due(m, log[m.id])})).sort((a, b) => a.s.o - b.s.o).map(({m, s}, i, A) => (g => i && grp(A[i - 1].s.o) === g ? '' : `<h3 class="grp">${g}</h3>`)(grp(s.o)) + `<details class="item" data-id="${m.id}" ${open.has(m.id) ? 'open' : ''}><summary><h3>${m.t}</h3><span class="tag ${s.c}">${s.t}</span></summary>
    <p>${m.d}</p><p class="note">${m.wear ? 'Por desgaste, orientativo: ' : ''}Cada ${m.km.toLocaleString('es-DO')} km${m.y ? ` o ${m.y} ${m.y > 1 ? 'años' : 'año'}` : ''}${log[m.id] ? `. Último: ${esc(log[m.id].d)}${log[m.id].km ? `, ${log[m.id].km.toLocaleString('es-DO')} km` : ', kilometraje sin anotar'}` : '. Sin registro: supongo que es la pieza original'}</p><ol>${li(m.how)}</ol>
    <div class="done"><div><label for="d-${m.id}">Fecha del servicio</label><input type="date" id="d-${m.id}" value="${today()}" max="${today()}"></div><div><label for="k-${m.id}">Odómetro (km)</label><input type="number" inputmode="numeric" min="0" id="k-${m.id}" value="${odo() || ''}"></div><button class="small" data-done="${m.id}">Registrar servicio</button>${log[m.id] ? `<button class="small" data-undo="${m.id}">Quitar registro</button>` : ''}</div></details>`).join('');
}
$('maint').onclick = e => {
  const {done, undo} = e.target.dataset, log = store.get('log', {}); if (!done && !undo) return;
  if (undo) delete log[undo];
  else { const d = $('d-' + done).value, km = +$('k-' + done).value; if (!d || !(km > 0)) return toast('Completa la fecha y el odómetro.'); log[done] = {d, km}; if (km > odo()) { store.set('odo', km); $('odo').value = km; } }
  store.set('log', log); maint();
};
$('odo').value = odo() || ''; $('odo').oninput = e => { store.set('odo', Math.max(0, +e.target.value || 0)); store.set('frac', 0); maint(); };
const reps = () => Object.entries(store.get('rep', {})).sort((a, b) => b[1].d.localeCompare(a[1].d));
const dia = d => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).toLocaleDateString('es-DO', {day:'numeric', month:'short', year:'numeric'}); };
function repUi() {
  const L = reps(), sum = L.reduce((s, [, r]) => s + (r.cost || 0), 0);
  $('reps').innerHTML = L.map(([id, r]) => `<div class="item"><div class="row"><h3>${esc(r.t)}</h3>${r.cost ? `<span class="tag">${rd(+r.cost)}</span>` : ''}</div><p>${esc(dia(r.d))}${r.km ? ` · ${(+r.km).toLocaleString('es-DO')} km` : ''}${r.who ? ' · ' + esc(r.who) : ''}</p>${r.note ? `<p>${esc(r.note)}</p>` : ''}${r.until ? `<p class="note">${r.until >= today() ? 'Garantía hasta el' : 'Garantía vencida el'} ${esc(dia(r.until))}</p>` : ''}<button class="small" data-rep="${esc(id)}">Quitar</button></div>`).join('') || '<p>Anota aquí lo que hagas fuera del programa: así Claude lo toma en cuenta.</p>';
  $('repsum').textContent = sum ? `Total anotado: ${rd(sum)}.` : '';
}
$('reps').onclick = e => { const id = e.target.dataset.rep; if (!id || !confirm('¿Quitar esta reparación del historial?')) return; const L = store.get('rep', {}); delete L[id]; store.set('rep', L); repUi(); };
$('r-d').value = $('r-d').max = today();
$('r-add').onclick = () => {
  const v = k => $('r-' + k).value.trim(), r = {d:v('d'), t:v('t')}; if (!r.d || !r.t) return toast('Completa la fecha y qué se hizo.');
  if (+v('km') > 0) r.km = +v('km'); if (+v('cost') > 0) r.cost = +v('cost'); if (v('who')) r.who = v('who'); if (v('until')) r.until = v('until');
  store.set('rep', {...store.get('rep', {}), [Date.now().toString(36)]:r}); ['t', 'km', 'cost', 'who', 'until'].forEach(k => { $('r-' + k).value = ''; }); $('r-form').open = false; repUi(); toast('Reparación guardada.');
};
$('use').value = store.get('use', 's'); $('use').onchange = e => { store.set('use', e.target.value); maint(); };

/* Ficha */
$('recalls').innerHTML = KB.recalls.map(r => `<div class="item"><div class="row"><h3>${r.t}</h3><span class="tag ${r.u}">${r.n}</span></div><p>${r.d}</p></div>`).join('');
$('specs').innerHTML = '<tbody>' + KB.specs.map(s => `<tr><td>${s[0]}</td><td>${s[1]}</td></tr>`).join('') + '</tbody>';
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
function archive(t) { if (t.km > 0.5) store.set('trips', [{at:t.at, km:t.km, L:t.L * store.get('cal', 1), idle:t.idleS}, ...store.get('trips', [])].slice(0, 30)); }
function saveTrip() { savedAt = Date.now(); store.set('trip', {...trip.d, end:trip.d.s ? trip.d.end || Date.now() : Date.now()}); }
function track() {
  const r = trip.add(Date.now(), vals); if (!r || demoOn) return;
  trip.d.end = Date.now();
  // El odómetro avanza con lo que mide la app hasta que escribas el del tablero.
  acc.km += r.km; acc.L += r.L;
  if (Date.now() - savedAt > 10000) flush();
}
const acc = {km:0, L:0};
function flush() {
  const k = store.get('tank', {km:0, L:0}); store.set('tank', {km:k.km + acc.km, L:k.L + acc.L});
  if (odo()) { const o = odo() + store.get('frac', 0) + acc.km; store.set('odo', Math.floor(o)); store.set('frac', o % 1); if (document.activeElement !== $('odo')) $('odo').value = odo(); }
  acc.km = acc.L = 0; saveTrip();
}
async function readOdo(l) { try { const v = await lock(() => l.read('odo')); if (v > 0 && link === l) { store.set('odo', Math.floor(v)); store.set('frac', 0); $('odo').value = odo(); maint(); } } catch {} }

const dueMap = () => { const log = store.get('log', {}); return Object.fromEntries(KB.maint.map(m => [m.id, due(m, log[m.id]).o <= 1])); };
const codesNow = () => last ? [...new Set([...last.stored, ...last.pending].map(x => x.code))] : [];
const advice = () => Fuel.advise(trip.d, {codes:codesNow(), due:dueMap(), f:cal()});
function realEco() { const F = store.get('fills', []); if (F.length < 2) return null; const a = F.slice(0, 6), km = a[0].odo - a[a.length - 1].odo, gal = a.slice(0, -1).reduce((s, x) => s + x.gal, 0); return km > 0 && gal > 0 ? {kml:km / (gal * G), n:a.length - 1} : null; }
function eco() {
  const r0 = Fuel.rate(vals), r = r0 == null ? null : r0 * cal(), v = vals.speed, d = trip.d, t = Fuel.eco(d.km, d.L * cal()), real = demoOn ? null : realEco();
  const now = !link || r == null || v == null ? ['–', eu()] : r === 0 && v > 10 ? ['0', 'sin inyectar'] : v < 5 ? [f1(r / G, 2), 'gal/h parado'] : [f1(Math.min(ev(v / r), 199), 0), eu()];
  const cell = (n, a, b) => `<div><span>${n}</span><div class="num">${a}</div><small>${b}</small></div>`;
  $('eco').innerHTML = cell('Ahora', ...now) + cell('Este viaje', t ? f1(ev(t)) : '–', eu()) + cell('En la bomba', real ? f1(ev(real.kml)) : '–', real ? `${eu()}, ${real.n} ${real.n > 1 ? 'tanques' : 'tanque'}` : 'faltan tanqueos');
  const best = t || real?.kml, lo = ev(4.5), hi = ev(12), px = k => Math.min(100, Math.max(0, (ev(k) - lo) / (hi - lo) * 100)), E = Fuel.EPA, c = Fuel.kml(E.city), h = Fuel.kml(E.hwy);
  $('ecobar').innerHTML = `<div class="bar" role="img" aria-label="Referencia oficial: ${f1(ev(c), 0)} en ciudad a ${f1(ev(h), 0)} en carretera ${eu()}"><i style="left:${px(c)}%;width:${px(h) - px(c)}%"></i>${best ? `<b style="left:${px(best)}%"></b>` : ''}</div><p>Oficial EPA para tu modelo: ${f1(ev(c), 0)} ${eu()} en ciudad y ${f1(ev(h), 0)} en carretera.${best ? ' La marca es tu ' + (t ? 'viaje' : 'promedio en la bomba') + '.' : ''}</p>`;
  $('econote').textContent = d.km > 0.3 ? `${dist(d.km)} en ${Math.round(d.s / 60)} min · ${f1(d.L * cal() / G, 2)} galones · ${rd(cost(d.L * cal()))}${t ? ` · ${f1(100 / t)} L/100 km` : ''}${Math.abs(cal() - 1) > .001 ? ' · corregido con tus tanqueos' : ' · estimado, sin calibrar'}` : 'Conecta el adaptador y maneja: el viaje se mide solo. No mires el teléfono mientras conduces.';
  if (link && l0(link) === false) $('econote').textContent = 'Tu vehículo no entrega el flujo de aire, así que no puedo medir el consumo en vivo. Usa los tanqueos.';
  const A = advice(), hb = A.map(a => `<div class="item"><div class="row"><h3>${esc(a.t)}</h3>${a.n > 0.02 && a.n < 500 ? `<span class="tag a">aprox. ${rd(cost(a.n))}</span>` : ''}</div><p>${esc(a.d)}</p><p class="note">${esc(a.src)}</p></div>`).join('') || `<p>${d.km > 1 ? 'Nada que corregir en este viaje.' : 'Los consejos aparecen cuando la app mide al menos un viaje.'}</p>`;
  if ($('advice').innerHTML !== hb) $('advice').innerHTML = hb;
}
const l0 = l => l.has('maf') || l.has('frate');
function gasUi() {
  const g = gas(); $('gas').value = g.kind; if (document.activeElement !== $('price')) $('price').value = g.price; $('f-odo').placeholder = odo() || '';
  const [y, m, d] = g.at.split('-').map(Number), old = Date.now() - new Date(y, m - 1, d) > 7 * 864e5;
  $('gasnote').innerHTML = (g.kind === 'regular' ? 'La regular queda por debajo del octanaje que pide el manual. Usa premium. ' : '') + `Precio del ${new Date(y, m - 1, d).toLocaleDateString('es-DO', {day:'numeric', month:'long', year:'numeric'})}${old ? ', ya puede haber cambiado' : ''}. Cambia cada sábado: <a href="https://combustibles.do/" target="_blank" rel="noopener">ver el vigente</a>.`;
}
$('gas').onchange = e => { store.set('gas', {...gas(), kind:e.target.value, price:Fuel.GAS[e.target.value], at:Fuel.GAS.at}); gasUi(); paint(); };
$('price').onchange = e => { const p = +e.target.value; if (p > 0) store.set('gas', {...gas(), price:p, at:today()}); gasUi(); paint(); };
$('fill').onclick = () => {
  if (demoOn) return toast('Sal de la demostración para guardar un tanqueo real.');
  const g = +$('f-gal').value, o = +$('f-odo').value, F = store.get('fills', []);
  if (!(g > 0 && g <= 28) || !(o > 0)) return toast('Escribe los galones (hasta 28) y el odómetro.');
  if (F[0] && o <= F[0].odo) return toast('El odómetro debe ser mayor que el del tanqueo anterior.');
  flush(); const f = F[0] && Fuel.calibrate(o - F[0].odo, g * G, store.get('tank', {km:0, L:0}));
  store.set('fills', [{d:today(), odo:o, gal:g, price:gas().price}, ...F].slice(0, 40)); store.set('tank', {km:0, L:0}); store.set('odo', o); store.set('frac', 0); $('odo').value = o;
  if (f) store.set('cal', f); $('f-gal').value = $('f-odo').value = '';
  toast(f ? 'Guardado. La medición quedó corregida con este tanque.' : 'Tanqueo guardado.'); fillsUi(); maint(); gasUi(); paint();
};
function fillsUi() {
  const F = store.get('fills', []);
  $('fills').innerHTML = F.length ? `<table><tbody>${F.slice(0, 8).map((x, i) => { const p = F[i + 1]; return `<tr><td>${esc(x.d)}<br>${x.odo.toLocaleString('es-DO')} km</td><td>${f1(x.gal, 2)} gal · ${rd(x.gal * x.price)}${p ? `<br><b>${f1(ev((x.odo - p.odo) / (x.gal * G)))} ${eu()}</b>` : ''}</td></tr>`; }).join('')}</tbody></table><button class="small" id="unfill">Quitar el último</button>` : '';
  if (F.length) $('unfill').onclick = () => { store.set('fills', store.get('fills', []).slice(1)); fillsUi(); paint(); };
}
$('newtrip').onclick = () => { if (demoOn) return toast('En la demostración no se guardan viajes.'); flush(); archive(trip.d); trip = new Fuel.Trip(); saveTrip(); tripsUi(); paint(); };
function tripsUi() {
  const T = store.get('trips', []);
  $('trips').innerHTML = T.length ? `<table><tbody>${T.slice(0, 10).map(t => `<tr><td>${new Date(t.at).toLocaleDateString('es-DO', {day:'numeric', month:'short'})}<br>${dist(t.km)}</td><td>${t.L > 0 ? f1(ev(t.km / t.L)) : '–'} ${eu()} · ${rd(cost(t.L))}<br>${Math.round(t.idle / 60)} min parado</td></tr>`).join('')}</tbody></table>` : '<p class="note">Cada viaje se cierra solo tras 30 minutos sin conexión.</p>';
}
$('ecotips').innerHTML = KB.eco.map(e => `<div class="item"><h3>${e[0]}</h3><p>${e[1]}</p><p class="note">${e[2]}</p></div>`).join('');
$('parts').onclick = async () => {
  const log = store.get('log', {}), L = KB.maint.map(m => ({m, s:due(m, log[m.id])})).filter(x => x.s.o < 2).sort((a, b) => a.s.o - b.s.o);
  const t = [`Chevrolet Tahoe 2016 4x4 5.3L L83${odo() ? `, ${odo().toLocaleString('es-DO')} km` : ''}`, ...L.map(({m, s}) => `- ${m.t}: ${s.t}. ${m.d}`)].join('\n');
  copyText(t, 'Lista copiada.');
};

/* Claude */
let chat = store.get('chat', []), run = null;
const SYS = Asistente.system(KB);
function context() {
  const log = store.get('log', {}), F = store.get('fills', []), A = advice(), real = demoOn ? null : realEco(), c = L => L.map(x => x.code).join(', ') || 'ninguno';
  return [demoOn ? 'DATOS SIMULADOS DE DEMOSTRACIÓN' : '', 'Fecha: ' + today(), odo() ? `Odómetro: ${odo()} km` : 'Odómetro: no registrado', 'Uso: ' + (store.get('use', 's') === 's' ? 'severo' : 'normal'), 'Gasolina: ' + gas().kind + `, RD$${gas().price} por galón`,
    last ? `Escaneo (${last.demo ? 'simulado, ' : ''}${last.at}): guardados ${c(last.stored)}; pendientes ${c(last.pending)}; permanentes ${c(last.permanent)}; Check Engine ${last.ready ? last.ready.mil ? 'encendida' : 'apagada' : 'sin dato'}` : 'Escaneo: no se ha hecho',
    link ? 'En vivo: ' + Object.keys(SIG).filter(k => vals[k] != null).map(k => `${SIG[k].name} ${(+vals[k]).toFixed(SIG[k].d ?? 0)} ${SIG[k].u}`).join('; ') : 'En vivo: sin conexión',
    trip.d.km > .5 ? `Viaje: ${f1(trip.d.km)} km, ${f1(trip.d.L * cal() / G, 2)} galones, ${Math.round(trip.d.idleS / 60)} min parado, ${trip.d.hard} acelerones, ${trip.d.brake} frenazos. Consejos de la app: ${A.map(a => a.t).join('; ') || 'ninguno'}` : '',
    real ? `Consumo real en la bomba: ${f1(real.kml * G)} km/galón en ${real.n} tanques` : F.length ? '' : 'Consumo real: sin tanqueos registrados',
    'Servicios: ' + KB.maint.map(m => `${m.t}: ${due(m, log[m.id]).t}${log[m.id] ? ` (último ${log[m.id].d}, ${log[m.id].km ? log[m.id].km + ' km' : 'km sin anotar'})` : ' (sin registro)'}`).join('; '),
    reps().length ? 'Reparaciones hechas: ' + reps().map(([, r]) => `${r.d} ${r.t}${r.note ? ` (${r.note})` : ''}${r.until ? `, garantía hasta ${r.until}` : ''}`).join('; ') : ''].filter(Boolean).join('\n');
}
const IDEAS = ['¿Qué debo reparar primero?', '¿Por qué gasto tanta gasolina?', '¿Qué piezas compro según mi odómetro?'];
function bubble(m, i) { return m.role === 'user' ? `<div class="me">${esc(m.show)}</div>` : `<div class="ai">${Asistente.html(m.content)}${(m.src || []).length ? `<p class="note">Fuentes: ${m.src.slice(0, 8).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join(' · ')}</p>` : ''}${m.note ? `<p class="note">${esc(m.note)}</p>` : ''}</div>`; }
function aiUi() {
  const k = Asistente.mode(), can = k === 'clave' || k === 'cuenta';
  $('chat').innerHTML = chat.map(bubble).join(''); $('ai-box').hidden = !can; $('ai-ideas').hidden = !!chat.length; $('ai-new').hidden = !chat.length;
  $('ai-ideas').innerHTML = IDEAS.map(t => `<button class="small" data-idea>${t}</button>`).join('');
  const share = Transports.isAndroidApp() ? '<button class="small" data-ai="share">Abrir en la app de Claude</button>' : '';
  $('ai-setup').innerHTML = k === 'clave' ? `<p>Claude ve tu odómetro, códigos, consumo y servicios en cada pregunta.</p><div class="actions">${share}<button class="small" data-ai="drop">Quitar mi clave</button></div>`
    : k === 'cuenta' ? '<p>Usa tu cuenta de Claude: la primera vez te pedirá permiso. Aquí Claude ve lo que hayas guardado en esta página, no los datos en vivo de la camioneta.</p>'
    : k === 'no' ? '<p>Claude funciona en la app Android o en la página de claude.ai con tu sesión iniciada.</p>'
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
    const r = await Asistente.ask(SYS, hist, {web:$('ai-web').checked, signal:mine.signal, onUpdate:r => { if (run === mine) live.innerHTML = Asistente.html(r.text) + (r.busy || !r.text ? `<p class="note">${r.busy || 'Pensando…'}</p>` : ''); }});
    if (run !== mine) return;
    if (!r.text) { $('ai-q').value = q; if (!mine.signal.aborted) toast(r.note() || 'Claude no devolvió texto.'); }
    else { const c = r.cost(), note = [mine.signal.aborted ? 'Detenida por ti.' : r.note(), c ? `Costo aproximado: US$${c.toFixed(3)}` : ''].filter(Boolean).join(' '); chat = [...hist, {role:'assistant', content:r.text, src:r.sources, note}].slice(-20); store.set('chat', chat); }
  } catch (e) { if (run === mine) { $('ai-q').value = q; toast(e.message); } }
  finally { if (run === mine) { run = null; $('ai-go').textContent = 'Preguntar'; aiUi(); } }
}
$('ai-go').onclick = send;
$('ai-new').onclick = () => { const r = run; run = null; r?.abort(); chat = []; store.set('chat', chat); $('ai-go').textContent = 'Preguntar'; aiUi(); };
$('ask').onclick = () => { location.hash = '#claude'; $('ai-q').value = 'Explícame estos códigos: causa más probable y qué pruebas hago primero.'; };

/* Sincronización */
const SYNC = {wait:'Sincronizando con tu cuenta…', busy:'Guardando en tu cuenta…', ok:'Sincronizado entre tus dispositivos.', slow:'Sin respuesta de tu cuenta. Los cambios quedan aquí y se enviarán al reconectar.', off:'Sin sincronizar. Los datos quedan solo en este dispositivo.'};
if (window.claude?.use) touched = Sync.start({store, claude:window.claude, onState:s => { $('sync').textContent = SYNC[s]; }, onData() {
  imperial = store.get('imp', false);
  if (document.activeElement !== $('odo')) $('odo').value = odo() || '';
  $('use').value = store.get('use', 's');
  if (!run) { chat = store.get('chat', []); aiUi(); }
  if (!$('maint').contains(document.activeElement)) maint();
  repUi(); gasUi(); fillsUi(); tripsUi(); paint();
}});

/* Secciones */
const V = ['tablero', 'consumo', 'claude', 'escaner', 'mantenimiento', 'sintomas', 'ficha'];
function route() { const h = V.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'tablero'; V.forEach(v => $('v-' + v).hidden = v !== h); document.querySelectorAll('nav a').forEach(a => a.hash === '#' + h ? (a.setAttribute('aria-current', 'page'), a.scrollIntoView({block:'nearest', inline:'center'})) : a.removeAttribute('aria-current')); }
addEventListener('hashchange', () => { route(); scrollTo(0, 0); paint(); });
openTrip(); route(); intro(); state(); paint(); symptoms(); maint(); repUi(); gasUi(); fillsUi(); aiUi(); Asistente.ready.then(aiUi);
}
