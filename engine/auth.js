// Cuentas con «Continuar con Google» (OAuth 2.0, flujo de código en el servidor).
//
// - GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET vienen de Vercel; el secreto nunca sale del servidor.
// - Las cuentas y sesiones se guardan en Neon (engine/db.js). La cookie pz_session lleva un
//   token al azar; en la base solo se guarda su huella (SHA-256), así que una copia de la base
//   no sirve para entrar.
// - Al iniciar sesión, la lista de monitoreo anónima del navegador pasa a la cuenta.

const crypto = require('crypto');
const { sql, connectionString } = require('./db');

const SESSION_COOKIE = 'pz_session';
const STATE_COOKIE = 'pz_oauth';
const SESSION_DAYS = 180;
const CALLBACK_PATH = '/api/auth/google/callback';

const clientId = () => process.env.GOOGLE_CLIENT_ID || '';
const clientSecret = () => process.env.GOOGLE_CLIENT_SECRET || '';
const enabled = () => Boolean(clientId() && clientSecret() && connectionString());

// ───────────── utilidades ─────────────
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('base64url');

function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function cookie(name, value, maxAge) {
  const secure = process.env.VERCEL ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

function addCookie(res, value) {
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', [...(Array.isArray(prev) ? prev : prev ? [prev] : []), value]);
}

// Dirección pública del sitio tal como la ve el navegador (debe coincidir con la registrada en Google).
function origin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || (process.env.VERCEL ? 'https' : 'http')).split(',')[0];
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0];
  return `${proto}://${host}`;
}

// Solo se vuelve a rutas del propio sitio, nunca a otro dominio.
function safeNext(next) {
  const n = String(next || '/');
  return n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n.slice(0, 500) : '/';
}

function redirect(res, location) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

// ───────────── base de datos ─────────────
let schemaReady = null;
function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql(`CREATE TABLE IF NOT EXISTS pz_users (
        id text PRIMARY KEY,
        google_sub text UNIQUE NOT NULL,
        email text,
        name text,
        picture text,
        created_at timestamptz NOT NULL DEFAULT now(),
        last_login_at timestamptz NOT NULL DEFAULT now()
      )`);
      await sql(`CREATE TABLE IF NOT EXISTS pz_sessions (
        token_hash text PRIMARY KEY,
        user_id text NOT NULL REFERENCES pz_users(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL
      )`);
      await sql('CREATE INDEX IF NOT EXISTS pz_sessions_user ON pz_sessions(user_id)');
    })().catch((e) => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

// Usuario de la sesión actual, o null.
async function currentUser(req) {
  if (!enabled()) return null;
  const token = cookies(req)[SESSION_COOKIE];
  if (!token || token.length > 100) return null;
  await ensureSchema();
  const rows = await sql(
    `SELECT u.id, u.email, u.name, u.picture FROM pz_sessions s JOIN pz_users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`, [sha256(token)]);
  if (!rows.length) return null;
  const [id, email, name, picture] = rows[0];
  return { id, email, name, picture };
}

// ───────────── rutas ─────────────
// GET /api/auth/google → pantalla de Google
function start(req, res, u) {
  if (!enabled()) return redirect(res, '/?cuenta=no-disponible');
  const state = randomToken();
  const next = safeNext(u.searchParams.get('next'));
  addCookie(res, cookie(STATE_COOKIE, `${state}|${next}`, 600));
  const q = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: origin(req) + CALLBACK_PATH,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return redirect(res, `https://accounts.google.com/o/oauth2/v2/auth?${q}`);
}

// GET /api/auth/google/callback → crea la sesión y vuelve al sitio
async function callback(req, res, u, { visitorId, monitor }) {
  const [state, next] = String(cookies(req)[STATE_COOKIE] || '').split('|');
  addCookie(res, cookie(STATE_COOKIE, '', 0));
  const back = (status) => redirect(res, `${safeNext(next)}${safeNext(next).includes('?') ? '&' : '?'}cuenta=${status}`);
  if (!enabled()) return back('no-disponible');
  if (u.searchParams.get('error')) return back('cancelado');
  const code = u.searchParams.get('code');
  if (!code || !state || u.searchParams.get('state') !== state) return back('error');

  // Cambia el código por los datos de la cuenta, directamente con Google y con el secreto.
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, client_id: clientId(), client_secret: clientSecret(),
      redirect_uri: origin(req) + CALLBACK_PATH, grant_type: 'authorization_code',
    }),
    signal: AbortSignal.timeout(15000),
  });
  const tok = await r.json().catch(() => ({}));
  if (!r.ok || !tok.id_token) {
    console.error('[auth] Google rechazó el código:', tok.error || r.status);
    return back('error');
  }
  // El id_token llegó directo de Google por HTTPS, así que basta revisar sus datos.
  let claims;
  try { claims = JSON.parse(Buffer.from(tok.id_token.split('.')[1], 'base64url').toString('utf8')); }
  catch { return back('error'); }
  const issuerOk = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
  if (!issuerOk || claims.aud !== clientId() || !claims.sub || Number(claims.exp) * 1000 < Date.now()) return back('error');
  if (claims.email && claims.email_verified === false) return back('correo-sin-verificar');

  await ensureSchema();
  const rows = await sql(
    `INSERT INTO pz_users (id, google_sub, email, name, picture) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (google_sub) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name,
       picture = EXCLUDED.picture, last_login_at = now()
     RETURNING id`,
    [crypto.randomUUID(), String(claims.sub), claims.email || null, (claims.name || '').slice(0, 120) || null, claims.picture || null]);
  const userId = rows[0][0];

  const token = randomToken();
  await sql(`INSERT INTO pz_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '${SESSION_DAYS} days')`,
    [sha256(token), userId]);
  addCookie(res, cookie(SESSION_COOKIE, token, SESSION_DAYS * 86400));

  // La lista que el visitante armó sin cuenta pasa a su cuenta.
  try { await monitor.merge(visitorId(req, res), `user:${userId}`); }
  catch (e) { console.error('[auth] no se pudo pasar la lista a la cuenta', e.message); }
  return back('ok');
}

// GET /api/auth/me
async function me(req) {
  const user = await currentUser(req);
  return { enabled: enabled(), user: user ? { name: user.name, email: user.email, picture: user.picture } : null };
}

// POST /api/auth/logout
async function logout(req, res) {
  const token = cookies(req)[SESSION_COOKIE];
  if (token && enabled()) {
    await ensureSchema();
    await sql('DELETE FROM pz_sessions WHERE token_hash = $1', [sha256(token)]);
  }
  addCookie(res, cookie(SESSION_COOKIE, '', 0));
  return { ok: true };
}

// POST /api/auth/delete: borra la cuenta, sus sesiones y su lista de monitoreo.
async function deleteAccount(req, res, { monitor }) {
  const user = await currentUser(req);
  if (!user) { const e = new Error('No has iniciado sesión.'); e.status = 401; throw e; }
  await monitor.drop(`user:${user.id}`);
  await sql('DELETE FROM pz_users WHERE id = $1', [user.id]);   // las sesiones se borran en cascada
  addCookie(res, cookie(SESSION_COOKIE, '', 0));
  return { ok: true };
}

module.exports = { enabled, currentUser, start, callback, me, logout, deleteAccount, safeNext };
