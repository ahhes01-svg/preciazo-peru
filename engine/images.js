// Imágenes de productos: se sirven a través del servidor local y se guardan en caché en disco
// (data/cache/img). Así no dependen de enlaces temporales y una imagen rota o ausente produce un
// 404 limpio, que la interfaz muestra como "Imagen no disponible".

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(require('./paths').DATA, 'cache', 'img');
const MAX_BYTES = 6 * 1024 * 1024;
const TIMEOUT_MS = 12000;
const MAX_CONCURRENT = 6;
const failures = new Map();   // url -> momento del fallo (evita reintentos en bucle)
let active = 0;
const queue = [];

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif', 'image/svg+xml': '.svg' };

function isPublicHttpUrl(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return false;
    const h = u.hostname;
    return !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[?::1\]?$)/.test(h) && !/^172\.(1[6-9]|2\d|3[01])\./.test(h);
  } catch { return false; }
}

// Pide a cada tienda una versión de buen tamaño (unos 600 px) cuando su enlace la trae chica.
function betterUrl(url) {
  try {
    const u = new URL(url);
    // Hiraoka (Magento) entrega 240×300 con relleno: se pide un lienzo cuadrado de 600.
    if (/(^|\.)hiraoka\.com\.pe$/.test(u.hostname) && u.searchParams.has('width')) {
      u.searchParams.set('width', '600');
      u.searchParams.set('height', '600');
      u.searchParams.set('canvas', '600:600');
      return u.toString();
    }
    // VTEX (Plaza Vea, Oechsle, Coolbox, Promart…): el original suele ser de 1000 px o más;
    // /ids/123-600-600/ pide 600×600 (la tarjeta se ve a ≤300 px, nítida en pantallas 2×).
    if (/(\.vteximg\.com\.br|\.vtexassets\.com)$/.test(u.hostname)) {
      const m = u.pathname.match(/^(\/arquivos\/ids\/)(\d+)(\/.*)$/);
      if (m) { u.pathname = `${m[1]}${m[2]}-600-600${m[3]}`; return u.toString(); }
    }
    // Falabella y Sodimac: «/public» es el original (768 px o más); se pide 600×600.
    if (/^media\.(falabella|sodimac)\.com\.pe$/.test(u.hostname) && /\/public$/.test(u.pathname)) {
      u.pathname = u.pathname.replace(/\/public$/, '/w=600,h=600,fit=pad');
      return u.toString();
    }
    // Shopify: 800 px de ancho basta y pesa la mitad que el original.
    if (u.hostname === 'cdn.shopify.com' && !u.searchParams.has('width')) {
      u.searchParams.set('width', '800');
      return u.toString();
    }
  } catch { /* enlace no válido: se deja igual */ }
  return url;
}

// page/color: para tiendas cuya búsqueda solo trae una miniatura (Entel), la ficha del producto
// donde está la foto grande y el color a preferir.
function proxiedImage(url, { page, color } = {}) {
  if (!url || !isPublicHttpUrl(url)) return null;
  let out = `/api/img?u=${encodeURIComponent(betterUrl(url))}`;
  if (page && isEntelThumb(url) && isEntelPage(page)) {
    out += `&p=${encodeURIComponent(page)}`;
    if (color) out += `&c=${encodeURIComponent(String(color).slice(0, 40))}`;
  }
  return out;
}

// ───────────── Entel: miniatura → foto de 670×670 de la ficha ─────────────
const isEntelThumb = (url) => /^https:\/\/miportal\.entel\.pe\/.+Miniatura_\d+x\d+\.(jpg|png)$/i.test(url);
const isEntelPage = (url) => /^https:\/\/miportal\.entel\.pe\/personas\/producto\//.test(url);
const entelLarge = new Map();   // ficha|color -> foto grande (o null si no tiene)
const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_');

async function entelLargeImage(page, color) {
  const key = page + '|' + (color || '');
  if (entelLarge.has(key)) return entelLarge.get(key);
  let found = null;
  try {
    const r = await fetch(page, { headers: { 'user-agent': 'Mozilla/5.0 (Preciazo)' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const html = r.ok ? await r.text() : '';
    const all = [...new Set(html.match(/\/static\/[^"'\s()]+?_Frontal1_670x670\.(?:jpg|png)/gi) || [])];
    const c = fold(color);
    found = (c && all.find((x) => fold(x).includes(c))) || all[0] || null;
    if (found) found = 'https://miportal.entel.pe' + found;
  } catch { /* sin foto grande: se usa la miniatura */ }
  entelLarge.set(key, found);
  return found;
}

const keyOf = (url) => crypto.createHash('sha1').update(url).digest('hex');

function findCached(key) {
  for (const ext of Object.values(EXT)) {
    const f = path.join(DIR, key + ext);
    if (fs.existsSync(f)) return { file: f, type: Object.keys(EXT).find((k) => EXT[k] === ext) };
  }
  return null;
}

function withSlot(fn) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      active++;
      try { resolve(await fn()); } catch (e) { reject(e); } finally {
        active--;
        const next = queue.shift();
        if (next) next();
      }
    };
    if (active < MAX_CONCURRENT) run(); else queue.push(run);
  });
}

async function download(url) {
  const r = await fetch(url, {
    headers: { 'user-agent': 'Mozilla/5.0 (Preciazo local)', accept: 'image/avif,image/webp,image/*;q=0.8' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: 'follow',
  });
  const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!r.ok || !EXT[type]) throw new Error(`respuesta ${r.status} ${type || 'sin tipo'}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length || buf.length > MAX_BYTES) throw new Error('tamaño no válido');
  return { buf, type };
}

async function handleImage(req, res, u) {
  const url = u.searchParams.get('u') || '';
  if (!isPublicHttpUrl(url)) { res.writeHead(400); return res.end(); }
  const key = keyOf(url);
  const cached = findCached(key);
  // s-maxage: la red de Vercel guarda la foto y la sirve desde el borde a los siguientes visitantes.
  const headers = (type) => ({ 'Content-Type': type, 'Cache-Control': 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400', 'X-Image-Source': new URL(url).hostname });
  if (cached) {
    res.writeHead(200, headers(cached.type));
    return fs.createReadStream(cached.file).pipe(res);
  }
  const failedAt = failures.get(url);
  if (failedAt && Date.now() - failedAt < 5 * 60 * 1000) { res.writeHead(404, { 'Cache-Control': 'no-store' }); return res.end(); }
  try {
    // Entel: se descarga la foto grande de la ficha; se guarda con la clave de la miniatura.
    const page = u.searchParams.get('p');
    let source = url;
    if (page && isEntelThumb(url) && isEntelPage(page)) source = (await entelLargeImage(page, u.searchParams.get('c'))) || url;
    const { buf, type } = await withSlot(() => download(source));
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFile(path.join(DIR, key + EXT[type]), buf, () => {});
    res.writeHead(200, headers(type));
    res.end(buf);
  } catch (e) {
    failures.set(url, Date.now());
    res.writeHead(404, { 'Cache-Control': 'no-store', 'X-Image-Error': String(e.message).slice(0, 80) });
    res.end();
  }
}

module.exports = { proxiedImage, handleImage, isPublicHttpUrl };
