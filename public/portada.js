// Portada de Preciazo: sugerencias, garantías, comparación en vivo, categorías y carrusel
// "Comparados hoy", con datos reales del motor.
//
// Vive fuera del frontend compilado: inserta un bloque propio después del encabezado, cuando React
// ya hidrató la página, y no toca sus nodos. Si algo falla, la página funciona igual que antes.
// Solo se muestra sin búsqueda; al buscar (la página pone ?q= en la URL) se oculta, igual que los
// filtros vacíos de la portada.
(function () {
  'use strict';

  // ───────────── Contenido ─────────────
  // Comparaciones destacadas: búsquedas específicas (con capacidad) para que "desde" compare el
  // mismo producto entre tiendas. La primera es la comparación en vivo del encabezado.
  var FEATURED = [
    { q: 'iphone 17 pro max 256gb', name: 'iPhone 17 Pro Max', detail: '256 GB' },
    { q: 'nintendo switch 2', name: 'Nintendo Switch 2', detail: 'Consola' },
    { q: 'airpods pro 3', name: 'AirPods Pro 3', detail: 'Audífonos' },
    { q: 'galaxy s25 ultra', name: 'Galaxy S25 Ultra', detail: 'Samsung', imageFrom: ['falabella', 'sodimac'] },
    { q: 'ps5 slim', name: 'PlayStation 5 Slim', detail: 'Consola' },
    { q: 'iphone 17 256gb', name: 'iPhone 17', detail: '256 GB' },
    { q: 'televisor lg 55', name: 'Televisor LG 55"', detail: 'Smart TV 4K' },
    { q: 'galaxy a56', name: 'Galaxy A56', detail: 'Samsung' },
    { q: 'macbook air m4', name: 'MacBook Air M4', detail: 'Apple' },
  ];
  var POPULAR = ['iPhone 17 Pro', 'Galaxy S25 Ultra', 'PlayStation 5', 'Laptop 16 GB RAM', 'Televisor 65"', 'Refrigeradora', 'Freidora de aire'];

  // Íconos de línea propios (24×24, trazo 1.6), uno por categoría.
  var ICONS = {
    phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
    laptop: '<rect x="4.5" y="5" width="15" height="10" rx="1.5"/><path d="M2.5 18.5h19"/>',
    tablet: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M11 18h2"/>',
    tv: '<rect x="2.5" y="4.5" width="19" height="12.5" rx="1.8"/><path d="M8 20.5h8M12 17v3.5"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.6"/>',
    gamepad: '<path d="M7 8h10a4.5 4.5 0 0 1 4.4 5.5l-.8 3.6a2 2 0 0 1-3.5.8L15.3 16H8.7l-1.8 1.9a2 2 0 0 1-3.5-.8l-.8-3.6A4.5 4.5 0 0 1 7 8Z"/><path d="M8 11v3M6.5 12.5h3"/><circle cx="16" cy="12" r=".6" fill="currentColor"/><circle cx="17.6" cy="13.6" r=".6" fill="currentColor"/>',
    watch: '<rect x="6.5" y="6" width="11" height="12" rx="3"/><path d="M9 6l.6-3.5h4.8L15 6M9 18l.6 3.5h4.8L15 18M12 9.5V12l1.6 1"/>',
    fridge: '<rect x="5.5" y="2.5" width="13" height="19" rx="2"/><path d="M5.5 9.5h13M8.5 5.5v2M8.5 12.5v3"/>',
    washer: '<rect x="4" y="2.5" width="16" height="19" rx="2"/><circle cx="12" cy="13.5" r="4.5"/><path d="M7 6h2M15.5 6h1"/>',
    airfryer: '<path d="M6 6.5A3.5 3.5 0 0 1 9.5 3h5A3.5 3.5 0 0 1 18 6.5V18a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3Z"/><path d="M6 10.5h12M9.5 14.5h5"/>',
    store: '<path d="M3.5 9.5 5 4.5h14l1.5 5"/><path d="M3.5 9.5a2.8 2.8 0 0 0 5.7 0 2.8 2.8 0 0 0 5.6 0 2.8 2.8 0 0 0 5.7 0"/><path d="M5 12v8.5h14V12M10 20.5v-5h4v5"/>',
    match: '<rect x="3" y="4" width="7.5" height="16" rx="2"/><rect x="13.5" y="4" width="7.5" height="16" rx="2"/><path d="M6 15.5l1.2 1.2L9.5 14M16.5 15.5l1.2 1.2L20 14"/>',
    shield: '<path d="M12 2.8 4.5 5.6v5.6c0 4.6 3.1 8.3 7.5 10 4.4-1.7 7.5-5.4 7.5-10V5.6Z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>',
    chevronLeft: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    chevronRight: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  };
  var CATEGORIES = [
    { label: 'Celulares', q: 'celular', icon: 'phone' },
    { label: 'Laptops', q: 'laptop', icon: 'laptop' },
    { label: 'Tablets', q: 'tablet', icon: 'tablet' },
    { label: 'Televisores', q: 'televisor', icon: 'tv' },
    { label: 'Audífonos', q: 'audifonos', icon: 'headphones' },
    { label: 'Consolas', q: 'consola', icon: 'gamepad' },
    { label: 'Smartwatch', q: 'smartwatch', icon: 'watch' },
    { label: 'Refrigeradoras', q: 'refrigeradora', icon: 'fridge' },
    { label: 'Lavadoras', q: 'lavadora', icon: 'washer' },
    { label: 'Freidoras de aire', q: 'freidora de aire', icon: 'airfryer' },
  ];
  var TRUST = [
    { icon: 'store', text: 'Consultamos las tiendas a la vez, en segundos' },
    { icon: 'match', text: 'Solo el mismo modelo y capacidad' },
    { icon: 'shield', text: 'Cada precio con su tienda de origen' },
  ];
  // Tiendas con fotos de producto limpias (sin banners): se prefieren para las imágenes.
  var CLEAN_IMAGES = ['ishop', 'mac-center', 'coolbox', 'falabella', 'sodimac', 'oechsle', 'promart', 'plaza-vea', 'hiraoka'];

  // ───────────── Utilidades ─────────────
  var root = document.documentElement;
  var hasQuery = function () { return Boolean(new URLSearchParams(location.search).get('q')); };
  function sync() {
    if (hasQuery()) root.setAttribute('data-busqueda', '1'); else root.removeAttribute('data-busqueda');
    markEmptyResults();
  }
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
  function icon(name, cls) {
    var span = el('span', { class: cls || 'pz-icon', 'aria-hidden': 'true' });
    span.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>';
    return span;
  }
  function searchUrl(q) { return '/?q=' + encodeURIComponent(q); }

  // Una consulta por búsqueda destacada (la comparación en vivo y su tarjeta comparten resultado);
  // como máximo 3 a la vez para no saturar el servidor.
  var cache = {};
  var running = 0; var waiting = [];
  function load(q) {
    if (!cache[q]) {
      cache[q] = new Promise(function (resolve) {
        var go = function () {
          running++;
          fetch('/api/search?q=' + encodeURIComponent(q) + '&warm=popular')
            .then(function (r) { return r.ok ? r.json() : null; })
            .catch(function () { return null; })
            .then(function (d) { running--; resolve(d); var n = waiting.shift(); if (n) n(); });
        };
        if (running < 3) go(); else waiting.push(go);
      });
    }
    return cache[q];
  }

  // Resumen honesto: mejor precio por tienda, ordenado; ahorro frente al precio típico (mediana
  // del mejor precio de cada tienda), no frente al extremo más caro.
  function summarize(data, prefer) {
    var offers = ((data && data.results) || []).filter(function (r) { return r.kind === 'product' && r.tier === 'exact' && r.priceVerified && r.price > 0; });
    if (!offers.length) return null;
    var byStore = {};
    offers.forEach(function (r) { if (!byStore[r.storeId] || r.price < byStore[r.storeId].price) byStore[r.storeId] = r; });
    var perStore = Object.keys(byStore).map(function (k) { return byStore[k]; }).sort(function (a, b) { return a.price - b.price; });
    if (perStore.length < 2) return null;
    var mid = Math.floor(perStore.length / 2);
    var median = perStore.length % 2 ? perStore[mid].price : (perStore[mid - 1].price + perStore[mid].price) / 2;
    var img = null;
    var order = (prefer || []).concat(CLEAN_IMAGES);
    for (var i = 0; i < order.length && !img; i++) {
      var hit = offers.find(function (r) { return r.storeId === order[i] && r.imageUrl; });
      if (hit) img = hit.imageUrl;
    }
    return { best: perStore[0], perStore: perStore, stores: perStore.length, saving: Math.max(0, Math.round(median - perStore[0].price)), image: img || perStore[0].imageUrl };
  }
  function productImage(src, alt, eager) {
    var img = el('img', { src: src, alt: alt, loading: eager ? 'eager' : 'lazy', decoding: 'async', width: '320', height: '320' });
    img.onerror = function () { img.remove(); };
    return img;
  }

  // ───────────── Piezas ─────────────
  function popular() {
    var nav = el('nav', { class: 'pz-popular', 'aria-label': 'Lo más buscado' }, [el('span', { class: 'pz-popular-label', text: 'Lo más buscado' })]);
    POPULAR.forEach(function (q) { nav.appendChild(el('a', { class: 'pz-chip', href: searchUrl(q), text: q })); });
    return nav;
  }

  function trust() {
    var ul = el('ul', { class: 'pz-trust', 'aria-label': 'Cómo comparamos' });
    TRUST.forEach(function (t) { ul.appendChild(el('li', {}, [icon(t.icon, 'pz-trust-icon'), el('span', { text: t.text })])); });
    return ul;
  }

  // Comparación en vivo: la foto del producto y sus tiendas ordenadas por precio, con barras.
  function showcase() {
    var item = FEATURED[0];
    var box = el('section', { class: 'pz-live', 'aria-busy': 'true', 'aria-label': 'Comparación en vivo: ' + item.name });
    var media = el('div', { class: 'pz-live-media' });
    var status = el('span', { text: 'Consultando tiendas…' });
    var list = el('ol', { class: 'pz-live-list' });
    for (var k = 0; k < 5; k++) list.appendChild(el('li', { class: 'pz-live-row is-placeholder', 'aria-hidden': 'true' }));
    var body = el('div', { class: 'pz-live-body' }, [
      el('p', { class: 'pz-live-status' }, [el('span', { class: 'pz-live-dot', 'aria-hidden': 'true' }), status]),
      el('h2', { class: 'pz-live-title', text: item.name + ' ' + item.detail }),
      list,
    ]);
    box.appendChild(media); box.appendChild(body);
    load(item.q).then(function (data) {
      var s = summarize(data, item.imageFrom);
      if (!s) { box.remove(); return; }
      box.removeAttribute('aria-busy');
      if (s.image) media.appendChild(productImage(s.image, item.name, true));
      status.textContent = 'En vivo · ' + s.stores + ' tiendas consultadas ahora';
      list.textContent = '';
      var shown = s.perStore.slice(0, 5);
      var max = shown[shown.length - 1].price;
      var min = shown[0].price;
      shown.forEach(function (r, i) {
        // La barra crece con lo que cuesta cada tienda frente al mejor precio.
        var width = max === min ? 100 : 35 + 65 * ((r.price - min) / (max - min));
        var row = el('li', { class: 'pz-live-row' + (i === 0 ? ' is-best' : '') }, [
          el('span', { class: 'pz-live-store' }, [
            el('span', { class: 'pz-live-store-name', text: r.store }),
            i === 0 ? el('span', { class: 'pz-live-tag', text: 'Mejor precio' }) : null,
          ]),
          el('span', { class: 'pz-live-bar', 'aria-hidden': 'true' }, [el('span', { style: 'width:' + width.toFixed(1) + '%' })]),
          el('span', { class: 'pz-live-price', text: soles(r.price) }),
        ]);
        list.appendChild(row);
      });
      body.appendChild(el('div', { class: 'pz-live-foot' }, [
        s.saving >= 20 ? el('p', { class: 'pz-live-saving', text: 'El mejor precio está ' + soles(s.saving) + ' por debajo del precio típico.' }) : null,
        el('a', { class: 'pz-live-cta', href: searchUrl(item.q), text: s.stores > shown.length ? 'Ver las ' + s.stores + ' tiendas' : 'Ver la comparación' }),
      ]));
    });
    return box;
  }

  function categories() {
    var sec = el('section', { class: 'pz-block', 'aria-labelledby': 'pz-cat-title' }, [
      el('div', { class: 'pz-section-head' }, [el('h2', { class: 'pz-section-title', id: 'pz-cat-title', text: 'Explora por categoría' })]),
    ]);
    var row = el('div', { class: 'pz-cats' });
    CATEGORIES.forEach(function (c) {
      row.appendChild(el('a', { class: 'pz-cat', href: searchUrl(c.q) }, [icon(c.icon, 'pz-cat-icon'), el('span', { class: 'pz-cat-label', text: c.label })]));
    });
    sec.appendChild(row);
    return sec;
  }

  function tile(item, onReady) {
    var a = el('a', { class: 'pz-tile', href: searchUrl(item.q), 'aria-busy': 'true' });
    a.appendChild(el('div', { class: 'pz-tile-media' }));
    a.appendChild(el('div', { class: 'pz-tile-body' }, [
      el('h3', { class: 'pz-tile-name', text: item.name }),
      el('p', { class: 'pz-tile-detail', text: item.detail }),
      el('p', { class: 'pz-tile-price', text: 'Consultando tiendas…' }),
      el('p', { class: 'pz-tile-meta', text: ' ' }),
      el('span', { class: 'pz-tile-link', text: 'Comparar precios' }),
    ]));
    load(item.q).then(function (data) {
      var s = summarize(data, item.imageFrom);
      if (!s) { a.remove(); onReady(); return; }   // sin comparación sólida: no se muestra
      a.removeAttribute('aria-busy');
      if (s.image) a.querySelector('.pz-tile-media').appendChild(productImage(s.image, item.name));
      a.querySelector('.pz-tile-price').textContent = 'Desde ' + soles(s.best.price);
      a.querySelector('.pz-tile-meta').textContent = s.stores + ' tiendas · mejor precio en ' + s.best.store;
      if (s.saving >= 20) a.querySelector('.pz-tile-body').insertBefore(el('p', { class: 'pz-tile-saving', text: soles(s.saving) + ' menos que el precio típico' }), a.querySelector('.pz-tile-link'));
      a.setAttribute('aria-label', item.name + ', desde ' + soles(s.best.price) + ' en ' + s.stores + ' tiendas. Comparar precios');
      onReady();
    });
    return a;
  }

  // Carrusel: se desliza con el dedo o el trackpad; en escritorio, flechas que avanzan una página.
  function featured() {
    var prev = el('button', { class: 'pz-arrow', type: 'button', 'aria-label': 'Ver anteriores', disabled: '' }, [icon('chevronLeft', 'pz-arrow-icon')]);
    var next = el('button', { class: 'pz-arrow', type: 'button', 'aria-label': 'Ver siguientes' }, [icon('chevronRight', 'pz-arrow-icon')]);
    var track = el('div', { class: 'pz-track', tabindex: '0', role: 'region', 'aria-label': 'Comparados hoy. Usa las flechas para ver más.' });
    var sec = el('section', { class: 'pz-block', 'aria-labelledby': 'pz-feat-title' }, [
      el('div', { class: 'pz-section-head pz-head-row' }, [
        el('div', {}, [
          el('h2', { class: 'pz-section-title', id: 'pz-feat-title', text: 'Comparados hoy' }),
          el('p', { class: 'pz-section-sub', text: 'Precios publicados ahora mismo por las tiendas peruanas, para el mismo modelo.' }),
        ]),
        el('div', { class: 'pz-arrows' }, [prev, next]),
      ]),
      track,
    ]);
    function update() {
      var max = track.scrollWidth - track.clientWidth - 2;
      if (track.scrollLeft <= 2) prev.setAttribute('disabled', ''); else prev.removeAttribute('disabled');
      if (track.scrollLeft >= max) next.setAttribute('disabled', ''); else next.removeAttribute('disabled');
    }
    function step(dir) {
      var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      track.scrollBy({ left: dir * track.clientWidth * 0.9, behavior: reduce ? 'auto' : 'smooth' });
    }
    prev.addEventListener('click', function () { step(-1); });
    next.addEventListener('click', function () { step(1); });
    track.addEventListener('scroll', function () { requestAnimationFrame(update); }, { passive: true });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });
    window.addEventListener('resize', update);
    FEATURED.forEach(function (item) { track.appendChild(tile(item, update)); });
    setTimeout(update, 0);
    return sec;
  }

  function build() {
    return el('div', { id: 'pz-portada' }, [
      el('div', { class: 'pz-hero-extra' }, [popular(), trust()]),
      showcase(),
      categories(),
      featured(),
    ]);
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
