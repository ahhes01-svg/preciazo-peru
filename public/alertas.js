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

// Precio objetivo de un producto monitoreado: ventana para definirlo, cambiarlo o quitarlo.
// La abre el botón de cada tarjeta (__pzObjetivo.abrir(producto), parche del bundle); guarda con
// PATCH /api/products?id=… y recarga la lista de React (window.__pzRecargar).
(function () {
  'use strict';
  var soles = function (n) { return 'S/ ' + Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var abierto = null;
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function cerrar() {
    if (!abierto) return;
    abierto.fondo.remove();
    document.removeEventListener('keydown', abierto.tecla, true);
    if (abierto.volver && abierto.volver.focus) abierto.volver.focus();
    abierto = null;
  }
  function abrir(p) {
    cerrar();
    var actual = p.currentPrice != null ? Number(p.currentPrice) : null;
    var input = el('input', { type: 'number', inputmode: 'decimal', min: '1', step: '0.01', id: 'pz-obj-precio',
      class: 'pz-obj-input', placeholder: actual ? String(Math.round(actual * 0.9)) : 'Ej.: 999' });
    if (p.targetPrice != null) input.value = String(p.targetPrice);
    var error = el('p', { class: 'pz-obj-error', role: 'alert' });
    var guardar = el('button', { type: 'submit', class: 'pz-obj-guardar', text: 'Guardar' });
    function enviar(valor) {
      error.textContent = '';
      guardar.disabled = true;
      fetch('/api/products?id=' + encodeURIComponent(p.id), {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetPrice: valor }),
      }).then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || 'No se pudo guardar.'); }); })
        .then(function () { cerrar(); if (window.__pzRecargar) window.__pzRecargar(); })
        .catch(function (e) { error.textContent = e.message || 'No se pudo guardar. Intenta de nuevo.'; guardar.disabled = false; });
    }
    var chips = actual ? el('div', { class: 'pz-obj-chips', role: 'group', 'aria-label': 'Sugerencias' },
      [5, 10, 15, 20].map(function (pct) {
        var v = Math.floor(actual * (1 - pct / 100));
        return el('button', { type: 'button', class: 'pz-obj-chip', text: '−' + pct + ' % · ' + soles(v),
          onclick: function () { input.value = String(v); input.focus(); } });
      })) : null;
    var form = el('form', { class: 'pz-obj-caja', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pz-obj-titulo',
      onsubmit: function (ev) {
        ev.preventDefault();
        var v = Number(String(input.value).replace(',', '.'));
        if (!input.value || !(v > 0)) { error.textContent = 'Escribe un precio mayor que cero.'; input.focus(); return; }
        if (actual && v >= actual) { error.textContent = 'Elige un precio menor al actual (' + soles(actual) + ') para que el aviso tenga sentido.'; input.focus(); return; }
        enviar(v);
      } }, [
      el('h2', { id: 'pz-obj-titulo', class: 'pz-obj-titulo', text: 'Avísame cuando baje' }),
      el('p', { class: 'pz-obj-prod', text: p.title + (actual ? ' · hoy ' + soles(actual) : '') }),
      chips,
      el('label', { for: 'pz-obj-precio', class: 'pz-obj-label', text: 'Tu precio objetivo (S/)' }),
      input,
      error,
      el('div', { class: 'pz-obj-acciones' }, [
        p.targetPrice != null ? el('button', { type: 'button', class: 'pz-obj-quitar', text: 'Quitar objetivo', onclick: function () { enviar(null); } }) : null,
        el('button', { type: 'button', class: 'pz-obj-cancelar', text: 'Cancelar', onclick: cerrar }),
        guardar,
      ]),
    ]);
    var fondo = el('div', { class: 'pz-obj-fondo', onclick: function (ev) { if (ev.target === fondo) cerrar(); } }, [form]);
    var tecla = function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } };
    document.addEventListener('keydown', tecla, true);
    abierto = { fondo: fondo, tecla: tecla, volver: document.activeElement };
    document.body.appendChild(fondo);
    setTimeout(function () { input.focus(); }, 30);
  }
  window.__pzObjetivo = { abrir: abrir, cerrar: cerrar };
})();
