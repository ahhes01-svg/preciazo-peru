// Avisos de precio dentro de «Monitoreados» (antes había una sección «Alertas» aparte).
// El bundle de React llama a window.__pzAlertas (parches en scripts/patch-frontend.js):
// - nuevas(alertas): las que llegaron después de la última visita a Monitoreados; arma las
//   etiquetas de los productos (siguen a la vista hasta recargar, aunque ya estén marcadas).
// - badge(alertas): número para el menú (0 = sin número); se limpia al abrir Monitoreados.
// - marcar(): se llama al abrir Monitoreados; guarda la hora de la visita.
// - etiqueta(id): texto corto para la tarjeta del producto con un aviso nuevo.
(function () {
  'use strict';
  var KEY = 'pz-alertas-vistas';
  var vistaAntes = 0;
  try { vistaAntes = Number(localStorage.getItem(KEY)) || 0; } catch (e) {}
  var marcadaEn = 0;
  var porProducto = {};
  function hora(a) { var t = Date.parse(a && a.createdAt); return isNaN(t) ? 0 : t; }
  function nuevas(lista) {
    var out = (lista || []).filter(function (a) { return hora(a) > vistaAntes; });
    porProducto = {};
    out.forEach(function (a) {
      if (!a.productId || porProducto[a.productId]) return;
      porProducto[a.productId] = a.type === 'target' ? 'Llegó a tu precio objetivo' : 'Bajó de precio';
    });
    return out;
  }
  window.__pzAlertas = {
    nuevas: nuevas,
    badge: function (lista) {
      var desde = marcadaEn || vistaAntes;
      return (lista || []).filter(function (a) { return hora(a) > desde; }).length;
    },
    marcar: function (el) {
      if (!el || marcadaEn) return;
      marcadaEn = Date.now();
      try { localStorage.setItem(KEY, String(marcadaEn)); } catch (e) {}
      // El número del menú se oculta ya (React lo quita en su próximo dibujo: badge() da 0).
      document.documentElement.setAttribute('data-pz-avisos-vistos', '');
    },
    etiqueta: function (id) { return porProducto[id] || ''; },
  };
})();
