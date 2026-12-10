// Pruebas del motor con datos guardados (capturas reales en data/snapshots).
// No usan internet. Uso: node scripts/test-engine.js

const fs = require('fs');
const path = require('path');
const { normalizeQuery } = require('../engine/normalize');
const { parseIntent } = require('../engine/intent');
const { processItems } = require('../engine/pipeline');
const { describeOperator, canonicalOperator } = require('../engine/operators');

let pass = 0; let fail = 0;
const ok = (cond, name, extra = '') => { if (cond) pass++; else { fail++; console.log(`✗ ${name} ${extra}`); } };
const snap = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'snapshots', 'search', f), 'utf8')).results;
const run = (q, f) => processItems(snap(f), parseIntent(q));

// --- Normalización: formas equivalentes -> misma clave
const groups = [
  ['iPhone 17 Pro', 'iphone17pro', 'iphone 17pro', 'IPHONE 17 PRO', 'eliphone17pro', 'el iPhone 17 Pro', '  iPhone   17   Pro!!'],
  ['Galaxy S24 Ultra', 'galaxy s24ultra', 'GALAXY S 24 ULTRA', 'la galaxy s24 ultra'],
  ['RTX 5070 Ti', 'rtx5070ti', 'rtx 5070ti', 'Rtx-5070 Ti'],
  ['MacBook Air M5', 'macbook air m5', 'MACBOOK AIR M5', 'el macbook air m5'],
  ['iphone 17 pro max', 'iphone 17 promax', 'iphone17promax'],
];
for (const g of groups) {
  const keys = g.map((q) => normalizeQuery(q).key);
  ok(new Set(keys).size === 1, `equivalentes: ${g.join(' | ')}`, JSON.stringify(keys));
}
// --- Diferencias que deben preservarse
const distinct = [
  ['iphone 17 pro', 'iphone 17 pro max'], ['iphone 17', 'iphone 16'], ['iphone 17 pro 256gb', 'iphone 17 pro 512gb'],
  ['galaxy s24', 'galaxy s24 ultra'], ['galaxy s24 plus', 'galaxy s24 fe'], ['rtx 5070', 'rtx 5070 ti'], ['ipad mini', 'ipad air'],
];
for (const [a, b] of distinct) ok(normalizeQuery(a).key !== normalizeQuery(b).key, `distintos: ${a} ≠ ${b}`);
// --- No elimina letras válidas
ok(normalizeQuery('delonghi cafetera').key === 'delonghi cafetera', 'conserva marca que empieza con "del"');
ok(normalizeQuery('lavadora lg').key === 'lavadora lg', 'conserva palabra que empieza con "la"');
ok(normalizeQuery('elite controller xbox').key.startsWith('elite'), 'conserva "elite" (no corrige a "lite")');
ok(normalizeQuery('Galaxy A55').key === 'galaxy a 55', 'prefijo de modelo de una letra');
ok(normalizeQuery('moto e14').key === 'moto e 14', 'prefijo "e" no se trata como palabra vacía');
ok(normalizeQuery('SM-A155M').codes.includes('sma155m'), 'reconoce código de fabricante');
ok(normalizeQuery('iphone 17 pro max 256').key === 'iphone 17 pro max 256gb', 'capacidad sin unidad tras el modelo');
ok(normalizeQuery('rtx 5070').key === 'rtx 5070' && normalizeQuery('iphone 16').key === 'iphone 16', 'no convierte números de modelo');
ok(normalizeQuery('xiomi redmi note 14').key === 'xiaomi redmi note 14', 'corrige marca mal escrita');

// --- Identificación sobre capturas reales
let r = run('iphone 17 pro max', 'iphone-17-pro-max.json');
ok(r.filter((x) => x.kind === 'product').every((x) => x.tier === 'exact'), 'Pro Max: todos los teléfonos exactos');
ok(r.some((x) => x.kind === 'accessory') && r.filter((x) => x.kind === 'accessory').every((x) => x.compatibility), 'Pro Max: accesorios separados con compatibilidad');
ok(r.some((x) => /cargador \+ case/i.test(x.title) && x.kind === 'product' && x.bundleItems.length), 'teléfono con regalos sigue siendo producto');

r = run('iphone 17 pro', 'iphone-17-pro-max.json');
ok(r.filter((x) => x.kind === 'product').every((x) => x.tier === 'alternative'), 'Pro ≠ Pro Max: solo alternativas');
ok(!r.some((x) => x.kind === 'accessory'), 'Pro: excluye accesorios de Pro Max');
ok(!r.some((x) => x.priceVerified), 'Pro: ningún Pro Max entra a la comparación de precio');

r = run('iphone 17 pro max 512gb', 'iphone-17-pro-max.json');
ok(r.some((x) => x.tier === 'exact' && /512/.test(x.title)), '512GB: exactos con 512GB');
ok(r.filter((x) => /256\s?gb/i.test(x.title) && x.kind === 'product').every((x) => x.tier === 'variant'), '512GB: los de 256GB son variantes');

r = run('funda iphone 17 pro max', 'iphone-17-pro-max.json');
ok(r.length > 0 && r.every((x) => x.kind === 'product'), 'funda buscada: es el producto principal');
ok(r.every((x) => /funda|case/i.test(x.title)), 'funda buscada: solo fundas');

r = run('rtx 5070 ti', 'rtx-5070.json');
ok(r.filter((x) => x.tier === 'exact').every((x) => /5070 ti/i.test(x.title)), 'RTX 5070 Ti: exactos son Ti');
ok(r.filter((x) => /laptop/i.test(x.title)).every((x) => x.tier === 'alternative'), 'RTX 5070 Ti: laptops que la incluyen son alternativas');

r = run('apple watch', 'apple-watch.json');
ok(!r.some((x) => /xiaomi|huawei/i.test(x.title)), 'Apple Watch: excluye relojes de otra marca');
r = run('apple watch se', 'apple-watch.json');
ok(r.filter((x) => /series 11|serie 11/i.test(x.title)).every((x) => x.tier === 'alternative'), 'Watch SE: Series 11 es alternativa');

r = run('macbook pro', 'macbook-air-m5.json');
ok(r.every((x) => x.tier === 'alternative'), 'MacBook Pro: los Air son alternativas');

// --- Variantes pegadas y accesorios sin término de accesorio
ok(normalizeQuery('iphone 15 promax').key === 'iphone 15 pro max' && normalizeQuery('iPhone 15 ProMax').key === 'iphone 15 pro max', 'separa "promax" aunque el vocabulario lo haya visto');
{
  const r = processItems([
    { title: 'Nillkin Nature TPU Pro Magnetic para iPhone 15 Pro Max', price: 59, store: 'S', storeId: 's', url: 'https://s.pe/1' },
    { title: 'Apple iPhone 15 Pro Max 256GB Titanio', price: 4999, store: 'S', storeId: 's', url: 'https://s.pe/2' },
  ], parseIntent('iphone 15 promax'));
  ok(r.find((x) => /Nillkin/.test(x.title))?.kind === 'accessory', '"X para iPhone 15 Pro Max" es accesorio aunque no diga funda');
  ok(r.find((x) => /Titanio/.test(x.title))?.tier === 'exact', 'iPhone 15 Pro Max exacto con "promax"');
}

// --- Ficha de producto
{
  const product = require('../engine/product');
  const { rank } = require('../engine/rank');
  const { dedupe } = require('../engine/dedupe');
  const hist = path.join(require('../engine/paths').DATA, 'price-history.json');
  const backup = fs.existsSync(hist) ? fs.readFileSync(hist) : null;
  try {
    const it = parseIntent('iphone 17 pro max 256gb');
    const results = dedupe(rank(processItems(snap('iphone-17-pro-max.json'), it)));
    const v = product.build('iphone 17 pro max 256gb', { results, engine: { normalized: it.normalized }, fetchedAt: new Date().toISOString() });
    ok(v.found && v.offers.every((o) => !/512/.test(o.title)), 'ficha: solo ofertas del mismo producto (256 GB)');
    ok(new Set(v.offers.map((o) => `${o.storeId}|${o.purchaseModeLabel || ''}|${o.condition}`)).size === v.offers.length, 'ficha: una fila por tienda y modalidad');
    ok(v.variants.some((x) => x.current && /256/.test(x.label)) && v.variants.some((x) => /512/.test(x.label)), 'ficha: variantes 256 GB (actual) y 512 GB');
    ok(v.best.price === Math.min(...v.offers.filter((o) => o.priceVerified).map((o) => o.price)), 'ficha: mejor precio = menor precio comparable');
    ok(results.find((r) => /12Gb \+ 256Gb/i.test(r.title))?.detailQuery === 'iphone 17 pro max 256gb', 'ficha: 12 GB es RAM, no almacenamiento');
  } finally {
    if (backup) fs.writeFileSync(hist, backup); else if (fs.existsSync(hist)) fs.unlinkSync(hist);
  }
}

// --- Stock
{
  const it = parseIntent('honor x5b');
  const r = processItems([
    { title: 'Honor X5B', price: 539, store: 'Bitel', storeId: 'bitel', url: 'https://bitel.com.pe/a', available: false },
    { title: 'Honor X5B', price: 549, store: 'Tienda', storeId: 'x', url: 'https://x.pe/a', available: true },
  ], it);
  ok(r.length === 1 && r[0].available === true && r.outOfStock === 1, 'oculta productos sin stock');
}

// --- Operadoras
ok(canonicalOperator('Tienda Movistar') === 'movistar' && canonicalOperator('BITEL') === 'bitel' && canonicalOperator('Claro Perú') === 'claro', 'normaliza nombres de operadoras');
ok(describeOperator({ title: 'Celular azul claro 128GB', store: 'Promart', storeId: 'promart' }).operator === null, '"azul claro" no es la operadora Claro');
ok(describeOperator({ title: 'Galaxy A16 bloqueado a Claro', store: 'Tienda X', storeId: 'x' }).operator === 'claro', 'detecta "bloqueado a Claro"');
ok(describeOperator({ title: 'iPhone 17 + Portabilidad + Postpago + Max Ilimitado 95.90', store: 'Claro', storeId: 'claro' }).channel === 'operator-plan', 'oferta de operadora sujeta a plan');

// --- Ambigüedad (títulos reales de consultas ambiguas)
{
  const fx = require('../data/test-fixtures/ambiguous.json');
  const amb = require('../engine/ambiguity');
  const { rank } = require('../engine/rank');
  const { dedupe } = require('../engine/dedupe');
  const store = path.join(require('../engine/paths').DATA, 'clarifications.json');
  const backup = fs.existsSync(store) ? fs.readFileSync(store) : null;
  const analyzeQ = (q, src) => { const it = parseIntent(q); const res = dedupe(rank(processItems(src, it))); return { res, a: amb.analyze(it, res, { normalizeKey: (x) => parseIntent(x).key }) }; };
  try {
    if (fs.existsSync(store)) fs.unlinkSync(store);
    let { res, a } = analyzeQ('rack', fx.rack);
    ok(a.ambiguous && a.options.length >= 3, '"rack" pide aclaración con varias opciones');
    ok(a.options.some((o) => /tv/i.test(o.label)) && a.options.some((o) => /monitor/i.test(o.label)), '"rack": opciones TV y monitor');
    ok(res.filter((r) => /salero|tazas|cubiertos|andador/i.test(r.title)).every((r) => r.tier === 'related'), '"rack": saleros, tazas, cubiertos son relacionados');
    ({ a } = analyzeQ('base', fx.base));
    ok(a.ambiguous && a.options.some((o) => /lavadora/i.test(o.label)) && a.options.some((o) => /licuadora/i.test(o.label)), '"base": opciones distintas a las de "rack"');
    ({ res, a } = analyzeQ('rack para tv', fx.rack));
    ok(!a.ambiguous && res.filter((r) => r.tier !== 'related').every((r) => /tv/i.test(`${r.title} ${r.category}`)), '"rack para tv": sin pregunta y solo racks de TV (título o categoría)');
    ok(a.interpretation && a.interpretation.original === 'rack', '"rack para tv": recuerda la interpretación elegida');
    ({ res } = analyzeQ('rack para monitor', fx.rack));
    ok(res.filter((r) => r.tier !== 'related').every((r) => /monitor/i.test(`${r.title} ${r.category}`)), '"rack para monitor": excluye racks de TV');
    ({ a } = analyzeQ('soporte', fx.soporte));
    ok(a.ambiguous && a.options.some((o) => /celular/i.test(o.label)) && a.options.some((o) => /tv/i.test(o.label)), '"soporte" pregunta para qué dispositivo');
    ({ a } = analyzeQ('licuadora', fx.licuadora));
    ok(!a.ambiguous, '"licuadora": sin pregunta (vidrio o modelo son atributos, no tipos)');
    ({ a } = analyzeQ('iphone 17 pro max', snap('iphone-17-pro-max.json')));
    ok(!a.ambiguous, 'búsqueda específica: sin pregunta');
  } finally {
    if (backup) fs.writeFileSync(store, backup); else if (fs.existsSync(store)) fs.unlinkSync(store);
  }
}

{
  console.log('\nFicha técnica (filtros de datos de tiendas)');
  const det = require('../engine/details');
  const phone = { category: 'Celulares', title: 'iPhone 17 Pro Max' };
  ok(!det.plausible('Talla', '10 a 12 años', phone), 'descarta "Talla" en un celular');
  ok(det.plausible('Talla', 'M', { category: 'Ropa > Polos', title: 'Polo básico' }), 'mantiene "Talla" en ropa');
  ok(!det.plausible('Peso', '0.500000', phone) && det.plausible('Peso', '227 g', phone), 'descarta peso sin unidad');
  ok(!det.plausible('Seller internacional', 'Sí', phone) && !det.plausible('Promociones', 'x', phone) && !det.plausible('Color', 'null', phone), 'descarta datos de venta y vacíos');
  ok(det.sameFact({ name: 'Tamaño pantalla celulares', value: '6.9"' }, 'Tamaño de la pantalla', '6.9'), 'une el mismo dato con otro nombre');
  ok(!det.sameFact({ name: 'Dual SIM', value: 'No' }, 'Incluye cargador', 'No'), 'no une datos distintos con igual valor');
  ok(det.sectionOf('Capacidad de la batería (en mAh)') === 'Batería' && det.sectionOf('Memoria RAM') === 'Rendimiento', 'agrupa la ficha por secciones');
  const html = '<table class="data table additional-attributes"><tr><th>Procesador</th><td>A19 Pro</td></tr><tr><th>SKU</th><td>123</td></tr></table>';
  const r = det.fromHtml(html);
  ok(r && r.specs.length === 1 && r.specs[0][1] === 'A19 Pro', 'lee la tabla de atributos (Magento) sin el SKU');
}

{
  console.log('\nConector Shopify (precio por variante)');
  const shop = require('../engine/sources/shopify');
  const items = shop.mapProduct({ id: 1, title: 'iPhone 17 Pro', handle: 'iphone-17-pro', vendor: 'Apple', variants: [
    { id: 11, title: '256GB / Plata', price: 539900, compare_at_price: 599900, available: true },
    { id: 12, title: '512GB / Plata', price: 629900, compare_at_price: null, available: false },
  ] }, { id: 'mac-center', name: 'Mac Center', host: 'mac-center.com.pe' });
  ok(items.length === 2 && items[0].title === 'iPhone 17 Pro - 256GB / Plata' && items[0].price === 5399, 'una oferta por variante con su precio exacto');
  ok(items[0].listPrice === 5999 && items[1].available === false, 'precio regular y disponibilidad por variante');
  ok(/variant=11$/.test(items[0].url), 'enlace directo a la variante');
}

{
  console.log('\nPrecios con plan de operadora');
  const { processItems } = require('../engine/pipeline');
  const { parseIntent } = require('../engine/intent');
  const it = parseIntent('iphone 16 128gb');
  const base = { store: 'Claro', storeId: 'claro', url: 'https://tienda.claro.com.pe/x/p', currency: 'PEN', variantPriceVerified: true, available: true };
  const res = processItems([
    { ...base, id: 'c1', title: 'iPhone 16 128GB Ultramarine + Renovación + Postpago + Max Ilimitado 109.90 P(12c)', price: 0.01 },
    { ...base, id: 'c2', title: 'iPhone 16 128GB Negro', price: 3299, store: 'Promart', storeId: 'promart', url: 'https://www.promart.pe/x/p' },
  ], it);
  const c1 = res.find((r) => r.id === 'c1'), c2 = res.find((r) => r.id === 'c2');
  ok(!c1, 'precio de S/ 0.01 en cuotas (P(12c)) no se muestra ni entra al mejor precio');
  ok(c2 && c2.priceVerified, 'precio al contado de tienda sí es comparable');
}

{
  console.log('\nMarca y estado del producto');
  const { processItems } = require('../engine/pipeline');
  const { parseIntent } = require('../engine/intent');
  const z = processItems([
    { id: 't', title: 'Zapatilla Lona Macrame Niña Redwood', brand: 'REDWOOD', price: 12.9, store: 'Tottus', storeId: 'tottus', url: 'https://www.tottus.com.pe/x', variantPriceVerified: true },
    { id: 'n', title: 'Zapatillas Nike Air Max', brand: 'NIKE', price: 399, store: 'Falabella', storeId: 'falabella', url: 'https://www.falabella.com.pe/x', variantPriceVerified: true },
  ], parseIntent('zapatillas nike'));
  ok(!z.some((r) => r.id === 't') && z.find((r) => r.id === 'n').tier === 'exact', '"zapatillas nike": descarta otra marca declarada por la tienda');
  const z2 = processItems([{ id: 'w', title: 'WEB ZAPATILLA RELAX 28 33 BLACK', price: 34.9, store: 'Tottus', storeId: 'tottus', url: 'https://www.tottus.com.pe/x', variantPriceVerified: true }], parseIntent('zapatillas nike'));
  ok(!z2.length || (z2[0].tier !== 'exact' && !z2[0].priceVerified), 'sin marca en título ni ficha: no es coincidencia exacta');
  const r = processItems([{ id: 'r', title: 'IPHONE 16 128GB APPLE BLANCO REACONDICIONADO', price: 2399, store: 'Oechsle', storeId: 'oechsle', url: 'https://www.oechsle.pe/x/p', variantPriceVerified: true }], parseIntent('iphone 16 128gb'));
  ok(r[0] && r[0].condition === 'refurbished' && !r[0].priceVerified, 'reacondicionado no compite con el precio de un nuevo');
  const r2 = processItems([{ id: 'r', title: 'IPHONE 16 128GB APPLE BLANCO REACONDICIONADO', price: 2399, store: 'Oechsle', storeId: 'oechsle', url: 'https://www.oechsle.pe/x/p', variantPriceVerified: true }], parseIntent('iphone 16 128gb reacondicionado'));
  ok(r2[0] && r2[0].priceVerified, 'si se busca reacondicionado, sí se compara');
}

{
  console.log('\nModelos con prefijo de una letra y accesorios de marcas poco conocidas');
  const { processItems } = require('../engine/pipeline');
  const { parseIntent } = require('../engine/intent');
  const it = parseIntent('macbook air m4');
  const mk = (id, title) => ({ id, title, price: 5000, store: 'Efe', storeId: 'efe', url: 'https://www.efe.com.pe/x', variantPriceVerified: true });
  const res = processItems([mk('m5', 'Macbook Air M5 MDHE4LL/A 13.6" Apple M5 512GB SSD 16GB'), mk('m4', 'MacBook Air 13" Chip M4 16GB 256GB'), mk('f', 'EooCoo Funda MacBook Air 13.6 M5/M4/M3/M2 A3449')], it);
  const by = (id) => res.find((r) => r.id === id);
  ok(by('m5') && by('m5').tier !== 'exact', '"M4" no coincide con el código "MDHE4LL" de un MacBook M5');
  ok(by('m4') && by('m4').tier === 'exact', 'MacBook Air M4 sí es exacto');
  ok(!by('f') || by('f').kind === 'accessory', 'funda de marca poco conocida se reconoce como accesorio');
}

{
  const { normalizeText } = require('../engine/normalize');
  ok(normalizeText('Galaxy S25+ 5G').join(' ') === 'galaxy s 25 plus 5g' && normalizeText('iPhone 16 + Cargador').includes('+'), '"S25+" es la variante plus; "+ Cargador" sigue siendo combo');
}

{
  // Casos reales que antes daban un "mejor precio" equivocado (capturas del 4 dic 2026).
  console.log('\nPrecisión: el "mejor precio" debe ser el producto buscado');
  const fx = require('../data/test-fixtures/precision.json');
  const { rank, flagPriceOutliers } = require('../engine/rank');
  const { dedupe } = require('../engine/dedupe');
  const search = (q, key = q) => { const it = parseIntent(q); return dedupe(rank(flagPriceOutliers(processItems(fx[key].map((x) => ({ ...x })), it), it))); };
  const best = (res) => res.filter((r) => r.kind === 'product' && r.priceVerified).sort((a, b) => a.price - b.price)[0];
  const find = (res, re) => res.filter((r) => re.test(r.title));

  let r = search('xiaomi redmi note 14');
  ok(/^CELULAR XIAOMI REDMI NOTE 14/.test(best(r)?.title || ''), 'Redmi Note 14: el mejor precio es el celular, no una mica', best(r)?.title);
  ok(find(r, /Hidrogel/).every((x) => x.kind === 'accessory' || !x.priceVerified), 'Redmi Note 14: "… Hidrogel HD Mica" es accesorio aunque la mica vaya al final');

  r = search('airpods pro 2');
  ok(find(r, /AirPods Max 2/).every((x) => x.tier === 'alternative'), 'AirPods Pro 2: los AirPods Max 2 son otro modelo ("pro" antes del número)');
  ok(find(r, /Aaa|Generico/i).every((x) => !x.priceVerified && x.tier !== 'exact'), 'AirPods Pro 2: réplicas "AAA" o marca genérica no son exactas');
  ok(best(r) && best(r).brand.toLowerCase() === 'apple', 'AirPods Pro 2: el mejor precio es de Apple', best(r)?.title);
  ok(find(r, /Almohadillas.*Pro 1 - 2/).length > 0, 'AirPods Pro 2: accesorios "AirPods Pro 1 - 2" se conservan');

  r = search('apple watch');
  ok(find(r, /^Case Apple Watch/).every((x) => x.kind === 'accessory' || !x.priceVerified), '"Case Apple Watch" (marca USAMS) no compite con el reloj');
  r = search('ps5 slim');
  ok(/consola/i.test(best(r)?.title || ''), 'PS5 Slim: el mejor precio es una consola, no una maleta', best(r)?.title);
  r = search('refrigeradora');
  ok(find(r, /Mini Brands/).every((x) => x.tier === 'related'), 'Refrigeradora: el juguete "Mini Brands" es relacionado');
  r = search('lavadora samsung 18kg');
  ok(find(r, /19 Kilos/).every((x) => x.tier === 'variant'), 'Lavadora 18 kg: "19 Kilos" es variante (kilos = kg)');
  ok(find(r, /Lavadora Samsung EcoBubble 19Kg/).every((x) => x.tier === 'variant'), 'ficha con otra marca conocida (LG) pero título "Samsung": manda el título');
  r = search('iphone 16 128gb');
  ok(find(r, /Reempacado/).every((x) => x.condition === 'refurbished' && !x.priceVerified), '"Reempacado" no compite como nuevo');
  r = search('iphone 16 pro max 256');
  ok(find(r, /Semi Nuevos|grade A\+/).every((x) => x.condition !== 'new' && !x.priceVerified), '"Semi Nuevos" y "grade A+" no compiten como nuevos');
  ok(find(r, /Protector de cámara para iPhone 16 pro/).every((x) => x.kind === 'accessory'), '"iPhone 16 Pro / 16 Pro Max": lista de modelos compatible');
  r = search('licuadora oster');
  ok(find(r, /Kit de Accesorios/).every((x) => x.kind === 'accessory'), '"Kit de Accesorios … para Licuadoras" es accesorio');
  r = search('tv samsung 65');
  ok(find(r, /The Frame Pro 65/).every((x) => x.tier === 'exact'), '"The Frame Pro 65": "pro" no es variante de la búsqueda');
  r = search('nintendo switch 2');
  ok(/consola/i.test(best(r)?.title || ''), 'Switch 2: el mejor precio es la consola, no un juego', best(r)?.title);
  ok(find(r, /^Juego|Pokémon|Pro Controller|Joy Con/).every((x) => x.kind === 'accessory' || !x.priceVerified), 'Switch 2: juegos y mandos van con los accesorios');
  r = search('ipad air 11');
  ok(find(r, /iPad Air M4 11/).every((x) => x.tier === 'exact') && find(r, /iPad A16/).every((x) => x.tier === 'alternative'), 'iPad Air 11: el Air M4 es exacto (también con 11"), el iPad A16 no', JSON.stringify(find(r, /iPad Air M4 11/).map((x) => x.tier)));
  r = search('apple watch ultra 2');
  ok(find(r, /Ultra, Ultra 2|Ultra\/Ultra 2/).length > 0 && find(r, /Ultra, Ultra 2|Ultra\/Ultra 2/).every((x) => x.kind === 'accessory'), 'Watch Ultra 2: accesorios "Ultra, Ultra 2 y Ultra 3" se reconocen');
  r = search('freidora de aire');
  ok(find(r, /Limpiador de Freidora/).every((x) => x.tier === 'related'), '"Limpiador de freidora" no es una freidora');
  r = search('laptop hp');
  ok(find(r, /^Teclado laptop HP/).every((x) => x.kind === 'accessory' || !x.priceVerified), '"Teclado laptop HP" es un repuesto');
  ok(find(r, /Hewlett/).length === 0 || find(r, /Hewlett/).every((x) => x.tier === 'exact'), 'marca "Hewlett Packard" equivale a HP');
  r = search('celular samsung');
  ok(find(r, /Galaxy A(16|07)/).every((x) => x.tier === 'exact'), 'error de tipeo de la tienda en la marca ("Samsumg") se tolera');

  // Búsqueda por tipo de equipo: solo equipos para comparar (ni juguetes, ni mochilas, ni chocolates).
  r = search('laptop');
  ok(/^Laptop (Hyundai|ASUS)/.test(best(r)?.title || ''), '"laptop": el mejor precio es una laptop', best(r)?.title);
  ok(find(r, /Prende y Aprende|Primer Laptop Aprendizaje/).every((x) => x.tier === 'related'), '"laptop": laptops de juguete son relacionados');
  ok(find(r, /^(Combo )?Mochila|^Mesa Para Laptop/).every((x) => x.kind === 'accessory' || !x.priceVerified), '"laptop": mochilas portalaptop y mesas no compiten');
  ok(find(r, /APPLE MACBOOK AIR 13.3 LAPTOP/).every((x) => x.priceVerified), '"laptop": "Apple MacBook Air … Laptop" sí es laptop');
  r = search('mochila laptop', 'laptop');
  ok(find(r, /Mochila Arctic Hunter/).every((x) => x.kind === 'product' && x.priceVerified), '"mochila laptop": las mochilas sí son el producto buscado');
  r = search('laptop para niños', 'laptop');
  ok(!find(r, /Prende y Aprende/).some((x) => x.tier === 'related' && /juguete/.test(x.matchLabel)), '"laptop para niños": no se descarta el juguete por ser juguete');
  r = search('celular');
  ok(/^(CELULAR|Celular) /.test(best(r)?.title || ''), '"celular": el mejor precio es un celular', best(r)?.title);
  ok(find(r, /Botella Porta|Aro de Luz|Kit de Limpieza|Portacelular/).every((x) => x.kind === 'accessory' || !x.priceVerified), '"celular": botellas, aros de luz y portacelulares no compiten');
  r = search('tablet');
  ok(/^Tablet /.test(best(r)?.title || ''), '"tablet": el mejor precio es una tablet, no un chocolate en tableta', best(r)?.title);
  ok(find(r, /Chocolate|Panadol|Tabletas/).every((x) => !x.priceVerified), '"tablet": "tableta" de chocolate o pastillas no son tablets');

  {
    // Modelo que solo se vende reacondicionado: se avisa y se sugiere la búsqueda; S/ 0.01 con plan
    // no muestra "-100 %" ni encabeza las alternativas.
    const engine = require('../engine');
    const it = parseIntent('iphone 15 pro max');
    const mk = (id, title, price, extra = {}) => ({ id, title, brand: 'Apple', price, store: 'S', storeId: id.split(':')[0], url: `https://x.pe/${id}`, variantPriceVerified: true, ...extra });
    const res = processItems([
      mk('falabella:1', 'IPhone 15 Pro Max 256GB Negro Titanio Reacondicionado', 2649),
      mk('sodimac:2', 'IPhone 15 Pro Max 256 GB Titanio Azul Reacondicionado', 2799),
      mk('claro:3', 'iPhone 18 Pro Black + Portabilidad + Postpago + Plan Max Ilimitado 95.90 P(12c)', 0.01, { listPrice: 9821 }),
      mk('promart:4', 'iPhone 17 Pro Max 256GB Naranja', 4899),
    ], it);
    const claro = res.find((r) => r.id === 'claro:3');
    ok(!claro, 'variante en cuotas (P(12c), S/ 0.01 de cuota inicial): no se muestra');
    const plan0 = processItems([mk('claro:5', 'iPhone 18 Pro Black + Portabilidad + Postpago + Plan Max Ilimitado 95.90', 3.5, { listPrice: 9821 })], it)[0];
    ok(plan0 && plan0.planPrice && plan0.listPrice === null, 'precio simbólico con plan: sin "precio regular" (no muestra -100 %)');
    ok(typeof engine.search === 'function', 'motor cargado');
    const { otherConditionOnly } = require('../engine/index');
    ok(typeof otherConditionOnly === 'function' && otherConditionOnly(it, res)?.query === `${it.normalized} reacondicionado` && otherConditionOnly(it, res).from === 2649,
      'solo reacondicionados: se sugiere "… reacondicionado" con el precio desde S/ 2,649');
  }

  {
    // "Protector lavadora" (funda) no es una lavadora; "Soporte Rack TV" buscando "rack" sí es un rack.
    const it = parseIntent('lavadora');
    const mk = (id, title) => ({ id, title, brand: 'X', price: 70, store: 'S', storeId: 's', url: `https://x.pe/${id}`, variantPriceVerified: true });
    const res = processItems([mk('p', 'Protector lavadora o secadora Universal'), mk('l', 'Lavadora Samsung 18 kg Carga Superior')], it);
    ok(res.find((r) => r.id === 'p')?.kind !== 'product', '"Protector lavadora o secadora" no es una lavadora');
    ok(res.find((r) => r.id === 'l')?.kind === 'product', 'una lavadora sigue siendo lavadora');
  }

  {
    // Funda de otra marca que menciona el equipo: no es un equipo alternativo.
    const it = parseIntent('iphone 15 pro max');
    const mk = (id, title, brand) => ({ id, title, brand, price: 139, store: 'Mac Center', storeId: 'mac-center', url: `https://x.pe/${id}`, variantPriceVerified: true });
    const res = processItems([mk('f14', 'PW LUMINA MAGSAFE IPHONE 14 PRO MAX CL', 'PATCHWORKS'), mk('f15', 'PW LUMINA MAGSAFE IPHONE 15 PRO MAX CL', 'PATCHWORKS'), mk('i15', 'IPHONE 15 128GB CHIP FISICO + REGALO', 'APPLE')], it);
    ok(!res.some((r) => r.id === 'f14'), 'funda de otra marca para otro modelo (iPhone 14) no aparece al buscar iPhone 15 Pro Max');
    ok(res.find((r) => r.id === 'f15')?.kind === 'accessory', 'funda de otra marca para el modelo buscado va con los accesorios');
    ok(res.find((r) => r.id === 'i15')?.kind === 'product', 'un iPhone de Apple sigue siendo producto');
  }

  {
    // Falabella puede devolver el mismo producto dos veces en una consulta (patrocinado y normal).
    const raw = fx['iphone 16 128gb dedupe'].filter((x) => x.storeId === 'falabella');
    const out = processItems([...raw, ...raw].map((x) => ({ ...x })), parseIntent('iphone 16 128gb'));
    ok(new Set(out.map((x) => x.id)).size === out.length && out.length === raw.length, 'un mismo id de tienda no se repite en los resultados (evita tarjetas viejas en pantalla)');
  }

  r = search('iphone 16 128gb', 'iphone 16 128gb dedupe');
  ok(r.length < fx['iphone 16 128gb dedupe'].length && r.some((x) => (x.alsoAvailableAt || []).length), 'misma publicación en Falabella y Sodimac: una tarjeta con "también en"');
  r = search('galaxy a56', 'galaxy a56 dedupe');
  ok(r.length === 1 && r[0].alsoAvailableAt.length === 2, 'mismo vendedor en Promart, Plaza Vea y Oechsle: una tarjeta');

  // Precio atípico: una "coincidencia exacta" a una fracción del resto no gana el mejor precio.
  const it = parseIntent('galaxy s25 256gb');
  const mk = (id, price, storeId) => ({ id, title: 'Samsung Galaxy S25 256GB Negro', brand: 'Samsung', price, store: storeId, storeId, url: `https://${storeId}.pe/${id}`, variantPriceVerified: true });
  const out = flagPriceOutliers(processItems([mk('a', 3299, 'x'), mk('b', 3399, 'y'), mk('c', 3499, 'z'), mk('d', 3199, 'w'), mk('e', 499, 'v')], it), it);
  ok(out.find((x) => x.id === 'e').priceVerified === false && out.find((x) => x.id === 'd').priceVerified, 'precio muy por debajo del resto no entra al mejor precio');
  const lap = parseIntent('laptop lenovo ideapad');
  const mk2 = (id, price, storeId) => ({ id, title: 'Laptop Lenovo IdeaPad Slim 3 15.6 8GB 512GB', brand: 'Lenovo', price, store: storeId, storeId, url: `https://${storeId}.pe/${id}`, variantPriceVerified: true });
  const out2 = flagPriceOutliers(processItems([mk2('a', 1899, 'x'), mk2('b', 1999, 'y'), mk2('c', 2199, 'z'), mk2('d', 29445, 'v'), mk2('e', 29909, 'w')], lap), lap);
  ok(out2.filter((x) => x.priceVerified).length === 5, 'un precio mal cargado muy alto no vuelve "sospechosos" a los normales');
}

{
  console.log('\nMemoria escrita sin "GB" ("laptop 16 ram")');
  ok(normalizeQuery('laptop 16 ram').key === normalizeQuery('laptop 16gb ram').key, '"16 ram" = "16gb ram"');
  ok(parseIntent('celular 8 ram').target.ram[0] === '8gb' && !parseIntent('celular 8 ram').target.models.length, '"8 ram" es RAM, no número de modelo');
  ok(parseIntent('laptop 512 ssd').target.capacities[0] === '512gb', '"512 ssd" es almacenamiento');
  ok(parseIntent('iphone 16').target.models[0].num === '16', '"iphone 16" sigue siendo número de modelo');
  const it = parseIntent('laptop 16 ram');
  const mk = (id, title, brand) => ({ id, title, brand, price: 2500, store: 'S', storeId: 's', url: `https://s.pe/${id}`, variantPriceVerified: true });
  const res = processItems([
    mk('c', 'Caja de Herramientas Nro. 16 Polinplast Negro', 'Polinplast'),
    mk('z', 'Colchón Espuma Zebra 16 1.5 Plaza', 'PARAISO'),
    mk('a', 'Audífonos Inalámbricos AirPods Pro 2 Generación', 'GENERICO'),
    mk('l', 'Laptop Lenovo IdeaPad Slim 3 15AMN8 Ryzen 5 7520U 16Gb Ram 512Gb SSD', 'LENOVO'),
    mk('v', 'Laptop Lenovo V15 G4 Ryzen 5 8GB RAM 512GB SSD', 'Lenovo'),
  ], it);
  const by = (id) => res.find((r) => r.id === id);
  ok(['c', 'z', 'a'].every((id) => !by(id) || by(id).tier !== 'exact'), '"laptop 16 ram": cajas, colchones o audífonos con "16" no son exactos');
  ok(by('l')?.tier === 'exact' && by('v')?.tier === 'variant', '"laptop 16 ram": laptop de 16 GB exacta, la de 8 GB es variante');
}

{
  console.log('\nConector Entel (enlaces que abren la ficha)');
  const entel = require('../engine/sources/entel');
  const rec = { attributes: { displayName: ['iPhone 17 Pro 256GB 5G'], productId: ['prod970038'], seoUrl: ['/personas/producto/equipos/iphone-17-pro/prod970038'],
    'hasRN-contado': ['1'], priceContadoRN: ['4840'], hasLN: ['1'], priceContadoLN: ['4990'], isLiberated: ['1'], listPrice: ['5799'], inventoryStatus: ['IN_STOCK'] } };
  const offers = entel.mapRecords([rec]);
  ok(offers.length === 3 && offers.every((o) => !o.url.includes('?')), 'Entel: el enlace no lleva "?…" (con eso la ficha de Entel no muestra el producto)', offers.map((o) => o.url).join(' '));
  ok(new Set(offers.map((o) => o.url)).size === 3 && offers.find((o) => o.purchaseMode === 'renewal').url.endsWith('#renovacion'), 'Entel: un enlace distinto por modalidad (#renovacion, #linea-nueva)');
  const same = entel.mapRecords([{ attributes: { ...rec.attributes, priceContadoLN: ['4840'], hasMG: ['1'], priceContadoMG: ['4840'], isLiberated: ['0'] } }]);
  ok(same.length === 1 && same[0].purchaseModeLabel === 'Renovación, línea nueva o migración', 'Entel: modalidades con el mismo precio se muestran como una sola oferta', same.map((o) => o.purchaseModeLabel).join(' | '));
}

{
  console.log('\nConector Magento (listado con marca antes del nombre, como Hiraoka)');
  {
    // Falabella: el precio con tarjeta CMR es el precio aplicable; el de sin tarjeta queda aparte.
    const { mapResults } = require('../engine/sources/falabella');
    const cfg = { id: 'falabella', name: 'Falabella' };
    const [a, b] = mapResults([
      { skuId: '1', displayName: 'IPhone 17 Pro 256GB', url: 'https://x/1', prices: [
        { type: 'cmrPrice', price: ['5,399'] }, { type: 'internetPrice', price: ['5,599'] }, { type: 'normalPrice', price: ['5,999'], crossed: true }] },
      { skuId: '2', displayName: 'IPhone 17 Pro 512GB', url: 'https://x/2', prices: [
        { type: 'eventPrice', price: ['5,299'] }, { type: 'normalPrice', price: ['5,899'], crossed: true }] },
    ], cfg);
    ok(a.price === 5399 && a.cardPrice === 5399 && a.standardPrice === 5599 && a.listPrice === 5999 && a.cardLabel === 'tarjeta CMR', 'Falabella: precio con CMR como precio aplicable y sin tarjeta aparte');
    ok(b.price === 5299 && b.cardPrice === null && b.standardPrice === 5299 && b.listPrice === 5899, 'Falabella: sin precio CMR, el precio es el de internet/evento');
  }

  {
    // VTEX: aviso de promoción con Tarjeta Oh (solo forma de pago) → se consulta su precio; con BIN no.
    const { hasCardTeaser } = require('../engine/sources/vtex');
    const oh = { PromotionTeasers: [{ Name: 'TARJETA OH - PVEA', Conditions: { Parameters: [{ Name: 'PaymentMethodId', Value: '210' }] }, Effects: { Parameters: [] } }] };
    const bin = { PromotionTeasers: [{ Name: 'TC Wong', Conditions: { Parameters: [{ Name: 'PaymentMethodId', Value: '1,2' }, { Name: 'RestrictionsBins', Value: '905051' }] }, Effects: { Parameters: [] } }] };
    ok(hasCardTeaser(oh, '210') && !hasCardTeaser(oh, '203') && !hasCardTeaser(bin, '1') && !hasCardTeaser({}, '210'), 'VTEX: reconoce la promoción con Tarjeta Oh por su forma de pago (y no las de BIN)');
  }

  {
    // Publicaciones de prueba de la tienda no aparecen.
    const { processItems } = require('../engine/pipeline');
    const base = { brand: 'APPLE', price: 200, store: 'Falabella', storeId: 'falabella', url: 'https://x', variantPriceVerified: true };
    const out = processItems([{ ...base, id: 't1', title: 'Iphone 16 pro max Prueba FBS China NO COMPRAR' }, { ...base, id: 't2', title: 'iPhone 16 Pro Max 256GB', price: 4799 }], parseIntent('iphone 16 pro max'));
    ok(!out.some((r) => r.id === 't1') && out.some((r) => r.id === 't2'), 'publicaciones «NO COMPRAR» de prueba no aparecen');
  }

  const { parseListing } = require('../engine/sources/magento');
  const html = '<li class="item product product-item"><div class="product-item-info"><a href="https://h.pe/x" class="product photo product-item-photo"><img class="product-image-photo" src="https://h.pe/i.jpg"/></a>'
    + '<strong class="product brand product-item-brand"><a href="https://h.pe/x" class="product-item-link"> HISENSE </a></strong>'
    + '<strong class="product name product-item-name"><a class="product-item-link" href="https://h.pe/x" title="Lavadora Hisense 22 Kg"> Lavadora Hisense 22 Kg </a></strong>'
    + '<div class="price-box" data-product-id="93912"><span data-price-amount="1299" data-price-type="finalPrice"></span><span data-price-amount="2299" data-price-type="oldPrice"></span></div></div></li>';
  const items = parseListing(html, { id: 'hiraoka', name: 'Hiraoka' });
  ok(items.length === 1 && items[0].title === 'Lavadora Hisense 22 Kg' && items[0].brand === 'HISENSE' && items[0].price === 1299 && items[0].listPrice === 2299 && items[0].id === 'hiraoka:93912', 'lee nombre, marca, precio e id del listado');
}

{
  console.log('\nConector VTEX (Claro: solo precio al contado)');
  const { mapProducts } = require('../engine/sources/vtex');
  const sku = (id, name, price, list, pago) => ({ itemId: id, name, nameComplete: name, ...(pago ? { Pago: [pago] } : {}),
    sellers: [{ sellerDefault: true, commertialOffer: { Price: price, ListPrice: list, AvailableQuantity: 100 } }] });
  const prod = { productId: '115802', productName: 'Galaxy S25 Ultra', linkText: 'galaxy-s25-ultra', items: [
    sku('1', 'Galaxy S25 Ultra Titanium Black + Renovación + Postpago + Max Ilimitado 95.90 P(0c)', 3639, 4809),
    sku('2', 'Galaxy S25 Ultra Titanium Black + Renovación + Postpago + Max Ilimitado 95.90 P(csi)', 3789, 4804),
    sku('3', 'Galaxy S25 Ultra Titanium Black + Renovación + Postpago + Max Ilimitado 95.90 P(6c)', 1209, 5212),
    sku('4', 'Galaxy S25 Ultra Titanium Black + Renovación + Postpago + Max Ilimitado 95.90 P(12c)', 0.01, 6014),
    sku('5', 'Galaxy S25 Ultra Titanium Black + Portabilidad + Postpago + Plan Max Negocios Ilimitado 95', 989, 7938, '18 cuotas'),
  ] };
  const out = mapProducts([prod], { id: 'claro', name: 'Claro', host: 'tienda.claro.com.pe' });
  ok(out.length === 1 && out[0].price === 3639, 'descarta cuotas, cuota inicial y S/ 0.01; deja el contado', out.map((o) => o.price).join(' '));
  ok(out[0] && !/\(0c\)/.test(out[0].title) && out[0].title.endsWith('95.90'), 'quita el código de pago del título', out[0] && out[0].title);
  ok(out[0] && /[?&]skuId=1(&|$)/.test(out[0].url) && /[?&]cuota=0(&|$)/.test(out[0].url), 'el enlace abre la variante exacta al contado (skuId y cuota=0)', out[0] && out[0].url);
}

// --- Consolas: «ps5» muestra solo consolas; juegos y mandos van con los accesorios
{
  const items = [
    { title: 'Consola PS5 Digital Slim 825GB + Astro Bot', price: 2699, store: 'A', brand: 'Sony' },
    { title: 'Consola PS5 Standard 1TB Astro Bot + Gran Turismo 7', price: 3099, store: 'B', brand: 'Sony' },
    { title: 'Consola PlayStation 5 Pro 2TB Edición Digital', price: 4799, store: 'C', brand: 'Sony' },
    { title: 'Juego PS5 Sony Gran Theft Auto Vfive', price: 109, store: 'D', brand: 'Sony', category: '/Tecnología/Zona Gamer/Videojuegos/' },
    { title: 'God of War Ragnarok Playstation 5', price: 129, store: 'E', brand: 'Sony' },
    { title: 'PS5 Mando inalámbrico Dualsense White', price: 259, store: 'F', brand: 'Sony' },
    { title: 'Celular Xiaomi Redmi Note 17 Pro Max 5G 256GB', price: 2029, store: 'G', brand: 'Xiaomi' },
  ];
  const by = (r, re) => r.filter((x) => re.test(x.title));
  let r = processItems(items, parseIntent('ps5'));
  ok(by(r, /^Consola PS5/).every((x) => x.kind === 'product' && x.tier === 'exact'), 'ps5: Slim, Digital y Standard son la consola buscada', JSON.stringify(r.map((x) => [x.title.slice(0, 20), x.kind, x.tier])));
  ok(by(r, /Pro 2TB/).every((x) => x.kind === 'product' && x.tier === 'alternative'), 'ps5: la PS5 Pro es otro modelo');
  ok(by(r, /Gran Theft|God of War|Mando/).every((x) => x.kind === 'accessory'), 'ps5: juegos y mandos van con los accesorios');
  ok(!by(r, /Redmi/).length, 'ps5: un celular «5G» no aparece');
  r = processItems(items, parseIntent('god of war ps5'));
  ok(by(r, /God of War/).every((x) => x.kind === 'product'), '«god of war ps5» busca el juego');
  r = processItems(items, parseIntent('mando ps5'));
  ok(by(r, /Mando/).every((x) => x.kind === 'product'), '«mando ps5» busca el mando');
  r = processItems(items, parseIntent('ps5 pro'));
  ok(by(r, /Pro 2TB/).every((x) => x.tier === 'exact') && by(r, /Slim/).every((x) => x.tier !== 'exact'), '«ps5 pro»: la Pro es exacta y la Slim no');
}

{
  // Nombre común para el comparador (Descuentos → comparar).
  const { candidatos, elegir } = require('../engine/nombre-comun');
  const t = (n, m, sub) => candidatos(n, m, sub).map((c) => c.texto);
  ok(t('Televisor SAMSUNG Mini LED 55" UHD 4K UN55M70HAGXPE', 'SAMSUNG', 'tecnologia/televisores').includes('Televisor Samsung 55"'), 'nombre común: televisor = tipo + marca + pulgadas');
  ok(t('iPhone 17 Pro Max 256GB', 'APPLE', 'tecnologia/celulares')[1] === 'iPhone 17 Pro Max', 'nombre común: conserva la variante Pro Max');
  ok(t('Laptop HP Victus 15-fb2063dx Ryzen 5 16GB RAM 512GB SSD', 'HP', 'tecnologia/laptops')[0] === 'Laptop HP Victus Ryzen 5 16GB RAM', 'nombre común: laptop = línea + procesador + RAM, sin código de tienda');
  ok(t('Laptop Apple MacBook Air 13" Chip M5 16GB RAM 512GB SSD Sky Blue', 'APPLE', 'tecnologia/laptops')[0] === 'Laptop Apple MacBook Air M5 16GB RAM', 'nombre común: MacBook con chip y «RAM» (16GB suelto se leía como disco)');
  ok(t('iPhone 18 Pro 256GB APPLE | Glacier', 'APPLE', 'tecnologia/celulares')[0] === 'iPhone 18 Pro 256GB', 'nombre común: marca al final no se come el modelo ni toma el color');
  ok(t('Extensor de Cobertura Mesh TP-Link RE505X Wi-Fi', 'TP-LINK', 'computo/redes')[0] === 'Extensor TP-Link RE505X', 'nombre común: marca lejos del inicio = tipo + marca + modelo');
  const c = candidatos('Celular Samsung Galaxy S25 Ultra 256GB', 'SAMSUNG', 'tecnologia/celulares');
  ok(elegir(c, [1, 6, 20, 300], 'tecnologia/celulares').texto === 'Celular Samsung Galaxy S25 Ultra', 'nombre común: con menos de 3 coincidencias se generaliza');
  const tv = candidatos('Televisor Samsung 55" Crystal UHD', 'Samsung', 'tecnologia/televisores');
  ok(elegir(tv, [40, 200], 'tecnologia/televisores').texto === 'Televisor Samsung 55" Crystal' && elegir(tv, [40, 90], 'tecnologia/televisores').texto === 'Televisor Samsung 55"', 'nombre común: en TV se agrega la línea solo si es demasiado general');
}

{
  // «macbook air 16gb»: en una laptop, 16 GB sin «ram» es la RAM, no el disco.
  const i1 = parseIntent('macbook air m5 16gb');
  const i2 = parseIntent('iphone 17 64gb');
  ok(i1.target.ram.includes('16gb') && !i1.target.capacities.length, 'laptop: 16gb suelto cuenta como RAM', JSON.stringify(i1.target));
  ok(i2.target.capacities.includes('64gb') && !i2.target.ram.length, 'celular: 64gb sigue siendo almacenamiento', JSON.stringify(i2.target));
}

{
  // Misma publicación en Falabella y Sodimac: la tarjeta principal es siempre Falabella.
  const { dedupe } = require('../engine/dedupe');
  const mk = (store) => ({ store, storeId: store, id: `${store}:151`, url: `https://${store}.pe/p/151`, title: 'iPhone 18 Pro 256GB', price: 5199, kind: 'product' });
  const a = dedupe([mk('sodimac'), mk('falabella')]);
  const b = dedupe([mk('falabella'), mk('sodimac')]);
  ok(a.length === 1 && a[0].storeId === 'falabella' && b[0].storeId === 'falabella' && a[0].alsoAvailableAt[0].storeId === 'sodimac', 'misma publicación: siempre Falabella como tarjeta principal');
  const c = dedupe([mk('falabella'), { ...mk('sodimac'), elegido: true }]);
  ok(c[0].storeId === 'sodimac' && c[0].alsoAvailableAt[0].storeId === 'falabella', 'misma publicación: el producto elegido en Descuentos queda como tarjeta principal');
}

{
  // Monitoreados: la oferta que se apaga y vuelve no avisa «bajó»; una bajada real sí.
  const { _isRealDrop } = require('../engine/monitor');
  const now = Date.now(); const h = (horas, price) => ({ price, capturedAt: new Date(now - horas * 3600e3).toISOString() });
  ok(!_isRealDrop({ currentPrice: 1749, history: [h(48, 1749), h(24, 3299), h(0, 1749)] }), 'monitoreo: oferta que volvió no es bajada');
  ok(_isRealDrop({ currentPrice: 1699, history: [h(48, 1749), h(24, 1749), h(0, 1699)] }), 'monitoreo: bajada real avisa');
}

console.log(`\n${pass} pruebas correctas, ${fail} con error`);
process.exit(fail ? 1 : 0);
