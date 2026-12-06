// Adaptador genérico para tiendas que usan la plataforma VTEX y publican su catálogo con la API
// pública de búsqueda (sin credenciales). Una tienda se agrega en config/sources.json; no hay
// reglas por producto: se envía la consulta normalizada y se procesa lo que la tienda devuelva.

const { politeFetch, breakerOpen, recordResult } = require('./http');

const stripHtml = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function absoluteUrl(link, host) {
  if (!link) return null;
  try { return new URL(link, `https://${host}`).toString(); } catch { return null; }
}

// Forma de pago codificada al final del nombre del SKU (p. ej. Claro: «… Max Ilimitado 95.90 P(0c)»).
// P(0c) es al contado; P(6c), P(12c), P(18c) son en cuotas y su precio es solo la cuota inicial
// (S/ 0.01, S/ 989…), y P(csi) es cuotas sin interés; los planes de empresa usan N(…). Además,
// Claro publica la forma de pago en el campo «Pago» («Al contado», «12 cuotas»), que manda si está.
// Solo el contado es un precio comparable.
const PAYMENT_SUFFIX = /\s*[A-Z]\((\d{1,2}c|csi)\)\s*$/i;

// Enlace a la variante exacta: «?skuId=…» abre ese SKU en la ficha de VTEX; en las operadoras
// (Claro) «&cuota=0» la abre al contado, que es el precio que mostramos.
function skuUrl(url, skuId, contado) {
  if (!url || !skuId) return url;
  try {
    const u = new URL(url);
    u.searchParams.set('skuId', String(skuId));
    if (contado) u.searchParams.set('cuota', '0');
    return u.toString();
  } catch { return url; }
}

function mapProducts(products, cfg) {
  const out = [];
  for (const p of products || []) {
    let taken = 0;
    for (const sku of p.items || []) {
      if (taken >= 4) break;
      const seller = (sku.sellers || []).find((s) => s.sellerDefault) || (sku.sellers || [])[0];
      const offer = seller?.commertialOffer || {};
      const price = Number(offer.Price);
      // Precios simbólicos (S/ 0.01) no son precios de venta.
      if (!Number.isFinite(price) || price < 1) continue;
      const list = Number(offer.ListPrice);
      let name = sku.nameComplete || [p.productName, sku.name && sku.name !== p.productName ? sku.name : ''].filter(Boolean).join(' ');
      const payField = Array.isArray(sku.Pago) ? String(sku.Pago[0] || '') : '';
      if (payField && !/contado/i.test(payField)) continue;
      const pay = String(name || '').match(PAYMENT_SUFFIX);
      if (pay && pay[1].toLowerCase() !== '0c') continue;
      if (pay) name = name.replace(PAYMENT_SUFFIX, '').replace(/\s*\+\s*$/, '').trim();
      taken++;
      out.push({
        id: `${cfg.id}:${p.productId}:${sku.itemId}`,
        title: name || p.productName,
        price,
        standardPrice: price,
        cardPrice: null,
        cardLabel: null,
        listPrice: Number.isFinite(list) && list > price ? list : null,
        currency: 'PEN',
        url: skuUrl(absoluteUrl(p.link || `/${p.linkText}/p`, cfg.host), sku.itemId, Boolean(pay)),
        imageUrl: sku.images?.[0]?.imageUrl || null,
        store: cfg.name,
        storeId: cfg.id,
        source: 'vtex-public-catalog',
        brand: p.brand || null,
        category: (p.categories || []).join(' '),
        description: stripHtml(p.description).slice(0, 600),
        variant: sku.name ? String(sku.name).replace(PAYMENT_SUFFIX, '').trim() || null : null,
        variantPriceVerified: true,
        available: Number(offer.AvailableQuantity) > 0,
        seller: seller?.sellerName || null,
      });
    }
  }
  return out;
}

// Dos formatos de la API pública de VTEX: el catálogo clásico y la búsqueda inteligente (VTEX IO).
const ENDPOINTS = [
  (cfg, text) => `https://${cfg.host}/api/catalog_system/pub/products/search/?ft=${encodeURIComponent(text)}&_from=0&_to=${(cfg.limit || 20) - 1}`,
  (cfg, text) => `https://${cfg.host}/api/io/_v/api/intelligent-search/product_search/?query=${encodeURIComponent(text)}&count=${cfg.limit || 20}&page=1&locale=es-PE`,
];

async function search(cfg, text, { signal, force = false } = {}) {
  const id = `vtex:${cfg.id}`;
  if (!force && breakerOpen(id)) throw new Error('fuente en pausa por fallos recientes');
  let lastError = null;
  const order = cfg.endpoint === 'intelligent' ? [1, 0] : [0, 1];
  for (const i of order) {
    try {
      const r = await politeFetch(ENDPOINTS[i](cfg, text), { signal, timeoutMs: cfg.timeoutMs || 9000 });
      if (!r.ok && r.status !== 206) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      const products = Array.isArray(data) ? data : Array.isArray(data?.products) ? data.products : null;
      if (!products) throw new Error('respuesta inesperada');
      recordResult(id, true);
      cfg.endpoint = i === 1 ? 'intelligent' : 'catalog';
      return mapProducts(products, cfg);
    } catch (e) {
      if (signal?.aborted) throw e;   // la búsqueda se canceló: no es un fallo de la tienda
      lastError = e;
    }
  }
  recordResult(id, false, lastError);
  throw lastError;
}

module.exports = { search, mapProducts };
