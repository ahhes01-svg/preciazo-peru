// Avisos de precio dentro de «Monitoreados» (antes había una sección «Alertas» aparte).
// El bundle de React llama a window.__pzAlertas (parches en scripts/patch-frontend.js):
// - nuevas(alertas): las que llegaron después de la última visita a Monitoreados; arma las
//   etiquetas de los productos (siguen a la vista hasta recargar, aunque ya estén marcadas).
// - badge(alertas): número para el menú (0 = sin número); se limpia al abrir Monitoreados.
// - marcar(): se llama al abrir Monitoreados; guarda la hora de la visita.
// - etiqueta(id): texto corto para la tarjeta del producto con un aviso nuevo.
// «Atrás» / «adelante» entre secciones (/descuentos, /monitoreados, /cupones): son la misma
// página, así que el enrutador de la app no debe volver a cargarla (la regresaría a Comparar).
// Este archivo carga antes que la app y escucha en captura: en esas direcciones detiene el evento
// para la app y avisa a nuestros scripts con «pz-popstate» (siempre, en cualquier dirección).
(function () {
  window.addEventListener('popstate', function (e) {
    var propia = /^\/(descuentos|monitoreados|cupones)(\/|$)/.test(location.pathname);
    if (propia) e.stopImmediatePropagation();
    setTimeout(function () { window.dispatchEvent(new CustomEvent('pz-popstate', { detail: { propia: propia } })); }, 0);
  }, true);
})();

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
  // nuevo: se abre sola justo después de guardar un producto; es opcional («Ahora no» = cualquier bajada).
  function abrir(p, opc) {
    cerrar();
    var nuevo = !!(opc && opc.nuevo);
    var actual = p.currentPrice != null ? Number(p.currentPrice) : null;
    var input = el('input', { type: 'number', inputmode: 'decimal', min: '1', step: '0.01', id: 'pz-obj-precio',
      class: 'pz-obj-input', placeholder: actual ? String(Math.round(actual * 0.9)) : 'Ej.: 999' });
    if (p.targetPrice != null) input.value = String(p.targetPrice);
    var error = el('p', { class: 'pz-obj-error', role: 'alert' });
    var guardar = el('button', { type: 'submit', class: 'pz-obj-guardar', text: nuevo ? 'Listo' : 'Guardar' });
    function enviar(valor) {
      error.textContent = '';
      guardar.disabled = true;
      fetch('/api/products?id=' + encodeURIComponent(p.id), {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetPrice: valor }),
      }).then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || 'No se pudo guardar.'); }); })
        .then(function () { cerrar(); if (window.__pzRecargar) window.__pzRecargar(); })
        .catch(function (e) { error.textContent = e.message || 'No se pudo guardar. Intenta de nuevo.'; guardar.disabled = false; });
    }
    var botones = [];
    function marcar(b) { botones.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); }
    if (nuevo) {
      var cualquiera = el('button', { type: 'button', class: 'pz-obj-chip', 'aria-pressed': 'true', text: 'Cualquier bajada',
        onclick: function () { input.value = ''; marcar(cualquiera); } });
      botones.push(cualquiera);
    }
    if (actual) [5, 10, 20].concat(nuevo ? [] : [15]).sort(function (a, b) { return a - b; }).forEach(function (pct) {
      var v = Math.floor(actual * (1 - pct / 100));
      var b = el('button', { type: 'button', class: 'pz-obj-chip', 'aria-pressed': 'false', text: '−' + pct + ' % · ' + soles(v),
        onclick: function () { input.value = String(v); marcar(b); if (!nuevo) input.focus(); } });
      botones.push(b);
    });
    input.addEventListener('input', function () { marcar(null); });
    var chips = botones.length ? el('div', { class: 'pz-obj-chips', role: 'group', 'aria-label': 'Sugerencias' }, botones) : null;
    var min = p.historicalMin != null ? Number(p.historicalMin) : null;
    var pista = min && actual && min < actual ? el('p', { class: 'pz-obj-pista', text: 'El más bajo que vimos: ' + soles(min) }) : null;
    var form = el('form', { class: 'pz-obj-caja', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pz-obj-titulo',
      onsubmit: function (ev) {
        ev.preventDefault();
        var v = Number(String(input.value).replace(',', '.'));
        if (nuevo && !input.value) { cerrar(); return; }
        if (!input.value || !(v > 0)) { error.textContent = 'Escribe un precio mayor que cero.'; input.focus(); return; }
        if (actual && v >= actual) { error.textContent = 'Elige un precio menor al actual (' + soles(actual) + ') para que el aviso tenga sentido.'; input.focus(); return; }
        enviar(v);
      } }, [
      nuevo ? el('p', { class: 'pz-obj-listo', text: '✓ Guardado en Monitoreados' }) : null,
      el('h2', { id: 'pz-obj-titulo', class: 'pz-obj-titulo', text: nuevo ? '¿A qué precio quieres que te avisemos?' : 'Avísame cuando baje' }),
      el('p', { class: 'pz-obj-prod', text: p.title + (actual ? ' · hoy ' + soles(actual) : '') }),
      chips,
      el('label', { for: 'pz-obj-precio', class: 'pz-obj-label', text: nuevo ? 'O escribe tu precio (S/)' : 'Tu precio objetivo (S/)' }),
      input,
      pista,
      error,
      el('div', { class: 'pz-obj-acciones' }, [
        p.targetPrice != null ? el('button', { type: 'button', class: 'pz-obj-quitar', text: 'Quitar objetivo', onclick: function () { enviar(null); } }) : null,
        el('button', { type: 'button', class: 'pz-obj-cancelar', text: nuevo ? 'Ahora no' : 'Cancelar', onclick: cerrar }),
        guardar,
      ]),
    ]);
    var fondo = el('div', { class: 'pz-obj-fondo', onclick: function (ev) { if (ev.target === fondo) cerrar(); } }, [form]);
    var tecla = function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } };
    document.addEventListener('keydown', tecla, true);
    abierto = { fondo: fondo, tecla: tecla, volver: document.activeElement };
    document.body.appendChild(fondo);
    setTimeout(function () { (nuevo && botones[0] ? botones[0] : input).focus(); }, 30);
  }
  window.__pzObjetivo = { abrir: abrir, cerrar: cerrar };

  // «Revisado hace 2 h»: más corto y claro que la fecha completa (que queda en el title).
  window.__pzHace = function (iso) {
    var t = Date.parse(iso); if (isNaN(t)) return '';
    var min = Math.round((Date.now() - t) / 60000);
    if (min < 2) return 'Revisado recién';
    if (min < 60) return 'Revisado hace ' + min + ' min';
    var h = Math.round(min / 60);
    if (h < 24) return 'Revisado hace ' + h + ' h';
    var d = Math.round(h / 24);
    return d === 1 ? 'Revisado ayer' : 'Revisado hace ' + d + ' días';
  };

  // Confirmación al dejar de monitorear: misma ventana que el objetivo, con el nombre del producto.
  // Devuelve una promesa: true si confirma, false si cancela (Esc, clic fuera o «Cancelar»).
  window.__pzConfirmarQuitar = function (p) {
    return new Promise(function (resolver) {
      cerrar();
      var listo = false;
      function fin(v) {
        if (listo) return; listo = true;
        abierto && abierto.fondo === fondo ? cerrar() : fondo.remove();
        resolver(v);
      }
      var cancelar = el('button', { type: 'button', class: 'pz-obj-cancelar', text: 'Cancelar', onclick: function () { fin(false); } });
      var quitar = el('button', { type: 'button', class: 'pz-obj-peligro', text: 'Dejar de monitorear', onclick: function () { fin(true); } });
      var caja = el('div', { class: 'pz-obj-caja pz-quitar', role: 'alertdialog', 'aria-modal': 'true',
        'aria-labelledby': 'pz-quitar-titulo', 'aria-describedby': 'pz-quitar-texto' }, [
        el('div', { class: 'pz-quitar-cab' }, [
          p && p.imageUrl ? el('img', { src: p.imageUrl, alt: '', class: 'pz-quitar-img' }) : null,
          el('div', {}, [
            el('h2', { id: 'pz-quitar-titulo', class: 'pz-obj-titulo', text: '¿Dejar de monitorear?' }),
            p && p.title ? el('p', { class: 'pz-quitar-prod', text: p.title }) : null,
          ]),
        ]),
        el('p', { id: 'pz-quitar-texto', class: 'pz-quitar-texto', text: 'Ya no te avisaremos cuando baje y se borrará su historial de precios.' }),
        el('div', { class: 'pz-obj-acciones' }, [cancelar, quitar]),
      ]);
      var fondo = el('div', { class: 'pz-obj-fondo', onclick: function (ev) { if (ev.target === fondo) fin(false); } }, [caja]);
      var tecla = function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); fin(false); } };
      document.addEventListener('keydown', tecla, true);
      abierto = { fondo: fondo, tecla: tecla, volver: document.activeElement };
      document.body.appendChild(fondo);
      setTimeout(function () { cancelar.focus(); }, 30);
    });
  };
})();

// Comparar desde Descuentos (?q=…&ver=tienda:id): la búsqueda de ese texto pide también el producto
// elegido, para que aparezca aunque la tienda lo liste más abajo de sus primeros resultados.
window.__pzIncluir = function (q) {
  try {
    var sp = new URLSearchParams(location.search);
    var ver = sp.get('ver') || '';
    if (!/^[a-z0-9-]{2,30}:\d{1,15}$/.test(ver)) return '';
    if (String(sp.get('q') || '').trim().toLowerCase() !== String(q || '').trim().toLowerCase()) return '';
    return '&incluir=' + encodeURIComponent(ver);
  } catch (e) { return ''; }
};
