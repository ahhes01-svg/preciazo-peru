const L = require('./lexicon');
// Ordenamiento: primero el tipo buscado, luego el nivel de coincidencia (exacto, variante,
// alternativa), la verificación del precio y la compatibilidad, la calidad de los datos y el precio.

const COMPAT_ORDER = { confirmed: 0, unconfirmed: 1 };

function quality(r) {
  let q = 0;
  if (Number.isFinite(r.price) && r.price > 0) q += 0.4;
  if (r.imageUrl) q += 0.2;
  if (r.available !== false) q += 0.2;
  if (r.url) q += 0.1;
  if (!(r.unknownSpecs || []).length) q += 0.1;
  if ((r.conditions || []).some((c) => /plan/i.test(c))) q += 0.05;   // la fuente detalla las condiciones
  return Math.round(q * 100) / 100;
}

function compare(a, b) {
  return (a.kind === b.kind ? 0 : a.kind === 'product' ? -1 : 1)
    || a.tierRank - b.tierRank
    || (COMPAT_ORDER[a.compatibility] ?? 0) - (COMPAT_ORDER[b.compatibility] ?? 0)
    || Number(b.priceVerified) - Number(a.priceVerified)
    || b.matchScore - a.matchScore
    || b.dataQuality - a.dataQuality
    || (a.price || Infinity) - (b.price || Infinity);
}

function rank(results) {
  return [...results].sort(compare);
}

module.exports = { rank, quality, compare };

// Precio inusualmente bajo para una búsqueda específica (con número de modelo o código). Dos señales:
//  1. Los precios "exactos" forman dos grupos separados por un salto de 3x o más (juegos de S/ 119
//     frente a consolas de S/ 2,599; micas de S/ 20 frente al celular de S/ 1,099): el grupo barato
//     no es el producto buscado. El grupo caro debe tener al menos 2 ofertas.
//  2. Sin grupos claros: menos del 40 % de la mediana (réplica o error de la tienda).
// No se oculta nada: el resultado deja de competir por el "mejor precio" y se explica por qué.
const OUTLIER_RATIO = 0.4;
const GAP_RATIO = 3;
function flagPriceOutliers(results, intent) {
  if (!intent || intent.accessory) return results;
  const t = intent.target;
  const device = [...t.family, ...t.brands, ...t.categories].some((w) => L.DEVICE_WORDS.has(w));
  if (!(t.models.length || intent.codes.length || device)) return results;
  const pool = results.filter((r) => r.kind === 'product' && r.tier === 'exact' && r.priceVerified && r.price > 0)
    .sort((a, b) => a.price - b.price);
  if (pool.length < 3) return results;
  let cut = -1; let best = GAP_RATIO;
  for (let i = 0; i < pool.length - 1; i++) {
    const ratio = pool[i + 1].price / pool[i].price;
    // El grupo caro debe venir de 2+ tiendas: un precio mal cargado en una sola tienda (S/ 29,445 por
    // una laptop) no puede convertir a todas las demás en "sospechosas".
    // Además el grupo barato debe ser minoría: si casi todo está en el grupo barato, lo raro es el caro.
    const upper = pool.slice(i + 1);
    if (ratio >= best && i + 1 <= upper.length && new Set(upper.map((r) => r.storeId)).size >= 2) { best = ratio; cut = i; }
  }
  let flagged = [];
  let reference;
  if (cut >= 0) {
    flagged = pool.slice(0, cut + 1);
    reference = pool[cut + 1].price;
  } else if ((t.models.length || intent.codes.length) && pool.length >= 4 && new Set(pool.map((r) => r.storeId)).size >= 2) {
    const prices = pool.map((r) => r.price);
    const mid = Math.floor(prices.length / 2);
    const median = prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
    flagged = pool.filter((r) => r.price < median * OUTLIER_RATIO);
    reference = median;
  }
  for (const r of flagged) {
    r.priceVerified = false;
    r.priceOutlier = true;
    r.matchLabel = `${r.matchLabel} · Precio muy por debajo del resto (desde S/ ${reference.toFixed(2)}): puede ser un juego, accesorio o réplica; verifica antes de comprar`;
  }
  return results;
}

module.exports.flagPriceOutliers = flagPriceOutliers;
