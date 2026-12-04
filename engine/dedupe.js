// Duplicados: se elimina la misma oferta repetida (mismo enlace, o misma tienda + mismo producto +
// mismo precio + misma modalidad). Se conservan ofertas distintas del mismo producto, porque
// permiten comparar vendedores, precios o modalidades.

const { normalizeText, compact } = require('./normalize');

function canonicalUrl(url) {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '').toLowerCase()}`;
  } catch { return String(url || '').toLowerCase(); }
}

// Tiendas que comparten catálogo: la misma publicación aparece en varias con el mismo id
// (Falabella, Sodimac, Tottus) o el mismo vendedor la publica en todas (marketplace Intercorp).
const SHARED_ID_STORES = new Set(['falabella', 'sodimac', 'tottus']);
const MARKETPLACE_GROUPS = { 'plaza-vea': 'intercorp', oechsle: 'intercorp', promart: 'intercorp', shopstar: 'intercorp' };

function offerKeys(r) {
  const mode = r.purchaseMode || (r.conditions || []).join('|') || 'general';
  const store = r.storeId || r.store || '';
  const titleKey = compact(normalizeText(`${r.title} ${r.variant && r.variant !== r.title ? r.variant : ''}`));
  const keys = [
    `url:${store}:${canonicalUrl(r.url)}:${mode}:${r.price}`,
    `item:${store}:${titleKey}:${r.price}:${mode}`,
  ];
  // Misma publicación en Falabella y Sodimac: "falabella:151310764" y "sodimac:151310764".
  const platformId = SHARED_ID_STORES.has(store) && String(r.id || '').split(':')[1];
  if (platformId) keys.push(`shared:${platformId}:${r.price}:${mode}`);
  // Mismo vendedor externo, mismo producto y precio en varias tiendas del mismo marketplace.
  const group = MARKETPLACE_GROUPS[store];
  const seller = compact(normalizeText(r.seller || ''));
  if (group && seller && seller !== compact(normalizeText(r.store || ''))) keys.push(`seller:${group}:${seller}:${titleKey}:${r.price}`);
  return keys;
}

// Recibe resultados ya ordenados (el primero de cada grupo es el que se conserva). Cuando la misma
// oferta está en otra tienda del mismo grupo, se conserva una sola tarjeta y se indica dónde más
// está disponible (antes el mismo iPhone aparecía dos veces: Falabella y Sodimac).
function dedupe(results) {
  const seen = new Map();
  const out = [];
  for (const r of results) {
    const keys = offerKeys(r);
    const prev = keys.map((k) => seen.get(k)).find(Boolean);
    if (prev) {
      prev.duplicates = (prev.duplicates || 0) + 1;
      const other = r.storeId || r.store;
      if (other && other !== (prev.storeId || prev.store) && !(prev.alsoAvailableAt || []).some((a) => a.storeId === other)) {
        (prev.alsoAvailableAt = prev.alsoAvailableAt || []).push({ store: r.store, storeId: r.storeId, url: r.url, price: r.price });
      }
      keys.forEach((k) => { if (!seen.has(k)) seen.set(k, prev); });
      continue;
    }
    keys.forEach((k) => seen.set(k, r));
    out.push(r);
  }
  for (const r of out) {
    if (r.alsoAvailableAt && r.alsoAvailableAt.length) {
      r.matchLabel = `${r.matchLabel || ''} · También en ${r.alsoAvailableAt.map((a) => a.store).join(', ')} (misma publicación)`.replace(/^ · /, '');
    }
  }
  return out;
}

module.exports = { dedupe, canonicalUrl, offerKeys };
