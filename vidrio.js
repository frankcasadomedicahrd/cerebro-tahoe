// Lo que se mueve: el lente del menú que sigue el dedo o el ratón, las gráficas que crecen y las piezas que responden al toque. No toca datos.
(() => {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  /* Menú: el lente es nav::before y se mueve con --x y --w. Se puede deslizar el dedo y soltar sobre otra sección. */
  function menu(nav) {
    let x = null, v = 0, meta = 0, ancho = 0, corre = 0, puntero = null, desde = null, movio = false, elegido = null, tClic = 0;
    const L = () => [...nav.querySelectorAll('a')], caja = a => ({x:a.offsetLeft, w:a.offsetWidth}), act = () => nav.querySelector('[aria-current]');
    const cerca = c => L().reduce((m, a) => { const b = caja(a), d = Math.abs(b.x + b.w / 2 - c); return !m || d < m.d ? {a, d} : m; }, null)?.a;
    function pinta() {
      const s = quieto.matches ? 0 : Math.min(.22, Math.abs(v) / 90); nav.style.setProperty('--x', x.toFixed(1) + 'px'); nav.style.setProperty('--w', ancho.toFixed(1) + 'px'); nav.style.setProperty('--sx', (1 + s).toFixed(3)); nav.style.setProperty('--sy', (1 - s * .5).toFixed(3));
      const c = x + ancho / 2, b = cerca(c); for (const a of L()) { const q = caja(a); a.classList.toggle('bajo', a === b); a.style.setProperty('--g', puntero == null || quieto.matches ? 0 : Math.max(0, 1 - Math.abs(q.x + q.w / 2 - c) / (q.w * 1.3)).toFixed(2)); }
    }
    function paso() { v = (v + (meta - x) * .2) * .68; x += v; if (Math.abs(v) < .1 && Math.abs(meta - x) < .3) { x = meta; v = 0; corre = 0; } else corre = requestAnimationFrame(paso); pinta(); }
    function va(m, w, salta) { meta = m; ancho = w; if (x == null || salta || quieto.matches) { cancelAnimationFrame(corre); corre = v = 0; x = m; pinta(); } else if (!corre) corre = requestAnimationFrame(paso); }
    function reposo(salta) { const a = act(); if (!a || !a.offsetWidth) { if (!nav.offsetWidth) x = null; return; } const b = caja(a); va(b.x, b.w, salta); }
    const sigue = e => { const r = nav.getBoundingClientRect(), A = L(); if (!A.length) return; const a = caja(A[0]), z = caja(A.at(-1)), c = e.clientX - r.left - nav.clientLeft, w = caja(cerca(c)).w; va(Math.min(z.x + z.w - w, Math.max(a.x, c - w / 2)), w); };
    const suelta = () => { puntero = desde = null; reposo(); pinta(); };
    nav.addEventListener('pointerdown', e => { if (e.button) return; puntero = e.pointerId; desde = e.target.closest('a'); movio = false; nav.x0 = e.clientX; });
    nav.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' && puntero !== e.pointerId) return; if (desde && Math.abs(e.clientX - nav.x0) > 8) movio = true; if (e.pointerType === 'mouse') puntero ??= e.pointerId; if (e.pointerType === 'mouse' || movio) sigue(e); });
    nav.addEventListener('pointerup', e => {
      if (desde && (movio || e.pointerType !== 'mouse')) { const r = nav.getBoundingClientRect(), a = movio ? cerca(e.clientX - r.left) : desde; if (e.clientY > r.top - 50 && e.clientY < r.bottom + 50 && a) { elegido = a; tClic = Date.now(); if (!a.hasAttribute('aria-current')) location.hash = a.getAttribute('href'); } }
      desde = null; if (e.pointerType !== 'mouse') suelta();
    });
    nav.addEventListener('click', e => { if (Date.now() - tClic < 400 && e.target.closest('a') !== elegido) { e.preventDefault(); e.stopPropagation(); } }, true); // el deslizamiento ya eligió
    nav.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') suelta(); }); nav.addEventListener('pointercancel', suelta); nav.addEventListener('dragstart', e => e.preventDefault());
    new MutationObserver(M => reposo(M.some(m => m.type === 'childList'))).observe(nav, {childList:true, subtree:true, attributes:true, attributeFilter:['aria-current', 'hidden']});
    new ResizeObserver(() => reposo(true)).observe(nav); reposo(true);
  }
  document.querySelectorAll('#tabs,#sub').forEach(menu);

  /* Gráficas: crecen al aparecer. Si el número cambia, siguen desde donde estaban en vez de empezar de cero. */
  const Q = '.uso i,.bar i,.gauge i,.cols i,svg.lin', DUR = 850, antes = new Map();
  const llave = e => { const p = e.closest('[id]') || document.body; return p.id + '|' + (e.closest('[data-k]')?.dataset.k || [...p.querySelectorAll(Q)].indexOf(e)); };
  function crece(e) {
    const k = llave(e), lin = e.matches('svg'), alto = !!e.closest('.cols'), al = lin ? 1 : parseFloat(alto ? e.style.height : e.style.width) || 0, h = antes.get(k), t = performance.now(), sigue = h && t - h.t < DUR;
    if (h && !sigue && h.al === al) return; const de = sigue ? h.de : h ? h.al : 0; antes.set(k, {de, al, t:sigue ? h.t : t}); if (!al || quieto.matches) return;
    const f = de / al, a = e.animate(lin ? [{clipPath:'inset(-4px 100% -4px 0)'}, {clipPath:'inset(-4px 0 -4px 0)'}] : [{transform:alto ? `scaleY(${f})` : `scaleX(${f})`}, {transform:'none'}], {duration:DUR, easing:'cubic-bezier(.2,.9,.25,1)', delay:alto && !h ? [...e.closest('.cols').querySelectorAll('i')].indexOf(e) * 45 : 0, fill:'backwards'}); if (sigue) a.currentTime = t - h.t;
  }
  const ve = new IntersectionObserver(E => E.forEach(x => x.isIntersecting && crece(x.target))), mira = n => { if (n.nodeType !== 1) return; if (n.matches(Q)) ve.observe(n); n.querySelectorAll(Q).forEach(e => ve.observe(e)); };
  const main = document.querySelector('main'); mira(main); new MutationObserver(M => M.forEach(m => { m.addedNodes.forEach(mira); m.removedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches(Q)) ve.unobserve(n); n.querySelectorAll(Q).forEach(e => ve.unobserve(e)); } }); })).observe(main, {childList:true, subtree:true});
  addEventListener('hashchange', () => antes.clear());

  /* Piezas que responden: la luz sigue el dedo, se inclinan un poco y se hunden al tocarlas. */
  const R = '.card,.quick a,.cta,button,.btn', G = '.card,.quick a'; let pieza = null;
  const deja = () => { if (!pieza) return; pieza.classList.remove('luz', 'toca'); for (const p of ['--mx', '--my', '--rx', '--ry']) pieza.style.removeProperty(p); pieza = null; };
  const mueve = e => {
    const n = e.target.closest?.(R); if (n !== pieza) { deja(); if (!n || n.disabled) return; pieza = n; n.classList.add('luz'); } if (!n || quieto.matches) return;
    const r = n.getBoundingClientRect(), a = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), b = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)); n.style.setProperty('--mx', a * 100 + '%'); n.style.setProperty('--my', b * 100 + '%'); if (n.matches(G)) { n.style.setProperty('--ry', (a - .5) * 7 + 'deg'); n.style.setProperty('--rx', (.5 - b) * 7 + 'deg'); }
  };
  addEventListener('pointermove', mueve, {passive:true}); addEventListener('pointerdown', e => { mueve(e); pieza?.classList.add('toca'); }, {passive:true});
  addEventListener('pointerup', e => { pieza?.classList.remove('toca'); if (e.pointerType !== 'mouse') deja(); }, {passive:true}); addEventListener('pointercancel', deja, {passive:true}); document.documentElement.addEventListener('pointerleave', deja); addEventListener('hashchange', deja);
})();
