// Consulta a Claude. En la app Android usa la clave API del dueño, guardada y enviada solo por el código nativo.
// En la página de claude.ai usa la cuenta de quien la abre.
const Asistente = (() => {
  const MODEL = 'claude-opus-5-6';
  const US = {in:4, out:20, read:0.2, write:5, search:0.01}; // US$ por millón de tokens; búsqueda por unidad

  function system(KB) {
    const j = x => JSON.stringify(x);
    return `Eres el asistente mecánico de Cerebro Tahoe. Ayudas al dueño de una Chevrolet Tahoe 2016 4x4, motor 5.3L V8 L83 (inyección directa, AFM), transmisión 6L80, en Santo Domingo, República Dominicana. No es mecánico profesional.

Cómo respondes:
- En español claro y directo. Empieza por la conclusión. Párrafos cortos y listas; sin tablas.
- Usa los datos del vehículo que acompañan cada pregunta. Si dicen SIMULADOS, aclara que no son de su camioneta.
- Para un diagnóstico, da la causa más probable, las pruebas en orden de la más barata a la más cara, y qué resultado confirma cada una. No mandes a cambiar piezas sin una prueba.
- Distingue lo que sale de la guía de lo que es conocimiento general. Si no sabes un torque, número de pieza o precio, dilo y remite al manual de taller o al distribuidor; no lo inventes.
- Si hay riesgo de seguridad (frenos, dirección, recalentamiento, presión de aceite, combustible, bolsas de aire), dilo primero y di si debe dejar de manejar.
- Unidades: usa las que indiquen los datos del vehículo (kilómetros o millas). Galones de EE. UU. y pesos dominicanos (RD$) siempre.

Contexto local:
- Calor y tapones: el manual lo clasifica como uso severo.
- La gasolina dominicana se clasifica en RON: regular 89 y premium 95 (NORDOM 476). El manual pide 87 octanos según ASTM D4814, la escala de EE. UU. (AKI). 89 RON equivale a unos 84 o 85 AKI, por debajo del mínimo; la premium cumple.
- Los precios de combustibles cambian cada sábado.
- Santo Domingo Motors es el representante de Chevrolet en el país.

Guía de la app (JSON):
fichas=${j(KB.specs.map(s => s.slice(0, 2)))}
servicios=${j(KB.maint)}
recalls_del_modelo=${j(KB.recalls)}
codigos=${j(KB.codes)}
sintomas=${j(KB.symptoms)}
fusibles=${j(KB.fuses)}`;
  }
  const body = (sys, messages, web) => ({model:MODEL, max_tokens:16000, stream:true, fallbacks:'default', output_config:{effort:'medium'},
    system:[{type:'text', text:sys, cache_control:{type:'ephemeral'}}], messages:messages.map(({role, content}) => ({role, content})),
    ...(web ? {tools:[{type:'web_search_20260318', name:'web_search', max_uses:4}]} : {})});

  // Arma la respuesta a partir de los eventos SSE.
  class Reply {
    constructor() { this.text = ''; this.sources = []; this.stop = null; this.done = false; this.err = null; this.busy = ''; this.u = {}; }
    feed(s) {
      let e; try { e = JSON.parse(s); } catch { return; }
      if (e.type === 'message_start') Object.assign(this.u, e.message?.usage);
      else if (e.type === 'content_block_start') {
        const b = e.content_block || {}; this.busy = b.type === 'server_tool_use' ? 'Buscando en internet…' : '';
        if (b.type === 'text') this.text += (this.text && !/\s$/.test(this.text) && this.gap ? '\n\n' : '') + (b.text || '');
        this.gap = b.type !== 'text';
      }
      else if (e.type === 'content_block_delta') {
        const d = e.delta || {};
        if (d.type === 'text_delta') this.text += d.text;
        else if (d.type === 'citations_delta' && /^https?:/.test(d.citation?.url) && !this.sources.some(x => x.url === d.citation.url)) this.sources.push({url:d.citation.url, title:d.citation.title || d.citation.url});
      }
      else if (e.type === 'message_delta') { this.stop = e.delta?.stop_reason ?? this.stop; Object.assign(this.u, e.usage); }
      else if (e.type === 'message_stop') this.done = true;
      else if (e.type === 'error') this.err = explain(e.error?.type === 'overloaded_error' ? 529 : 500, s);
    }
    cost() { const u = this.u; return ((u.input_tokens || 0) * US.in + (u.output_tokens || 0) * US.out + (u.cache_read_input_tokens || 0) * US.read + (u.cache_creation_input_tokens || 0) * US.write) / 1e6 + (u.server_tool_use?.web_search_requests || 0) * US.search; }
    note() { return this.stop === 'refusal' ? 'Claude no pudo responder esta pregunta. Prueba a plantearla de otra forma.' : this.stop === 'max_tokens' || this.stop === 'pause_turn' ? 'La respuesta quedó incompleta. Escribe "continúa".' : !this.done ? 'La conexión se cortó antes de terminar.' : ''; }
  }
  function explain(code, raw) {
    if (/credit balance/i.test(raw)) return 'Tu cuenta de API no tiene saldo. Agrégalo en platform.claude.com, en Billing.';
    return {0:'No hay conexión a internet. Si usas un adaptador Wi-Fi, activa los datos móviles.', 400:'Claude rechazó la consulta. Puede requerir una actualización de la app.', 401:'La clave no es válida o fue eliminada. Cámbiala abajo.', 403:'Esa clave no tiene permiso para usar este modelo.', 404:'Tu cuenta no tiene acceso a este modelo.', 429:'Llegaste al límite de uso. Espera un minuto y vuelve a intentar.', 529:'Claude está saturado. Intenta en un momento.'}[code] || 'Claude tuvo un problema. Intenta de nuevo.';
  }

  const native = () => typeof Native !== 'undefined' && !!Native.ask;
  let seq = 0, page = null;
  const ready = (async () => { try { page = await window.claude?.use?.('sample') ?? null; } catch { page = null; } })();
  const mode = () => native() ? (Native.hasKey() ? 'clave' : 'sinclave') : page ? 'cuenta' : 'no';

  // messages termina en un turno del usuario. Devuelve Reply; lanza Error con un mensaje para mostrar.
  function ask(sys, messages, {web, onUpdate, signal}) {
    if (native()) return new Promise((ok, no) => {
      const id = String(++seq), r = new Reply();
      window.__ai = (i, kind, data) => {
        if (i !== id) return;
        if (kind === 'data') { r.feed(data); r.err ? no(Error(r.err)) : onUpdate(r); }
        else if (kind === 'end') ok(r);
        else no(Error(explain(+kind, data)));
      };
      signal.addEventListener('abort', () => { Native.stopAsk(); ok(r); });
      Native.ask(id, JSON.stringify(body(sys, messages, web)));
    });
    const r = new Reply(), m = messages.map(({role, content}) => ({role, content})); m[0] = {role:'user', content:sys + '\n\n---\n\n' + m[0].content};
    return page(m, {cache:false, signal, ...(web ? {webSearch:true} : {}), onText:({text}) => { r.text = text; onUpdate(r); }}).then(x => {
      r.text = x.text; r.done = true; r.stop = x.truncated ? 'max_tokens' : 'end_turn'; r.sources = (x.sources || []).filter(s => /^https?:/.test(s.url)); return r;
    }, e => { if (signal.aborted) return r; throw Error({not_granted:'No diste permiso para usar tu cuenta de Claude en esta página.', rate_limited:'Llegaste al límite de uso de tu cuenta. Intenta más tarde.'}[e.code] || 'Claude no pudo responder. Intenta de nuevo.'); });
  }

  // Markdown mínimo y seguro: primero se escapa todo, después se agregan solo etiquetas propias.
  function html(t) {
    const esc = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
    const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '$1').replace(/(^|\W)\*(\S.*?)\*(?=\W|$)/g, '$1<i>$2</i>').replace(/\[([^\]]+)\]\(https?:[^)]*\)/g, '$1');
    let o = '', l = '';
    const close = () => { if (l) o += `</${l}>`; l = ''; };
    for (const x of t.split('\n')) {
      let m;
      if (m = x.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(.*)/)) { const k = m[1] ? 'ul' : 'ol'; if (l !== k) { close(); o += m[2] && m[2] !== '1' ? `<ol start="${m[2]}">` : `<${k}>`; l = k; } o += `<li>${inl(m[3])}</li>`; }
      else if (!x.trim()) continue;
      else { close(); o += (m = x.match(/^#{1,6}\s+(.*)/)) ? `<h4>${inl(m[1])}</h4>` : /^\s*-{3,}\s*$/.test(x) ? '' : `<p>${inl(x)}</p>`; }
    }
    close(); return o;
  }
  return {ask, mode, ready, system, body, Reply, explain, html};
})();
if (typeof module !== 'undefined') module.exports = Asistente;
