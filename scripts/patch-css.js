// Ajuste a la hoja de estilos compilada: el modo oscuro sigue al botón de la página, no al sistema.
//
// El sitio cambia de tema con un botón que pone la clase "dark" (o "light") en <html>, pero el CSS
// compilado activa sus variantes "dark:" con @media (prefers-color-scheme: dark), es decir, según el
// sistema operativo. En una computadora en modo oscuro, la página clara mostraba piezas oscuras (el
// botón de tema quedaba como un cuadrado negro sin ícono) y al revés en una computadora clara.
//
// Este script reescribe cada bloque @media (prefers-color-scheme:dark){…} como reglas bajo
// :where(.dark) — misma especificidad que el original — y quita la dependencia del sistema.
// Conserva el original como *.orig.css y siempre parte de él, así que se puede ejecutar varias veces.
//
// Uso: node scripts/patch-css.js

const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'public', '_next', 'static', 'css');
const TARGET = path.join(DIR, 'index.BIHS4Pod.css');
const ORIGINAL = path.join(DIR, 'index.BIHS4Pod.orig.css');
const MEDIA = '@media (prefers-color-scheme:dark){';

if (!fs.existsSync(ORIGINAL)) fs.copyFileSync(TARGET, ORIGINAL);
const src = fs.readFileSync(ORIGINAL, 'utf8');

// Índice de la llave que cierra la que abre en `open`.
function closing(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  throw new Error('llaves sin cerrar');
}

// Separa una lista de selectores por comas de primer nivel (no dentro de paréntesis o corchetes).
function splitSelectors(sel) {
  const out = []; let depth = 0; let cur = '';
  for (const ch of sel) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

// Reescribe el contenido de un bloque: cada regla queda bajo :where(.dark); los @-bloques internos
// (p. ej. @supports) se procesan por dentro.
function rewrite(body) {
  let out = ''; let i = 0;
  while (i < body.length) {
    const open = body.indexOf('{', i);
    if (open < 0) { out += body.slice(i); break; }
    const head = body.slice(i, open).trim();
    const close = closing(body, open);
    const inner = body.slice(open + 1, close);
    if (head.startsWith('@')) out += `${head}{${rewrite(inner)}}`;
    else out += `${splitSelectors(head).map((s) => `:where(.dark) ${s}`).join(',')}{${inner}}`;
    i = close + 1;
  }
  return out;
}

let result = ''; let pos = 0; let blocks = 0;
for (;;) {
  const at = src.indexOf(MEDIA, pos);
  if (at < 0) { result += src.slice(pos); break; }
  const open = at + MEDIA.length - 1;
  const close = closing(src, open);
  result += src.slice(pos, at) + rewrite(src.slice(open + 1, close));
  pos = close + 1;
  blocks++;
}

// Las animaciones se ven igual aunque el sistema tenga activado «reducir movimiento» (decisión
// del sitio): se quitan los bloques @media (prefers-reduced-motion:reduce){…} del CSS compilado.
const RM = '@media (prefers-reduced-motion:reduce){';
let motion = 0;
for (let at = result.indexOf(RM); at >= 0; at = result.indexOf(RM, at)) {
  const close = closing(result, at + RM.length - 1);
  result = result.slice(0, at) + result.slice(close + 1);
  motion++;
}

if (!blocks) {
  console.error('✗ No se encontraron bloques @media (prefers-color-scheme:dark). No se modificó nada.');
  process.exit(1);
}
fs.writeFileSync(TARGET, result);
console.log(`✓ ${motion} bloques de «reducir movimiento» quitados; ${blocks} bloques de modo oscuro ahora siguen la clase "dark" de la página (${path.relative(process.cwd(), TARGET)}; original en ${path.basename(ORIGINAL)})`);
