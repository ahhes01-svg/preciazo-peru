#!/usr/bin/env node
// Arma la correspondencia entre las categorías de cada tienda VTEX y el árbol de Preciazo
// (config/categorias.json) y la guarda en config/categorias-tiendas.json.
//
//   node scripts/mapear-categorias.js            descarga los árboles de las tiendas
//   node scripts/mapear-categorias.js --cache D  usa/guarda los árboles en la carpeta D
//   node scripts/mapear-categorias.js --contar   además cuenta los productos de cada categoría
//
// Regla: se recorre el árbol de la tienda de arriba hacia abajo; la primera categoría cuyo
// nombre coincide con una subcategoría de Preciazo se toma completa (con sus hijas) y no se
// sigue bajando. Las secciones de campaña (Navidad, Regalos, Outlet…) se saltan porque repiten
// productos que ya están en su categoría normal.

const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.join(__dirname, '..');
const TREE = require(path.join(ROOT, 'config', 'categorias.json'));
const SOURCES = require(path.join(ROOT, 'config', 'sources.json'));
const OUT = path.join(ROOT, 'config', 'categorias-tiendas.json');

const args = process.argv.slice(2);
const cacheDir = args.includes('--cache') ? args[args.indexOf('--cache') + 1] : null;
const contar = args.includes('--contar');
const fase = Number(args.includes('--fase') ? args[args.indexOf('--fase') + 1] : 1);

// Ramas de la tienda que no se recorren (campañas, pruebas, servicios, moda, súper…).
const SKIP = /^(navidad|regalos?|outlet|ofertas?|packs?|novedades|envio express|autoliquidables?|test|prueba|donaciones|equipos agotados|buyback|planes|chips|personas|negocios|accesorios en (cuotas|alquiler)|play|market|vales digitales|min_|lo nuevo|liquidacion|marcas|tiendas|servicios|garantia|seguros?|moda|zapatos|zapatillas|calzados?|mascotas|supermercado|automotriz|automovil|vehiculos?|dermatologia|regalo|mundo geek|otros|cool case|hot sale|dia del|campana|cyberdays?|cyber wow|super ofertas?|linea industrial|maquinas industriales|instrumentos musicales|vinos, licores y cervezas|cervezas, vinos y licores|limpieza)$|^(dia del|dia de la|cyber|black|campana|test|min_|prueba)/;

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'user-agent': 'PreciazoBot/1.0 (+https://preciazo-peru.vercel.app)', accept: 'application/json' }, timeout: 30000 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject).on('timeout', function () { this.destroy(new Error('timeout')); });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Si la tienda pide esperar (429), se espera lo que indique (Retry-After) o 30 s / 60 s y se
// reintenta hasta 2 veces; si sigue igual, se conserva la correspondencia anterior.
async function loadTree(host) {
  const file = cacheDir && path.join(cacheDir, host + '.json');
  if (file && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  let r;
  for (let intento = 0; intento < 3; intento++) {
    r = await get(`https://${host}/api/catalog_system/pub/category/tree/3`);
    if (r.status !== 429 && r.status !== 503) break;
    if (intento < 2) await sleep(Math.min(Number(r.headers['retry-after']) * 1000 || (intento + 1) * 30000, 120000));
  }
  if (r.status !== 200) throw new Error(`${host}: HTTP ${r.status}`);
  if (file) { fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFileSync(file, r.body); }
  return JSON.parse(r.body);
}

const subs = [];
for (const c of TREE.categorias) {
  if ((c.fase || 1) > fase) continue;
  for (const s of c.sub) {
    subs.push({
      key: `${c.slug}/${s.slug}`,
      match: (s.match || []).map((m) => new RegExp(m)),
      not: (s.not || []).map((m) => new RegExp(m)),
      under: s.under ? s.under.map((u) => new RegExp(u)) : null,
    });
  }
}

function classify(name, ancestors) {
  const n = norm(name);
  for (const s of subs) {
    if (!s.match.some((re) => re.test(n))) continue;
    if (s.not.some((re) => re.test(n))) continue;
    if (s.under && !ancestors.some((a) => s.under.some((re) => re.test(norm(a))))) continue;
    return s.key;
  }
  return null;
}

// Devuelve [{ cat, id, path, url }] de una tienda.
function mapTree(tree) {
  const found = [];
  (function walk(nodes, ancestors, idPath) {
    for (const node of nodes || []) {
      const name = String(node.name || '').trim();
      if (SKIP.test(norm(name))) continue;
      // Ramas de una o dos letras (p. ej. «O», «M» en Plaza Vea) son colecciones de campaña.
      if (!ancestors.length && norm(name).length <= 2) continue;
      const ids = [...idPath, node.id];
      const key = classify(name, ancestors);
      if (key) {
        found.push({ cat: key, id: node.id, fq: 'C:/' + ids.join('/') + '/', path: [...ancestors, name].join(' > '), url: node.url });
        continue;
      }
      walk(node.children, [...ancestors, name], ids);
    }
  })(tree, [], []);
  return found;
}

async function countProducts(host, fq) {
  const r = await get(`https://${host}/api/catalog_system/pub/products/search?fq=${encodeURIComponent(fq)}&_from=0&_to=0`);
  const m = /\/(\d+)$/.exec(r.headers.resources || '');
  return m ? Number(m[1]) : null;
}

(async () => {
  // Topitop es solo ropa: no encaja en ningún grupo. (Claro se recorre al contado: ver pickOffer.)
  const NO_CATALOGO = new Set(['topitop']);
  const stores = (SOURCES.vtex || []).filter((s) => !s.off && !NO_CATALOGO.has(s.id));
  const result = { _info: 'Generado por scripts/mapear-categorias.js. Para corregir, edita config/categorias.json (o agrega a "manual") y vuelve a generarlo.', generado: new Date().toISOString(), tiendas: {} };
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  result.manual = prev.manual || { agregar: {}, quitar: {} };
  const report = {};

  const conservadas = [];
  for (const [i, s] of stores.entries()) {
    if (i && !cacheDir) await sleep(3000);   // una tienda a la vez, con pausa entre cada una
    let tree;
    let rows;
    try { tree = await loadTree(s.host); } catch (e) { console.error('✗', s.id, e.message); }
    if (tree) rows = mapTree(tree);
    else {
      // Sin árbol (la tienda no respondió): se conserva la correspondencia anterior, pasando las
      // subcategorías fusionadas a su nueva clave (alias) y quitando las que ya no existen.
      const alias = {};
      const keys = new Set(subs.map((x) => x.key));
      for (const c of TREE.categorias) for (const x of c.sub) for (const a of x.alias || []) alias[`${c.slug}/${a}`] = `${c.slug}/${x.slug}`;
      rows = ((prev.tiendas || {})[s.id] || { categorias: [] }).categorias
        .map((r) => ({ ...r, cat: alias[r.cat] || r.cat }))
        .filter((r) => keys.has(r.cat));
      console.error('  ', s.id, 'conserva', rows.length, 'categorías de la versión anterior');
      conservadas.push(s.id);
    }
    const quitar = new Set((result.manual.quitar[s.id] || []).map(String));
    rows = rows.filter((r) => !quitar.has(String(r.id)));
    for (const extra of result.manual.agregar[s.id] || []) rows.push(extra);
    if (contar) {
      for (const r of rows) {
        try { r.productos = await countProducts(s.host, r.fq); } catch { r.productos = null; }
      }
    }
    result.tiendas[s.id] = { host: s.host, categorias: rows };
    for (const r of rows) (report[r.cat] = report[r.cat] || []).push({ tienda: s.id, path: r.path, productos: r.productos });
  }

  fs.writeFileSync(OUT, JSON.stringify(result, null, 2) + '\n');

  for (const s of subs) {
    const list = report[s.key] || [];
    const total = list.reduce((a, r) => a + (r.productos || 0), 0);
    console.log(`\n■ ${s.key}  (${list.length} categorías de tienda${contar ? `, ${total} productos` : ''})`);
    for (const r of list) console.log(`   ${r.tienda.padEnd(9)} ${r.path}${r.productos != null ? '  [' + r.productos + ']' : ''}`);
  }
  console.log('\nGuardado en', path.relative(ROOT, OUT));
  // Para el aviso del recorrido nocturno: tiendas cuyo árbol no se pudo leer hoy.
  if (process.env.MAPEO_RESUMEN) fs.writeFileSync(process.env.MAPEO_RESUMEN, JSON.stringify({ conservadas }) + '\n');
})();
