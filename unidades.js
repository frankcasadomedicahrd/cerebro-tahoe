// Conversión de lo que se ve. Los datos guardados siguen siempre en unidades métricas.
const Unidades = (() => {
  const KMI = 1.609344, f = (x, d = 0) => (+x.toFixed(d)).toLocaleString('en-US', {maximumFractionDigits:d});
  const conv = (v, u) => u === '°C' ? [v * 9 / 5 + 32, '°F'] : u === 'km/h' ? [v / KMI, 'mph'] : u === 'kPa' ? [v * 0.1450377, 'psi'] : u === 'km' ? [v / KMI, 'mi'] : u === 'L/h' ? [v / 3.78541, 'gal/h'] : [v, u];
  // Cifras redondas en km dan cifras redondas en millas; un odómetro exacto se convierte exacto.
  const millas = km => { const m = km / KMI, p = km < 1000 || km % 1000 ? 1 : m >= 40000 ? 1000 : m >= 10000 ? 500 : 100; return f(Math.round(m / p) * p); };
  const T = {
    'km/h':x => [f(x / KMI), 'mph'], km:x => [millas(x), 'mi'], '°C':x => [f(x * 1.8 + 32), '°F'],
    kPa:x => [f(x * 0.1450377, x < 140 ? 1 : 0), 'psi'], 'N·m':x => [f(x * 0.737562), 'lb·pie'],
    L:x => x >= 50 ? [f(x / 3.78541), 'galones'] : [f(x / 0.946353, 1), 'cuartos'], cm:x => [f(x / 2.54), 'pulgadas'], mm:x => [f(x / 25.4, 3), 'pulgadas'],
  };
  const N = '\\d[\\d,]*(?:\\.\\d+)?', RE = new RegExp(`(?<![\\w.,-])(${N})(?:( a | y )(${N}))? (km/h|km|°C|kPa|N·m|L|cm|mm)(?![\\wáéíóú/])(?: \\((\\d+) lb·pie\\))?`, 'g');
  // Convierte las cifras dentro de un texto: "71 a 93 °C" pasa a "160 a 199 °F". Una llave de 10 mm no se convierte.
  const texto = t => String(t).replace(RE, (todo, a, y, b, u, lb) => {
    if (u === 'mm' && !a.includes('.')) return todo; if (lb) return lb + ' lb·pie';
    const n = s => +s.replace(/,/g, ''), [x, nu] = T[u](n(b || a)); return (b ? T[u](n(a))[0] + y : '') + x + ' ' + nu;
  });
  return {conv, texto};
})();
if (typeof module !== 'undefined') module.exports = Unidades;
