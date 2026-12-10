'use strict';
// Nombre común para buscar un producto en el comparador desde Descuentos.
// «Televisor SAMSUNG Mini LED 55" UHD 4K UN55M70HAGXPE» → «Televisor Samsung 55"».
//
// Se arman candidatos por tipo de producto, del más específico al más general, y se comprueban
// contra nuestro propio catálogo (misma categoría): uno que coincide con menos de 3 productos es
// demasiado específico (no saldrían otras opciones); uno con más de 150, demasiado general.
// No consulta a ninguna tienda. El resultado se guarda una semana por producto (tabla pz_comun).

const MIN_N = 3;
const MAX_N = 150;
const CACHE_DIAS = 7;
const VERSION = 8;   // súbelo al cambiar las reglas: lo guardado con otra versión se recalcula

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const capBrand = (w) => (w.length > 3 && w === w.toUpperCase() && /[A-Z]/.test(w) ? w.charAt(0) + w.slice(1).toLowerCase() : w);

function familia(sub, nombre) {
  const s = String(sub || '');
  if (/^\s*proyector/i.test(String(nombre || ''))) return 'otro';
  if (/televisor|monitor/.test(s)) return 'tv';
  if (/celular|tablet|smartwatch/.test(s)) return 'cel';
  if (/laptop|computadora/.test(s)) return 'laptop';
  return 'otro';
}

// Palabra → { t: texto, p: regex para Postgres (~*) }.
function word(w) {
  const unit = /^(\d+)\s?(gb|tb)$/i.exec(w);
  if (unit) return { t: unit[1] + unit[2].toUpperCase(), p: '\\m' + unit[1] + '\\s?' + unit[2].toLowerCase() + '\\M' };
  return { t: w, p: '\\m' + esc(w.toLowerCase()) + (/\d$/.test(w) ? '(?![0-9])' : '') };
}

function partes(nombre, marca) {
  const name = String(nombre || '').replace(/[″”“]|''/g, '"').replace(/[,;|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const t = name.split(' ');
  // Prefijos de tienda: «(PREVENTA)», «Nuevo».
  while (t.length > 2 && /^(\(?preventa\)?|nuevo|nueva|oferta)$/i.test(t[0])) t.shift();
  const brand = String(marca || '').toLowerCase().split(' ')[0];
  let bi = brand ? t.findIndex((w, i) => i < 8 && w.toLowerCase() === brand) : -1;
  // Si antes de la marca ya está el modelo («iPhone 18 Pro 256GB APPLE | Glacier»), la marca al final
  // sobra: se usa lo de antes de ella.
  if (bi > 1 && t.slice(1, bi).some((w) => /\d/.test(w))) { t.length = bi; bi = -1; }
  // Con la marca lejos («Extensor de Cobertura Mesh TP-Link RE505X»): tipo + marca, sin lo del medio.
  const head = (bi > 1 ? [t[0], t[bi]] : t.slice(0, bi + 1)).map((w, i, a) => (i === a.length - 1 && bi >= 0 ? capBrand(w) : w)).map(word);
  const rest = t.slice(bi + 1);
  // Línea (palabras sin números) y modelo (la primera con número), antes de specs y códigos.
  const line = [];
  let model = null;
  for (const w of rest) {
    if (/^\d{2,3}([.,]\d)?"$/.test(w)) continue;   // pulgadas: van aparte
    if (/^(smart|tv|led|pulg\.?|pulgadas)$/i.test(w)) continue;
    if (/^(de|del|para|con|y|e|la|el|los|las|en|a|\||·|-)$/i.test(w)) continue;   // conectores: no distinguen
    if (/^(4g|5g|lte|esim|e-sim|dual\s?sim)$/i.test(w)) continue;   // conectividad: no es el modelo
    if (/^(negro|negra|blanco|blanca|azul|rojo|roja|verde|gris|plata|plateado|dorado|rosa|morado|lila|amarillo|naranja|celeste|beige|grafito|glacier|midnight|starlight|black|white|blue|silver|gold|pink|purple|green|graphite)$/i.test(w)) continue;   // color
    if (/^\d+-[a-z0-9]{4,}$/i.test(w) || /^\d+[.,]\d+/.test(w) || /^\d+\s?(gb|tb)$/i.test(w) || /["()]/.test(w)) break;
    if (/\d/.test(w)) {
      // Variante pegada al modelo: «17 Pro Max», «S25 Ultra», «PlayStation 5 Slim».
      const v = [];
      for (let k = rest.indexOf(w) + 1; k < rest.length && v.length < 2 && /^(pro\+?|max|ultra|plus|mini|lite|fe|slim|air|neo|edge|se|\+)$/i.test(rest[k]); k++) v.push(rest[k]);
      model = [w].concat(v).join(' ');
      break;
    }
    if (line.length >= (head.length ? 2 : 3)) break;   // sin marca delante, el tipo ocupa un lugar
    line.push(w);
  }
  // Pulgadas: «55"», «55 pulg»; en TV también un número suelto razonable («Smart Tv 65 Hi-Qled»).
  const size = /(?:^|\s)(\d{2,3})(?:[.,]\d)?\s?(?:"|pulgadas|pulg\.?)/i.exec(name)
    || (/televisor|smart\s?tv|\btv\b|monitor/i.test(name) ? /(?:^|\s)(1\d{2}|[2-9]\d)(?=\s|$)/.exec(rest.join(' ')) : null);
  const gbs = [...name.matchAll(/(\d+)\s?(GB|TB)\b/gi)].map((m) => ({ n: Number(m[1]) * (m[2].toUpperCase() === 'TB' ? 1024 : 1), s: m[1] + m[2] }));
  const ramM = /(\d+)\s?GB\s*(?:de\s*)?(?:RAM|DDR\d?)/i.exec(name);
  const ram = ramM ? ramM[1] + 'GB' : (gbs.length > 1 ? gbs.slice().sort((a, b) => a.n - b.n)[0].s : (gbs[0] && gbs[0].n <= 64 ? gbs[0].s : null));
  const big = gbs.filter((g) => g.n >= 64).sort((a, b) => b.n - a.n)[0];
  // Procesador de laptop: «M5», «M4 Pro», «i5», «Core i7», «Ryzen 5», «Core Ultra 7», «Snapdragon X».
  // «M5» solo en Apple: en otras laptops «M2» suele ser el tipo de disco (SSD M2).
  const chipRe = /apple|macbook/i.test(name) ? /\b(M[1-9](?:\s(?:Pro|Max))?)\b/i : /\b(i[3579]|Ryzen\s[3579]|Core\sUltra\s[579]|Snapdragon\sX(?:\s(?:Plus|Elite))?)\b/i;
  const chipM = chipRe.exec(name);
  return { name, head, line: line.map(word), model: model ? model.split(' ').map(word) : null,
    size: size ? { t: size[1] + '"', p: '\\m' + size[1] + '(?![0-9])' } : null,
    // La RAM va con la palabra «RAM»: «16GB» suelto el motor lo toma como almacenamiento.
    ram: ram ? { t: word(ram).t + ' RAM', p: word(ram).p } : null, storage: big ? word(big.s) : null,
    chip: chipM ? chipM[1].split(/\s+/).map(word) : null };
}

// Candidatos del más específico al más general (cada uno: lista de palabras).
function candidatos(nombre, marca, sub) {
  const x = partes(nombre, marca);
  const f = familia(sub, nombre);
  const H = x.head;
  const L = x.line;
  const M = x.model || [];
  let list;
  if (f === 'tv' && x.size) list = [H.concat(x.size, L.slice(0, 1)), H.concat(x.size)];
  else if (f === 'cel') list = [H.concat(L, M, x.storage ? [x.storage] : []), H.concat(L, M), H.concat(L, M.slice(0, 1)), H.concat(L)];
  else if (f === 'laptop') {
    // El procesador va una sola vez («Vivobook Ryzen 5», no «Vivobook Ryzen 5 Ryzen»).
    const chipW = new Set((x.chip || []).map((w) => w.t.toLowerCase()));
    const L2 = x.chip ? L.filter((w) => !chipW.has(w.t.toLowerCase())) : L;
    const C = (x.chip ? M.filter((w) => !chipW.has(w.t.toLowerCase())) : M).concat(x.chip || []);
    const R = x.ram ? [x.ram] : [];
    list = [H.concat(L2, C, R), H.concat(L2, C), H.concat(L2, R), H.concat(L2)];
  }
  else list = [H.concat(L, M), H.concat(L, M.slice(0, 1)), H.concat(L.slice(0, 2)), H.concat(L.slice(0, 1))];
  const seen = new Set();
  return list.filter((c) => {
    const k = c.map((w) => w.t).join(' ');
    if (c.length < 2 || k.length < 4 || seen.has(k)) return false;
    seen.add(k); return true;
  }).map((c) => ({ texto: c.map((w) => w.t).join(' ').slice(0, 80), pats: c.map((w) => w.p) }));
}

// Elige con los conteos de nuestro catálogo. En televisores se prefiere el general («Televisor
// Samsung 55"»), salvo que sea demasiado amplio; en lo demás, el más específico con 3+ productos.
function elegir(cands, counts, sub, nombre) {
  if (!cands.length) return null;
  const n = (i) => (counts[i] == null ? 0 : counts[i]);
  if (familia(sub, nombre) === 'tv') {
    const g = cands.length - 1;
    if (n(g) > MAX_N && cands.length > 1 && n(0) >= MIN_N) return { texto: cands[0].texto, n: n(0) };
    return { texto: cands[g].texto, n: n(g) };
  }
  for (let i = 0; i < cands.length; i++) if (n(i) >= MIN_N) return { texto: cands[i].texto, n: n(i) };
  return { texto: cands[cands.length - 1].texto, n: n(cands.length - 1) };
}

// «CELULAR Honor X5C» → «Celular Honor X5C»: palabras comunes en mayúsculas (no modelos con números).
function bonito(texto) {
  return String(texto).split(' ').map((w, i) => (i === 0 && w.length > 3 && /^[A-ZÁÉÍÓÚÑ]+$/.test(w) ? w.charAt(0) + w.slice(1).toLowerCase() : w)).join(' ');
}

// Nombre para mostrar en la tarjeta: sin códigos de barras ni SKU, sin el color, sin la lista de
// specs después de la segunda coma y sin mayúsculas gritadas en el tipo y la marca.
// «CELULAR HONOR X5C Plus 6RAM 256GB» → «Celular Honor X5C Plus 6RAM 256GB»;
// «Celular Samsung Galaxy A37 5G, 256 GB, 8 GB RAM, pantalla Super AMOLED…, awesome charcoal»
//   → «Celular Samsung Galaxy A37 5G, 256 GB, 8 GB RAM».
const COLOR_WORDS = /\b(negro|negra|blanco|blanca|azul|rojo|roja|verde|gris|plata|plateado|dorado|rosa|rosado|morado|lila|violeta|amarillo|naranja|celeste|beige|marr[oó]n|grafito|crema|turquesa|menta|lavanda|ar[aá]ndano|black|white|blue|silver|gold|pink|purple|green|graphite|midnight|starlight|glacier|glaciar|medianoche|esmeralda|(?:awesome\s+)?(?:charcoal|navy|lilac|iceblue|olive))(\s+floral)?\b/gi;
function limpiar(nombre, marca) {
  let n = String(nombre || '').replace(/\s+/g, ' ').trim();
  if (!n) return n;
  n = n.replace(/\b\d{8,14}\b/g, ' ');                          // códigos de barras
  const partes = n.split(/\s*,\s*/);
  n = partes.filter((p, i) => i < 3 && !(i > 0 && /^(pantalla|c[aá]mara|color|incluye|con |procesador|bater[ií]a)/i.test(p))).join(', ');
  n = n.replace(/\s*-\s*$/, '').replace(COLOR_WORDS, ' ').replace(/\s+([|,.\-–])/g, '$1').replace(/[,|\-–\s]+$/, '').replace(/\s{2,}/g, ' ').trim();
  // «Reacondicionado Grado B» va aparte como etiqueta (ver estado()), no al final del nombre.
  n = n.replace(/[\s|·\-–(]*(reacondicionad[oa]s?|seminuev[oa]|open ?box)(\s+grado\s+[a-c]\b)?\)?/gi, ' ').replace(/\s{2,}/g, ' ').trim();
  n = n.replace(/\s*\|\s*/g, ' · ').replace(/[\s·|]+$/, '');
  const brand = String(marca || '').split(' ')[0].toLowerCase();
  n = n.split(' ').map((w, i) => {
    const caps = w.length > 3 && /^[A-ZÁÉÍÓÚÑ]+$/.test(w);
    return caps && (i === 0 || w.toLowerCase() === brand) ? w.charAt(0) + w.slice(1).toLowerCase() : w;
  }).join(' ');
  return n.length > 3 ? n : String(nombre);
}

function estado(nombre) {
  const m = /(reacondicionad[oa]|seminuev[oa]|open ?box)(?:\s+(grado\s+[a-c])\b)?/i.exec(String(nombre || ''));
  if (!m) return null;
  const base = /open/i.test(m[1]) ? 'Open box' : m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
  return m[2] ? base + ' ' + m[2].slice(-1).toUpperCase() : base;   // «Reacondicionado B»
}

let tableReady = null;
async function ensureTable(sql) {
  if (!tableReady) {
    tableReady = sql(`CREATE TABLE IF NOT EXISTS pz_comun (
      store text NOT NULL, pid text NOT NULL, comun text NOT NULL, n int NOT NULL, at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (store, pid))`)
      .then(() => sql('ALTER TABLE pz_comun ADD COLUMN IF NOT EXISTS v int NOT NULL DEFAULT 0'))
      .catch((e) => { tableReady = null; throw e; });
  }
  return tableReady;
}

// items: [{ store, pid, nombre, marca, sub }] → Map «store:pid» → texto.
async function resolver(sql, items) {
  const out = new Map();
  if (!items.length) return out;
  await ensureTable(sql);
  const keys = items.map((it) => [it.store, it.pid]);
  const cached = await sql(`SELECT store, pid, comun FROM pz_comun
    WHERE (store, pid) IN (SELECT * FROM unnest($1::text[], $2::text[])) AND v = ${VERSION} AND at > now() - interval '${CACHE_DIAS} days'`,
  [keys.map((k) => k[0]), keys.map((k) => k[1])], { timeoutMs: 4000 });
  for (const r of cached) out.set(`${r[0]}:${r[1]}`, bonito(r[2]));
  const todo = items.filter((it) => !out.has(`${it.store}:${it.pid}`));
  if (!todo.length) return out;
  const plan = todo.map((it) => ({ it, cands: candidatos(it.nombre, it.marca, it.sub) }));
  const rows = [];
  plan.forEach((p, i) => p.cands.forEach((c, j) => rows.push({ i, j, store: p.it.store, pid: p.it.pid, p: c.pats })));
  const counts = plan.map(() => []);
  if (rows.length) {
    // Conteo en la misma categoría de tienda del producto, entre lo visto en la última semana.
    const res = await sql(`SELECT x.i, x.j, (SELECT count(*) FROM pz_catalogo c
        WHERE c.cat = k.cat AND c.seen_at > now() - interval '7 days' AND c.name ~* ALL (x.p))
      FROM jsonb_to_recordset($1::jsonb) AS x(i int, j int, store text, pid text, p text[])
      JOIN pz_catalogo k ON k.store = x.store AND k.pid = x.pid`, [JSON.stringify(rows)], { timeoutMs: 8000 });
    for (const r of res) counts[Number(r[0])][Number(r[1])] = Number(r[2]);
  }
  const save = [];
  plan.forEach((p, i) => {
    const pick = elegir(p.cands, counts[i], p.it.sub, p.it.nombre);
    if (!pick) return;
    out.set(`${p.it.store}:${p.it.pid}`, bonito(pick.texto));
    save.push([p.it.store, p.it.pid, pick.texto, pick.n]);
  });
  if (save.length) {
    await sql(`INSERT INTO pz_comun (store, pid, comun, n, v)
      SELECT *, ${VERSION} FROM unnest($1::text[], $2::text[], $3::text[], $4::int[])
      ON CONFLICT (store, pid) DO UPDATE SET comun = EXCLUDED.comun, n = EXCLUDED.n, v = EXCLUDED.v, at = now()`,
    [save.map((s) => s[0]), save.map((s) => s[1]), save.map((s) => s[2]), save.map((s) => s[3])], { timeoutMs: 4000 });
  }
  return out;
}

module.exports = { candidatos, elegir, resolver, familia, bonito, limpiar, estado };
