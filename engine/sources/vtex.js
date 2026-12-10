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
      const row = {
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
      };
      // Promoción con tarjeta de la tienda (p. ej. Tarjeta Oh): se marca para consultar su precio.
      if (cfg.card && hasCardTeaser(offer, cfg.card.payment)) {
        Object.defineProperty(row, '_card', { value: { sku: String(sku.itemId), seller: String(seller.sellerId || '1') }, enumerable: false });
      }
      out.push(row);
    }
  }
  return out;
}

// ───────── Precio con tarjeta de la tienda (Tarjeta Oh en Plaza Vea, Oechsle, Promart…) ─────────
// La búsqueda solo trae un aviso de promoción (PromotionTeasers) con la forma de pago que la activa;
// el monto exacto lo calcula el carrito. Se consulta el carrito de prueba de VTEX (simulación, sin
// cuenta ni compra) con esa forma de pago y se toma el precio final de cada producto.
function hasCardTeaser(offer, payment) {
  const ids = String(payment).split(',');
  return (offer.PromotionTeasers || offer.Teasers || []).some((t) => {
    const params = t.Conditions?.Parameters || t['<Conditions>k__BackingField']?.['<Parameters>k__BackingField'] || [];
    const pm = params.find((x) => (x.Name || x['<Name>k__BackingField']) === 'PaymentMethodId');
    if (!pm || params.length !== 1) return false;   // con BIN u otras condiciones no es general
    return String(pm.Value || pm['<Value>k__BackingField'] || '').split(',').some((v) => ids.includes(v.trim()));
  });
}

async function addCardPrices(items, cfg, signal) {
  const targets = items.filter((x) => x._card).slice(0, 30);
  if (!targets.length) return items;
  const payment = String(cfg.card.payment).split(',')[0];
  const body = {
    items: targets.map((x) => ({ id: x._card.sku, quantity: 1, seller: x._card.seller })),
    country: 'PER',
    paymentData: { payments: [{ paymentSystem: payment, installments: 1, referenceValue: 0, value: 0 }] },
  };
  try {
    const r = await politeFetch(`https://${cfg.host}/api/checkout/pub/orderForms/simulation?sc=${cfg.salesChannel || 1}`, {
      method: 'POST', signal, timeoutMs: 5000, retries: 0,
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) return items;
    const data = await r.json();
    for (const it of data.items || []) {
      const x = targets[it.requestIndex];
      const card = Number(it.sellingPrice) / 100;
      if (!x || !Number.isFinite(card) || card < 1 || card >= x.price - 0.009) continue;
      x.standardPrice = x.price;
      x.cardPrice = card;
      x.cardLabel = cfg.card.label || 'tarjeta de la tienda';
      x.price = card;   // el mejor precio que ofrece la tienda; «sin tarjeta» queda en standardPrice
    }
  } catch { /* sin precio con tarjeta: se queda el precio normal */ }
  return items;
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
      const items = mapProducts(products, cfg);
      return cfg.card ? await addCardPrices(items, cfg, signal) : items;
    } catch (e) {
      if (signal?.aborted) throw e;   // la búsqueda se canceló: no es un fallo de la tienda
      lastError = e;
    }
  }
  recordResult(id, false, lastError);
  throw lastError;
}

// Un producto puntual por su id (el que el usuario eligió en Descuentos): la búsqueda de la tienda
// solo trae sus primeros 20 resultados y ese producto puede estar más abajo. Devuelve [] si ya no
// existe; si está agotado, mapProducts lo marca y el motor lo oculta.
async function byProductId(cfg, pid, { signal } = {}) {
  if (!/^\d{1,15}$/.test(String(pid))) return [];
  const r = await politeFetch(`https://${cfg.host}/api/catalog_system/pub/products/search/?fq=productId:${pid}`, { signal, timeoutMs: cfg.timeoutMs || 9000 });
  if (!r.ok && r.status !== 206) throw new Error(`HTTP ${r.status}`);
  const data = await r.json();
  const items = mapProducts(Array.isArray(data) ? data : [], cfg);
  return cfg.card ? await addCardPrices(items, cfg, signal) : items;
}

module.exports = { search, mapProducts, hasCardTeaser, byProductId };
