// Conexión a la base de datos (Neon Postgres, conectada desde Vercel con DATABASE_URL).
// Neon responde consultas SQL por HTTPS: sin controlador ni dependencias.

function connectionString() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

async function sql(query, params = []) {
  const conn = connectionString();
  const host = new URL(conn).hostname;
  const r = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Neon-Connection-String': conn,
      'Neon-Raw-Text-Output': 'true',
      'Neon-Array-Mode': 'true',
    },
    body: JSON.stringify({ query, params }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Base de datos: ${data.message || r.status}`);
  return data.rows || [];
}

module.exports = { sql, connectionString };
