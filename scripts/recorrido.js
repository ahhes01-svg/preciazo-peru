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
  await catalogo.refreshTree();
  console.log(t(), 'listo:', JSON.stringify(await catalogo.status().then((s) => ({ run: s.run, terminado: s.finished, vigentes: s.vigentes, pendientes: s.pendientes }))));
})().catch((e) => { console.error(e); process.exit(1); });
