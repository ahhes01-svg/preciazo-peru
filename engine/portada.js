// «Dónde se ahorra más hoy» (portada): las búsquedas de la sección se calculan por adelantado y se
// guardan en la base de datos, así un visitante nunca espera a que respondan las tiendas.
//
// - get(qs): devuelve lo guardado (al instante). Solo si no hay nada guardado consulta las tiendas.
// - refresh(): la tarea programada (/api/cron/portada, cada hora) vuelve a consultar y guarda.
//
// Se guarda en pz_crawl (la misma tabla de estado del recorrido del catálogo), con una clave por
// lista de productos. Sin base de datos (desarrollo local) se guarda solo en memoria.

const crypto = require('crypto');
const { sql, connectionString } = require('./db');

const MEMORY_MS = 5 * 60 * 1000;       // copia en memoria de la instancia
const STALE_MS = 6 * 60 * 60 * 1000;   // más vieja que esto: se recalcula al pedirla
const memory = new Map();

const keyFor = (qs) => 'portada:' + crypto.createHash('sha1').update(qs.join('|')).digest('hex').slice(0, 16);

let ready = null;
function ensureTable() {
  if (!ready) {
    ready = sql(`CREATE TABLE IF NOT EXISTS pz_crawl (
      key text PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`)
      .catch((e) => { ready = null; throw e; });
  }
  return ready;
}

async function compute(qs, search) {
  const pick = (r) => ({ kind: r.kind, tier: r.tier, priceVerified: true, price: r.price, storeId: r.storeId, store: r.store, imageUrl: r.imageUrl || null });
  const items = await Promise.all(qs.map(async (q) => {
    try {
      const d = await Promise.race([search(q), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 20000))]);
      const results = (d.results || []).filter((r) => r.kind === 'product' && r.tier === 'exact' && r.priceVerified && r.price > 0).map(pick);
      return { q, results };
    } catch { return { q, results: null }; }
  }));
  return { qs, items, generated: new Date().toISOString() };
}

async function load(key) {
  if (!connectionString()) return null;
  await ensureTable();
  const rows = await sql('SELECT data::text FROM pz_crawl WHERE key = $1', [key]);
  return rows.length ? JSON.parse(rows[0][0]) : null;
}

async function save(key, data) {
  memory.set(key, { at: Date.now(), data });
  if (!connectionString()) return;
  await ensureTable();
  await sql(`INSERT INTO pz_crawl (key, data, updated_at) VALUES ($1, $2::jsonb, now())
             ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [key, JSON.stringify(data)]);
}

// Si una búsqueda falló, se conserva el resultado anterior de ese producto.
function merge(fresh, prev) {
  if (!prev) return fresh;
  const old = new Map((prev.items || []).map((i) => [i.q, i]));
  fresh.items = fresh.items.map((i) => (i.results ? i : old.get(i.q) || i));
  return fresh;
}

async function get(qs, search) {
  const key = keyFor(qs);
  const mem = memory.get(key);
  if (mem && Date.now() - mem.at < MEMORY_MS) return mem.data;
  let stored = null;
  try { stored = await load(key); } catch (e) { console.error('[portada]', e.message); }
  if (stored && Date.now() - Date.parse(stored.generated) < STALE_MS) {
    memory.set(key, { at: Date.now(), data: stored });
    return stored;
  }
  const fresh = merge(await compute(qs, search), stored);
  try { await save(key, fresh); } catch (e) { console.error('[portada]', e.message); }
  return fresh;
}

// Tarea programada: recalcula todas las listas guardadas (normalmente una sola).
async function refresh(search) {
  if (!connectionString()) return { status: 'sin-base-de-datos' };
  await ensureTable();
  const rows = await sql("SELECT key, data::text FROM pz_crawl WHERE key LIKE 'portada:%'");
  const done = [];
  for (const [key, text] of rows) {
    const prev = JSON.parse(text);
    if (!Array.isArray(prev.qs) || !prev.qs.length) continue;
    const fresh = merge(await compute(prev.qs, search), prev);
    await save(key, fresh);
    done.push({ key, productos: fresh.items.filter((i) => i.results).length, total: fresh.items.length });
  }
  return { status: 'ok', listas: done };
}

module.exports = { get, refresh };
