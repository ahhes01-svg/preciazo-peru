// Preciazo Perú — réplica local con motor de búsqueda propio
// Servidor sin dependencias (Node 20+). Uso: node server.js  →  http://localhost:3000
//
// - Frontend copiado del sitio original (public/), con ajustes para el motor local.
// - Motor de búsqueda local (engine/): normalización, identificación, accesorios, operadoras,
//   orden y duplicados. Se recarga solo al cambiar sus archivos (no hace falta reiniciar).
// - Productos monitoreados: una lista por visitante (engine/monitor.js), en Neon o en data/monitor.json.
// - Variables opcionales en .env (ver .env.example). Nunca se envían al navegador.

const http = require('http');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const crypto = require('crypto');

const ROOT = __dirname;
loadEnv(path.join(ROOT, '.env'));

const PORT = Number(process.env.PORT) || 3000;
// Sitio anterior (opcional): solo se usa si se define ORIGIN en .env. Sin él, la app es independiente.
const ORIGIN = (process.env.ORIGIN || '').replace(/\/$/, '');
const OFFLINE = process.env.OFFLINE === '1';
const PUBLIC = path.join(ROOT, 'public');
const { DATA, DATA_RO } = require('./engine/paths');
const SNAP = path.join(DATA_RO, 'snapshots');
const ASSET_MANIFEST = path.join(DATA_RO, 'assets-manifest.json');
const ENGINE_DIR = path.join(ROOT, 'engine');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.md': 'text/markdown; charset=utf-8',
};

function loadEnv(file) {
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { return; }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

// ---------- motor con recarga en caliente ----------
let engine = null;
let engineDirty = true;
// Solo al ejecutar en la PC (node server.js): en Vercel el código no cambia.
if (require.main === module) {
  try {
    fs.watch(ENGINE_DIR, { recursive: true }, () => { engineDirty = true; });
  } catch { /* sin vigilancia de archivos: se carga una vez */ }
}
function getEngine() {
  if (engineDirty || !engine) {
    for (const k of Object.keys(require.cache)) if (k.startsWith(ENGINE_DIR)) delete require.cache[k];
    engine = { search: require('./engine'), images: require('./engine/images'), routes: require('./engine/routes'), monitor: require('./engine/monitor'), auth: require('./engine/auth') };
    engineDirty = false;
  }
  return engine;
}

// ---------- utilidades ----------
function send(res, status, body, headers = {}) {
  const isObj = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}
// Identificador anónimo del visitante para su lista de monitoreo. Cookie propia del sitio,
// sin datos personales; dura un año y se renueva al usarla.
const VISITOR_RE = /^[a-f0-9-]{36}$/;
function visitorId(req, res) {
  const m = /(?:^|;\s*)pz_uid=([^;]+)/.exec(req.headers.cookie || '');
  const id = m && VISITOR_RE.test(m[1]) ? m[1] : crypto.randomUUID();
  const secure = process.env.VERCEL ? '; Secure' : '';
  const prev = res.getHeader('Set-Cookie');
  const value = `pz_uid=${id}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}`;
  const list = Array.isArray(prev) ? prev : prev ? [prev] : [];
  if (!list.some((c) => String(c).startsWith('pz_uid='))) res.setHeader('Set-Cookie', [...list, value]);
  return id;
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { resolve({}); } });
  });
}
function readSnap(rel) {
  try { return JSON.parse(fs.readFileSync(path.join(SNAP, rel), 'utf8')); } catch { return null; }
}
// Rutas de diagnóstico: solo en la PC (en Vercel nunca, aunque la petición parezca local).
const isLocal = (req) => !process.env.VERCEL && /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress || '');

async function proxy(req, res, url) {
  if (OFFLINE || !ORIGIN) return false;
  try {
    const r = await fetch(ORIGIN + url, { method: req.method, headers: { accept: req.headers.accept || '*/*' }, signal: AbortSignal.timeout(30000) });
    if (r.status >= 500) return false;
    res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/json', 'X-Source': 'origin' });
    if (r.body) Readable.fromWeb(r.body).pipe(res); else res.end();
    return true;
  } catch { return false; }
}

let lastProbe = null;

// Tareas programadas de Vercel: llegan con «Authorization: Bearer CRON_SECRET». En local, sin
// CRON_SECRET, se aceptan solo desde la misma máquina.
function cronAuthorized(req) {
  const secret = process.env.CRON_SECRET || '';
  const given = String(req.headers.authorization || '');
  if (!secret) return isLocal(req);
  return given.length === secret.length + 7 && crypto.timingSafeEqual(Buffer.from(given), Buffer.from('Bearer ' + secret));
}

// ---------- API ----------
async function api(req, res, u) {
  const p = u.pathname;

  // Portada («Dónde se ahorra más hoy»): todas las búsquedas de la sección en una sola respuesta.
  // Se guarda en la red de Vercel 15 min y, pasado ese plazo, se sigue entregando la anterior al
  // instante mientras se renueva por detrás (stale-while-revalidate), así casi nadie espera.
  if (p === '/api/portada') {
    const qs = [...new Set(u.searchParams.getAll('q').map((q) => q.slice(0, 60).trim()).filter(Boolean))].slice(0, 12);
    if (!qs.length) return send(res, 400, { error: 'Faltan productos.' });
    const { search } = getEngine().search;
    const data = await require('./engine/portada').get(qs, search);
    const complete = data.items.every((i) => i.results);
    return send(res, 200, { items: data.items, generated: data.generated }, {
      'Cache-Control': complete ? 'public, max-age=60, s-maxage=600, stale-while-revalidate=86400' : 'public, max-age=30, s-maxage=60',
    });
  }

  // Páginas de categoría (sección «Categorías»): árbol con cantidades y productos con filtros.
  if (p === '/api/categorias') {
    try {
      const arbol = await require('./engine/catalogo').categoryTree();
      return send(res, 200, { arbol }, { 'Cache-Control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400' });
    } catch (e) { return send(res, 500, { error: String(e.message || e).slice(0, 160) }); }
  }
  // Salud del sistema: 200 si todo está bien (o con avisos), 503 si algo falla (para el monitoreo externo).
  if (p === '/api/salud') {
    const r = await require('./engine/salud').revisar();
    return send(res, r.estado === 'falla' ? 503 : 200, r, { 'Cache-Control': 'no-store' });
  }
  // ¿El producto elegido en Descuentos sigue a la venta? (tarjeta fija del comparador)
  if (p === '/api/disponible') {
    const ref = String(u.searchParams.get('ref') || '');
    if (!/^[a-z0-9-]{2,30}:\d{1,15}$/.test(ref)) return send(res, 400, { error: 'Referencia no válida.' });
    try {
      return send(res, 200, await require('./engine/catalogo').disponibilidad(ref), { 'Cache-Control': 'public, max-age=60, s-maxage=600' });
    } catch (e) { return send(res, 200, { estado: 'desconocido' }, { 'Cache-Control': 'no-store' }); }
  }
  if (p === '/api/categoria') {
    const g = (k) => u.searchParams.get(k);
    const cat = String(g('cat') || '');
    if (!/^([a-z0-9-]+(\/[a-z0-9-]+)?)?$/.test(cat)) return send(res, 400, { error: 'Categoría no válida.' });
    const list = (k) => String(g(k) || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 20);
    const num = (k) => { const v = Number(g(k)); return g(k) != null && g(k) !== '' && Number.isFinite(v) ? v : null; };
    try {
      const data = await require('./engine/catalogo').categoryListing({
        cat, vista: ['bajaron', 'subieron'].includes(g('vista')) ? g('vista') : 'descuento', orden: g('orden') || 'descuento', dmin: Math.min(Math.max(num('dmin') || 0, 0), 95),
        tiendas: list('tiendas'), marcas: list('marcas'), pmin: num('pmin'), pmax: num('pmax'),
        desde: num('desde') || 0, n: num('n') || 25, q: String(g('q') || '').slice(0, 60),
      });
      return send(res, 200, data, { 'Cache-Control': 'public, max-age=120, s-maxage=600, stale-while-revalidate=86400' });
    } catch (e) { console.error('[categoria]', e); return send(res, 500, { error: 'No se pudo cargar la categoría.' }); }
  }

  // Avance del catálogo por categorías: solo conteos (sin datos de usuarios ni claves).
  if (p === '/api/catalogo/estado') {
    try {
      return send(res, 200, await require('./engine/catalogo').summary(), { 'Cache-Control': 'public, max-age=60, s-maxage=300' });
    } catch (e) {
      return send(res, 500, { error: String(e.message || e).slice(0, 160) });
    }
  }

  // Tarea programada (cada hora): recalcula «Dónde se ahorra más hoy» y la guarda en la base.
  if (p === '/api/cron/portada') {
    if (!cronAuthorized(req)) return send(res, 401, { error: 'No autorizado' });
    const { search } = getEngine().search;
    const r = await require('./engine/portada').refresh(search);
    // De paso, el árbol de Categorías (los productos dejan de contar tras 36 h sin verse).
    try { await require('./engine/catalogo').refreshTree(); } catch (e) { console.error('[portada] árbol', e); }
    console.log('[portada]', JSON.stringify(r));
    await require('./engine/salud').latido('portada', true, 'actualizada');
    return send(res, 200, r, { 'Cache-Control': 'no-store' });
  }

  if (p === '/api/search') {
    // Un nombre de producto no pasa de unas pocas palabras: se corta a 120 caracteres para no
    // mandar textos enormes a todas las tiendas.
    const q = (u.searchParams.get('q') || '').slice(0, 120);
    const stream = u.searchParams.get('stream') === '1';
    // Producto elegido en Descuentos («tienda:id»): se pide aparte para que aparezca aunque la
    // tienda lo liste más abajo de sus primeros resultados.
    const incluir = /^[a-z0-9-]{2,30}:\d{1,15}$/.test(u.searchParams.get('incluir') || '') ? u.searchParams.get('incluir') : null;
    const ctrl = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ctrl.abort(); });
    const { search } = getEngine().search;
    // Portada («Dónde se ahorra más hoy»): solo los campos que usa y guardada unos minutos en la
    // red de Vercel, así los visitantes siguientes la reciben al instante y pesa ~10 veces menos.
    if (!stream && u.searchParams.get('lite') === '1') {
      try {
        const d = await search(q, { signal: ctrl.signal });
        const results = (d.results || []).filter((r) => r.kind === 'product' && r.tier === 'exact' && r.priceVerified && r.price > 0)
          .map((r) => ({ kind: r.kind, tier: r.tier, priceVerified: true, price: r.price, storeId: r.storeId, store: r.store, imageUrl: r.imageUrl || null }));
        return send(res, 200, { query: d.query, results }, { 'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=86400' });
      } catch (e) { return send(res, e.status || 500, { error: e.status ? e.message : 'No se pudo completar la búsqueda.' }); }
    }
    if (!stream) {
      // Precarga de búsquedas populares: igual para todos, se guarda unos minutos en la red de Vercel.
      const shared = u.searchParams.get('warm') === 'popular' ? { 'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600' } : {};
      try { return send(res, 200, await search(q, { signal: ctrl.signal, incluir }), incluir ? {} : shared); }
      catch (e) { return send(res, e.status || 500, { error: e.status ? e.message : 'No se pudo completar la búsqueda.' }); }
    }
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    const write = (ev) => { if (!res.writableEnded) res.write(JSON.stringify(ev) + '\n'); };
    try {
      const data = await search(q, { emit: write, signal: ctrl.signal, incluir });
      write({ type: 'complete', data });
    } catch (e) {
      write({ type: 'error', error: e.status ? e.message : 'No se pudo completar la búsqueda.' });
      if (!e.status) console.error('[search]', e);
    }
    return res.end();
  }

  if (p === '/api/img') return getEngine().images.handleImage(req, res, u);

  if (p === '/api/sources') {
    const s = getEngine().search.sources;
    if (u.searchParams.get('probe') === '1') {
      // Comprobar todas las tiendas cuesta ~25 consultas: como máximo una vez cada 5 minutos.
      if (lastProbe && Date.now() - lastProbe.at < 5 * 60 * 1000) return send(res, 200, lastProbe.data);
      const data = { probedAt: new Date().toISOString(), results: await s.probe() };
      lastProbe = { at: Date.now(), data };
      return send(res, 200, data);
    }
    return send(res, 200, s.status());
  }

  if (p === '/api/debug/intent') {
    if (!isLocal(req)) return send(res, 403, { error: 'Solo disponible en este equipo.' });
    return send(res, 200, getEngine().search.explain(u.searchParams.get('q') || ''));
  }

  // Errores del navegador (public/errores.js): se escriben en el registro del servidor para poder
  // diagnosticar fallos que solo ocurren en un dispositivo. Sin datos personales; tamaño limitado.
  // Eventos anónimos de uso (p. ej. si el producto elegido en Descuentos salió en el comparador).
  if (p === '/api/evento' && req.method === 'POST') {
    try {
      const body = await readBody(req);
      const clip = (v, n) => String(v == null ? '' : v).slice(0, n);
      if (body && body.tipo === 'comparar-elegido') {
        console.log('[evento]', JSON.stringify({ tipo: 'comparar-elegido', encontrado: body.encontrado === true, tienda: clip(body.tienda, 30), q: clip(body.q, 80) }));
      }
    } catch { /* cuerpo inválido: se ignora */ }
    res.writeHead(204); return res.end();
  }
  if (p === '/api/client-error' && req.method === 'POST') {
    try {
      const body = await readBody(req);
      const clip = (v, n) => String(v == null ? '' : v).slice(0, n);
      console.error('[client-error]', JSON.stringify({
        kind: clip(body.kind, 30), message: clip(body.message, 400), stack: clip(body.stack, 1500),
        page: clip(body.page, 200), ua: clip(req.headers['user-agent'], 200), at: clip(body.at, 40),
      }));
    } catch { /* cuerpo inválido: se ignora */ }
    res.writeHead(204); return res.end();
  }

  if (p === '/api/monitor/estado') return send(res, 200, await getEngine().monitor.status(), { 'Cache-Control': 'no-store' });
  // Cuentas con Google
  if (p.startsWith('/api/auth/')) {
    const auth = getEngine().auth;
    const ctx = { visitorId, monitor: getEngine().monitor };
    try {
      if (p === '/api/auth/google' && req.method === 'GET') return auth.start(req, res, u);
      if (p === '/api/auth/google/callback' && req.method === 'GET') return await auth.callback(req, res, u, ctx);
      if (p === '/api/auth/me' && req.method === 'GET') return send(res, 200, await auth.me(req), { 'Cache-Control': 'no-store' });
      if (p === '/api/auth/logout' && req.method === 'POST') return send(res, 200, await auth.logout(req, res));
      if (p === '/api/auth/delete' && req.method === 'POST') return send(res, 200, await auth.deleteAccount(req, res, ctx));
      return send(res, 404, { error: 'No encontrado' });
    } catch (e) {
      if (!e.status) console.error('[auth]', e);
      if (p === '/api/auth/google/callback') { res.writeHead(302, { Location: '/?cuenta=error' }); return res.end(); }
      return send(res, e.status || 500, { error: e.status ? e.message : 'No se pudo completar. Intenta de nuevo.' });
    }
  }

  // Recorrido diario del catálogo por categorías (engine/catalogo.js). Lo llama la tarea programada
  // de Vercel (vercel.json → schedules) con «Authorization: Bearer CRON_SECRET»; cada llamada
  // trabaja unos minutos y deja el resto para la siguiente. ?estado=1 solo informa el avance.
  // Tarea programada (cada 6 h): revisa los productos monitoreados de todos, aunque no entren a la
  // web, y genera los avisos (bajó de precio / llegó al objetivo).
  // Tarea programada (varias veces al día): saca de Descuentos lo que se agotó o se retiró.
  if (p === '/api/cron/stock') {
    if (!cronAuthorized(req)) return send(res, 401, { error: 'No autorizado' });
    try {
      const r = await require('./engine/catalogo').revisarStock();
      console.log('[stock]', JSON.stringify(r));
      await require('./engine/salud').latido('stock', true, `${r.revisados} revisados, ${r.retirados + r.sinStock} fuera, ${r.volvieron} volvieron`);
      return send(res, 200, r, { 'Cache-Control': 'no-store' });
    } catch (e) { console.error('[stock]', e); await require('./engine/salud').latido('stock', false); return send(res, 500, { error: String(e.message || e).slice(0, 160) }); }
  }
  if (p === '/api/cron/monitor') {
    if (!cronAuthorized(req)) return send(res, 401, { error: 'No autorizado' });
    try {
      const r = await getEngine().monitor.refreshAll({ budgetMs: 240000, search: getEngine().search.search });
      console.log('[monitor]', JSON.stringify(r));
      await require('./engine/salud').latido('monitor', true, `${r.revisados ?? r.checked ?? '?'} revisados`);
      return send(res, 200, r, { 'Cache-Control': 'no-store' });
    } catch (e) {
      console.error('[monitor] revisión automática', e);
      await require('./engine/salud').latido('monitor', false);
      return send(res, 500, { error: 'No se pudo revisar' });
    }
  }
  if (p === '/api/cron/catalogo') {
    if (!cronAuthorized(req)) return send(res, 401, { error: 'No autorizado' });
    const catalogo = require('./engine/catalogo');
    try {
      if (u.searchParams.get('estado')) return send(res, 200, await catalogo.status(), { 'Cache-Control': 'no-store' });
      const budgetMs = Math.min(Number(u.searchParams.get('ms')) || 240000, 270000);
      const r = await catalogo.crawl({ budgetMs, force: u.searchParams.get('forzar') === '1', log: (m) => console.log('[catalogo]', m) });
      // Árbol de categorías con las cantidades nuevas, listo para /api/categorias.
      try { await catalogo.refreshTree(); } catch (e) { console.error('[catalogo] árbol', e); }
      console.log('[catalogo]', JSON.stringify(r));
      return send(res, 200, r, { 'Cache-Control': 'no-store' });
    } catch (e) {
      console.error('[catalogo]', e);
      return send(res, 500, { error: String(e.message || e).slice(0, 200) });
    }
  }

  // Productos monitoreados: una lista por cuenta. Monitorear exige iniciar sesión cuando las cuentas
  // están disponibles; sin sesión la lista se ve vacía y agregar responde 401 (la página pide entrar
  // con Google). Si el inicio de sesión no está configurado (desarrollo local), se usa el visitante.
  if (p === '/api/products' || p === '/api/refresh') {
    let owner;
    let user = null;
    const authOn = (() => { try { return getEngine().auth.enabled(); } catch { return false; } })();
    try {
      user = await getEngine().auth.currentUser(req);
      owner = user ? `user:${user.id}` : visitorId(req, res);
    } catch (e) {
      console.error('[auth] sesión', e.message);
      owner = visitorId(req, res);
    }
    if (authOn && !user) {
      if (req.method === 'GET') return send(res, 200, { products: [], alerts: [] }, { 'Cache-Control': 'no-store' });
      if (p === '/api/refresh') return send(res, 200, { result: { status: 'ok' }, refreshed: 0, pending: 0, results: [] }, { 'Cache-Control': 'no-store' });
      return send(res, 401, { error: 'Inicia sesión para monitorear productos.', loginRequired: true });
    }
    const monitor = getEngine().monitor;
    try {
      if (p === '/api/refresh') {
        if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
        return send(res, 200, await monitor.refresh(owner, await readBody(req), getEngine().search.search));
      }
      if (req.method === 'GET') return send(res, 200, await monitor.list(owner), { 'Cache-Control': 'no-store' });
      if (req.method === 'POST') return send(res, 201, await monitor.add(owner, await readBody(req)));
      if (req.method === 'DELETE') return send(res, 200, await monitor.remove(owner, u.searchParams.get('id') || ''));
      if (req.method === 'PATCH') return send(res, 200, await monitor.update(owner, u.searchParams.get('id') || '', await readBody(req)));
      return send(res, 405, { error: 'Método no permitido' });
    } catch (e) {
      if (!e.status) console.error('[monitor]', e);
      return send(res, e.status || 500, { error: e.status ? e.message : 'No se pudo guardar tu monitoreo. Intenta de nuevo en un momento.' });
    }
  }

  if (p === '/api/connectors' && !ORIGIN) return send(res, 200, getEngine().search.sources.connectors(), { 'X-Source': 'local' });
  // Cupones (config/cupones.json): cada uno se revisó en los términos oficiales de la tienda o el
  // banco el día indicado en verifiedAt; aquí solo se marca si sigue dentro de su vigencia.
  // Lista de cupones vigentes hoy (hora de Lima), para el frontend nuevo (preciazo-framework).
  // Mismo orden que public/cupones.js: cupones, luego tarjetas, luego personales; por vencimiento.
  if (p === '/api/cupones') {
    const { cupones, actualizado } = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'cupones.json'), 'utf8'));
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
    const orden = { coupon: 0, card: 1, personal: 2 };
    const vigentes = cupones
      .filter((c) => (!c.validFrom || c.validFrom <= hoy) && (!c.validUntil || c.validUntil >= hoy))
      .sort((a, b) => ((orden[a.kind] ?? 9) - (orden[b.kind] ?? 9)) || String(a.validUntil || '').localeCompare(String(b.validUntil || '')))
      .map(({ verificationMarkers, ...c }) => c);
    return send(res, 200, { actualizado, hoy, cupones: vigentes }, { 'Cache-Control': 'public, max-age=300, s-maxage=3600' });
  }
  if (p === '/api/coupons') {
    const { cupones, actualizado } = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'cupones.json'), 'utf8'));
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
    const verifications = cupones.map((c) => ({
      id: c.id,
      status: (!c.validFrom || c.validFrom <= hoy) && (!c.validUntil || c.validUntil >= hoy) ? 'confirmed' : 'not_found',
      checkedAt: `${c.verifiedAt || actualizado}T12:00:00-05:00`,
    }));
    return send(res, 200, { verifications, checkedAt: `${actualizado}T12:00:00-05:00` }, { 'Cache-Control': 'public, max-age=300, s-maxage=3600' });
  }
  if (p === '/api/connectors') {
    if (await proxy(req, res, u.pathname)) return;
    const snap = readSnap(p.slice(5) + '.json');
    return snap ? send(res, 200, snap, { 'X-Source': 'snapshot' }) : send(res, 503, { error: 'No disponible sin conexión.' });
  }

  // Rutas nuevas del motor (engine/routes.js): se recargan sin reiniciar el servidor.
  const extra = getEngine().routes[p];
  if (extra) return extra(req, res, u, { send, readBody });

  if (p.startsWith('/api/mercadolibre')) {
    res.writeHead(302, { Location: '/?mercadolibre=error' });
    return res.end();
  }

  return send(res, 404, { error: 'No encontrado' });
}

// ---------- estáticos ----------
// Las rutas /_v/<versión>/… evitan que el navegador use una copia vieja del frontend.
let buildId = null;
function currentBuild() {
  if (buildId) return buildId;
  try {
    const chunks = path.join(PUBLIC, '_next', 'static', 'chunks');
    const sig = fs.readdirSync(chunks).map((f) => `${f}:${fs.statSync(path.join(chunks, f)).mtimeMs}`).join('|');
    buildId = crypto.createHash('sha1').update(sig).digest('hex').slice(0, 10);
  } catch { buildId = 'dev'; }
  setTimeout(() => { buildId = null; }, 5000);
  return buildId;
}

// Recursos que faltaban en la copia (logos de tiendas, favicon): se traen del sitio original
// una sola vez, se guardan en public/ y se anota su procedencia en data/assets-manifest.json.
const MIRRORABLE = /^\/(?:store-logos\/[a-z0-9._-]+\.(?:png|svg|ico|webp|jpg)|favicon\.(?:svg|ico|png)|[a-z0-9._-]+\.(?:png|svg|ico|webp))$/;
async function mirrorAsset(rel, file) {
  if (OFFLINE || !ORIGIN || !MIRRORABLE.test(rel)) return null;
  try {
    const r = await fetch(ORIGIN + rel, { signal: AbortSignal.timeout(15000) });
    const type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !/^image\//.test(type)) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, buf);
    let manifest = {};
    try { manifest = JSON.parse(fs.readFileSync(ASSET_MANIFEST, 'utf8')); } catch { /* nuevo */ }
    manifest[rel] = { source: ORIGIN + rel, fetchedAt: new Date().toISOString(), bytes: buf.length, sha1: crypto.createHash('sha1').update(buf).digest('hex'), contentType: type };
    fs.writeFileSync(ASSET_MANIFEST, JSON.stringify(manifest, null, 2));
    return buf;
  } catch { return null; }
}

async function serveStatic(req, res, u) {
  let rel = decodeURIComponent(u.pathname);
  const versioned = rel.match(/^\/_v\/[a-z0-9]+(\/.*)$/);
  if (versioned) rel = versioned[1];
  if (rel === '/producto' || rel === '/producto/') rel = '/producto.html';
  if (rel === '/terminos' || rel === '/terminos/') rel = '/terminos.html';
  if (rel === '/privacidad' || rel === '/privacidad/') rel = '/privacidad.html';
  // Secciones con dirección propia: es la misma página (public/rutas.js abre la pestaña).
  if (rel === '/' || /^\/(descuentos(\/[a-z0-9-]+\/[a-z0-9-]+)?|monitoreados|cupones)\/?$/.test(rel)) rel = '/index.html';
  // Igual que en Vercel: una ruta sin archivo muestra la página 404 en español.
  else if (!path.extname(rel)) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(fs.readFileSync(path.join(PUBLIC, '404.html')));
  }
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Prohibido');
  let data;
  try { data = fs.readFileSync(file); } catch {
    data = await mirrorAsset(rel, file);
    if (!data) return send(res, 404, 'No encontrado');
  }
  const ext = path.extname(file);
  if (rel === '/index.html') {
    data = Buffer.from(String(data).replace(/(["'(])\/_next\/static\//g, `$1/_v/${currentBuild()}/_next/static/`));
  }
  const cache = versioned ? 'public, max-age=31536000, immutable' : rel.startsWith('/store-logos/') ? 'public, max-age=86400' : 'no-cache';
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache });
  res.end(data);
}

async function handler(req, res) {
  const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (u.pathname.startsWith('/api/')) await api(req, res, u);
    else await serveStatic(req, res, u);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, { error: 'Error interno' });
  }
}

// En la PC se inicia el servidor; en Vercel se exporta la función (api/index.js).
if (require.main === module) {
  http.createServer(handler).listen(PORT, () => {
    console.log(`Preciazo Perú → http://localhost:${PORT}`);
    console.log(OFFLINE ? 'Modo sin conexión: búsquedas desde capturas guardadas.' : ORIGIN ? `Motor local activo · también usa el sitio anterior: ${ORIGIN}` : 'Motor propio activo: consulta las tiendas directamente.');
  });
}
module.exports = handler;
