// Identificación: compara un resultado con lo que pidió el usuario y decide si es el producto
// exacto, una variante (mismo modelo, otra capacidad/color/tamaño), una alternativa (otro modelo
// de la misma familia) o algo no relacionado (se descarta). Nunca marca otro modelo como exacto.

const L = require('./lexicon');
const { describe } = require('./intent');
const { findModelMention, sameWord } = require('./accessories');
const { normalizeText, compact, distance } = require('./normalize');
const { headIndex, categoryLeaf } = require('./ambiguity');

const TIERS = { exact: 0, variant: 1, alternative: 2, related: 3 };

const pretty = (t) => t
  .replace(/^(\d+(?:\.\d+)?)(gb|tb)$/, (m, n, u) => `${n} ${u.toUpperCase()}`)
  .replace(/^(\d+(?:\.\d+)?)pulg$/, '$1"');

function makeHas(tokens) {
  const joined = compact(tokens);
  return (w) => tokens.some((t) => sameWord(t, w)) || (w.length >= 4 && joined.includes(w));
}

// Compara especificaciones pedidas (capacidad, RAM, tamaño, color, otras) con las del título.
function compareSpecs(target, titleDesc, fullTokens) {
  const diffs = [];
  const unknown = [];
  const check = (wanted, offered, name) => {
    if (!wanted.length) return;
    if (wanted.every((w) => offered.includes(w))) return;
    if (offered.length) diffs.push(`${name} ${offered.map(pretty).join('/')} (buscaste ${wanted.map(pretty).join('/')})`);
    else unknown.push(name);
  };
  check(target.capacities, titleDesc.capacities, 'capacidad');
  check(target.ram, titleDesc.ram, 'RAM');
  check(target.sizes, titleDesc.sizes, 'tamaño');
  check(target.specs, titleDesc.specs, 'especificación');
  if (target.colors.length) {
    const offered = fullTokens.filter((t) => L.COLORS.has(t));
    if (!target.colors.every((c) => offered.includes(c))) {
      if (offered.length) diffs.push(`color ${offered.join('/')}`);
      else unknown.push('color');
    }
  }
  return { diffs, unknown };
}

function identifyProduct({ tokens, main, item, intent }) {
  const target = intent.target;
  const has = makeHas(main);
  const reasons = [];

  // Códigos de fabricante: si la consulta trae uno, es la prueba más fuerte de identidad.
  if (intent.codes.length) {
    const hay = compact(normalizeText(`${item.title} ${item.description || ''} ${item.url || ''}`));
    const codeHit = intent.codes.some((c) => hay.includes(c));
    const onlyCode = target.family.every((w) => intent.codes.some((c) => c.includes(w)));
    if (codeHit) {
      const specs = compareSpecs(target, describe(main), tokens);
      return result(specs.diffs.length ? 'variant' : 'exact', specs, ['Referencia del fabricante coincide']);
    }
    if (onlyCode) return { tier: null };
  }

  // Una palabra de la consulta puede confirmarse por el título o por la categoría que publica la tienda.
  const catTokens = normalizeText(item.category || '');
  const familyMissing = target.family.filter((w, i) => !has(w) && !(i > 0 && catTokens.some((x) => sameWord(x, w))));
  const brandField = normalizeText(item.brand || '');
  // Si el título o la ficha nombran otra marca, no es el producto pedido aunque comparta palabras.
  const otherBrand = target.brands.length && [...main.slice(0, 8), ...brandField]
    .some((t) => L.BRANDS.has(t) && !target.brands.includes(t) && !target.family.includes(t));
  const brandOk = !target.brands.length
    || target.brands.some((b) => has(b) || brandField.includes(b))
    || (target.family.length > 0 && familyMissing.length === 0 && !otherBrand);
  const mention = findModelMention(main, { ...target, brands: [] });

  if (!brandOk) return { tier: null };
  // Marca pedida explícitamente y la tienda declara otra marca en su ficha: es otro producto.
  if (target.brands.length && brandField.length && !target.brands.some((b) => has(b) || brandField.includes(b))) return { tier: null };
  // Marca pedida sin número de modelo ("zapatillas nike"): si ni el título ni la ficha la mencionan,
  // no se puede afirmar que sea el producto pedido.
  const brandUnconfirmed = target.brands.length && !target.models.length && !target.brands.some((b) => has(b) || brandField.includes(b));
  if (familyMissing.length) {
    const coverage = target.family.length ? 1 - familyMissing.length / target.family.length : 0;
    if (coverage >= 0.5 && target.models.length && target.models.every((m) => main.includes(m.num))) {
      return result('alternative', null, [`No incluye: ${familyMissing.join(', ')}`]);
    }
    return { tier: null };
  }

  // Sustantivo general + aclaración de uso ("rack para tv", "base para licuadora"): la aclaración es
  // parte de lo pedido y debe aparecer en el título o en la categoría de la tienda.
  if (target.categories.length && target.family.length === 1 && !target.models.length) {
    const cat = normalizeText(item.category || '');
    const missing = target.categories.filter((c) => !has(c) && !cat.some((x) => sameWord(x, c)));
    if (missing.length) return { tier: null };
  }

  // Categoría pedida ("celular samsung"): el título o la categoría de la tienda deben confirmarla.
  if (target.categories.length && !target.family.length && !target.models.length) {
    const cat = normalizeText(item.category || '');
    let catOk = target.categories.some((c) => has(c) || cat.some((x) => x.startsWith(c.slice(0, 5))));
    // Equipo buscado por su tipo ("laptop", "celular", "tablet"): debe ser el sujeto del título
    // ("Celular Samsung…") o estar en esa categoría de la tienda. "Botella Porta Celular", "Kit de
    // limpieza … Celular" o "Chocolate … Tableta" mencionan la palabra, pero son otra cosa.
    const devices = target.categories.filter((c) => L.DEVICE_WORDS.has(c));
    if (catOk && devices.length) {
      // Se mira la categoría final de la tienda ("Celulares y Smartphones"), no toda la ruta: en
      // "/Telefonía/Accesorios para celulares/" el producto es un accesorio.
      const leaf = categoryLeaf(item.category);
      const inCategory = Boolean(leaf) && !L.ADDON_CATEGORY.test(leaf.tokens.join(' '))
        && devices.some((c) => headIndex(normalizeText(leaf.text), c) >= 0);
      // También vale si el título empieza por una línea de ese equipo ("Apple MacBook Air … Laptop").
      const firstContent = main.find((t) => /^[a-z]{3,}$/.test(t) && !L.BRANDS.has(t) && !L.STOPWORDS.has(t));
      const isHead = devices.some((c) => headIndex(main, c) >= 0) || Boolean(firstContent && L.FAMILY_BRANDS[firstContent]);
      if (!inCategory && !isHead) {
        if (!devices.some((c) => main.some((t) => sameWord(t, c)))) return { tier: null };
        return result('related', null, [`menciona “${devices[0]}”, pero el producto es otro`]);
      }
    }
    if (!catOk) {
      // Solo se conserva como alternativa si el título completo la menciona (p. ej. un regalo incluido).
      const full = normalizeText(item.title);
      if (!target.categories.some((c) => full.some((t) => sameWord(t, c)))) return { tier: null };
      return result('alternative', null, ['Categoría no confirmada por la tienda']);
    }
  }

  switch (mention.status) {
    case 'confirmed': break;
    case 'other-variant': {
      const label = mention.mods && mention.mods.length
        ? mention.mods.join(' ')
        : `sin “${target.modifiers.join(' ')}”`;
      return result('alternative', null, [`Otro modelo: ${label}`]);
    }
    case 'other-model': return result('alternative', null, ['Otro modelo o generación']);
    case 'family-only':
      if (target.models.length) return result('alternative', null, ['La tienda no indica el número de modelo']);
      break;
    default: return { tier: null };
  }

  // Consulta sin número de modelo ("rack", "licuadora oster"): la palabra buscada debe ser el núcleo
  // del título. "Salero de vidrio con rack" menciona "rack", pero el producto es un salero.
  if (!target.models.length && !intent.codes.length && target.family.length) {
    const word = target.family[0];
    if (main.some((t) => sameWord(t, word)) && headIndex(main, word) < 0) {
      const head = main.find((t) => /^[a-z]{3,}$/.test(t) && !L.STOPWORDS.has(t) && !L.BRANDS.has(t) && !['set', 'kit', 'pack', 'juego', 'combo'].includes(t));
      return result('related', null, [`menciona “${word}”, pero el producto es otro${head ? ` (${head})` : ''}`]);
    }
  }

  // Un producto distinto que contiene lo buscado (p. ej. una laptop "con RTX 5070 Ti"): el título
  // empieza por otra categoría y el modelo buscado aparece recién en la lista de especificaciones.
  const lead = main.slice(0, 2).find((t) => L.CATEGORY_WORDS.has(t));
  if (lead && !target.categories.includes(lead) && !target.family.includes(lead)) {
    const firstId = main.findIndex((t) => target.models.some((m) => m.num === t) || target.family.includes(t));
    if (firstId > 6) return result('alternative', null, [`Es un producto distinto (${lead}) que incluye lo buscado`]);
  }

  if (brandUnconfirmed) return result('alternative', null, ['La tienda no indica la marca']);
  // Marca pedida (o implícita: "airpods" es Apple) y la ficha de la tienda declara una genérica u
  // otra marca, o el título dice "AAA / réplica": no es el original. Antes estos productos salían
  // como "exacto" y ganaban el "mejor precio" (AirPods AAA a S/ 84.99, micas a S/ 20).
  const trust = brandTrust(target, item, tokens);
  if (trust) return result('alternative', null, [trust]);
  // Juguete cuando no se busca un juguete: por la categoría de la tienda ("Refrigeradora con luz Mini
  // Brands") o, si se busca un equipo, por marca o palabras del título ("Laptop Prende y Aprende").
  const queryText = normalizeText(intent.query).join(' ');
  if (!/juguet|muneca|peluche|lego/.test(queryText) && !L.TOY_WORDS.test(queryText)) {
    const cat = catTokens.join(' ');
    const device = [...target.family, ...target.categories, ...target.brands].some((w) => L.DEVICE_WORDS.has(w));
    const toyBrand = L.TOY_BRANDS.has(compact(normalizeText(item.brand || '')));
    if (/juguet|ninos y bebes|mundo bebe|estimulacion/.test(cat) || (device && (toyBrand || L.TOY_WORDS.test(tokens.join(' '))))) {
      return result('related', null, ['es un juguete']);
    }
  }
  const specs = compareSpecs(target, describe(main), tokens);
  if (specs.diffs.length) return result('variant', specs, specs.diffs.map((d) => `Variante: ${d}`));
  return result('exact', specs, reasons);

  function result(tier, specs, why) {
    const unknown = specs ? specs.unknown : [];
    const score = tier === 'exact' ? (unknown.length ? 0.9 : 1) : tier === 'variant' ? 0.75 : tier === 'alternative' ? 0.5 : 0.3;
    return { tier, reasons: why, unknownSpecs: unknown, matchScore: score };
  }
}

// Marca que la consulta pide de forma explícita o implícita ("iphone" -> apple).
function wantedBrands(target) {
  const out = new Set(target.brands);
  for (const w of target.family) if (L.FAMILY_BRANDS[w]) out.add(L.FAMILY_BRANDS[w]);
  for (const m of target.models) if (m.prefix && L.FAMILY_BRANDS[m.prefix]) out.add(L.FAMILY_BRANDS[m.prefix]);
  // "redmi" es una línea de Xiaomi: no exigir las dos como marcas distintas.
  for (const b of [...out]) if (L.FAMILY_BRANDS[b]) { out.delete(b); out.add(L.FAMILY_BRANDS[b]); }
  return [...out];
}

// Devuelve un motivo si el producto no es de la marca pedida (o es réplica); null si está bien.
function brandTrust(target, item, tokens) {
  const wanted = wantedBrands(target);
  const brandRaw = compact(normalizeText(item.brand || ''));
  const titleText = tokens.join(' ');
  if (L.REPLICA_WORDS.test(titleText) && !wanted.some((b) => L.GENERIC_BRANDS.has(b))) {
    return 'La publicación indica que es réplica o genérico, no el original';
  }
  if (!wanted.length || !brandRaw) return null;
  if (L.GENERIC_BRANDS.has(brandRaw)) return 'Marca genérica según la tienda: no es el producto original';
  // La ficha dice otra marca conocida ("LG") pero el título nombra la pedida ("Lavadora Samsung"):
  // es un error de carga de la tienda; manda el título. Una marca desconocida en la ficha ("USAMS"
  // en "Case Apple Watch") sí indica que es un producto de otro fabricante.
  const titleNamesWanted = wanted.some((b) => (L.BRAND_ALIASES[b] || [b]).some((a) => tokens.slice(0, 6).includes(a)));
  if (titleNamesWanted && L.BRANDS.has(brandRaw)) return null;
  // Se toleran errores de tipeo de la tienda en marcas de 5+ letras ("Samsumg").
  const ok = wanted.some((b) => (L.BRAND_ALIASES[b] || [b]).some((a) => brandRaw === a || brandRaw.startsWith(a) || brandRaw.endsWith(a)
      || (a.length >= 5 && distance(brandRaw, a, 2) <= 2)))
    || target.family.some((w) => w.length >= 4 && brandRaw.includes(w));
  if (ok) return null;
  return `La tienda indica otra marca (${String(item.brand).trim()})`;
}

module.exports = { identifyProduct, TIERS, makeHas, wantedBrands, brandTrust };
