'use strict';
// Salud del sistema (/api/salud): cuándo corrió cada tarea, si la última versión está publicada,
// cuánto ocupa la base. Responde 200 si todo está bien (o con avisos) y 503 si algo falla, para que
// un servicio externo de monitoreo (UptimeRobot, Better Stack…) avise por correo.
// No expone datos privados: solo fechas, conteos y estados.

const catalogo = require('./catalogo');

const H = 3600 * 1000;
const REPO = 'ahhes01-svg/preciazo-peru';

// Latido: cada tarea programada anota cuándo terminó y un resumen corto (pz_crawl «latido:<tarea>»).
async function latido(tarea, ok, resumen) {
  try {
    await catalogo._sql(`INSERT INTO pz_crawl (key, data, updated_at) VALUES ($1, $2::jsonb, now())
      ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [`latido:${tarea}`, JSON.stringify({ ok, resumen: resumen ?? null })]);
  } catch (e) { console.error('[latido]', tarea, e.message); }
}

// Última versión de la rama main en GitHub (repositorio público, 60 consultas/h sin clave: se
// guarda 5 min en memoria).
let gh = { exp: 0, data: null };
async function ultimoCommit() {
  if (gh.exp > Date.now()) return gh.data;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/commits/main`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'preciazo-salud' }, signal: AbortSignal.timeout(5000) });
    const j = r.ok ? await r.json() : null;
    gh = { exp: Date.now() + 5 * 60 * 1000, data: j ? { sha: j.sha, fecha: j.commit?.committer?.date } : null };
  } catch { gh = { exp: Date.now() + 60 * 1000, data: null }; }
  return gh.data;
}

const hace = (fecha) => {
  if (!fecha) return null;
  const min = Math.round((Date.now() - Date.parse(fecha)) / 60000);
  return min < 90 ? `hace ${min} min` : min < 48 * 60 ? `hace ${Math.round(min / 60)} h` : `hace ${Math.round(min / 1440)} días`;
};
const check = (nombre, estado, detalle, fecha) => ({ nombre, estado, detalle, fecha: fecha || null, hace: hace(fecha) });

// Edad máxima por tarea antes de dar alerta.
const LIMITES = {
  recorrido: 30 * H,        // de madrugada, una vez al día
  ofertas: 30 * H,
  stock: 16 * H,            // 11:20, 14:20, 17:20 y 20:20 (la pausa más larga es de noche, 15 h)
  portada: 3 * H,           // cada hora
  monitor: 8 * H,           // cada 6 h
};

async function revisar() {
  const checks = [];
  const latidos = {};
  let st = null;
  try {
    st = await catalogo.status();
    const rows = await catalogo._sql(`SELECT key, data::text, updated_at FROM pz_crawl WHERE key LIKE 'latido:%' OR key = 'ofertas:listas:v4'`);
    for (const [key, data, at] of rows) latidos[key] = { data: JSON.parse(data || 'null'), at: new Date(at).toISOString() };
  } catch (e) {
    checks.push(check('Base de datos', 'falla', 'No responde: ' + String(e.message).replace(/postgres(ql)?:\/\/\S+/gi, '[conexión]').slice(0, 120)));
    return resumen(checks);
  }

  // Recorrido nocturno del catálogo
  if (st.status === 'sin-base-de-datos') checks.push(check('Recorrido', 'falla', 'Sin base de datos configurada'));
  else {
    const fin = st.finished, ini = st.started;
    const viejo = !fin || Date.now() - Date.parse(fin) > LIMITES.recorrido;
    const trabado = ini && (!fin || Date.parse(ini) > Date.parse(fin)) && Date.now() - Date.parse(ini) > 6 * H;
    const errores = (st.errores || []).length;
    checks.push(check('Recorrido', trabado || viejo ? 'falla' : errores > 20 ? 'aviso' : 'ok',
      trabado ? 'Empezó hace más de 6 h y no terminó' : viejo ? 'No terminó en las últimas 30 h'
        : `${st.vigentes} productos vigentes${errores ? `, ${errores} errores de tienda` : ''}`, fin));
  }
  const of = latidos['ofertas:listas:v4'];
  checks.push(check('Descuentos recalculados', of && Date.now() - Date.parse(of.at) < LIMITES.ofertas ? 'ok' : 'falla',
    of ? `${of.data?.n ?? '?'} ofertas` : 'Nunca se calcularon', of?.at));

  // Tareas con latido
  for (const [tarea, nombre] of [['stock', 'Revisión de stock'], ['portada', 'Portada'], ['monitor', 'Monitoreados']]) {
    const l = latidos[`latido:${tarea}`];
    if (!l) { checks.push(check(nombre, 'pendiente', 'Todavía no corrió desde que se activó el aviso')); continue; }
    const viejo = Date.now() - Date.parse(l.at) > LIMITES[tarea];
    checks.push(check(nombre, viejo || l.data?.ok === false ? 'falla' : 'ok',
      viejo ? `No corre desde ${hace(l.at)}` : l.data?.ok === false ? 'La última vez falló' : (l.data?.resumen || 'ok'), l.at));
  }

  // Publicación: ¿la web tiene la última versión de main?
  const vivo = process.env.VERCEL_GIT_COMMIT_SHA || null;
  const main = await ultimoCommit();
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') checks.push(check('Publicación', 'pendiente', 'Versión de prueba: se compara solo en producción'));
  else if (!vivo || !main) checks.push(check('Publicación', 'pendiente', !vivo ? 'Sin datos de la versión publicada (entorno local)' : 'No se pudo consultar GitHub'));
  else if (main.sha === vivo) checks.push(check('Publicación', 'ok', `Publicada la última versión (${vivo.slice(0, 7)})`, main.fecha));
  else {
    const atraso = Date.now() - Date.parse(main.fecha);
    checks.push(check('Publicación', atraso > 20 * 60 * 1000 ? 'falla' : 'ok',
      atraso > 20 * 60 * 1000 ? `La versión ${main.sha.slice(0, 7)} de main no se publicó (en la web: ${vivo.slice(0, 7)})` : 'Publicando la versión nueva', main.fecha));
  }

  // Espacio en la base (plan gratuito de Neon: 1 GB)
  try {
    const t = await catalogo.dbSize();
    checks.push(check('Espacio en la base', t.total > 950 ? 'falla' : t.total > t.aviso ? 'aviso' : 'ok', `${t.total} MB de ${t.limite} MB`));
  } catch (e) { checks.push(check('Espacio en la base', 'aviso', 'No se pudo medir')); }

  return resumen(checks);
}

function resumen(checks) {
  const estado = checks.some((c) => c.estado === 'falla') ? 'falla' : checks.some((c) => c.estado === 'aviso') ? 'aviso' : 'ok';
  return { estado, revisado: new Date().toISOString(), checks };
}

module.exports = { revisar, latido };
