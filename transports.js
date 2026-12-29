// Formas de llegar al adaptador: app Android, Web Bluetooth (navegador) y simulador.
const Transports = (() => {
  // BLE: servicios serie que usan los adaptadores más comunes
  const UART = [['fff0','fff1','fff2'], ['ffe0','ffe1','ffe1'], ['18f0','2af0','2af1'], ['e7810a71-73ae-499d-8c15-faa9aef0c3f2','bef8d6c9-9c21-4c9e-b632-bd58c1009f9f','bef8d6c9-9c21-4c9e-b632-bd58c1009f9f']];
  const full = u => u.length === 4 ? `0000${u}-0000-1000-8000-00805f9b34fb` : u;

  function android(type, addr) {
    return {open:(onData, onClose) => new Promise((ok, no) => {
      let up = false;
      window.__obd = {data:onData, state:(s, msg) => { if (s === 'open') { up = true; ok(); } else if (up) onClose(msg); else no(Error(msg || 'No se pudo conectar')); }};
      Native.connect(type, addr);
    }), send:s => Native.send(s), close:() => Native.close()};
  }
  const limit = (p, ms, msg) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Error(msg)), ms); })]).finally(() => clearTimeout(t)); };
  const EXTRA = ['6e400001-b5a3-f393-e0a9-e50e24dcca9e', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '0000ae30-0000-1000-8000-00805f9b34fb', '0000fee7-0000-1000-8000-00805f9b34fb', '0000ff00-0000-1000-8000-00805f9b34fb'];
  let ultimo = null; // adaptador ya elegido: se puede volver a enlazar sin abrir la lista
  function webBluetooth(step = () => {}, ms = 1, otra = false) {
    let dev, tx;
    const canW = c => c.properties?.write || c.properties?.writeWithoutResponse;
    // Otros adaptadores: busca en los servicios una característica que avise y otra que reciba.
    async function guess(srv) {
      for (const s of [...UART.map(u => full(u[0])), ...EXTRA]) {
        try {
          const cs = await limit((await limit(srv.getPrimaryService(s), 5000 * ms, 'x')).getCharacteristics(), 5000 * ms, 'x');
          step('Servicio ' + s.slice(4, 8) + ': ' + cs.map(c => c.uuid.slice(4, 8) + (c.properties?.notify ? ' avisa' : '') + (canW(c) ? ' recibe' : '')).join(', '));
          const n = cs.find(c => c.properties?.notify || c.properties?.indicate), w = cs.find(c => c !== n && canW(c)) || (n && canW(n) ? n : null);
          if (n && w) return [n, w];
        } catch {}
      }
    }
    return {async open(onData, onClose) {
      step(otra ? 'Volviendo a enlazar' : 'Abriendo la lista de Bluetooth');
      dev = otra && ultimo || await limit(navigator.bluetooth.requestDevice({acceptAllDevices:true, optionalServices:[...UART.map(u => full(u[0])), ...EXTRA]}), 60000 * ms, 'La lista de Bluetooth no respondió. Si no llegó a aparecer, este navegador no deja usar Bluetooth dentro de claude.ai.');
      ultimo = dev; step('Elegido: ' + (dev.name || 'sin nombre'));
      dev.addEventListener?.('gattserverdisconnected', () => onClose('Se perdió la conexión'));
      const srv = await limit(dev.gatt.connect(), 20000 * ms, 'El adaptador no aceptó la conexión. Cierra otras apps de escáner, desenchúfalo diez segundos y prueba otra vez.');
      step('Enlazado. Buscando el canal de datos');
      let rx;
      for (const [s, n, w] of UART) {
        try { const sv = await limit(srv.getPrimaryService(full(s)), 5000 * ms, 'x'); rx = await limit(sv.getCharacteristic(full(n)), 5000 * ms, 'x'); tx = await limit(sv.getCharacteristic(full(w)), 5000 * ms, 'x'); step('Canal ' + s.slice(0, 8)); break; } catch { rx = tx = null; }
      }
      if (!rx) { const g = await guess(srv); if (g) { [rx, tx] = g; step('Canal deducido'); } }
      if (!rx) { try { dev.gatt.disconnect(); } catch {} throw Error('Se enlazó, pero no encontré un canal OBD. Puede que ese dispositivo no sea el adaptador.'); }
      const td = new TextDecoder();
      rx.addEventListener('characteristicvaluechanged', e => onData(td.decode(e.target.value)));
      await limit(rx.startNotifications(), 8000 * ms, 'El adaptador no activó el envío de datos.');
      if (otra) await new Promise(r => setTimeout(r, 700)); // deja pasar respuestas atrasadas de antes de la caída
      step('Canal abierto. Hablando con el ELM');
    }, async send(s) {
      const b = new TextEncoder().encode(s);
      for (let i = 0; i < b.length; i += 20) { const p = b.slice(i, i + 20); const f = tx.properties?.writeWithoutResponse ? 'writeValueWithoutResponse' : 'writeValueWithResponse'; await tx[tx[f] ? f : 'writeValue'](p); }
    }, close() { dev?.gatt?.disconnect(); }};
  }
  // Simulador: responde como un ELM327 conectado a una Tahoe con una falla en el cilindro 4.
  function demo() {
    let on, cleared = false, t0 = Date.now(), hdr = '7DF';
    const h = (n, w = 2) => Math.max(0, Math.round(n)).toString(16).toUpperCase().padStart(w, '0');
    const one = (id, d) => id + h(d.length / 2) + d.padEnd(14, 'A');
    const multi = (id, d) => { const L = [id + '1' + h(d.length / 2, 3) + d.slice(0, 12)]; for (let i = 12, n = 1; i < d.length; i += 14, n++) L.push(id + '2' + h(n & 15, 1) + d.slice(i, i + 14).padEnd(14, 'A')); return L.join('\r'); };
    function reply(c) {
      const s = (Date.now() - t0) / 1000, wave = Math.sin(s / 6), v = Math.max(0, 62 + 28 * wave), rpm = 1250 + 450 * wave + 30 * Math.sin(s * 3);
      if (c === 'ATZ') return 'ELM327 v1.5 (simulado)';
      if (c === 'ATRV') return '14.1V';
      if (c.startsWith('ATSH')) { hdr = c.slice(4); return 'OK'; }
      if (c.startsWith('AT')) return 'OK';
      const p = {'0100':'BFBF8001', '0103':'0200', '0144':'8000', '0120':'2002A001', '0140':'50000010', '0101':(cleared ? '00' : '82') + '07E5' + (cleared ? 'E5' : '04'), '010C':h(rpm * 4, 4), '010D':h(v), '0105':h(94 + 40 + 2 * wave), '0142':h(14200 + 150 * wave, 4),
        '0104':h((34 + 14 * wave) * 2.55), '0111':h((19 + 7 * wave) * 2.55), '0106':h((100 + 2 * wave) * 1.28), '0107':h(103.1 * 1.28), '0108':h((101 - 2 * wave) * 1.28), '0109':h(105.5 * 1.28), '010B':h(48 + 20 * wave), '010F':h(38 + 40),
        '0110':h((22 + 11 * wave) * 100, 4), '010E':h((22 + 64) * 2), '012F':h(61 * 2.55), '0123':h(900, 4), '0133':h(100), '0131':h(1240, 4), '015C':h(99 + 40)}[c];
      if (p) return one('7E8', '41' + c.slice(2) + p);
      if (c === '03') return cleared ? one('7E8', '4300') + '\r' + one('7EA', '4300') : one('7E8', '430203000304') + '\r' + one('7EA', '4300');
      if (c === '07') return one('7E8', cleared ? '4700' : '47010496') + '\r' + one('7EA', '4700');
      if (c === '0A') return one('7E8', '4A00');
      const mapa = {'0600':'00000001', '0620':'C0000001', '0640':'00000001', '0660':'00000001', '0680':'00000001', '06A0':'7F800000'}[c];
      if (mapa) return one('7E8', '46' + c.slice(2) + mapa);
      if (c === '0621' || c === '0622') return multi('7E8', '46' + c.slice(2) + 'A005' + (c === '0621' ? '3A00' : '5C00') + '00007000');
      if (/^06A[2-9]$/.test(c)) { const n = cleared ? 0 : [2, 0, 1, 148, 0, 3, 1, 0][+c[3] - 2]; return multi('7E8', '46' + c.slice(2) + '0B24' + h(n * .6, 4) + '0000FFFF' + c.slice(2) + '0C24' + h(n, 4) + '0000FFFF'); }
      const fz = !cleared && {'020200':'0304', '020D00':h(82), '020C00':h(2100 * 4, 4), '020400':h(71 * 2.55), '020500':h(96 + 40), '021100':h(38 * 2.55), '020B00':h(74), '020600':h(103 * 1.28), '020700':h(104 * 1.28), '024200':h(14100, 4), '022F00':h(48 * 2.55)}[c];
      if (fz) return one('7E8', '42' + c.slice(2) + fz);
      if (c === '0902') return multi('7E8', '490201' + [...'1GNSK7KC0GR000000'].map(x => h(x.charCodeAt())).join(''));
      if (c === '04') { cleared = true; return one('7E8', '44'); }
      if (c === '221940' && hdr === '7E2') return one('7EA', '621940' + h(88 + 40));
      if (c === '221470') return one('7E8', '621470' + h((34 + 8 * wave) / 0.578));
      return 'NO DATA';
    }
    return {async open(d) { on = d; }, send(s) { const c = s.trim(); setTimeout(() => on(reply(c) + '\r\r>'), 25); }, close() { on = () => {}; }};
  }
  return {puedeVolver:() => !!ultimo, elegido:() => ultimo && {id:ultimo.id, n:ultimo.name || ''},
    // Busca el adaptador de la última vez entre los que el navegador ya permitió.
    async recuerda(g) { try { const L = await limit(navigator.bluetooth.getDevices(), 5000, 'x'); ultimo ||= L.find(d => g.id && d.id === g.id) || (g.n && L.filter(d => d.name === g.n).length === 1 ? L.find(d => d.name === g.n) : null) || null; } catch {} return !!ultimo; }, android, webBluetooth, demo, isAndroidApp:() => typeof Native !== 'undefined', hasWebBt:() => !!navigator.bluetooth};
})();
if (typeof module !== 'undefined') module.exports = Transports;
