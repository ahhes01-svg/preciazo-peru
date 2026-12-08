#!/usr/bin/env node
// Recorrido nocturno del catálogo desde GitHub Actions (.github/workflows/recorrido.yml).
// En Vercel (plan gratuito) cada ejecución dura ~4 min; aquí el mismo recorrido corre horas
// seguidas, por tramos de 20 min que guardan el avance en la base (si se corta, sigue después).
// Al final deja listas las ofertas y el árbol de categorías.
//
//   DATABASE_URL=… node scripts/recorrido.js            hasta RECORRIDO_MINUTOS (330)
//   FORZAR=1 …                                          empieza un recorrido nuevo aunque no sea de madrugada

const catalogo = require('../engine/catalogo');

const LIMIT = Number(process.env.RECORRIDO_MINUTOS || 330) * 60000;
const TRAMO = 20 * 60000;
const start = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t = () => new Date().toISOString().slice(11, 19);

// Resumen en Markdown para el aviso de GitHub (.github/workflows/recorrido.yml). La primera
// línea es «ok» o «fallas»: hay fallas si una tienda no trajo productos, si más de la mitad de sus
// consultas fallaron, si el recorrido no terminó o si no se pudo leer el árbol de categorías.
function resumen(st, espacio) {
  const fs = require('fs');
  const mapa = require('../config/categorias-tiendas.json');
  const sources = require('../config/sources.json');
  const tiendas = [...Object.keys(mapa.tiendas || {}), ...(sources.shopify || []).filter((x) => !x.off).map((x) => x.id)];
  let conservadas = [];
  try { conservadas = JSON.parse(fs.readFileSync(process.env.MAPEO_RESUMEN, 'utf8')).conservadas || []; } catch {}
  const por = st.porTienda || {};
  const problemas = [];
  const filas = tiendas.map((id) => {
    const x = por[id] || { paginas: 0, productos: 0, errores: 0, ultimoError: null };
    const mal = x.productos === 0 || x.errores > x.paginas;
    if (mal) problemas.push(id);
    return `| ${id} | ${x.productos} | ${x.paginas} | ${x.errores} | ${mal ? '⚠️ ' + (x.ultimoError || 'sin productos') : 'bien'} |`;
  });
  if (!st.finished) problemas.push('recorrido sin terminar');
  if (conservadas.length) problemas.push('categorías');
  const lleno = espacio && espacio.total >= espacio.aviso;
  if (lleno) problemas.push('espacio');
  return [problemas.length ? 'fallas' : 'ok', '',
    `Recorrido del ${st.run}: ${st.finished ? 'terminado' : `sin terminar (${st.pendientes} tareas pendientes)`}, ${st.vigentes} productos vigentes.`, '',
    '| Tienda | Productos | Páginas | Errores | Estado |', '|---|---|---|---|---|', ...filas, '',
    conservadas.length ? `No se pudo leer el árbol de categorías de: ${conservadas.join(', ')} (se usó el de la vez anterior).` : '',
    espacio ? `${lleno ? '⚠️ ' : ''}Base de datos: ${espacio.total} MB de ${espacio.limite} MB (catálogo ${espacio.catalogo} MB, historial ${espacio.historial} MB, ofertas ${espacio.ofertas} MB).${lleno ? ` Pasó el aviso de ${espacio.aviso} MB: hay que liberar espacio antes de llegar al límite del plan gratuito.` : ''}` : '',
  ].join('\n') + '\n';
}

(async () => {
  if (!process.env.DATABASE_URL) {
    console.error('Falta el secreto DATABASE_URL (GitHub → Settings → Secrets and variables → Actions).');
    process.exit(1);
  }
  let force = process.env.FORZAR === '1';
  let r;
  for (;;) {
    const left = LIMIT - (Date.now() - start);
    if (left < 3 * 60000) { console.log(t(), 'se acabó el tiempo; lo pendiente sigue en la próxima ejecución'); break; }
    r = await catalogo.crawl({ budgetMs: Math.min(TRAMO, left - 60000), owner: 'github', force, log: (m) => console.log(t(), m) });
    force = false;
    console.log(t(), JSON.stringify({ estado: r.status, pendientes: r.pendientes, productos: r.stats && r.stats.products, errores: r.errores }));
    if (r.status === 'ocupado') { await sleep(30000); continue; }
    if (r.status !== 'en-curso') break;
  }
  console.log(t(), 'calculando ofertas y categorías…');
  await catalogo.refreshTree({ force: true });
  const st = await catalogo.status();
  console.log(t(), 'listo:', JSON.stringify({ run: st.run, terminado: st.finished, vigentes: st.vigentes, pendientes: st.pendientes }));
  let espacio = null;
  try { espacio = await catalogo.dbSize(); console.log(t(), 'espacio:', JSON.stringify(espacio)); } catch (e) { console.log(t(), 'espacio: no se pudo medir', e.message); }
  if (process.env.RESUMEN_FILE) require('fs').writeFileSync(process.env.RESUMEN_FILE, resumen(st, espacio));
})().catch((e) => { console.error(e); process.exit(1); });
