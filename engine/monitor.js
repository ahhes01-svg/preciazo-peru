// Productos monitoreados: una lista por visitante, guardada de forma permanente.
//
// - Cada navegador tiene un identificador anónimo (cookie pz_uid, ver server.js). Nadie ve la
//   lista de otro visitante.
// - Con DATABASE_URL (Neon Postgres, conectado desde Vercel) los datos se guardan en la base.
//   Sin ella (en la PC) se guardan en data/monitor.json.
// - «Actualizar» vuelve a consultar las tiendas: busca el producto con el motor y toma el precio
//   de la misma oferta (mismo enlace o misma tienda y nombre).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DATA } = require('./paths');

const FILE = path.join(DATA, 'monitor.json');
const MAX_PRODUCTS = 50;          // por visitante
const MAX_ALERTS = 50;            // por visitante
const MAX_HISTORY = 120;          // puntos de historial por producto
const DUE_MS = 6 * 60 * 60 * 1000;   // «actualizar al abrir» solo si pasaron 6 horas
const REFRESH_BATCH = 4;          // productos por solicitud (cada uno consulta todas las tiendas)

// ───────────── almacenamiento ─────────────
const { sql, connectionString } = require('./db');

let schemaReady = null;
function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql(`CREATE TABLE IF NOT EXISTS pz_monitor (
        owner text PRIMARY KEY,
        data jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

const empty = () => ({ products: [], alerts: [] });

async function load(owner) {
  if (connectionString()) {
    await ensureSchema();
    const rows = await sql('SELECT data::text FROM pz_monitor WHERE owner = $1', [owner]);
    return rows.length ? { ...empty(), ...JSON.parse(rows[0][0]) } : empty();
  }
  try { return { ...empty(), ...(JSON.parse(fs.readFileSync(FILE, 'utf8'))[owner] || {}) }; }
  catch { return empty(); }
}

async function save(owner, db) {
  db.products = db.products.slice(0, MAX_PRODUCTS);
  db.alerts = db.alerts.slice(0, MAX_ALERTS);
  if (connectionString()) {
    await ensureSchema();
    await sql(`INSERT INTO pz_monitor (owner, data, updated_at) VALUES ($1, $2::jsonb, now())
               ON CONFLICT (owner) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [owner, JSON.stringify(db)]);
    return;
  }
  let all = {};
  try { all = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { /* archivo nuevo */ }
  if (db.products.length || db.alerts.length) all[owner] = db; else delete all[owner];
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(all, null, 2));
}

function backend() {
  return connectionString() ? 'database' : 'file';
}

// ───────────── reglas ─────────────
const fmt = (n, c = 'PEN') => (c === 'PEN' ? 'S/ ' : c + ' ') + Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

function maybeAlert(db, p) {
  const at = new Date().toISOString();
  if (p.currentPrice != null && p.targetPrice != null && p.currentPrice <= p.targetPrice) {
    // Una sola alerta por llegar al objetivo, hasta que el precio vuelva a subir.
    if (p.targetReached) return;
    p.targetReached = true;
    db.alerts.unshift({ id: crypto.randomUUID(), productId: p.id, type: 'target', message: `${p.title} llegó a tu precio objetivo: ${fmt(p.currentPrice, p.currency)}`, createdAt: at });
    return;
  }
  if (p.targetPrice != null && p.currentPrice != null && p.currentPrice > p.targetPrice) p.targetReached = false;
  if (p.previousPrice != null && p.currentPrice != null && p.currentPrice < p.previousPrice && isRealDrop(p)) {
    db.alerts.unshift({ id: crypto.randomUUID(), productId: p.id, type: 'drop', message: `${p.title} bajó de ${fmt(p.previousPrice, p.currency)} a ${fmt(p.currentPrice, p.currency)}`, createdAt: at });
  }
}

// Una bajada avisa solo si el precio queda por debajo de todo lo que vimos en los últimos 30 días.
// Si la tienda apaga su oferta un rato (S/ 1,749 → S/ 3,299) y la vuelve a poner (→ S/ 1,749),
// eso no es una rebaja: el precio solo regresó a donde estaba.
const DROP_WINDOW_MS = 30 * 24 * 3600 * 1000;
function isRealDrop(p) {
  const hist = (p.history || []).slice(0, -1);   // sin la revisión de ahora
  const since = Date.now() - DROP_WINDOW_MS;
  const prices = hist.filter((h) => Date.parse(h.capturedAt) >= since).map((h) => Number(h.price)).filter(Number.isFinite);
  if (!prices.length) return true;
  return p.currentPrice < Math.min(...prices);
}

function isHttpUrl(u) {
  try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; }
}

// ───────────── operaciones ─────────────
// Tiendas conocidas: nombre bonito y logo (public/store-logos), para que «oechsle.pe» se vea
// como «Oechsle» con su logo, igual que en el resto del sitio.
let tiendas = null;
function storeInfo(p) {
  if (!tiendas) {
    tiendas = { byHost: {}, byId: {}, logos: {} };
    try {
      const src = require('../config/sources.json');
      for (const list of Object.values(src)) if (Array.isArray(list)) for (const t of list) {
        const info = { id: t.id, name: String(t.name || t.id).replace(/ Perú$/, '') };
        tiendas.byId[t.id] = info;
        if (t.host) tiendas.byHost[String(t.host).replace(/^www\./, '')] = info;
      }
    } catch { /* sin lista de tiendas */ }
    try {
      for (const f of fs.readdirSync(path.join(__dirname, '..', 'public', 'store-logos'))) {
        const m = /^(.+)\.(png|svg|ico|jpg|webp)$/.exec(f);
        if (m) tiendas.logos[m[1]] = `/store-logos/${f}`;
      }
    } catch { /* sin logos */ }
  }
  let info = p.storeId && tiendas.byId[p.storeId];
  if (!info) { try { info = tiendas.byHost[new URL(p.url).hostname.replace(/^www\./, '')]; } catch { /* enlace raro */ } }
  if (!info) {
    const n = norm(p.store);
    info = Object.values(tiendas.byId).find((t) => norm(t.name) === n || norm(t.id) === n);
  }
  return info ? { storeName: info.name, storeLogo: tiendas.logos[info.id] || null } : { storeName: p.store, storeLogo: null };
}

// Mínimo histórico: el precio más bajo del historial (o el actual si aún no hay historial).
function withMin(p) {
  const prices = (p.history || []).map((h) => Number(h.price)).filter((x) => Number.isFinite(x) && x > 0);
  if (p.currentPrice != null) prices.push(Number(p.currentPrice));
  const out = { ...p, historicalMin: prices.length ? Math.min(...prices) : null, ...storeInfo(p) };
  if (p.cheaper) out.cheaper = { ...p.cheaper, ...(() => { const i = storeInfo({ storeId: p.cheaper.storeId, store: p.cheaper.store, url: p.cheaper.url }); return { storeName: i.storeName, storeLogo: i.storeLogo }; })() };
  // Solo si de verdad sigue siendo más barata que el precio actual.
  if (out.cheaper && !(p.currentPrice != null && out.cheaper.price < p.currentPrice)) out.cheaper = null;
  return out;
}

async function list(owner) {
  const db = await load(owner);
  return { products: db.products.map(withMin), alerts: db.alerts };
}

// Cambia el precio objetivo de un producto (null lo quita). Si el precio ya está en el objetivo,
// el aviso sale en ese momento.
async function update(owner, id, b) {
  const db = await load(owner);
  const p = db.products.find((x) => x.id === id);
  if (!p) { const e = new Error('Ese producto ya no está en tu lista.'); e.status = 404; throw e; }
  if ('targetPrice' in (b || {})) {
    const t = num(b.targetPrice);
    if (t != null && (t <= 0 || t > 1000000)) { const e = new Error('Escribe un precio objetivo mayor que cero.'); e.status = 400; throw e; }
    p.targetPrice = t;
    p.targetReached = false;
    maybeAlert(db, p);
  }
  await save(owner, db);
  return { product: withMin(p) };
}

async function add(owner, b) {
  const title = String(b.title || '').trim().slice(0, 300);
  const url = String(b.url || '').trim();
  if (!title || !url) { const e = new Error('Falta el nombre o el enlace del producto.'); e.status = 400; throw e; }
  if (!isHttpUrl(url)) { const e = new Error('El enlace debe empezar con http:// o https://.'); e.status = 400; throw e; }
  const db = await load(owner);
  const existing = db.products.find((x) => sameUrl(x.url, url));
  if (existing) return { product: existing, duplicate: true };
  if (db.products.length >= MAX_PRODUCTS) { const e = new Error(`Puedes monitorear hasta ${MAX_PRODUCTS} productos. Quita alguno para agregar otro.`); e.status = 400; throw e; }
  const now = new Date().toISOString();
  const price = num(b.currentPrice);
  let store = b.store;
  if (!store) { try { store = new URL(url).hostname.replace(/^www\./, ''); } catch { store = 'Manual'; } }
  const product = {
    id: crypto.randomUUID(), title, url, store: String(store).slice(0, 80),
    imageUrl: b.imageUrl || null, category: b.category || 'Otros',
    currency: b.currency || 'PEN', source: b.source || 'manual',
    currentPrice: price, previousPrice: null,
    targetPrice: num(b.targetPrice),
    status: price != null ? 'ok' : 'pending',
    history: price != null ? [{ price, capturedAt: now }] : [],
    createdAt: now, updatedAt: now, checkedAt: now,
  };
  db.products.unshift(product);
  maybeAlert(db, product);
  await save(owner, db);
  return { product };
}

async function remove(owner, id) {
  const db = await load(owner);
  db.products = db.products.filter((x) => x.id !== id);
  db.alerts = db.alerts.filter((a) => a.productId !== id);
  await save(owner, db);
  return { ok: true };
}

// Enlace sin parámetros ni barra final, para comparar ofertas. El ancla (#…) se conserva: en
// operadoras como Entel distingue el plan (#renovacion, #portabilidad), que tiene otro precio.
function canonical(u) {
  try { const x = new URL(u); return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + x.hash).toLowerCase(); }
  catch { return String(u || '').toLowerCase(); }
}
function sameUrl(a, b) { return canonical(a) === canonical(b); }
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Busca el producto con el motor y devuelve el precio de la misma oferta. De paso guarda en
// p.cheaper la oferta más barata del mismo modelo en otra tienda (exacta, con precio verificado,
// sin plan de operadora ni precio atípico), o la borra si ya no hay ninguna más barata.
async function currentOffer(p, search) {
  const data = await search(p.title, { signal: AbortSignal.timeout(25000) });
  const offers = (data.results || []).filter((r) => r.kind === 'product' && r.price != null);
  const offer = offers.find((r) => sameUrl(r.url, p.url))
    || offers.find((r) => norm(r.store) === norm(p.store) && norm(r.title) === norm(p.title))
    || null;
  if (offer) {
    const mine = norm(offer.store);
    const best = offers
      .filter((r) => r.tier === 'exact' && r.priceVerified !== false && !r.planPrice && !r.priceOutlier
        && norm(r.store) !== mine && r.price < offer.price)
      .sort((a, b) => a.price - b.price)[0];
    p.cheaper = best ? { store: best.store, storeId: best.storeId || null, price: best.price, url: best.url, at: new Date().toISOString() } : null;
    if (offer.storeId && !p.storeId) p.storeId = offer.storeId;
  }
  return offer;
}

// Precio nuevo de un producto: historial, estado y avisos (bajó / llegó al objetivo).
function applyOffer(db, p, offer, at) {
  if (offer) {
    if (p.currentPrice != null && offer.price !== p.currentPrice) p.previousPrice = p.currentPrice;
    p.currentPrice = offer.price;
    p.history = [...(p.history || []), { price: offer.price, capturedAt: at }].slice(-MAX_HISTORY);
    if (!p.imageUrl && offer.imageUrl) p.imageUrl = offer.imageUrl;
    maybeAlert(db, p);
  }
  p.status = offer ? 'ok' : (p.currentPrice != null ? 'stale' : 'pending');
  p.checkedAt = at;
  if (offer) p.updatedAt = at;
}

// ───────────── revisión automática (tarea programada) ─────────────
// Revisa los productos de todas las listas que no se revisaron en las últimas 6 h, los más
// antiguos primero, hasta agotar el tiempo. Primero mira el recorrido nocturno del catálogo (si
// el mismo enlace salió anoche, su precio sirve sin consultar la tienda); si no, busca el
// producto en las tiendas como «Actualizar». Cada producto se guarda apenas se revisa, leyendo
// la lista de nuevo, para no pisar lo que el usuario cambie mientras tanto.
// Clave: tienda + ruta + variante (skuId). Sin skuId no se usa el catálogo: el recorrido guarda la
// variante más barata y podría no ser la que se monitorea.
const urlKey = (u) => {
  try {
    const x = new URL(u);
    const sku = x.searchParams.get('skuId');
    return sku ? (x.host.replace(/^www\./, '') + x.pathname).replace(/\/+$/, '').toLowerCase() + '|' + sku : '';
  } catch { return ''; }
};

async function catalogPrices(urls) {
  if (!connectionString() || !urls.length) return new Map();
  const keys = [...new Set(urls.map(urlKey).filter(Boolean))];
  if (!keys.length) return new Map();
  try {
    const rows = await sql(`SELECT k, price FROM (
        SELECT lower(regexp_replace(regexp_replace(split_part(url, '?', 1), '^https?://(www\\.)?', ''), '/+$', ''))
               || '|' || substring(url from 'skuId=([^&]+)') AS k, price, seen_at
        FROM pz_catalogo WHERE seen_at > now() - interval '30 hours'
      ) t WHERE k = ANY($1::text[]) ORDER BY seen_at DESC`, [`{${keys.map((k) => `"${k.replace(/["\\]/g, '')}"`).join(',')}}`], { timeoutMs: 30000 });
    const out = new Map();
    for (const [k, price] of rows) if (!out.has(k) && Number(price) > 0) out.set(k, Number(price));
    return out;
  } catch (e) {
    console.error('[monitor] catálogo', e.message);
    return new Map();
  }
}

async function refreshAll({ budgetMs = 240000, search } = {}) {
  const deadline = Date.now() + budgetMs;
  const now = Date.now();
  const owners = [];
  if (connectionString()) {
    await ensureSchema();
    for (const [owner] of await sql('SELECT owner FROM pz_monitor')) owners.push(owner);
  } else {
    try { owners.push(...Object.keys(JSON.parse(fs.readFileSync(FILE, 'utf8')))); } catch { /* sin listas */ }
  }
  const due = [];
  for (const owner of owners) {
    const db = await load(owner);
    for (const p of db.products) {
      const last = Date.parse(p.checkedAt || p.updatedAt || 0) || 0;
      if (now - last > DUE_MS && !(p.source === 'manual' && !p.title)) due.push({ owner, id: p.id, url: p.url, last, p });
    }
  }
  due.sort((a, b) => a.last - b.last);
  const fromCatalog = await catalogPrices(due.map((d) => d.url));
  const stats = { listas: owners.length, pendientes: due.length, revisados: 0, delCatalogo: 0, sinPrecio: 0, errores: 0 };
  for (const d of due) {
    if (Date.now() > deadline - 15000) break;
    const at = new Date().toISOString();
    let offer = null;
    const cached = fromCatalog.get(urlKey(d.url));
    try {
      if (cached != null) { offer = { price: cached }; stats.delCatalogo++; }
      else offer = await currentOffer(d.p, search);
    } catch (e) {
      stats.errores++;
      console.error('[monitor] no se pudo revisar', d.id, e.message);
    }
    const db = await load(d.owner);   // lista actual (el usuario pudo cambiarla)
    const p = db.products.find((x) => x.id === d.id);
    if (!p) continue;
    applyOffer(db, p, offer, at);
    await save(d.owner, db);
    stats.revisados++;
    if (!offer) stats.sinPrecio++;
  }
  stats.quedan = due.length - stats.revisados;
  return stats;
}

// id: un producto; dueOnly: los que no se revisan hace 6 horas; si no, todos (en tandas).
async function refresh(owner, b, search) {
  const db = await load(owner);
  const now = Date.now();
  let targets = b.id ? db.products.filter((x) => x.id === b.id) : db.products.slice();
  if (!b.id && b.dueOnly) targets = targets.filter((x) => now - Date.parse(x.checkedAt || x.updatedAt || 0) > DUE_MS);
  // Los más antiguos primero, y pocos por solicitud: cada uno consulta todas las tiendas.
  targets.sort((a, c) => Date.parse(a.checkedAt || a.updatedAt || 0) - Date.parse(c.checkedAt || c.updatedAt || 0));
  const pending = Math.max(0, targets.length - REFRESH_BATCH);
  targets = targets.slice(0, REFRESH_BATCH);

  const results = [];
  for (const p of targets) {
    const at = new Date().toISOString();
    let status = 'unavailable';
    let offer = null;
    try {
      offer = p.source === 'manual' && !p.title ? null : await currentOffer(p, search);
      if (offer) status = 'ok';
    } catch (e) {
      status = 'error';
      console.error('[monitor] no se pudo actualizar', p.id, e.message);
    }
    applyOffer(db, p, offer, at);
    results.push({ id: p.id, status });
  }
  if (targets.length) await save(owner, db);
  const first = results[0];
  return { result: { status: first ? first.status : 'ok' }, refreshed: results.length, pending, results };
}

// Al iniciar sesión: pasa la lista anónima del navegador a la cuenta, sin duplicar productos.
async function merge(fromOwner, toOwner) {
  if (!fromOwner || fromOwner === toOwner) return { moved: 0 };
  const from = await load(fromOwner);
  if (!from.products.length && !from.alerts.length) return { moved: 0 };
  const to = await load(toOwner);
  let moved = 0;
  for (const p of from.products) {
    if (to.products.some((x) => sameUrl(x.url, p.url))) continue;
    to.products.push(p);
    moved++;
  }
  const ids = new Set(to.products.map((p) => p.id));
  to.alerts = [...from.alerts.filter((a) => ids.has(a.productId)), ...to.alerts]
    .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
  await save(toOwner, to);
  await drop(fromOwner);
  return { moved };
}

// Borra por completo una lista (al eliminar la cuenta).
async function drop(owner) {
  if (connectionString()) {
    await ensureSchema();
    await sql('DELETE FROM pz_monitor WHERE owner = $1', [owner]);
  } else {
    await save(owner, empty());
  }
}

// Diagnóstico: escribe, lee y borra un registro de prueba. No muestra datos ni credenciales.
async function status() {
  const out = { backend: backend(), ok: false };
  const probe = 'probe-' + crypto.randomUUID();
  const t0 = Date.now();
  try {
    await save(probe, { products: [{ id: 'x', title: 'prueba' }], alerts: [] });
    const back = await load(probe);
    out.ok = back.products.length === 1;
    if (connectionString()) await sql('DELETE FROM pz_monitor WHERE owner = $1', [probe]);
    else await save(probe, empty());
  } catch (e) {
    out.error = e.message.replace(/postgres(ql)?:\/\/\S+/gi, '[conexión]');
  }
  out.ms = Date.now() - t0;
  return out;
}

module.exports = { list, add, update, remove, refresh, refreshAll, backend, canonical, status, merge, drop, _isRealDrop: isRealDrop };
