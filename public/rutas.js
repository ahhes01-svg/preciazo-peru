// Cada sección tiene su propia dirección, sin recargar la página:
//   /                          Comparar (y /?q=… para una búsqueda)
//   /descuentos                Descuentos (categorias.js agrega /<categoría>/<subcategoría>)
//   /monitoreados              Monitoreados
//   /cupones                   Cupones
// Las secciones siguen siendo pestañas de la misma página: este archivo sincroniza la dirección
// con la pestaña activa (al hacer clic en el menú, con «atrás» / «adelante» y al abrir un enlace).
(function () {
  'use strict';
  var RUTAS = { comparar: '/', conectores: '/descuentos', monitoreo: '/monitoreados', cupones: '/cupones' };
  var TITULOS = {
    comparar: 'Preciazo Perú',
    conectores: 'Descuentos de hoy en tiendas del Perú | Preciazo',
    monitoreo: 'Productos monitoreados | Preciazo',
    cupones: 'Cupones de descuento en tiendas del Perú | Preciazo',
  };

  // Direcciones antiguas (?seccion=descuentos&cat=…) pasan a la nueva forma sin perder filtros.
  (function migrar() {
    var q = new URLSearchParams(location.search);
    var sec = q.get('seccion');
    if (location.pathname !== '/' || !(sec || q.get('cat'))) return;
    var destino = null;
    if (sec === 'descuentos' || sec === 'categorias' || q.get('cat')) {
      var cat = /^[a-z0-9-]+\/[a-z0-9-]+$/.test(q.get('cat') || '') ? '/' + q.get('cat') : '';
      destino = '/descuentos' + cat;
      q.delete('cat');
    } else if (sec === 'monitoreados' || sec === 'monitoreo') destino = '/monitoreados';
    else if (sec === 'cupones') destino = '/cupones';
    if (!destino) return;
    q.delete('seccion');
    var s = q.toString().replace(/%2C/g, ',');
    history.replaceState(history.state, '', destino + (s ? '?' + s : '') + location.hash);
  })();

  function seccionDeRuta(p) {
    p = p.replace(/\/+$/, '') || '/';
    if (p === '/descuentos' || p.indexOf('/descuentos/') === 0) return 'conectores';
    if (p === '/monitoreados') return 'monitoreo';
    if (p === '/cupones') return 'cupones';
    return 'comparar';
  }
  function activa() {
    var cur = document.querySelector('#main-navigation [data-nav][aria-current="page"]');
    return cur ? cur.getAttribute('data-nav') : null;
  }
  function listo(btn) {
    return btn && Object.keys(btn).some(function (k) { return k.indexOf('__reactProps') === 0; });
  }
  function boton(sec) { return document.querySelector('#main-navigation [data-nav="' + sec + '"]') || document.querySelector('[data-nav="' + sec + '"]'); }

  function titulo(sec) { if (TITULOS[sec] && sec !== 'conectores') document.title = TITULOS[sec]; else if (sec === 'conectores' && !/\| Preciazo$/.test(document.title)) document.title = TITULOS.conectores; }

  // Muestra la pestaña que pide la dirección (al cargar y con «atrás» / «adelante»).
  var siguiendo = false;
  function abrirSegunRuta() {
    var sec = seccionDeRuta(location.pathname);
    var act = activa();
    if (act === sec) { titulo(sec); return true; }
    var b = boton(sec);
    if (!listo(b)) return false;
    siguiendo = true;
    b.click();
    setTimeout(function () { siguiendo = false; }, 50);
    titulo(sec);
    return true;
  }

  // Al cambiar de pestaña desde el menú, la dirección pasa a la de esa sección (un paso en el
  // historial). Descuentos completa su dirección con la categoría (categorias.js).
  var anterior = null;
  function alCambiar() {
    var act = activa();
    if (!act || act === anterior) return;
    anterior = act;
    titulo(act);
    if (siguiendo) return;
    if (seccionDeRuta(location.pathname) === act) return;
    var destino = RUTAS[act] || '/';
    history.pushState({ pzSeccion: act }, '', destino);
    window.scrollTo(0, 0);
  }

  // Al cargar, la app puede volver a Comparar justo después de hidratarse: se insiste hasta que
  // la pestaña pedida quede activa durante medio segundo seguido.
  var intentos = 0, estable = 0;
  var inicio = setInterval(function () {
    var ok = seccionDeRuta(location.pathname) === activa();
    if (!ok) { estable = 0; abrirSegunRuta(); } else estable++;
    if (estable >= 5 || ++intentos > 300) {
      clearInterval(inicio);
      anterior = activa();
      new MutationObserver(alCambiar).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
    }
  }, 100);

  window.addEventListener('pz-popstate', abrirSegunRuta);

  window.__pzRutas = { seccionDeRuta: seccionDeRuta };
})();
