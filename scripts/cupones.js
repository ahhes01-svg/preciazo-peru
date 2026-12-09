// Genera public/cupones.js a partir de config/cupones.json (la lista que usa la sección Cupones).
// Cada cupón lleva su vigencia; el navegador oculta los vencidos y los que aún no empiezan.
//
// Uso: node scripts/cupones.js   (después de editar config/cupones.json)
const fs = require('fs');
const path = require('path');
const { cupones } = require('../config/cupones.json');
const orden = { coupon: 0, card: 1, personal: 2 };
const lista = cupones.slice().sort((a, b) => (orden[a.kind] - orden[b.kind]) || a.validUntil.localeCompare(b.validUntil));
const js = `// Generado por scripts/cupones.js desde config/cupones.json. No editar a mano.
(function () {
  var hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
  var todos = ${JSON.stringify(lista)};
  window.__pzCupones = todos.filter(function (c) { return (!c.validFrom || c.validFrom <= hoy) && (!c.validUntil || c.validUntil >= hoy); });
})();
`;
fs.writeFileSync(path.join(__dirname, '..', 'public', 'cupones.js'), js);
console.log(`✓ ${lista.length} cupones en public/cupones.js`);
