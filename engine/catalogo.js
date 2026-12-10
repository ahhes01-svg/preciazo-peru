// Catálogo precargado por categorías (como Knasta): cada día se recorren las categorías de las
// tiendas VTEX asignadas en config/categorias-tiendas.json y se guarda cada producto con su precio.
//
// - pz_catalogo: un registro por producto y tienda, con el último precio visto.
// - pz_precios:  historial; se agrega un registro solo cuando el precio cambia (uno por día como
//                máximo), así el historial ocupa poco y se puede reconstruir día a día.
// - pz_crawl:    estado del recorrido del día (cola de tareas), para seguir en la siguiente
//                ejecución: cada ejecución trabaja unos minutos y guarda dónde quedó.
//
// Solo se guardan productos con precio y stock (las tiendas listan miles de agotados con S/ 0).
// Se muestra la tienda, no el vendedor: quien vende dentro de la tienda lo ve el usuario al comprar.

const path = require('path');
const fs = require('fs');
const { politeFetch } = require('./sources/http');
const { sql: neonSql, connectionString } = require('./db');

const MAPA_FILE = path.join(__dirname, '..', 'config', 'categorias-tiendas.json');
const PAGE = 50;                 // máximo de productos por consulta en VTEX
const MAX_OFFSET = 2500;         // VTEX no pagina más allá de 2500
const SPLIT_OVER = 1000;         // y falla seguido en páginas profundas: con más de 1000 se divide por precio
const PRICE_MIN = 1;             // S/ 0 = agotado o sin precio
const PRICE_MAX = 200000;
const START_HOUR = 1;            // hora de Lima a partir de la cual empieza el recorrido del día
// Recorrido de destacados: de cada categoría de cada tienda se leen solo los más vendidos y los de
// mayor rebaja (lo que la gente busca y lo que sobresale), no el catálogo entero. Así la base
// queda en decenas de miles de productos en vez de cientos de miles.
const TOP_VENTAS = Number(process.env.RECORRIDO_TOP_VENTAS) || 100;
const TOP_DESCUENTO = Number(process.env.RECORRIDO_TOP_DESCUENTO) || 50;
// Subcategorías clave (lo que más se compara: consolas, celulares, TV, laptops, línea blanca…):
// se leen más a fondo que el resto.
const CLAVE = new Set(['celulares', 'tablets', 'smartwatch', 'audifonos', 'parlantes', 'televisores', 'consolas',
  'laptops', 'computadoras', 'monitores', 'refrigeradoras', 'lavadoras', 'cocinas', 'microondas',
  'freidoras-de-aire', 'licuadoras', 'cafeteras', 'aspiradoras', 'climatizacion']);
const CLAVE_VENTAS = Number(process.env.RECORRIDO_CLAVE_VENTAS) || 300;
const CLAVE_DESCUENTO = Number(process.env.RECORRIDO_CLAVE_DESCUENTO) || 100;
const CLAVE_CAROS = Number(process.env.RECORRIDO_CLAVE_CAROS) || 100;
// Productos que no aparecen en ninguna tienda hace 30 días se borran (con su historial).
const LIMPIAR_DIAS = 30;
// Aviso de espacio: el plan gratuito de Neon tiene 1 GB.
const AVISO_MB = 700;
const STATE_KEY = 'catalogo';

let sqlImpl = neonSql;
function setSql(fn) { sqlImpl = fn; schemaReady = null; }   // pruebas locales
const sql = (q, p, opts) => sqlImpl(q, p, opts);

// ───────────── fechas en hora de Lima ─────────────
function limaParts(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
}

// ───────────── base de datos ─────────────
let schemaReady = null;
function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql(`CREATE TABLE IF NOT EXISTS pz_catalogo (
        store text NOT NULL,
        pid text NOT NULL,
        cat text NOT NULL,
        name text NOT NULL,
        brand text,
        image text,
        url text NOT NULL,
        price numeric(12,2) NOT NULL,
        list_price numeric(12,2),
        first_seen timestamptz NOT NULL DEFAULT now(),
        seen_at timestamptz NOT NULL DEFAULT now(),
        changed_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (store, pid)
      )`);
      await sql('CREATE INDEX IF NOT EXISTS pz_catalogo_cat ON pz_catalogo (cat, seen_at)');
      // Precio del recorrido anterior cuando el precio cambió: sirve para «Bajaron de precio».
      await sql('ALTER TABLE pz_catalogo ADD COLUMN IF NOT EXISTS prev_price numeric(12,2)');
      await sql(`CREATE TABLE IF NOT EXISTS pz_precios (
        store text NOT NULL,
        pid text NOT NULL,
        day date NOT NULL,
        price numeric(12,2) NOT NULL,
        list_price numeric(12,2),
        PRIMARY KEY (store, pid, day)
      )`);
      await sql(`CREATE TABLE IF NOT EXISTS pz_crawl (
        key text PRIMARY KEY,
        data jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

async function loadState() {
  const rows = await sql('SELECT data::text FROM pz_crawl WHERE key = $1', [STATE_KEY]);
  return rows.length ? JSON.parse(rows[0][0]) : null;
}
async function saveState(state) {
  state.heartbeat = new Date().toISOString();
  await sql(`INSERT INTO pz_crawl (key, data, updated_at) VALUES ($1, $2::jsonb, now())
             ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [STATE_KEY, JSON.stringify(state)]);
}

// Guarda una página de productos; agrega historial solo si el precio cambió o es nuevo.
async function saveProducts(rows, day) {
  if (!rows.length) return 0;
  const r = await sql(`
    WITH incoming AS (
      SELECT * FROM jsonb_to_recordset($1::jsonb)
        AS t(store text, pid text, cat text, name text, brand text, image text, url text, price numeric, list_price numeric)
    ), prev AS (
      SELECT c.store, c.pid, c.price, c.list_price FROM pz_catalogo c
      JOIN incoming i ON i.store = c.store AND i.pid = c.pid
    ), up AS (
      INSERT INTO pz_catalogo AS c (store, pid, cat, name, brand, image, url, price, list_price)
      SELECT store, pid, cat, name, brand, image, url, price, list_price FROM incoming
      ON CONFLICT (store, pid) DO UPDATE SET
        cat = EXCLUDED.cat, name = EXCLUDED.name, brand = EXCLUDED.brand, image = EXCLUDED.image,
        url = EXCLUDED.url, price = EXCLUDED.price, list_price = EXCLUDED.list_price, seen_at = now(),
        prev_price = CASE WHEN c.price IS DISTINCT FROM EXCLUDED.price THEN c.price ELSE c.prev_price END,
        changed_at = CASE WHEN c.price IS DISTINCT FROM EXCLUDED.price THEN now() ELSE c.changed_at END
      RETURNING 1
    ), hist AS (
      INSERT INTO pz_precios (store, pid, day, price, list_price)
      SELECT i.store, i.pid, $2::date, i.price, i.list_price FROM incoming i
      LEFT JOIN prev p ON p.store = i.store AND p.pid = i.pid
      WHERE p.pid IS NULL OR p.price IS DISTINCT FROM i.price OR p.list_price IS DISTINCT FROM i.list_price
      ON CONFLICT (store, pid, day) DO UPDATE SET price = EXCLUDED.price, list_price = EXCLUDED.list_price
      RETURNING 1
    )
    SELECT (SELECT count(*) FROM up), (SELECT count(*) FROM hist)`, [JSON.stringify(rows), day]);
  return Number(r[0]?.[1] || 0);
}

// ───────────── lectura de la tienda ─────────────
// Enlace de imagen sin parámetros (?v=639…: versión de caché de la tienda) ni protocolo
// repetido: la misma imagen ocupa la mitad.
function shortImage(url) {
  if (!url) return null;
  return String(url).replace(/^http:\/\//, 'https://').replace(/[?#].*$/, '').slice(0, 300);
}
function absoluteUrl(link, host) {
  try { return new URL(link, `https://${host}`).toString(); } catch { return null; }
}

// Un producto VTEX → la oferta más barata con stock entre sus variantes y vendedores.
// Forma de pago al final del nombre del SKU (Claro: «… P(0c)» = contado, «P(12c)» = cuotas) y
// campo «Pago»: solo el contado es un precio comparable (igual que engine/sources/vtex.js).
const PAYMENT_SUFFIX = /\s*[A-Z]\((\d{1,2}c|csi)\)\s*$/i;
function pickOffer(p, host) {
  let best = null;
  for (const sku of p.items || []) {
    const payField = Array.isArray(sku.Pago) ? String(sku.Pago[0] || '') : '';
    if (payField && !/contado/i.test(payField)) continue;
    const pay = String(sku.nameComplete || '').match(PAYMENT_SUFFIX);
    if (pay && pay[1].toLowerCase() !== '0c') continue;
    for (const s of sku.sellers || []) {
      const o = s.commertialOffer || {};
      const price = Number(o.Price);
      if (!(price >= PRICE_MIN) || !(Number(o.AvailableQuantity) > 0)) continue;
      if (!best || price < best.price) {
        const list = Number(o.ListPrice);
        best = { price, list: Number.isFinite(list) && list > price ? list : null, sku, contado: Boolean(pay) };
      }
    }
  }
  if (!best) return null;
  const base = absoluteUrl(p.link || `/${p.linkText}/p`, host);
  if (!base) return null;
  const url = new URL(base);
  url.searchParams.set('skuId', String(best.sku.itemId));
  if (best.contado) url.searchParams.set('cuota', '0');
  return {
    pid: String(p.productId),
    name: String(best.sku.nameComplete || p.productName || '').replace(PAYMENT_SUFFIX, '').replace(/\s*\+\s*$/, '').trim().slice(0, 300),
    brand: p.brand ? String(p.brand).slice(0, 80) : null,
    image: shortImage(best.sku.images?.[0]?.imageUrl),
    url: url.toString(),
    price: Math.round(best.price * 100) / 100,
    list_price: best.list != null ? Math.round(best.list * 100) / 100 : null,
  };
}

// fq de rango de precio: VTEX rechaza «+» en la URL, así que se arma a mano con %20.
function searchUrl(host, task, from) {
  const fq = [encodeURIComponent(task.fq), `P:%5B${task.lo}%20TO%20${task.hi}%5D`];
  return `https://${host}/api/catalog_system/pub/products/search?fq=${fq[0]}&fq=${fq[1]}&_from=${from}&_to=${from + PAGE - 1}&O=${task.orden || 'OrderByPriceASC'}`;
}

async function fetchPage(host, task) {
  const r = await politeFetch(searchUrl(host, task, task.from), { timeoutMs: 25000, retries: 2 });
  if (!r.ok && r.status !== 206) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
  const total = Number(/\/(\d+)$/.exec(r.headers.get('resources') || '')?.[1]);
  const list = await r.json();
  return { total: Number.isFinite(total) ? total : null, list: Array.isArray(list) ? list : [] };
}

// ───────────── tiendas Shopify (iShop, Mac Center) ─────────────
// Shopify publica el catálogo completo en /products.json (250 por página), con el precio de cada
// variante y el «antes» (compare_at_price). No tiene categorías útiles, así que cada producto se
// clasifica por su nombre con las reglas «producto»/«excluir» de config/categorias.json.
const SHOPIFY_PAGE = 250;
const SHOPIFY_MAX_PAGES = 40;
const SHOPIFY_CATS = ['tecnologia/celulares', 'tecnologia/tablets', 'tecnologia/smartwatch', 'tecnologia/audifonos',
  'tecnologia/parlantes', 'computo/laptops', 'computo/computadoras', 'computo/monitores', 'tecnologia/televisores',
  'tecnologia/consolas', 'tecnologia/camaras', 'computo/impresoras'];
function shopifyCategory(title, type) {
  const f = nameFilters();
  const text = `${title} ${type || ''}`;
  if (/\b(teclado|mouse|trackpad|keyboard)\b/i.test(title)) return 'computo/teclados-mouse';
  for (const cat of SHOPIFY_CATS) {
    const r = f[cat];
    // «AirPods Pro con estuche de carga»: lo que viene después de «con» es parte del producto.
    if (r && r.inc && r.inc.test(text) && !(r.exc && r.exc.test(title.replace(/\s(con|with|incluye)\s.*$/i, '')))) return cat;
  }
  if (/\b(ssd|disco|memoria|almacenamiento|pendrive|usb flash)\b/i.test(title)) return 'computo/almacenamiento';
  if (/\b(case|funda|mica|protector|cargador|cable|adaptador|magsafe|power ?bank|bater[ií]a|soporte|estuche|correa|vidrio|templado)\b/i.test(title)) return 'tecnologia/accesorios-celulares';
  return 'tecnologia/otros';
}
function shopifyRows(p, host) {
  const rows = [];
  const cat = shopifyCategory(p.title || '', p.product_type);
  for (const v of (p.variants || []).slice(0, 12)) {
    const price = Number(v.price);
    if (v.available === false || !(price >= PRICE_MIN)) continue;
    const list = Number(v.compare_at_price);
    const variant = v.title && v.title !== 'Default Title' ? v.title : '';
    const img = (v.featured_image && v.featured_image.src) || (p.images && p.images[0] && p.images[0].src) || null;
    rows.push({
      pid: `${p.id}:${v.id}`, cat,
      name: [p.title, variant].filter(Boolean).join(' - ').trim().slice(0, 300),
      brand: p.vendor ? String(p.vendor).slice(0, 80) : null,
      image: shortImage(img && img.startsWith('//') ? `https:${img}` : img),
      url: `https://${host}/products/${p.handle}?variant=${v.id}`,
      price: Math.round(price * 100) / 100,
      list_price: Number.isFinite(list) && list > price ? Math.round(list * 100) / 100 : null,
    });
  }
  return rows;
}
async function runShopifyTask(task, day, stats) {
  const r = await politeFetch(`https://${task.host}/products.json?limit=${SHOPIFY_PAGE}&page=${task.page}`, { timeoutMs: 25000, retries: 2 });
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
  const data = await r.json();
  const list = Array.isArray(data && data.products) ? data.products : null;
  if (!list) throw Object.assign(new Error('respuesta inesperada'), { status: 403 });
  const rows = [];
  for (const p of list) for (const o of shopifyRows(p, task.host)) rows.push({ store: task.store, ...o });
  stats.products += rows.length;
  stats.changes += await saveProducts(rows, day);
  stats.pages++;
  return list.length === SHOPIFY_PAGE && task.page < SHOPIFY_MAX_PAGES ? [{ ...task, page: task.page + 1 }] : [];
}

// Filtros por nombre de config/categorias.json ('producto' / 'excluir'), por categoría.
let filters = null;
// «grupo/otros» si el grupo tiene esa subcategoría.
function otrosOf(cat) {
  const tree = require(path.join(__dirname, '..', 'config', 'categorias.json'));
  const g = String(cat).split('/')[0];
  const grp = tree.categorias.find((x) => x.slug === g);
  return grp && grp.sub.some((x) => x.slug === 'otros') && cat !== `${g}/otros` ? `${g}/otros` : null;
}
function nameFilters() {
  if (!filters) {
    filters = {};
    const tree = require(path.join(__dirname, '..', 'config', 'categorias.json'));
    for (const c of tree.categorias) for (const s of c.sub) {
      if (s.producto || s.excluir) filters[`${c.slug}/${s.slug}`] = { inc: s.producto ? new RegExp(s.producto, 'i') : null, exc: s.excluir ? new RegExp(s.excluir, 'i') : null };
    }
  }
  return filters;
}

// ───────────── cola de tareas ─────────────
function buildQueue(mapa) {
  const queue = [];
  for (const [store, t] of Object.entries(mapa.tiendas || {})) {
    for (const c of t.categorias || []) {
      if (c.productos === 0) continue;
      const base = { store, host: t.host, cat: c.cat, fq: c.fq, lo: PRICE_MIN, hi: PRICE_MAX, from: 0 };
      const clave = CLAVE.has(c.cat.split('/')[1]);
      queue.push({ ...base, orden: 'OrderByTopSaleDESC', hasta: clave ? CLAVE_VENTAS : TOP_VENTAS });
      queue.push({ ...base, orden: 'OrderByBestDiscountDESC', hasta: clave ? CLAVE_DESCUENTO : TOP_DESCUENTO });
      // Gama alta: en las subcategorías clave también los más caros (iPhone Pro, PS5 Pro, TV grandes…),
      // que venden menos unidades y a veces no entran entre los más vendidos.
      if (clave) queue.push({ ...base, orden: 'OrderByPriceDESC', hasta: CLAVE_CAROS });
    }
  }
  const sources = require(path.join(__dirname, '..', 'config', 'sources.json'));
  for (const s of sources.shopify || []) {
    if (!s.off) queue.push({ kind: 'shopify', store: s.id, host: s.host, cat: '*', page: 1 });
  }
  return queue;
}

// Procesa una tarea (una página). Devuelve tareas nuevas a encolar.
async function runTask(task, day, stats) {
  if (task.kind === 'shopify') return runShopifyTask(task, day, stats);
  const page = await fetchPage(task.host, task);
  // Más de 2500 productos en el rango: se divide en dos mitades de precio.
  if (!task.hasta && task.from === 0 && page.total != null && page.total > SPLIT_OVER && task.hi - task.lo > 1) {
    const mid = Math.floor((task.lo + task.hi) / 2);
    stats.splits++;
    return [{ ...task, hi: mid, from: 0 }, { ...task, lo: mid + 1, from: 0 }];
  }
  const seen = new Set();
  const rows = [];
  const filter = nameFilters()[task.cat];
  for (const p of page.list) {
    const o = pickOffer(p, task.host);
    if (!o || seen.has(o.pid)) continue;
    let cat = task.cat;
    // Lo que no encaja en su subcategoría (fundas en Celulares, repuestos…) va a «Otros» del grupo.
    if (filter && ((filter.inc && !filter.inc.test(o.name)) || (filter.exc && filter.exc.test(o.name)))) {
      const otros = otrosOf(task.cat);
      if (!otros) continue;
      cat = otros;
    }
    seen.add(o.pid);
    rows.push({ store: task.store, cat, ...o });
  }
  stats.products += rows.length;
  stats.changes += await saveProducts(rows, day);
  stats.pages++;
  const next = task.from + PAGE;
  const more = page.list.length === PAGE && next < Math.min(task.hasta || MAX_OFFSET, MAX_OFFSET) && (page.total == null || next < page.total);
  return more ? [{ ...task, from: next }] : [];
}

// Una ejecución: trabaja hasta agotar el tiempo, en paralelo por tienda (una consulta a la vez por
// tienda, con el intervalo de cortesía de politeFetch).
// owner: quién recorre («github» = GitHub Actions, horas seguidas; «vercel» = tarea programada de
// Vercel, 4 min cada 15). Mientras uno trabaja (latido de menos de 10 min), el otro no entra, para
// no procesar dos veces la misma cola ni pisarse el avance.
async function crawl({ budgetMs = 240000, now = new Date(), force = false, log = () => {}, owner = 'vercel' } = {}) {
  if (!connectionString() && sqlImpl === neonSql) return { status: 'sin-base-de-datos' };
  await ensureSchema();
  const { day, hour } = limaParts(now);
  let state = await loadState();
  const beatAge = state && state.heartbeat ? Date.now() - Date.parse(state.heartbeat) : Infinity;
  // GitHub es el recorrido principal; Vercel es solo respaldo: no entra si GitHub trabajó en
  // los últimos 30 min (o ya terminó el de hoy). Cada tramo de Vercel dura ~4 min, así que si su
  // latido tiene más de 5 min, GitHub toma la cola sin esperar más.
  if (owner === 'vercel' && state && state.owner === 'github' && state.run === day && (state.finished || beatAge < 30 * 60000)) {
    return { status: 'respaldo-innecesario', run: state.run, pendientes: state.queue.length };
  }
  const lockMs = state && state.owner === 'vercel' ? 5 * 60000 : 10 * 60000;
  if (state && !state.finished && state.owner && state.owner !== owner && beatAge < lockMs) {
    return { status: 'ocupado', por: state.owner, run: state.run, pendientes: state.queue.length };
  }
  const fresh = !state || (state.run !== day && (hour >= START_HOUR || force));
  if (fresh) {
    const mapa = require(MAPA_FILE);
    if (state && !state.finished) log(`recorrido ${state.run} sin terminar: quedaban ${state.queue.length} tareas`);
    // Inicio del último recorrido terminado: Descuentos muestra solo lo que vio ese recorrido.
    const ultimoTerminado = state ? (state.finished ? state.started : state.ultimoTerminado || null) : null;
    state = { run: day, owner, started: now.toISOString(), finished: null, ultimoTerminado, queue: buildQueue(mapa),
      stats: { pages: 0, products: 0, changes: 0, splits: 0, errors: 0 }, lastErrors: [] };
    await saveState(state);
  }
  if (state.finished || !state.queue.length) return { status: 'al-dia', run: state.run, stats: state.stats };
  state.owner = owner;

  const deadline = Date.now() + budgetMs;
  const stores = [...new Set(state.queue.map((t) => t.store))];
  let lastSave = Date.now();
  let saving = null;
  const maybeSave = async () => {
    if (Date.now() - lastSave < 20000 || saving) return;
    lastSave = Date.now();
    saving = saveState(state).finally(() => { saving = null; });
    await saving;
  };

  // Tareas en curso: si se acaba el tiempo con una consulta colgada, vuelven a la cola.
  const inFlight = new Map();
  const workers = Promise.all(stores.map(async (store) => {
    while (Date.now() < deadline - 30000) {
      const i = state.queue.findIndex((t) => t.store === store);
      if (i < 0) return;
      const [task] = state.queue.splice(i, 1);
      inFlight.set(store, task);
      state.porTienda = state.porTienda || {};
      const t = state.porTienda[store] = state.porTienda[store] || { paginas: 0, productos: 0, errores: 0, ultimoError: null };
      try {
        // Contadores propios de la tarea: las otras tiendas avanzan en paralelo.
        const st = { pages: 0, products: 0, changes: 0, splits: 0 };
        const more = await runTask(task, day, st);
        for (const k of Object.keys(st)) state.stats[k] += st[k];
        t.paginas += st.pages;
        t.productos += st.products;
        state.queue.push(...more);
      } catch (e) {
        t.errores++;
        t.ultimoError = String(e.message || e).slice(0, 120);
        state.stats.errors++;
        task.tries = (task.tries || 0) + 1;
        state.lastErrors = [`${store} ${task.cat} ${task.page ? 'p' + task.page : task.from}: ${String(e.message || e).slice(0, 120)}`, ...state.lastErrors].slice(0, 10);
        if (task.tries < 3) state.queue.push(task);
        if (e.status === 429) await new Promise((r) => setTimeout(r, 5000));
      }
      inFlight.delete(store);
      await maybeSave();
    }
  }));
  let timer;
  const hardStop = new Promise((r) => { timer = setTimeout(r, Math.max(budgetMs - 10000, 5000)); });
  await Promise.race([workers, hardStop]);
  clearTimeout(timer);
  for (const t of inFlight.values()) state.queue.push(t);
  inFlight.clear();
  if (saving) await saving;
  if (!state.queue.length) state.finished = new Date().toISOString();
  await saveState(state);
  return { status: state.finished ? 'terminado' : 'en-curso', run: state.run, pendientes: state.queue.length, stats: state.stats, errores: state.lastErrors.slice(0, 3) };
}

async function status() {
  if (!connectionString() && sqlImpl === neonSql) return { status: 'sin-base-de-datos' };
  await ensureSchema();
  const state = await loadState();
  const totals = await sql(`SELECT count(*), count(*) FILTER (WHERE seen_at > now() - interval '36 hours'), (SELECT count(*) FROM pz_precios) FROM pz_catalogo`);
  return {
    run: state?.run || null, started: state?.started || null, finished: state?.finished || null,
    pendientes: state?.queue?.length ?? null, stats: state?.stats || null, errores: state?.lastErrors || [],
    porTienda: state?.porTienda || null,
    productos: Number(totals[0][0]), vigentes: Number(totals[0][1]), historial: Number(totals[0][2]),
  };
}

// Resumen público (solo conteos): cuántos productos vigentes hay por tienda y por categoría.
async function summary() {
  const base = await status();
  if (base.status === 'sin-base-de-datos') return base;
  const byStore = await sql(`SELECT store, count(*) FROM pz_catalogo WHERE seen_at > now() - interval '36 hours' GROUP BY 1 ORDER BY 2 DESC`);
  const byCat = await sql(`SELECT cat, count(*), count(*) FILTER (WHERE list_price > price) FROM pz_catalogo WHERE seen_at > now() - interval '36 hours' GROUP BY 1 ORDER BY 2 DESC`);
  return {
    ...base,
    errores: (base.errores || []).length,
    porTienda: Object.fromEntries(byStore.map((r) => [r[0], Number(r[1])])),
    porCategoria: byCat.map((r) => ({ cat: r[0], productos: Number(r[1]), conDescuento: Number(r[2]) })),
    historialDias: await historialCobertura(),
  };
}

// Desde cuándo hay registro de precios (pz_precios guarda un punto por cada cambio) y cuántos
// productos vigentes llevan 7+ o 14+ días seguidos en el registro: de eso depende que las
// etiquetas «el más bajo en N días» y «mismo precio hace N días» puedan salir.
async function historialCobertura() {
  const r = await sql(`WITH ini AS (SELECT coalesce(min(day), current_date) AS d FROM pz_precios)
    SELECT (SELECT d FROM ini)::text, current_date - (SELECT d FROM ini),
           count(*) FILTER (WHERE current_date - greatest(first_seen::date, (SELECT d FROM ini)) >= 7),
           count(*) FILTER (WHERE current_date - greatest(first_seen::date, (SELECT d FROM ini)) >= 14),
           count(*)
    FROM pz_catalogo WHERE seen_at > now() - interval '36 hours'`, [], { timeoutMs: 60000 });
  return { desde: r[0][0], dias: Number(r[0][1]), vigentes: Number(r[0][4]), con7dias: Number(r[0][2]), con14dias: Number(r[0][3]) };
}

module.exports = { crawl, status, summary, setSql, pickOffer, buildQueue, limaParts, shopifyCategory, shopifyRows };

// ───────────── Lectura para las páginas de categoría ─────────────
const VIGENTE = "seen_at > now() - interval '36 hours'";
let storeNames = null;
function storeName(id) {
  if (!storeNames) {
    storeNames = {};
    const cfg = require(path.join(__dirname, '..', 'config', 'sources.json'));
    for (const list of Object.values(cfg)) if (Array.isArray(list)) for (const s of list) storeNames[s.id] = s.name;
  }
  return storeNames[id] || id;
}

// Filtros por nombre de cada subcategoría (config/categorias.json) como expresión de Postgres:
// quitan accesorios de categorías de equipos (fundas en Celulares, mouse en Laptops…).
function pgRegex(re) { return re.replace(/\\b/g, '\\y'); }
function nameRules(cat) {
  const tree = require(path.join(__dirname, '..', 'config', 'categorias.json'));
  const [c, s] = cat.split('/');
  const sub = tree.categorias.find((x) => x.slug === c)?.sub.find((x) => x.slug === s);
  if (!sub) return { inc: null, exc: null };
  // Exclusión común a las categorías de equipos («Soporte para TV», «Repuesto…», «Accesorios para…»).
  const eg = tree.excluirGlobal;
  const g = eg && !(eg.excepto || []).includes(cat) && (!eg.grupos || eg.grupos.includes(c)) ? eg.regex : null;
  const exc = [sub.excluir, g].filter(Boolean).map((r) => `(${r})`).join('|');
  return { inc: sub.producto ? pgRegex(sub.producto) : null, exc: exc ? pgRegex(exc) : null };
}

// Fotos: las de VTEX se piden directo a su CDN (rápido y ya en caché) a 600 px; las demás por /api/img.
function cardImage(url, proxiedImage) {
  try {
    const u = new URL(url);
    if (/(\.vteximg\.com\.br|\.vtexassets\.com)$/.test(u.hostname)) {
      const m = u.pathname.match(/^(\/arquivos\/ids\/)(\d+)(?:-\d+-\d+)?(\/.*)$/);
      if (m) { u.pathname = `${m[1]}${m[2]}-400-400${m[3]}`; u.protocol = 'https:'; return u.toString(); }
    }
  } catch { /* se usa el proxy */ }
  return proxiedImage(url);
}

// Árbol de Preciazo con la cantidad de productos vigentes de cada subcategoría.
async function computeTree() {
  const tree = require(path.join(__dirname, '..', 'config', 'categorias.json'));
  let counts = {};
  const offers = {};
  const discounted = {};
  if (connectionString() || sqlImpl !== neonSql) {
    // Las cantidades salen de pz_ofertas (ya con subcategoría, «Otros» y sin repetidos): una
    // consulta rápida en vez de recorrer todo el catálogo con las reglas de cada subcategoría.
    await ensureOfertas();
    const rows = await sql(`SELECT sub, count(*) FILTER (WHERE desc_pct > 0), count(*) FILTER (WHERE desc_pct >= 0.3) FROM pz_ofertas_v GROUP BY sub`, [], { timeoutMs: 60000 });
    for (const r of rows) { discounted[r[0]] = Number(r[1] || 0); offers[r[0]] = Number(r[2] || 0); counts[r[0]] = discounted[r[0]]; }
  }
  return tree.categorias.map((c) => ({
    slug: c.slug,
    nombre: c.nombre,
    sub: c.sub.map((s) => ({ slug: s.slug, nombre: s.nombre, productos: counts[`${c.slug}/${s.slug}`] || 0, descuentos: discounted[`${c.slug}/${s.slug}`] || 0, ofertas: offers[`${c.slug}/${s.slug}`] || 0 })),
  }));
}

// ───────────── Descuentos ─────────────
// Tabla de ofertas ya calculada (pz_ofertas): cada producto vigente con rebaja declarada o que bajó
// frente al recorrido anterior, con su subcategoría según las reglas de nombre, sin repetidos
// (mismo nombre en la misma tienda) y con las otras tiendas que lo venden al mismo precio.
// Se recalcula junto con el árbol (recorrido nocturno y tarea horaria); así cada consulta de la
// página lee unas decenas de miles de filas en vez de recorrer todo el catálogo.
// Rebajas de más de 90 % casi siempre son errores de la tienda (precio de S/ 1, «antes» inflado).
const MAX_DESC = 0.9;
// En productos caros (S/ 1,000 o más), una rebaja de más de 70 % es casi siempre un «antes» de
// relleno (una laptop de S/ 3,089 «antes S/ 15,000»).
const MAX_DESC_CARO = 0.7;
const CARO = 1000;
// «Antes» inflado frente a otras tiendas: si el mismo modelo (mismo código, p. ej. «RI-795DI» o
// «55A400M», y misma marca) se vende en otra tienda con un «antes» o un precio mucho menor, el
// «antes» de esta tienda no es creíble y su rebaja no se muestra.
const INFLADO = 1.3;
// Destacados para «Todas las categorías».
const DEST_MIN = 300;
// En subcategorías, desde este precio un producto cuenta como llamativo (no de pocos soles).
const LLAMATIVO_MIN = 100;
// Etiquetas con historial propio: «más bajo en N días» pide al menos 7 días vistos; «mismo precio»,
// al menos 10.
const MIN_DIAS = 7;
const IGUAL_DIAS = 10;
// Producto principal de cada subcategoría (por slug): va primero en su lista.
const PRINCIPAL = {
  'celulares': '\\m(celular|smartphone|iphone|galaxy [asz]|redmi|moto [eg]|xiaomi|honor|oppo|realme|vivo)',
  'tablets': '\\m(tablet|ipad|galaxy tab)',
  'smartwatch': '\\m(smartwatch|reloj inteligente|watch|smart ?band)',
  'audifonos': '\\m(aud[ií]fonos?|airpods|buds|earbuds)',
  'parlantes': '\\m(parlante|barra de sonido|soundbar|torre de sonido)',
  'televisores': '\\m(tv|televisor|smart ?tv|proyector)',
  'consolas': '\\mconsola',
  'camaras': '\\m(c[aá]mara|dron|drone|gopro)',
  'laptops': '\\m(laptop|notebook|macbook)',
  'computadoras': '\\m(pc|computadora|all ?in ?one|desktop|imac|mini ?pc)',
  'monitores': '\\mmonitor',
  'componentes': '\\m(tarjeta de video|procesador|placa madre|memoria ram|fuente de poder|case)',
  'almacenamiento': '\\m(ssd|disco|memoria usb|micro ?sd|usb)',
  'teclados-mouse': '\\m(teclado|mouse|combo)',
  'impresoras': '\\m(impresora|multifuncional)',
  'redes': '\\m(router|mesh|repetidor|switch|access point)',
  'sillas-gamer': '\\m(silla|escritorio)',
  'refrigeradoras': '\\m(refrigeradora|congeladora|frigobar)',
  'lavadoras': '\\m(lavadora|lavaseca|secadora)',
  'cocinas': '\\m(cocina|horno|encimera)',
  'microondas': '\\mmicroondas',
  'freidoras-de-aire': '\\m(freidora|air ?fryer)',
  'licuadoras': '\\m(licuadora|batidora|procesador)',
  'cafeteras': '\\m(cafetera|espresso)',
  'aspiradoras': '\\m(aspiradora|robot)',
  'climatizacion': '\\m(aire acondicionado|terma|ventilador|calefactor|purificador)',
  'colchones': '\\m(colch[oó]n|cama|box)',
  'sofas': '\\m(sof[aá]|sill[oó]n|seccional)',
  'muebles': '\\m(mesa|ropero|escritorio|rack|c[oó]moda|estante|comedor|centro de entretenimiento)',
  'iluminacion': '\\m(l[aá]mpara|luminaria|panel led|reflector|foco)',
  'cortinas': '\\m(cortina|alfombra|persiana)',
  'ropa-de-cama': '\\m(edred[oó]n|s[aá]bana|cubrecama|plum[oó]n|toalla|almohada)',
  'menaje': '\\m(olla|sart[eé]n|bater[ií]a|vajilla|juego de)',
  'organizacion': '\\m(organizador|zapatera|repisa|caja)',
  'herramientas-electricas': '\\m(taladro|amoladora|sierra|atornillador|lijadora|rotomartillo)',
  'herramientas-manuales': '\\m(juego|set|caja de herramientas|llave)',
  'pinturas': '\\mpintura',
  'bano': '\\m(grifer[ií]a|inodoro|lavatorio|ducha|mezcladora)',
  'jardineria': '\\m(cortac[eé]sped|podadora|manguera|motoguada[nñ]a)',
  'hidrolavadoras': '\\m(hidrolavadora|compresora)',
  'seguridad': '\\m(cerradura|c[aá]mara|caja fuerte)',
  'construccion': '\\m(piso|porcelanato|cer[aá]mico|cemento)',
  'perfumes': '\\m(perfume|eau de|edp|edt|parfum)',
  'equipos-cuidado': '\\m(secadora|plancha|afeitadora|rizador|alisadora)',
  'afeitado': '\\m(afeitadora|depiladora|rasuradora)',
  'bucal': '\\m(cepillo el[eé]ctrico|irrigador)',
  'bebe': '\\m(pa[nñ]al|coche|silla de auto|cuna)',
};
// Precio mínimo para contar como producto principal (S/): evita juegos o accesorios mal titulados.
const PRINCIPAL_MIN = { consolas: 600, laptops: 800, televisores: 400, celulares: 300 };
// Marca agrupada para alternar: «Sony», «PlayStation» y «Play Station» cuentan como una.
const MARCA_GRUPO = `CASE WHEN (coalesce(brand, '') || ' ' || name) ~* '\\m(sony|playstation|play station|ps5)' THEN 'sony'
  WHEN (coalesce(brand, '') || ' ' || name) ~* '\\m(microsoft|xbox)' THEN 'xbox'
  WHEN (coalesce(brand, '') || ' ' || name) ~* '\\m(apple|iphone|ipad|macbook|airpods)' THEN 'apple'
  WHEN (coalesce(brand, '') || ' ' || name) ~* '\\m(samsung|galaxy)' THEN 'samsung'
  WHEN (coalesce(brand, '') || ' ' || name) ~* '\\m(xiaomi|redmi|poco)' THEN 'xiaomi'
  ELSE lower(coalesce(brand, '')) END`;
// Las subcategorías que la gente más busca (celulares, consolas, TV, parlantes, laptops…).
const DEST_SUBS = ['celulares', 'tablets', 'smartwatch', 'audifonos', 'parlantes', 'barras-de-sonido', 'televisores', 'consolas', 'camaras', 'laptops', 'monitores', 'refrigeradoras', 'lavadoras', 'freidoras-de-aire', 'aspiradoras'];
const DEST_BRANDS = '\\m(apple|iphone|ipad|macbook|airpods|samsung|galaxy|sony|playstation|ps5|nintendo|xbox|lg|xiaomi|redmi|poco|jbl|bose|beats|marshall|sonos|lenovo|hp|asus|acer|dell|msi|huawei|honor|motorola|oppo|realme|vivo|tcl|hisense|philips|oster|bosch|electrolux|mabe|whirlpool|indurama|ninja|dyson|canon|nikon|gopro|dji|logitech|garmin|amazfit|epson|razer|hyperx|sennheiser|skullcandy|soundcore|anker|edifier|baseus|audio-technica|jabra|kingston|sandisk|western digital|seagate|tp-link|fujifilm|braun|remington|donofrio|brother|corsair|redragon|teros|makita|dewalt|stanley|black.?decker|truper|karcher|kärcher|stihl|sherwin|vencedor|rosen|paraiso|drimer|el cisne|tramontina|imaco|record|thomas|recco|rowenta|t-fal|tefal|sole|klimatic|rotoplas|vainsa|trebol|celima|maybelline|nivea|dove|neutrogena|cerave|la roche|vichy|carolina herrera|paco rabanne|calvin klein|lanc[oô]me|dior|chanel|versace|hugo boss|gillette|oral-b|colgate|huggies|pampers|babysec|wahl)\\M';
const DROP_HOURS = 72;
// Hasta el recálculo nocturno del 11 dic (06:00 Lima) se filtran en el listado las «bajadas» que son
// la oferta que volvió; desde ahí ya vienen bien calculadas.
const TRANSICION = () => Date.now() < (Number(process.env.PZ_TRANSICION_HASTA) || Date.UTC(2026, 11, 11, 11, 0));
const DUDOSO_RE = 'reacondicionad|seminuev|semi nuev|open ?box|refurbish|exhibici';
// Colores: el mismo modelo en otro color es una sola oferta («También en rosa, azul»).
const COLORES = ['negro', 'blanco', 'azul', 'rojo', 'verde', 'gris', 'plata', 'plateado', 'dorado', 'rosa', 'rosado', 'morado',
  'lila', 'violeta', 'amarillo', 'naranja', 'celeste', 'beige', 'marron', 'marrón', 'grafito', 'crema', 'turquesa', 'menta',
  'black', 'white', 'blue', 'silver', 'gold', 'pink', 'purple', 'green', 'graphite', 'charcoal', 'midnight', 'starlight', 'lavanda'];
const COLOR_RE = `\\m(${COLORES.join('|')})\\M`;
// Un precio «anterior» que es más del doble y medio del actual (o al revés), visto un solo día, se
// toma como error de la tienda y no cuenta como bajada ni subida.
const SALTO_MAX = 2.5;
// pz_ofertas_ref guarda solo la referencia de cada oferta (tienda + producto), su subcategoría y
// sus porcentajes; el nombre, la marca, la imagen, el enlace y los precios se leen del catálogo
// (pz_catalogo) a través de la vista pz_ofertas_v. Antes era una copia completa del catálogo.
async function ensureOfertas() {
  await ensureSchema();
  // La copia anterior (tabla pz_ofertas) se borra, salvo desde una vista previa de Vercel: comparte
  // la base con producción y la versión publicada todavía la usa.
  if (process.env.VERCEL_ENV !== 'preview') await sql('DROP TABLE IF EXISTS pz_ofertas');
  await sql(`CREATE TABLE IF NOT EXISTS pz_ofertas_ref (
    sub text NOT NULL, store text NOT NULL, pid text NOT NULL, otras text, desc_pct real NOT NULL, drop_pct real NOT NULL
  )`);
  await sql('CREATE INDEX IF NOT EXISTS pz_ofertas_ref_sub ON pz_ofertas_ref (sub, desc_pct DESC)');
  // Historial propio (pz_precios, últimos 30 días sin contar hoy): días vistos, mínimo, máximo y
  // primer día; rise_pct = subida frente al recorrido anterior.
  await sql(`ALTER TABLE pz_ofertas_ref ADD COLUMN IF NOT EXISTS rise_pct real NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS h_dias int NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS h_min numeric(12,2),
    ADD COLUMN IF NOT EXISTS h_max numeric(12,2), ADD COLUMN IF NOT EXISTS h_desde date`);
  await sql('ALTER TABLE pz_ofertas_ref ADD COLUMN IF NOT EXISTS colores text');
  await sql(`CREATE TABLE IF NOT EXISTS pz_retirados (store text NOT NULL, pid text NOT NULL, estado text NOT NULL,
    at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (store, pid))`);
  await sql(`CREATE OR REPLACE VIEW pz_ofertas_v AS
    SELECT o.sub, c.store, c.pid, c.name, c.brand, c.image, c.url, c.price,
           CASE WHEN o.desc_pct > 0 THEN c.list_price END AS list_price, c.prev_price, c.changed_at,
           o.otras, o.desc_pct, o.drop_pct, o.rise_pct, o.h_dias, o.h_min, o.h_max, o.h_desde, o.colores
    FROM pz_ofertas_ref o JOIN pz_catalogo c ON c.store = o.store AND c.pid = o.pid`);
}
async function refreshOfertas() {
  if (!connectionString() && sqlImpl === neonSql) return 0;
  await ensureOfertas();
  const tree = require(path.join(__dirname, '..', 'config', 'categorias.json'));
  // Solo productos que vio el último recorrido terminado (no los de días anteriores que siguen
  // dentro de las 36 h); mientras corre uno nuevo, se sigue mostrando el anterior completo.
  const st = await loadState();
  const desde = st ? (st.finished ? st.started : st.ultimoTerminado) : null;
  const vigente = desde && !Number.isNaN(Date.parse(desde)) ? `seen_at >= '${new Date(desde).toISOString()}'::timestamptz` : VIGENTE;
  const params = [];
  const cases = [];
  const arrLit = (list) => `{${list.map((t) => `"${t}"`).join(',')}}`;
  for (const c of tree.categorias) for (const sc of c.sub) {
    const k = `${c.slug}/${sc.slug}`;
    const r = nameRules(k);
    // Subcategorías fusionadas (alias): lo guardado con la clave anterior cuenta en la nueva.
    params.push(arrLit([k].concat((sc.alias || []).map((a) => `${c.slug}/${a}`)))); let cond = `cat = ANY($${params.length}::text[])`;
    if (r.inc) { params.push(r.inc); cond += ` AND name ~* $${params.length}`; }
    if (r.exc) { params.push(r.exc); cond += ` AND NOT name ~* $${params.length}`; }
    params.push(k);
    cases.push(`WHEN ${cond} THEN $${params.length}`);
  }
  // Lo del grupo que no encaja en ninguna subcategoría va a «Otros».
  for (const c of tree.categorias) {
    if (!c.sub.some((x) => x.slug === 'otros')) continue;
    params.push(c.slug + '/%'); const like = params.length;
    params.push(`${c.slug}/otros`);
    cases.push(`WHEN cat LIKE $${like} THEN $${params.length}`);
  }
  // Códigos de modelo: palabras con letras y al menos dos cifras, de 5+ caracteres, que no sean
  // medidas (256gb, 5000mah, 120hz) y que aparezcan en pocos productos (un procesador como
  // «i7-13620h» sale en decenas de laptops distintas y no sirve para identificar un modelo).
  const r = await sql(`WITH tok AS (
      SELECT DISTINCT store, pid, lower(coalesce(brand, '')) AS b, coalesce(list_price, price) AS ref,
             replace(m[1], '-', '') AS t
      FROM pz_catalogo, regexp_matches(lower(name), '([a-z0-9]+(?:-[a-z0-9]+)*)', 'g') AS m
      WHERE ${vigente}
    ), tk AS (
      SELECT * FROM tok WHERE length(t) >= 5 AND t ~ '[a-z]' AND t ~ '[0-9][^0-9]*[0-9]'
        AND t !~ '^[0-9]+(gb|tb|mb|mah|hz|w|mp|mm|cm|kg|lts?|pulg|pulgadas|btu|rpm|cc|ml|wats?|watts)$'
    ), raro AS (
      SELECT t FROM tk GROUP BY t HAVING count(*) <= 8 AND count(DISTINCT store) >= 2
    ), inflado AS (
      SELECT a.store, a.pid FROM tk a JOIN raro USING (t)
        JOIN tk o ON o.t = a.t AND o.b = a.b AND o.store <> a.store
        JOIN pz_catalogo c ON c.store = a.store AND c.pid = a.pid
      WHERE c.list_price > c.price
      GROUP BY a.store, a.pid, c.list_price HAVING c.list_price > ${INFLADO} * max(o.ref)
    ), hist AS (
      -- pz_precios guarda un punto cada vez que el precio cambia (y el primero). En la ventana de
      -- 30 días: precio mínimo y máximo que vimos.
      -- Los saltos absurdos (más de ${SALTO_MAX} veces el precio actual) no cuentan.
      SELECT p.store, p.pid, min(p.price) AS h_min, max(p.price) AS h_max
      FROM pz_precios p JOIN pz_catalogo c ON c.store = p.store AND c.pid = p.pid
      WHERE p.day > current_date - 31 AND ${vigente} AND p.price <= c.price * ${SALTO_MAX} AND c.price <= p.price * ${SALTO_MAX}
      GROUP BY 1, 2
    ), inicio AS (SELECT coalesce(min(day), current_date) AS d FROM pz_precios), src0 AS (
      -- h_desde: desde cuándo conocemos su precio día a día (el registro empezó en inicio.d).
      SELECT pz_catalogo.*, greatest(first_seen::date, (SELECT d FROM inicio), current_date - 30) AS h_desde,
             (current_date - greatest(first_seen::date, (SELECT d FROM inicio), current_date - 30)) AS h_dias,
             least(h.h_min, pz_catalogo.price, CASE WHEN changed_at::date > current_date - 31 AND prev_price <= price * ${SALTO_MAX} AND price <= prev_price * ${SALTO_MAX} THEN prev_price END) AS h_min,
             greatest(h.h_max, pz_catalogo.price, CASE WHEN changed_at::date > current_date - 31 AND prev_price <= price * ${SALTO_MAX} AND price <= prev_price * ${SALTO_MAX} THEN prev_price END) AS h_max,
             -- El precio anterior cuenta si no es un salto absurdo (más de ${SALTO_MAX} veces) o si duró al
             -- menos 7 días (una tienda que publica S/ 15 000 un par de días no es «antes»).
             prev_price IS NOT NULL AND (prev_price <= price * ${SALTO_MAX} AND price <= prev_price * ${SALTO_MAX}
               OR pz_catalogo.changed_at::date - (SELECT max(p.day) FROM pz_precios p WHERE p.store = pz_catalogo.store AND p.pid = pz_catalogo.pid
                   AND p.price = pz_catalogo.prev_price AND p.day < pz_catalogo.changed_at::date) >= 7) AS prev_ok
      FROM pz_catalogo LEFT JOIN hist h USING (store, pid) WHERE ${vigente}
    ), src AS (
      SELECT CASE ${cases.join(' ')} END AS sub, store, pid, name, brand, image, url, price, list_price, prev_price, changed_at,
             h_dias, h_min, h_max, h_desde,
             CASE WHEN prev_ok AND prev_price < price AND changed_at > now() - interval '${DROP_HOURS} hours' THEN (price - prev_price) / prev_price ELSE 0 END AS rise_pct,
             CASE WHEN list_price > price
                   AND NOT (price >= ${CARO} AND (list_price - price) / list_price > ${MAX_DESC_CARO})
                   AND NOT EXISTS (SELECT 1 FROM inflado i WHERE i.store = src0.store AND i.pid = src0.pid)
                   -- «Antes» dudoso: reacondicionados (comparan contra el precio de uno nuevo) o un
                   -- «antes» de más del triple de lo más caro que le vimos.
                   AND name !~* '${DUDOSO_RE}'
                   AND NOT (list_price > 3 * h_max)
                  THEN (list_price - price) / list_price ELSE 0 END AS desc_pct,
             CASE WHEN prev_ok AND prev_price > price AND changed_at > now() - interval '${DROP_HOURS} hours'
                   -- Bajadas de más de la mitad o de reacondicionados: el precio anterior debe haberse
                   -- visto al menos 2 días (si no, suele ser un precio inflado de un solo día).
                   -- Tampoco cuenta un «antes» igual al precio de lista de la tienda visto un solo día:
                   -- es la tienda que apagó la oferta un día y la volvió a poner, no una rebaja.
                   AND (prev_price <= price * 2 AND name !~* '${DUDOSO_RE}' AND abs(prev_price - coalesce(list_price, 0)) >= 1
                        -- Días que duró el precio anterior (pz_precios guarda solo los cambios: se mide
                        -- desde que empezó ese precio hasta el cambio, no contando filas).
                        OR src0.changed_at::date - (SELECT max(p.day) FROM pz_precios p WHERE p.store = src0.store AND p.pid = src0.pid
                            AND p.price = src0.prev_price AND p.day < src0.changed_at::date) >= 2)
                  THEN (prev_price - price) / prev_price ELSE 0 END AS drop_pct
      FROM src0
    ), ok AS (
      SELECT * FROM src WHERE sub IS NOT NULL AND desc_pct <= ${MAX_DESC} AND drop_pct <= ${MAX_DESC} AND (desc_pct > 0 OR drop_pct > 0 OR rise_pct > 0)
    ), ok2 AS (
      SELECT *, btrim(regexp_replace(regexp_replace(lower(name), '${COLOR_RE}', ' ', 'g'), '[\\s|/-]+', ' ', 'g')) AS k,
             substring(lower(name) from '${COLOR_RE}') AS color
      FROM ok
    ), cols AS (
      SELECT sub, store, k, string_agg(DISTINCT color, ',') AS colores FROM ok2 GROUP BY 1, 2, 3
    ), base AS (
      SELECT DISTINCT ON (sub, store, k) ok2.*, cols.colores FROM ok2 JOIN cols USING (sub, store, k)
      ORDER BY sub, store, k, price, pid
    ), grp AS (
      SELECT b.*, string_agg(store || '|' || url, E'\n') OVER w AS otras,
             row_number() OVER (PARTITION BY sub, lower(name), price ORDER BY store, pid) AS rn
      FROM base b WINDOW w AS (PARTITION BY sub, lower(name), price)
    ), del AS (DELETE FROM pz_ofertas_ref), ins AS (
      -- Solo la referencia; «antes» no creíble (desc_pct = 0) no se muestra en la vista.
      INSERT INTO pz_ofertas_ref (sub, store, pid, otras, desc_pct, drop_pct, rise_pct, h_dias, h_min, h_max, h_desde, colores)
      SELECT sub, store, pid, CASE WHEN otras LIKE '%' || E'\n' || '%' THEN otras END, desc_pct, drop_pct, rise_pct, h_dias, h_min, h_max, h_desde,
             CASE WHEN colores LIKE '%,%' THEN colores END FROM grp WHERE rn = 1
      RETURNING 1
    ) SELECT count(*) FROM ins`, params, { timeoutMs: 120000 });   // compara todo el catálogo: puede tardar
  await sql(`INSERT INTO pz_crawl (key, data, updated_at) VALUES ('ofertas:listas:v4', $1::jsonb, now())
             ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [JSON.stringify({ n: Number(r[0][0]) })]);
  return Number(r[0][0]);
}
let ofertasChecked = 0;
async function ofertasReady() {
  // Solo si las ofertas nunca se calcularon se calculan aquí. Si ya existen, aunque tengan más de
  // 6 h, se muestran tal cual: el cálculo puede tardar más de lo que espera una visita, y lo
  // rehacen las tareas programadas (recorrido y tarea horaria).
  if (Date.now() - ofertasChecked < 60000) return;
  await ensureOfertas();
  const rows = await sql(`SELECT 1 FROM pz_crawl WHERE key = 'ofertas:listas:v4'`);
  if (!rows.length) await refreshTree({ force: true });   // ofertas y árbol juntos, para que coincidan
  ofertasChecked = Date.now();
}

// Etiqueta según nuestro propio historial (no el «antes» de la tienda). Prioridad: más bajo en N
// días > bajó > subió > mismo precio. Sin historial suficiente, ninguna.
function fechaCorta(d) {
  return new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'America/Lima' }).format(new Date(d)).replace('.', '');
}
function soles(n) { return 'S/ ' + Math.round(n).toLocaleString('en-US'); }
function etiqueta({ price, prev, changed, dias, min, max, desde, drop, rise, desc, list }) {
  // «Más bajo» frente a un máximo que es el precio de lista de la tienda (oferta apagada un día) no cuenta.
  const maxEsLista = list != null && max != null && Math.abs(max - list) < 1;
  if (dias >= MIN_DIAS && min != null && price <= min && max != null && max > price && !maxEsLista) {
    return { tipo: 'minimo', texto: `El más bajo en ${dias} días`, detalle: `En ese tiempo lo vimos hasta en ${soles(max)}` };
  }
  if (drop > 0 && prev) return { tipo: 'bajo', texto: `Bajó ${soles(prev - price)}`, detalle: `el ${fechaCorta(changed)}, según nuestro registro` };
  if (rise > 0 && prev) return { tipo: 'subio', texto: `Subió ${soles(price - prev)}`, detalle: `el ${fechaCorta(changed)}; antes estaba a ${soles(prev)}` };
  if (desc > 0 && dias >= IGUAL_DIAS && min === price && max === price) {
    return { tipo: 'igual', texto: `Mismo precio hace ${dias} días`, detalle: 'El descuento lo anuncia la tienda, pero no cambió en nuestro registro' };
  }
  return null;
}

// Productos en oferta con filtros, orden y paginación.
//   cat: «grupo/sub», «grupo» o vacío (todo) ; vista: descuento (rebaja declarada) | bajaron (bajó
//   frente al recorrido anterior) ; orden: descuento | precio-asc | precio-desc ; dmin: % mínimo
//   tiendas / marcas: listas ; pmin / pmax: rango de precio ; desde / n: paginación ; q: palabras
async function categoryListing({ cat = '', vista = 'descuento', orden = 'descuento', dmin = 0, tiendas = [], marcas = [], pmin = null, pmax = null, desde = 0, n = 25, q = '' }) {
  await ofertasReady();
  const { proxiedImage } = require('./images');
  const tree = require(path.join(__dirname, '..', 'config', 'categorias.json'));
  const [cg, cs] = String(cat || '').split('/');
  const keys = [];
  for (const c of tree.categorias) for (const sc of c.sub) {
    if ((!cg || c.slug === cg) && (!cs || sc.slug === cs)) keys.push(`${c.slug}/${sc.slug}`);
  }
  const bajaron = vista === 'bajaron';
  const subieron = vista === 'subieron';
  const PCT = bajaron ? 'drop_pct' : subieron ? 'rise_pct' : 'desc_pct';
  // Bajada comprobada con nuestro historial: bajó frente al recorrido anterior, o es el precio
  // más bajo de al menos 7 días vistos. «Mismo precio» = la tienda anuncia descuento pero lo vimos
  // igual 10+ días. Las comprobadas van antes y las de mismo precio al final de su grupo.
  const VERIF = `CASE WHEN drop_pct > 0 OR (h_dias >= ${MIN_DIAS} AND price <= h_min AND h_max > price) THEN 0 WHEN h_dias >= ${IGUAL_DIAS} AND h_min = price AND h_max = price THEN 2 ELSE 1 END`;
  // «iphone17pro» → «iphone 17 pro»: se separan palabras de números (salvo modelos como s25 y
  // unidades como 256gb o 4k).
  const UNIT = /^(gb|tb|mb|mah|w|hz|mp|k|kg|lt?|cm|mm|v|p|pulg)$/;
  const spaced = String(q || '').toLowerCase()
    .replace(/(^|[^a-záéíóúñ])([a-záéíóúñ]{3,})(?=[0-9])/g, '$1$2 ')
    .replace(/([0-9])([a-záéíóúñ]+)/g, (m, d, l) => (UNIT.test(l) ? d + l : d + ' ' + l));
  const words = spaced.split(/\s+/).map((w) => w.replace(/["\\{},]/g, '')).filter((w) => w.length >= 2).slice(0, 6);
  const wordPatterns = (list) => `{${list.map((w) => {
    const e = w.replace(/[.*+?^$()[\]|]/g, '\\$&');
    const unit = /^([0-9]+)([a-z]+)$/.exec(w);
    const p = unit ? '\\m' + unit[1] + '\\s?' + unit[2] : '\\m' + e + (/[0-9]$/.test(w) ? '(?![0-9])' : '');
    return `"${p.replace(/\\/g, '\\\\')}"`;
  }).join(',')}}`;
  const arr = (list, lower) => `{${list.map((t) => `"${(lower ? t.toLowerCase() : t).replace(/["\\{},]/g, '')}"`).join(',')}}`;
  // «Todas las categorías»: solo destacados (marcas conocidas desde S/ 300), mezclando
  // subcategorías para que no salgan solo audífonos de S/ 1 con −90 %.
  const destacados = !cg;
  if (destacados) {
    const top = keys.filter((k) => DEST_SUBS.includes(k.split('/')[1]));
    keys.length = 0; keys.push(...top);
  }
  const F = {
    cat: ['sub = ANY(?::text[])', arr(keys.length ? keys : ['-/-'])],
    dest: destacados ? [`price >= ${DEST_MIN} AND (coalesce(brand, '') || ' ' || name) ~* ?`, DEST_BRANDS] : null,
    // Solo hasta el recálculo del 11 dic (desde ahí decide drop_pct, que mira cuántos días duró el
    // precio anterior): en «Bajaron» no entra un «antes» igual al precio de lista. Después de esa
    // fecha este filtro ocultaría bajadas reales de productos que se vendían a precio de lista.
    // Retirados o agotados que comprobamos con la tienda durante el día (al comparar): fuera hasta
    // el próximo recorrido.
    retirado: ["NOT EXISTS (SELECT 1 FROM pz_retirados r WHERE r.store = pz_ofertas_v.store AND r.pid = pz_ofertas_v.pid AND r.at > now() - interval '30 hours')"],
    vista: [bajaron && TRANSICION() ? `${PCT} > 0 AND NOT (list_price IS NOT NULL AND abs(prev_price - list_price) < 1)` : `${PCT} > 0`],
    dmin: dmin > 0 ? [`${PCT} >= ?`, dmin / 100] : null,
    pmin: pmin != null ? ['price >= ?', pmin] : null,
    pmax: pmax != null ? ['price <= ?', pmax] : null,
    tiendas: tiendas.length ? ['store = ANY(?::text[])', arr(tiendas)] : null,
    marcas: marcas.length ? ['lower(brand) = ANY(?::text[])', arr(marcas, true)] : null,
    // Cada palabra debe empezar una palabra del nombre o la marca; los números, completos.
    q: words.length ? ["(name || ' ' || coalesce(brand, '')) ~* ALL(?::text[])", wordPatterns(words)] : null,
  };
  const build = (ks) => {
    const params = [];
    const parts = ks.map((k) => F[k]).filter(Boolean).map(([text, ...vals]) => {
      let t = text;
      for (const v of vals) { params.push(v); t = t.replace('?', `$${params.length}`); }
      return t;
    });
    return { where: parts.join(' AND '), params };
  };
  const all = build(['cat', 'dest', 'retirado', 'vista', 'q', 'dmin', 'pmin', 'pmax', 'tiendas', 'marcas']);
  const forStores = build(['cat', 'dest', 'retirado', 'vista', 'q', 'dmin', 'pmin', 'pmax', 'marcas']);
  const forBrands = build(['cat', 'dest', 'retirado', 'vista', 'q', 'dmin', 'pmin', 'pmax', 'tiendas']);
  const forRange = build(['cat', 'dest', 'retirado', 'vista', 'q']);
  // En una subcategoría, por defecto van primero los productos llamativos: el producto principal
  // de la subcategoría (consolas en «Consolas y videojuegos», laptops en «Laptops»…) de marcas
  // conocidas, alternando marcas (PS5, Xbox, Nintendo…); luego el resto de marcas conocidas desde
  // S/ 100, luego otras marcas y al final lo de pocos soles. Cada grupo, por descuento.
  const params = all.params.slice();
  let order = orden === 'precio-asc' ? 'price ASC' : orden === 'precio-desc' ? 'price DESC' : `${PCT} DESC, price ASC`;
  let tier = null;
  if (!destacados && orden === 'descuento') {
    params.push(DEST_BRANDS);
    const marca = `(coalesce(brand, '') || ' ' || name) ~* $${params.length}`;
    let principal = 'false';
    if (cs && PRINCIPAL[cs]) {
      params.push(PRINCIPAL[cs]); principal = `name ~* $${params.length}`;
      // Algunas tiendas titulan juegos como «Consola Atari 50 … PS5»: un piso de precio los deja fuera.
      if (PRINCIPAL_MIN[cs]) principal += ` AND price >= ${PRINCIPAL_MIN[cs]}`;
    }
    tier = `CASE WHEN ${principal} AND ${marca} AND price >= ${LLAMATIVO_MIN} THEN 0 WHEN ${marca} AND price >= ${LLAMATIVO_MIN} THEN 1 WHEN ${marca} THEN 2 WHEN price >= ${LLAMATIVO_MIN} THEN 3 ELSE 4 END`;
  }
  const limit = Math.min(Math.max(Number(n) || 25, 1), 60);
  const offset = Math.min(Math.max(Number(desde) || 0, 0), 5000);
  const [rows, total, stores, brands, range] = await Promise.all([
    destacados && orden === 'descuento'
      // Ronda por subcategoría: el mejor de cada una, luego el segundo de cada una, etc.
      ? sql(`SELECT store, pid, name, brand, image, url, price, list_price, otras, prev_price, changed_at, h_dias, h_min, h_max, h_desde, drop_pct, rise_pct, desc_pct, sub, colores FROM (
               SELECT *, row_number() OVER (PARTITION BY sub ORDER BY ${PCT} DESC, price DESC, store, pid) AS r FROM pz_ofertas_v WHERE ${all.where}
             ) t ORDER BY r, ${PCT} DESC, store, pid LIMIT ${limit} OFFSET ${offset}`, all.params)
      : tier
        // Por grupo; en el primero, una de cada marca por turno (row_number por marca).
        ? sql(`SELECT store, pid, name, brand, image, url, price, list_price, otras, prev_price, changed_at, h_dias, h_min, h_max, h_desde, drop_pct, rise_pct, desc_pct, sub, colores FROM (
                 SELECT *, ${tier} AS g FROM pz_ofertas_v WHERE ${all.where}
               ) t ORDER BY g, ${VERIF}, CASE WHEN g = 0 THEN row_number() OVER (PARTITION BY g, ${VERIF}, ${MARCA_GRUPO} ORDER BY ${PCT} DESC, price DESC, store, pid) ELSE 0 END,
                 ${PCT} DESC, price DESC, store, pid LIMIT ${limit} OFFSET ${offset}`, params)
        : sql(`SELECT store, pid, name, brand, image, url, price, list_price, otras, prev_price, changed_at, h_dias, h_min, h_max, h_desde, drop_pct, rise_pct, desc_pct, sub, colores FROM pz_ofertas_v
           WHERE ${all.where} ORDER BY ${order}, store, pid LIMIT ${limit} OFFSET ${offset}`, all.params),
    sql(`SELECT count(*) FROM pz_ofertas_v WHERE ${all.where}`, all.params),
    sql(`SELECT store, count(*) FROM pz_ofertas_v WHERE ${forStores.where} GROUP BY 1 ORDER BY 2 DESC`, forStores.params),
    sql(`SELECT lower(brand), min(brand), count(*) FROM pz_ofertas_v WHERE ${forBrands.where} AND brand IS NOT NULL AND brand <> '' GROUP BY 1 ORDER BY 3 DESC LIMIT 40`, forBrands.params),
    sql(`SELECT min(price), max(price) FROM pz_ofertas_v WHERE ${forRange.where}`, forRange.params),
  ]);
  const items = rows.map((r) => {
    const price = Number(r[6]);
    // Hasta el próximo recalculo nocturno: el «antes» de un reacondicionado no se muestra.
    const list = r[7] != null && !new RegExp(DUDOSO_RE, 'i').test(r[2]) ? Number(r[7]) : null;
    const prev = r[9] != null ? Number(r[9]) : null;
    // «Antes» = precio de lista de la tienda: la oferta se apagó un día y volvió; no es bajada nuestra.
    const ofertaVolvio = TRANSICION() && prev != null && list != null && Math.abs(prev - list) < 1;
    return {
      store: r[0], tienda: storeName(r[0]), id: `${r[0]}:${r[1]}`, nombre: r[2], marca: r[3] || null,
      imagen: r[4] ? cardImage(r[4], proxiedImage) : null, url: r[5], precio: price,
      antes: list && list > price ? list : null,
      descuento: list && list > price ? Math.round((1 - price / list) * 100) : 0,
      // Bajada medida por nosotros (vista «bajaron»): precio del recorrido anterior y fecha.
      anterior: (bajaron || subieron) && prev ? prev : null,
      bajo: bajaron && prev ? Math.round((1 - price / prev) * 100) : 0,
      bajoEl: (bajaron || subieron) && r[10] ? new Date(r[10]).toISOString() : null,
      subio: subieron && prev ? Math.round((price / prev - 1) * 100) : 0,
      etiqueta: etiqueta({ price, prev, changed: r[10], dias: Number(r[11] || 0), min: r[12] != null ? Number(r[12]) : null,
        max: r[13] != null ? Number(r[13]) : null, desde: r[14], drop: ofertaVolvio ? 0 : Number(r[15] || 0), rise: Number(r[16] || 0), desc: Number(r[17] || 0), list }),
      corto: require('./nombre-comun').limpiar(r[2], r[3]),
      estado: require('./nombre-comun').estado(r[2]),
      colores: r[19] ? String(r[19]).split(',').filter(Boolean) : [],
      tambien: String(r[8] || '').split('\n').map((x) => x.split('|')).filter((x) => x[0] && x[0] !== r[0])
        .map(([store, url]) => ({ store, tienda: storeName(store), url })),
    };
  });
  // Nombre común para el botón «comparar», comprobado con nuestro catálogo (con tope de tiempo:
  // si tarda o falla, el navegador arma uno por su cuenta).
  try {
    const comun = await Promise.race([
      require('./nombre-comun').resolver(sql, rows.map((r) => ({ store: r[0], pid: r[1], nombre: r[2], marca: r[3], sub: r[18] }))),
      new Promise((resolve) => setTimeout(() => resolve(null), 3000)),
    ]);
    if (comun) items.forEach((it) => { const c = comun.get(it.id); if (c) it.comun = c; });
  } catch (e) { console.error('[categoria] nombre común', e.message); }
  return {
    cat, destacados, vista: bajaron ? 'bajaron' : subieron ? 'subieron' : 'descuento', total: Number(total[0][0]), desde: offset, items,
    facetas: {
      tiendas: stores.map((r) => ({ id: r[0], nombre: storeName(r[0]), n: Number(r[1]) })),
      marcas: brands.map((r) => ({ id: r[0], nombre: r[1], n: Number(r[2]) })),
      precio: { min: Number(range[0][0]) || 0, max: Number(range[0][1]) || 0 },
    },
  };
}

// El árbol con sus cantidades cuesta ~3 s (recorre todo el catálogo), así que se guarda ya
// calculado en pz_crawl y se recalcula en las tareas programadas (recorrido y portada).
// Al pedirlo: se lee la copia (milisegundos); solo si falta o tiene más de 6 h se calcula ahí.
const TREE_KEY = 'categorias:arbol:v4';
const TREE_MAX_MS = 6 * 60 * 60 * 1000;
// Las ofertas solo cambian cuando avanza el recorrido. La tarea horaria y los tramos de respaldo
// de Vercel llaman aquí seguido: si el recorrido no avanzó desde el último cálculo (y este tiene
// menos de 6 h), no se recalcula nada, para no gastar horas de cómputo de la base.
async function upToDate() {
  const rows = await sql(`SELECT
      (SELECT updated_at FROM pz_crawl WHERE key = $1) <= o.updated_at AND o.updated_at > now() - interval '6 hours'
      AND EXISTS (SELECT 1 FROM pz_crawl WHERE key = $2)
    FROM pz_crawl o WHERE o.key = 'ofertas:listas:v4'`, [STATE_KEY, TREE_KEY]);
  return rows.length > 0 && rows[0][0] === true;
}
// Borra lo que ninguna tienda muestra hace LIMPIAR_DIAS días (producto e historial).
async function limpiar() {
  if (!connectionString() && sqlImpl === neonSql) return 0;
  const r = await sql(`WITH viejos AS (
      DELETE FROM pz_catalogo WHERE seen_at < now() - interval '${LIMPIAR_DIAS} days' RETURNING store, pid
    ), hist AS (
      DELETE FROM pz_precios p USING viejos v WHERE p.store = v.store AND p.pid = v.pid RETURNING 1
    ) SELECT (SELECT count(*) FROM viejos), (SELECT count(*) FROM hist)`, [], { timeoutMs: 60000 });
  return Number(r[0][0]);
}

// Tamaño de la base y de sus tablas principales, en MB (para el aviso de espacio).
async function dbSize() {
  const r = await sql(`SELECT pg_database_size(current_database()),
      coalesce(pg_total_relation_size(to_regclass('pz_catalogo')), 0),
      coalesce(pg_total_relation_size(to_regclass('pz_precios')), 0),
      coalesce(pg_total_relation_size(to_regclass('pz_ofertas_ref')), 0) + coalesce(pg_total_relation_size(to_regclass('pz_ofertas')), 0)`);
  const mb = (x) => Math.round(Number(x) / 1048576);
  return { total: mb(r[0][0]), catalogo: mb(r[0][1]), historial: mb(r[0][2]), ofertas: mb(r[0][3]), limite: 1024, aviso: AVISO_MB };
}

async function refreshTree({ force = false } = {}) {
  if (!force && (connectionString() || sqlImpl !== neonSql)) {
    try {
      if (await upToDate()) {
        await sql(`UPDATE pz_crawl SET updated_at = now() WHERE key = $1`, [TREE_KEY]);
        return null;
      }
    } catch (e) { /* sin datos para comparar: se recalcula */ }
  }
  try { await limpiar(); } catch (e) { console.error('[limpieza]', e); }
  try { await refreshOfertas(); } catch (e) { console.error('[ofertas]', e); }
  const arbol = await computeTree();
  if (connectionString() || sqlImpl !== neonSql) {
    await sql(`INSERT INTO pz_crawl (key, data, updated_at) VALUES ($1, $2::jsonb, now())
               ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [TREE_KEY, JSON.stringify(arbol)]);
  }
  return arbol;
}
async function categoryTree() {
  if (connectionString() || sqlImpl !== neonSql) {
    try {
      await ensureSchema();
      const rows = await sql(`SELECT data::text, extract(epoch from now() - updated_at) * 1000 FROM pz_crawl WHERE key = $1`, [TREE_KEY]);
      if (rows.length && Number(rows[0][1]) < TREE_MAX_MS) return JSON.parse(rows[0][0]);
    } catch (e) { /* sin copia: se calcula */ }
  }
  return refreshTree();
}
module.exports.categoryTree = categoryTree;
module.exports.refreshTree = refreshTree;
module.exports.dbSize = dbSize;
module.exports.limpiar = limpiar;
module.exports.refreshOfertas = refreshOfertas;
module.exports.categoryListing = categoryListing;

// ¿Sigue a la venta? Consulta el producto a su tienda (VTEX, una consulta) y, si ya no existe o está
// agotado, lo anota para sacarlo de Descuentos hasta el próximo recorrido. Lo decide el servidor
// con la respuesta de la tienda, no el navegador. 10 min en memoria por producto.
const dispCache = new Map();
async function disponibilidad(ref) {
  const hit = dispCache.get(ref);
  if (hit && hit.exp > Date.now()) return hit.data;
  const src = require('./sources').vtexProduct(ref);
  if (!src) return { estado: 'desconocido' };
  const raw = await src.run({});
  const ok = raw.filter((r) => r.available !== false && r.price > 0);
  const data = !raw.length ? { estado: 'no-existe' } : ok.length ? { estado: 'ok', precio: Math.min(...ok.map((r) => r.price)) } : { estado: 'agotado' };
  data.tienda = src.name;
  if (data.estado !== 'ok') {
    try {
      await ensureOfertas();
      const [store, pid] = ref.split(':');
      await sql(`INSERT INTO pz_retirados (store, pid, estado) VALUES ($1, $2, $3)
        ON CONFLICT (store, pid) DO UPDATE SET estado = EXCLUDED.estado, at = now()`, [store, pid, data.estado]);
    } catch (e) { console.error('[disponible]', e.message); }
  }
  dispCache.set(ref, { data, exp: Date.now() + 10 * 60 * 1000 });
  return data;
}
module.exports.disponibilidad = disponibilidad;

// ───────────── Revisión de stock durante el día ─────────────
// El recorrido es de madrugada; durante el día las mejores ofertas se agotan o la tienda las retira.
// Varias veces al día se pregunta a cada tienda VTEX por lo que más se ve en Descuentos (los primeros
// de cada subcategoría), de a 50 productos por consulta. Lo que ya no existe o no tiene stock se
// anota en pz_retirados (Descuentos lo oculta 30 h); lo que volvió a tener stock se libera.
// Protección: un lote que vuelve vacío, o con más de la mitad faltante, se ignora (puede ser un
// error de la tienda) para no sacar productos por equivocación.
const STOCK_POR_SUB = Number(process.env.STOCK_POR_SUB) || 60;
const STOCK_LOTE = 50;
async function revisarStock({ limiteMs = 240000 } = {}) {
  const t0 = Date.now();
  await ofertasReady();
  const cfgs = {};
  for (const c of (JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'sources.json'), 'utf8')).vtex || [])) {
    if (c.mode !== 'off') cfgs[c.id] = c;
  }
  const rows = await sql(`SELECT store, pid FROM (
      SELECT store, pid, row_number() OVER (PARTITION BY sub ORDER BY greatest(desc_pct, drop_pct) DESC, price DESC) AS r
      FROM pz_ofertas_v WHERE store = ANY($1::text[])
    ) t WHERE r <= ${STOCK_POR_SUB}`, [`{${Object.keys(cfgs).join(',')}}`], { timeoutMs: 30000 });
  const porTienda = {};
  for (const [store, pid] of rows) if (/^\d{1,15}$/.test(pid)) (porTienda[store] = porTienda[store] || new Set()).add(pid);
  const out = { revisados: 0, sinStock: 0, retirados: 0, volvieron: 0, lotesIgnorados: 0, errores: 0 };
  const marcar = [];
  const liberar = [];
  await Promise.all(Object.entries(porTienda).map(async ([store, set]) => {
    const ids = [...set];
    for (let i = 0; i < ids.length; i += STOCK_LOTE) {
      if (Date.now() - t0 > limiteMs) return;
      const lote = ids.slice(i, i + STOCK_LOTE);
      const url = `https://${cfgs[store].host}/api/catalog_system/pub/products/search?${lote.map((x) => `fq=productId:${x}`).join('&')}&_from=0&_to=${STOCK_LOTE - 1}`;
      try {
        const r = await politeFetch(url, { timeoutMs: 20000, retries: 1 });
        if (!r.ok && r.status !== 206) { out.errores++; continue; }
        const data = await r.json();
        if (!Array.isArray(data) || !data.length || data.length < lote.length / 2) { out.lotesIgnorados++; continue; }
        const vistos = new Map();
        for (const p of data) {
          let ok = false;
          for (const sku of p.items || []) for (const s of sku.sellers || []) {
            const o = s.commertialOffer || {};
            if (Number(o.AvailableQuantity) > 0 && Number(o.Price) >= PRICE_MIN) ok = true;
          }
          vistos.set(String(p.productId), ok);
        }
        for (const pid of lote) {
          out.revisados++;
          if (!vistos.has(pid)) { marcar.push([store, pid, 'no-existe']); out.retirados++; }
          else if (!vistos.get(pid)) { marcar.push([store, pid, 'agotado']); out.sinStock++; }
          else liberar.push([store, pid]);
        }
      } catch (e) { out.errores++; }
    }
  }));
  if (marcar.length) {
    await sql(`INSERT INTO pz_retirados (store, pid, estado)
      SELECT * FROM unnest($1::text[], $2::text[], $3::text[])
      ON CONFLICT (store, pid) DO UPDATE SET estado = EXCLUDED.estado, at = now()`,
    [marcar.map((m) => m[0]), marcar.map((m) => m[1]), marcar.map((m) => m[2])]);
  }
  if (liberar.length) {
    const r = await sql(`DELETE FROM pz_retirados WHERE (store, pid) IN (SELECT * FROM unnest($1::text[], $2::text[])) RETURNING 1`,
      [liberar.map((m) => m[0]), liberar.map((m) => m[1])]);
    out.volvieron = r.length;
  }
  out.ms = Date.now() - t0;
  return out;
}
module.exports.revisarStock = revisarStock;
module.exports._sql = (q, p, o) => sql(q, p, o);   // para engine/salud.js
