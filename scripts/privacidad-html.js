// Genera public/privacidad.html (la política como página pública, que pide Google para el
// inicio de sesión) a partir de scripts/politica-privacidad.js, con el diseño de terminos.html.
// Se ejecuta solo desde scripts/patch-frontend.js, así la ventana y la página dicen lo mismo.

const fs = require('fs');
const path = require('path');
const pol = require('./politica-privacidad');

const PUBLIC = path.join(__dirname, '..', 'public');
const template = fs.readFileSync(path.join(PUBLIC, 'terminos.html'), 'utf8');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const withMail = (t) => esc(t).split(esc(pol.contacto)).join(`<a href="mailto:${esc(pol.contacto)}">${esc(pol.contacto)}</a>`);

const body = pol.secciones.map((sec) => {
  const blocks = sec.bloques.map((b) => (typeof b === 'string'
    ? `    <p>${withMail(b)}</p>`
    : `    <ul>\n${b.lista.map((li) => `      <li>${withMail(li)}</li>`).join('\n')}\n    </ul>`)).join('\n');
  return `  <section>\n    <h2>${esc(sec.titulo)}</h2>\n${blocks}\n  </section>`;
}).join('\n\n');

const main = `<main>
  <h1>Política de privacidad</h1>
  <p class="updated">Última actualización: ${esc(pol.actualizada)}.</p>

  <p class="intro">En resumen: <strong>para comparar precios no necesitas dar ningún dato personal.</strong> Si inicias sesión con Google, guardamos tu nombre y correo solo para que veas tu lista de productos monitoreados en cualquier dispositivo. No vendemos datos ni mostramos publicidad.</p>

${body}

  <p class="contact">Consulta también los <a href="/terminos">términos y condiciones</a>. ¿Dudas sobre tus datos? Escríbenos a <a href="mailto:${esc(pol.contacto)}">${esc(pol.contacto)}</a>.</p>
</main>`;

const out = template
  .replace(/<title>[^<]*<\/title>/, '<title>Política de privacidad · Preciazo</title>')
  .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="Cómo trata Preciazo, el comparador de precios del Perú, los datos de sus visitantes.">')
  .replace(/<main>[\s\S]*<\/main>/, main)
  .replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Generado por scripts/privacidad-html.js desde scripts/politica-privacidad.js: no editar a mano. -->');

fs.writeFileSync(path.join(PUBLIC, 'privacidad.html'), out);
module.exports = { written: path.join(PUBLIC, 'privacidad.html') };
