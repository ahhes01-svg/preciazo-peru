// Procesa los resultados crudos de cualquier fuente: identifica el producto, separa accesorios,
// comprueba compatibilidad, asocia operadora, prepara la imagen y redacta etiquetas comprensibles.

const { normalizeText, decodeEntities } = require('./normalize');
const { analyzeTitle, findModelMention, sameWord } = require('./accessories');
const { identifyProduct, TIERS, wantedBrands, brandTrust } = require('./identify');
const L = require('./lexicon');
const { describeOperator } = require('./operators');
const { quality } = require('./rank');
const { proxiedImage } = require('./images');
const vocab = require('./vocab');
const { identityQuery } = require('./product');
const { categoryLeaf } = require('./ambiguity');

const ENGINE = 'local-v1';
const INSTALLMENT = /\b(?:desde|cuotas?|mensual(?:es)?|al mes|inicial|anticipo|separacion|reserva|financiad[oa])\b/;
const TIER_SHORT = { exact: 'Exacto', variant: 'Variante', alternative: 'Alternativa', related: 'Relacionado' };

function processItem(raw, intent) {
  const title = decodeEntities(String(raw.title || '')).replace(/\s+/g, ' ').trim();
  if (!title) return null;
  // Solo productos disponibles: si la tienda indica que no hay stock, no se muestra.
  if (raw.available === false) return null;
  // Variantes de pago en cuotas de las operadoras («… P(12c)», «N(18c)», «P(csi)»): su precio es
  // solo la cuota inicial (S/ 0.01, S/ 989…). Se deja únicamente la variante al contado (0c).
  const payCode = title.match(/[A-Z]\((\d{1,2})c\)\s*$|[A-Z]\(csi\)\s*$/i);
  if (payCode && payCode[1] !== '0') return null;
  const item = { ...raw, title, variant: raw.variant ? decodeEntities(String(raw.variant)) : raw.variant };
  const tokens = normalizeText(title);
  vocab.learn(tokens);
  const shape = analyzeTitle(tokens, item);
  const target = intent.target;
  const label = intent.targetLabel;

  let kind = 'product';
  let tier;
  let compatibility = null;
  let reasons = [];
  let unknownSpecs = [];
  let matchScore;

  if (intent.accessory) {
    // El usuario busca un accesorio: ese tipo de accesorio es el producto principal.
    const group = shape.isAccessory ? shape.group : shape.standaloneGroup;
    if (group !== intent.accessory.group) return null;
    const m = intent.targetTokens.length ? findModelMention(shape.compatRegion, target) : { status: 'confirmed' };
    const brandHint = target.brands.some((b) => tokens.includes(b) || normalizeText(item.brand || '').includes(b));
    if (m.status === 'confirmed') { tier = 'exact'; compatibility = intent.targetTokens.length ? 'confirmed' : null; }
    else if (m.status === 'family-only' || (m.status === 'none' && brandHint && !target.models.length)) { tier = 'variant'; compatibility = 'unconfirmed'; }
    else return null;
    matchScore = tier === 'exact' ? 1 : 0.6;
  } else if (shape.isAccessory && shape.leadTerm && target.family.some((w) => sameWord(w, shape.leadTerm))) {
    // El usuario busca ese accesorio como producto ("mochila laptop"): "Mochila … Laptop" es lo pedido.
    const id = identifyProduct({ tokens, main: shape.main, item, intent });
    if (!id.tier) return null;
    ({ tier, reasons, unknownSpecs, matchScore } = id);
  } else if (!shape.isAccessory && isForSearched(shape, target)) {
    // "Nillkin Nature TPU Pro Magnetic para iPhone 15": el modelo buscado solo aparece después de
    // "para / compatible con", así que es algo hecho para ese producto, no el producto.
    const m = findModelMention(shape.main.slice(shape.connector + 1), target);
    if (m.status === 'confirmed') compatibility = 'confirmed';
    else if (m.status === 'family-only') compatibility = 'unconfirmed';
    else return null;
    kind = 'accessory';
    tier = compatibility === 'confirmed' ? 'exact' : 'variant';
    matchScore = compatibility === 'confirmed' ? 0.9 : 0.45;
  } else if (shape.isAccessory && soldAsSearched(shape, target)) {
    // "Soporte Rack TV" buscando "rack": el término buscado sigue al de accesorio sin "para/de";
    // es el producto buscado con otro nombre, no un accesorio de él.
    const id = identifyProduct({ tokens, main: shape.main, item, intent });
    if (!id.tier) return null;
    ({ tier, reasons, unknownSpecs, matchScore } = id);
  } else if (shape.isAccessory) {
    // Busca un producto: los accesorios van aparte y solo si mencionan el modelo buscado.
    if (!intent.targetTokens.length) return null;
    const m = findModelMention(shape.compatRegion, target);
    // La aclaración de uso de una consulta general ("rack para monitor") también vale para accesorios.
    if (target.categories.length && target.family.length <= 1 && !target.models.length) {
      const cat = normalizeText(item.category || '');
      if (!target.categories.every((c) => tokens.includes(c) || cat.includes(c))) return null;
    }
    if (m.status === 'confirmed') compatibility = 'confirmed';
    else if (m.status === 'family-only') compatibility = 'unconfirmed';
    else return null;
    kind = 'accessory';
    tier = compatibility === 'confirmed' ? 'exact' : 'variant';
    matchScore = compatibility === 'confirmed' ? 0.9 : 0.45;
  } else {
    const id = identifyProduct({ tokens, main: shape.main, item, intent });
    if (!id.tier) return null;
    ({ tier, reasons, unknownSpecs, matchScore } = id);
    // Se busca un equipo ("nintendo switch 2") y la tienda cataloga el resultado como juego, mando o
    // accesorio ("Juegos Nintendo", "Mandos"): va con los accesorios compatibles, no compite en precio
    // con la consola. Antes un juego de S/ 119 salía como "mejor precio" de la Switch 2.
    // Se busca un equipo de una marca ("iphone" → Apple) y la tienda dice que el producto es de otra
    // marca desconocida ("PW Lumina MagSafe iPhone 14 Pro Max", marca Patchworks): es un accesorio
    // que menciona el equipo, no un equipo alternativo.
    const otherMaker = otherMakerFor(intent, item, tokens);
    const consoleQ = consoleQuery(intent);
    // Lo que ni siquiera nombra una consola («Redmi Note 17 Pro Max 5G») no tiene que ver.
    if (consoleQ && !CONSOLE_FAMILY.test(tokens.join(' '))) return null;
    if (consoleQ && !isConsoleTitle(tokens)) {
      // Se busca la consola («ps5», «xbox series x»): juegos, mandos, cargadores, audífonos y demás
      // que la mencionan van con los accesorios, no entre las consolas. Para verlos se busca el
      // juego o el accesorio por su nombre («god of war ps5», «mando ps5»).
      kind = 'accessory';
      compatibility = tier === 'exact' ? 'confirmed' : 'unconfirmed';
      tier = tier === 'exact' ? 'exact' : 'variant';
      matchScore = tier === 'exact' ? 0.9 : 0.45;
      reasons = [];
      unknownSpecs = [];
    } else if (consoleQ && tier === 'alternative' && editionOnly(reasons, consoleQ)) {
      // «PS5 Slim», «PS5 Digital», «PS5 Standard» son ediciones de la misma consola: compiten por
      // precio con la búsqueda «ps5». La «PS5 Pro» sí es otro modelo (sigue como alternativa).
      tier = 'exact';
      matchScore = 1;
      reasons = [];
    } else if (otherMaker) {
      // Se decide por el modelo que menciona el título, no por el nivel que dio la marca.
      // Accesorio para otro modelo (funda de iPhone 14 buscando iPhone 15): no sirve, se descarta.
      const m = findModelMention(shape.main, { ...target, brands: [] });
      if (m.status !== 'confirmed' && m.status !== 'family-only') return null;
      kind = 'accessory';
      compatibility = m.status === 'confirmed' ? 'confirmed' : 'unconfirmed';
      tier = compatibility === 'confirmed' ? 'exact' : 'variant';
      matchScore = compatibility === 'confirmed' ? 0.9 : 0.45;
      reasons = [];
      unknownSpecs = [];
    } else if ((tier === 'exact' || tier === 'variant') && addonOfDevice(item, intent)) {
      kind = 'accessory';
      compatibility = tier === 'exact' ? 'confirmed' : 'unconfirmed';
      matchScore = tier === 'exact' ? 0.9 : 0.45;
      reasons = [];
      unknownSpecs = [];
    }
  }

  const op = describeOperator(item);
  const price = Number(item.price);
  const contextText = normalizeText(`${title} ${item.priceContextLabel || ''}`).join(' ');
  const installment = INSTALLMENT.test(contextText) && !/\bal contado\b/.test(contextText);
  const priceOk = Number.isFinite(price) && price > 0;
  // Precio al contado atado a un plan mensual de operadora (p. ej. «+ Max Ilimitado 95.90»): SÍ
  // compite por el mejor precio; la condición (el plan) se muestra en la tarjeta y la persona decide.
  // Las variantes en cuotas ya se descartaron arriba; un precio simbólico (< S/ 10) nunca compite.
  const planFee = op.conditions.some((c) => /al mes$/.test(c));
  const symbolic = priceOk && price < 10 && kind !== 'accessory';
  // Estado del producto: reacondicionado o usado no se compara con nuevo salvo que se busque así.
  const condition = item.condition && item.condition !== 'new' ? item.condition : conditionFrom(title);
  const wantsCondition = /\b(reacondicionad|refurbish|seminuev|semi nuev|usad|segunda mano|open box|renovad|reempacad)/.test(normalizeText(intent.query).join(' '));
  const otherCondition = condition !== 'new' && !wantsCondition;
  const priceVerified = Boolean(priceOk && !installment && !symbolic && !otherCondition && item.available !== false && item.variantPriceVerified !== false
    && (kind === 'accessory' || (tier === 'exact' && !unknownSpecs.length) || (intent.accessory && tier === 'exact')));

  const bundleNote = shape.bundleItems.length ? `Incluye: ${shape.bundleItems.join(', ')}` : null;
  const parts = [];
  if (kind === 'accessory' || intent.accessory) {
    if (compatibility === 'confirmed') parts.push(`Compatible con ${label} según la publicación`);
    else if (compatibility === 'unconfirmed') parts.push(`Compatibilidad con ${label || 'el modelo'} no confirmada por la tienda`);
    else parts.push('Accesorio solicitado');
  } else if (tier === 'exact') {
    parts.push('Coincidencia exacta');
    if (unknownSpecs.length) parts.push(`${unknownSpecs.join(' y ')} no indicada por la tienda`);
  } else if (tier === 'variant') parts.push(...reasons);
  else if (tier === 'related') parts.push(`Relacionado con tu búsqueda: ${reasons.join('; ')}`);
  else parts.push(`Alternativa · ${reasons.join('; ') || 'coincidencia parcial'}`);
  if (bundleNote) parts.push(bundleNote);
  if (installment) parts.push('Precio sujeto a cuotas o pago inicial');
  if (item.available === false) parts.push('Sin stock según la tienda');

  const out = {
    ...item,
    engine: ENGINE,
    kind,
    tier,
    tierRank: TIERS[tier],
    tierLabel: kind === 'accessory' || intent.accessory
      ? (compatibility === 'confirmed' ? 'Compatible' : compatibility === 'unconfirmed' ? 'Por confirmar' : TIER_SHORT[tier])
      : TIER_SHORT[tier],
    matchScore,
    matchVerified: tier === 'exact' || tier === 'variant',
    matchLabel: parts.join(' · '),
    matchReasons: reasons,
    unknownSpecs,
    compatibility,
    bundleItems: shape.bundleItems,
    priceVerified,
    condition,
    operator: op.operator,
    operatorName: op.operatorName,
    operatorEvidence: op.operatorEvidence,
    unlocked: op.unlocked,
    channel: op.channel,
    conditions: op.conditions,
    purchaseModeLabel: item.purchaseModeLabel || (op.conditions.length && op.operator ? op.conditions.join(' + ') : undefined),
    originalImageUrl: item.imageUrl || null,
    imageUrl: proxiedImage(item.imageUrl, { page: item.imagePage, color: item.imageColor }),
  };
  // Precio con plan: se marca para mostrar la condición junto al precio (compite igual que los demás).
  if (planFee) out.planPrice = true;
  // Precio simbólico: sin «-100 %» frente al precio regular y después de las ofertas con precio real.
  if (symbolic) {
    out.planPrice = true;
    out.listPrice = null;
    out.matchScore = Math.max(0, (out.matchScore || 0) - 0.1);
  }
  out.dataQuality = quality(out);
  out.detailQuery = identityQuery(out, intent);   // abre la ficha del mismo producto en todas las tiendas
  return out;
}

function conditionFrom(title) {
  const t = normalizeText(title).join(' ');
  // "Reempacado", "open box", "grade A+" (equipos reacondicionados importados) no son nuevos aunque
  // la tienda los publique en la categoría de nuevos.
  if (/\b(reacondicionad[oa]s?|refurbished|refurbish|renovad[oa] por|certified pre owned|open box|caja abierta|reempacad[oa]s?|repackaged|exhibicion|grade [abc]|grado [abc]|grade a plus|grado a plus|like new)\b/.test(t)) return 'refurbished';
  if (/\b(usad[oa]s?|seminuev[oa]s?|semi nuev[oa]s?|segunda mano|pre owned)\b/.test(t)) return 'used';
  return 'new';
}

// ───────── consolas ─────────
// Palabras con las que se nombra una consola; una búsqueda hecha solo de estas («ps5», «consola
// playstation 5 slim», «xbox series x 1tb») busca la consola. Si trae algo más («god of war ps5»,
// «mando ps5») busca otra cosa y se trata como siempre.
const CONSOLE_FAMILY = /\b(ps [45]|playstation( [45])?|play station( [45])?|xbox( (series|one))?|nintendo|switch)\b/;
const CONSOLE_WORDS = new Set(['consola', 'consolas', 'console', 'videoconsola', 'ps', 'playstation', 'play', 'station', 'sony',
  'xbox', 'series', 'x', 's', 'one', 'microsoft', 'nintendo', 'switch', 'lite', 'oled', '2', '4', '5',
  'slim', 'digital', 'pro', 'standard', 'estandar', 'edicion', 'lectora', 'lector', 'disco', 'discos', 'de', 'con', 'la', 'el', 'nueva', 'nuevo']);
const EDITION_WORDS = new Set(['slim', 'digital', 'standard', 'estandar', 'oled', 'lite']);
function consoleQuery(intent) {
  const q = normalizeText(intent.query);
  if (!q.length || !CONSOLE_FAMILY.test(q.join(' '))) return null;
  if (!q.every((t) => CONSOLE_WORDS.has(t) || /^\d+(gb|tb)$/.test(t))) return null;
  return { mods: q.filter((t) => EDITION_WORDS.has(t) || t === 'pro') };
}
// El título es la consola: lo dice («Consola …», «… Console») sin ser algo «para» la consola, o trae
// su almacenamiento (825GB, 1TB) sin ser un disco, una memoria o un juego.
function isConsoleTitle(tokens) {
  const t = tokens.join(' ');
  const forIt = /\b(para|compatible|compatibles|soporte|base|funda|estuche|skin|cargador|estacion)\b.*\bconsol(a|as|e)\b/.test(t);
  if (/\b(video)?consol(a|e)\b/.test(t) && !forIt) return true;
  return /\b\d+(gb|tb)\b/.test(t) && !/\b(juegos?|videojuegos?|mandos?|control|controles|dualsense|ssd|disco duro|memoria|tarjeta|microsd|audifonos?|headset|cargador)\b/.test(t);
}
// La diferencia con lo buscado es solo la edición (slim, digital, standard…), no el modelo (pro).
function editionOnly(reasons, consoleQ) {
  const r = (reasons || []).join(' ');
  const m = /Otro modelo: (.+)$/.exec(r);
  if (!m) return false;
  const mods = normalizeText(m[1].replace(/^sin “|”$/g, ''));
  return mods.length > 0 && mods.every((x) => EDITION_WORDS.has(x)) && !consoleQ.mods.length;
}

function otherMakerFor(intent, item, tokens) {
  const t = intent.target;
  const device = [...t.family, ...t.brands, ...t.categories, ...t.models.map((m) => m.prefix).filter(Boolean)].some((w) => L.DEVICE_WORDS.has(w));
  if (!device || !wantedBrands(t).length) return false;
  const brand = normalizeText(item.brand || '').join('');
  if (!brand || L.BRANDS.has(brand) || L.GENERIC_BRANDS.has(brand)) return false;
  return /otra marca/.test(brandTrust(t, item, tokens) || '');
}

function addonOfDevice(item, intent) {
  const leaf = categoryLeaf(item.category);
  if (!leaf || !L.ADDON_CATEGORY.test(leaf.tokens.join(' '))) return false;
  const q = normalizeText(intent.query).join(' ');
  if (L.ADDON_CATEGORY.test(q) || /\b(juego|videojuego|control|mando|accesorio)/.test(q)) return false;   // lo pide
  const t = intent.target;
  return [...t.family, ...t.brands, ...t.categories, ...t.models.map((m) => m.prefix).filter(Boolean)]
    .some((w) => L.DEVICE_WORDS.has(w));
}

function isForSearched(shape, target) {
  // Sin familia ni modelo ("laptop"): la categoría buscada, si es un equipo ("Mesa para laptop").
  const key = target.family[0] || (target.models[0] && target.models[0].num)
    || target.categories.find((c) => L.DEVICE_WORDS.has(c));
  if (!key || shape.connector < 1 || !L.COMPAT_CONNECTORS.has(shape.main[shape.connector])) return false;
  const before = shape.main.slice(0, shape.connector);
  const after = shape.main.slice(shape.connector + 1);
  return !before.includes(key) && after.includes(key);
}

const PROTECTIVE_GROUPS = new Set(['funda', 'protector', 'cargador', 'cable', 'correa', 'repuesto']);

function soldAsSearched(shape, target) {
  if (target.models.length || !target.family.length) return false;
  const word = target.family[0];
  const i = shape.main.indexOf(word);
  if (i < 0 || i > 3) return false;
  // Solo si lo buscado va justo después del término ("Soporte Rack TV" buscando "rack"). En
  // "Mando Xbox Series X" o "Case Apple Watch" hay una marca o equipo en medio: es un accesorio.
  if (shape.leadIndex >= 0 && i !== shape.leadIndex + 1) return false;
  // Fundas, protectores, cargadores, cables, correas o repuestos nunca son el producto buscado
  // ("Protector lavadora o secadora" no es una lavadora); sí puede serlo un soporte o un mueble.
  if (PROTECTIVE_GROUPS.has(shape.group)) return false;
  return !shape.main.slice(0, i).some((t) => L.COMPAT_CONNECTORS.has(t) || t === 'de' || t === 'del');
}

const TEST_LISTING = /\bno\s+comprar\b|\bnot\s+for\s+sale\b|\b(producto|art[ií]culo|sku|item)\s+de\s+prueba\b/i;

function processItems(items, intent) {
  const out = [];
  out.outOfStock = (items || []).filter((it) => it && it.available === false).length;
  // Una tienda puede devolver el mismo producto dos veces (p. ej. patrocinado y normal). Ids
  // repetidos en los avances en vivo hacían que la página dejara una tarjeta vieja en pantalla.
  const ids = new Set();
  for (const it of items || []) {
    try {
      if (it && it.id != null) { if (ids.has(it.id)) continue; ids.add(it.id); }
      // Publicaciones de prueba de la tienda («… Prueba NO COMPRAR»): no son productos a la venta.
      if (it && TEST_LISTING.test(String(it.title || ''))) continue;
      const r = processItem(it, intent);
      if (r) out.push(r);
    } catch (e) { console.error('[pipeline] resultado omitido:', e.message); }
  }
  return out;
}

module.exports = { processItems, processItem, ENGINE };
