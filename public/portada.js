// Portada: "Lo más buscado" y "Comparados hoy" con comparaciones reales del motor.
//
// Vive fuera del frontend compilado: inserta un bloque propio después del titular y no toca los
// nodos de React. Si algo falla, la página funciona igual que antes. Solo se muestra sin búsqueda;
// al buscar (la página pone ?q= en la URL) se oculta, igual que los filtros vacíos de la portada.
(function () {
  'use strict';

  // Comparaciones destacadas: búsquedas específicas (con capacidad) para que "desde" compare el
  // mismo producto entre tiendas. `name` es lo que se muestra; `q` lo que se busca.
  var FEATURED = [
    { q: 'iphone 17 pro max 256gb', name: 'iPhone 17 Pro Max', detail: '256 GB' },
    { q: 'nintendo switch 2', name: 'Nintendo Switch 2', detail: 'Consola' },
    { q: 'airpods pro 3', name: 'AirPods Pro 3', detail: 'Audífonos' },
    { q: 'ps5 slim', name: 'PlayStation 5 Slim', detail: 'Consola' },
    { q: 'iphone 17 256gb', name: 'iPhone 17', detail: '256 GB' },
    { q: 'televisor lg 55', name: 'Televisor LG 55"', detail: 'Smart TV 4K' },
  ];
  var POPULAR = ['iPhone 17 Pro', 'Galaxy S25 Ultra', 'PlayStation 5', 'Laptop 16 GB RAM', 'Televisor 65"', 'Refrigeradora', 'Freidora de aire'];
  // Tiendas con fotos de producto limpias (sin banners): se prefieren para la imagen de la tarjeta.
  var CLEAN_IMAGES = ['ishop', 'mac-center', 'coolbox', 'falabella', 'sodimac', 'oechsle', 'promart', 'plaza-vea', 'hiraoka'];

  var root = document.documentElement;
  var hasQuery = function () { return Boolean(new URLSearchParams(location.search).get('q')); };
  var sync = function () {
    if (hasQuery()) root.setAttribute('data-busqueda', '1'); else root.removeAttribute('data-busqueda');
    markEmptyResults();
  };

  // El frontend escribe ?q= con history.replaceState al buscar: se escucha para ocultar la portada.
  ['pushState', 'replaceState'].forEach(function (m) {
    var orig = history[m];
    history[m] = function () { var r = orig.apply(this, arguments); setTimeout(sync, 0); return r; };
  });
  window.addEventListener('popstate', sync);

  function soles(n) {
    return 'S/ ' + Number(n).toLocaleString('es-PE', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); });
    (children || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function searchUrl(q) { return '/?q=' + encodeURIComponent(q); }

  // Resumen honesto de una comparación: mejor precio, tiendas y ahorro frente al precio típico
  // (mediana del mejor precio de cada tienda), no frente al extremo más caro.
  function summarize(data) {
    var offers = (data.results || []).filter(function (r) { return r.kind === 'product' && r.tier === 'exact' && r.priceVerified && r.price > 0; });
    if (!offers.length) return null;
    var byStore = {};
    offers.forEach(function (r) { if (!byStore[r.storeId] || r.price < byStore[r.storeId].price) byStore[r.storeId] = r; });
    var perStore = Object.keys(byStore).map(function (k) { return byStore[k]; }).sort(function (a, b) { return a.price - b.price; });
    if (perStore.length < 2) return null;
    var best = perStore[0];
    var mid = Math.floor(perStore.length / 2);
    var median = perStore.length % 2 ? perStore[mid].price : (perStore[mid - 1].price + perStore[mid].price) / 2;
    var img = null;
    for (var i = 0; i < CLEAN_IMAGES.length && !img; i++) {
      var hit = offers.find(function (r) { return r.storeId === CLEAN_IMAGES[i] && r.imageUrl; });
      if (hit) img = hit.imageUrl;
    }
    return { best: best, stores: perStore.length, saving: Math.max(0, Math.round(median - best.price)), image: img || best.imageUrl };
  }

  function tile(item) {
    var a = el('a', { class: 'pz-tile', href: searchUrl(item.q), 'aria-busy': 'true' });
    a.appendChild(el('div', { class: 'pz-tile-media' }));
    a.appendChild(el('div', { class: 'pz-tile-body' }, [
      el('h3', { class: 'pz-tile-name', text: item.name }),
      el('p', { class: 'pz-tile-detail', text: item.detail }),
      el('p', { class: 'pz-tile-price', text: 'Consultando tiendas…' }),
      el('p', { class: 'pz-tile-meta', text: ' ' }),
      el('span', { class: 'pz-tile-link', text: 'Comparar precios' }),
    ]));
    return a;
  }

  function fill(node, item, s) {
    node.removeAttribute('aria-busy');
    var media = node.querySelector('.pz-tile-media');
    if (s.image) {
      var img = el('img', { src: s.image, alt: item.name, loading: 'lazy', decoding: 'async', width: '320', height: '320' });
      img.onerror = function () { img.remove(); };
      media.appendChild(img);
    }
    node.querySelector('.pz-tile-price').textContent = 'Desde ' + soles(s.best.price);
    var meta = s.stores + ' tiendas · mejor precio en ' + s.best.store;
    node.querySelector('.pz-tile-meta').textContent = meta;
    if (s.saving >= 20) {
      node.querySelector('.pz-tile-body').insertBefore(
        el('p', { class: 'pz-tile-saving', text: soles(s.saving) + ' menos que el precio típico' }),
        node.querySelector('.pz-tile-link'));
    }
    node.setAttribute('aria-label', item.name + ', desde ' + soles(s.best.price) + ' en ' + s.stores + ' tiendas. Comparar precios');
  }

  function build() {
    var wrap = el('div', { id: 'pz-portada', 'aria-label': 'Sugerencias para empezar' });

    var chips = el('nav', { class: 'pz-popular', 'aria-label': 'Lo más buscado' }, [el('span', { class: 'pz-popular-label', text: 'Lo más buscado' })]);
    POPULAR.forEach(function (q) { chips.appendChild(el('a', { class: 'pz-chip', href: searchUrl(q), text: q })); });
    wrap.appendChild(chips);

    var head = el('div', { class: 'pz-section-head' }, [
      el('h2', { class: 'pz-section-title', text: 'Comparados hoy' }),
      el('p', { class: 'pz-section-sub', text: 'Precios publicados ahora mismo por las tiendas peruanas, para el mismo modelo.' }),
    ]);
    wrap.appendChild(head);

    var grid = el('div', { class: 'pz-grid' });
    var nodes = FEATURED.map(function (item) { var t = tile(item); grid.appendChild(t); return t; });
    wrap.appendChild(grid);

    // Dos consultas a la vez para no saturar el servidor; las tarjetas se llenan a medida que llegan.
    var queue = FEATURED.map(function (item, i) { return i; });
    function next() {
      var i = queue.shift();
      if (i === undefined) return;
      fetch('/api/search?q=' + encodeURIComponent(FEATURED[i].q) + '&warm=popular')
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          var s = data && summarize(data);
          if (s) fill(nodes[i], FEATURED[i], s);
          else nodes[i].remove();   // sin comparación sólida: no se muestra una tarjeta a medias
        })
        .catch(function () { nodes[i].remove(); })
        .then(next);
    }
    next(); next();
    return wrap;
  }

  // Oculta en la portada el bloque de resultados vacío (filtros sin búsqueda).
  function markEmptyResults() {
    var h = Array.prototype.find.call(document.querySelectorAll('main h2'), function (x) { return /Resultados de comparación/.test(x.textContent); });
    var section = h && h.closest('section');
    if (!section) return;
    if (hasQuery()) section.removeAttribute('data-pz-vacio'); else section.setAttribute('data-pz-vacio', '1');
  }

  // React "hidrata" el HTML ya dibujado: si se toca el DOM antes, React lo considera distinto,
  // vuelve a dibujar todo (error #418) y borra lo insertado. Se espera a que React tome el control.
  function hydrated(node) {
    return Object.keys(node).some(function (k) { return k.indexOf('__reactFiber') === 0; });
  }
  function heroSection() {
    return Array.prototype.find.call(document.querySelectorAll('main section'), function (s) { return s.querySelector('h1'); });
  }
  function mount() {
    var hero = heroSection();
    if (!hero || !hero.parentNode || !hydrated(hero)) return false;
    if (!document.getElementById('pz-portada')) hero.parentNode.insertBefore(build(), hero.nextSibling);
    sync();
    return true;
  }

  var started = false;
  function start() {
    if (started) return;
    started = true;
    // Si React vuelve a dibujar la portada o la sección de resultados, se vuelve a montar/marcar.
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () {
        pending = false;
        if (!document.getElementById('pz-portada')) mount(); else markEmptyResults();
      });
    }).observe(document.body, { childList: true, subtree: true });
  }

  var tries = 0;
  var timer = setInterval(function () {
    if (mount()) { clearInterval(timer); start(); } else if (++tries > 150) clearInterval(timer);
  }, 100);
})();
