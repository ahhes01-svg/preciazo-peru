// Portada de Preciazo: sugerencias, garantías, aviso de fechas, «Dónde se ahorra más hoy»
// (ranking de ahorro con datos reales del motor) y categorías.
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
  // Distintos de los productos de «Dónde se ahorra más hoy», para no repetir.
  var POPULAR = ['iPhone 17 Pro', 'Redmi Note 14 Pro', 'iPad 11', 'Xbox Series S', 'Smart TV 55"', 'Galaxy Tab S10', 'Parlante JBL'];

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
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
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
  // Un color por categoría, para el círculo del ícono (sólo decorativo; el texto da el nombre).
  var TINTS = {'phone': '#0071e3', 'laptop': '#5e5ce6', 'tablet': '#0a9d8f', 'tv': '#8e44ad', 'headphones': '#d63384', 'gamepad': '#e8590c', 'watch': '#e03131', 'fridge': '#0b8bb8', 'washer': '#3b5bdb', 'airfryer': '#c77700'};
  var TRUST = [
    { icon: 'store', text: 'Consultamos las tiendas a la vez, en segundos' },
    { icon: 'match', text: 'Solo el mismo modelo y capacidad' },
    { icon: 'shield', text: 'Cada precio con su tienda de origen' },
  ];
  // Fechas de compra en Perú. El aviso aparece 21 días antes de «inicio» y se va al terminar «fin».
  // Solo fechas confirmadas: el Cyber Wow 2027 se agrega cuando IAB Perú anuncie sus fechas
  // (en 2026 fueron 20–23 de abril, 13–16 de julio y 2–5 de noviembre).
  //   oferta: true → evento de descuentos (se muestra también mientras dura).
  var EVENTOS = [
    { id: 'navidad-2026', nombre: 'Navidad', inicio: '2026-12-25', fin: '2026-12-24', antes: 'Monitorea los regalos que quieres comprar y compra cuando bajen.', cta: 'Buscar un regalo' },
    { id: 'madre-2027', nombre: 'el Día de la Madre', inicio: '2027-05-09', fin: '2027-05-08', antes: 'Monitorea el regalo que tienes en mente y compra cuando baje.', cta: 'Buscar un regalo' },
    { id: 'padre-2027', nombre: 'el Día del Padre', inicio: '2027-06-20', fin: '2027-06-19', antes: 'Monitorea el regalo que tienes en mente y compra cuando baje.', cta: 'Buscar un regalo' },
    { id: 'fiestas-patrias-2027', nombre: 'Fiestas Patrias', inicio: '2027-07-28', fin: '2027-07-27', antes: 'Monitorea lo que quieres comprar y compra cuando baje.', cta: 'Buscar un producto' },
    { id: 'black-friday-2027', nombre: 'Black Friday', inicio: '2027-11-26', fin: '2027-11-29', oferta: true, antes: 'Monitorea lo que quieres comprar desde ya: así sabrás si el descuento es real.', durante: 'Compara antes de comprar: no todos los descuentos son reales.', cta: 'Buscar un producto' },
  ];

  // Tiendas con fotos de producto limpias (sin banners): se prefieren para las imágenes.
  var CLEAN_IMAGES = ['ishop', 'mac-center', 'coolbox', 'falabella', 'sodimac', 'oechsle', 'promart', 'plaza-vea', 'hiraoka'];

  // ───────────── Utilidades ─────────────
  var root = document.documentElement;
  var hasQuery = function () { return Boolean(new URLSearchParams(location.search).get('q')); };
  // Desplazamiento corto y con desaceleración (320 ms), igual en todos los navegadores; el «smooth»
  // nativo tarda según la distancia y se siente lento. Se cancela si la persona hace scroll.
  function quickScroll(target) {
    var start = window.scrollY, dist = target - start;
    if (Math.abs(dist) < 2) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { window.scrollTo(0, target); return; }
    var t0 = null, dur = 320, stop = false;
    var cancel = function () { stop = true; };
    window.addEventListener('wheel', cancel, { once: true, passive: true });
    window.addEventListener('touchstart', cancel, { once: true, passive: true });
    (function step(now) {
      if (stop) return;
      if (t0 === null) t0 = now;
      var k = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      window.scrollTo(0, start + dist * e);
      if (k < 1) requestAnimationFrame(step);
      else { window.removeEventListener('wheel', cancel); window.removeEventListener('touchstart', cancel); }
    })(performance.now());
  }

  var hadQuery = hasQuery();
  // React puede volver a dibujar el encabezado (por ejemplo, al buscar y volver al inicio): la
  // portada debe quedar siempre justo debajo de él, nunca antes.
  function placePortada() {
    var p = document.getElementById('pz-portada');
    var hero = heroSection();
    if (p && hero && hero.parentNode && hero.nextSibling !== p) hero.parentNode.insertBefore(p, hero.nextSibling);
    placeGreeting(hero);
  }

  // ───────── saludo con sesión iniciada ─────────
  // Con la sesión iniciada, el texto bajo «Encuentra tu preciazo.» se cambia por un mensaje sobre
  // Preciazo que nombra a la persona. Se elige uno al azar en cada visita, sin repetir el anterior.
  var GREETINGS = [
    'Hola, {n}. Cada noche revisamos los precios de las tiendas del Perú para que tú no tengas que hacerlo.',
    '{n}, el mismo producto puede costar cientos de soles menos en otra tienda. Búscalo aquí antes de comprar.',
    'Qué bueno verte, {n}. En Descuentos está lo que hoy cuesta menos en las tiendas del Perú.',
    '{n}, monitorea lo que quieres comprar y te avisamos cuando baje de precio.',
    'Hola, {n}. Un «precio antes» no siempre es real: por eso comparamos tienda por tienda.',
    '{n}, ¿qué vas a comprar hoy? Lo buscamos en todas las tiendas y te decimos dónde está más barato.',
    'Hola de nuevo, {n}. Tus productos monitoreados siguen vigilados aunque no estés.',
    '{n}, antes del próximo Cyber monitorea lo que quieres: así sabrás si la oferta es de verdad.',
  ];
  var greetingText = null;
  function firstName(user) {
    var n = String((user && user.name) || '').trim().split(/\s+/)[0];
    if (!n) n = String((user && user.email) || '').split('@')[0].split(/[._\d-]/)[0];
    if (!n) return '';
    return n.charAt(0).toLocaleUpperCase('es-PE') + n.slice(1).toLocaleLowerCase('es-PE');
  }
  function pickGreeting(name) {
    var last = -1;
    try { last = Number(localStorage.getItem('pz-saludo')); } catch (e) {}
    var i = Math.floor(Math.random() * GREETINGS.length);
    if (i === last) i = (i + 1) % GREETINGS.length;
    try { localStorage.setItem('pz-saludo', String(i)); } catch (e) {}
    return GREETINGS[i].replace('{n}', name);
  }
  function placeGreeting(hero) {
    var user = window.__pzUsuario;
    var name = user ? firstName(user) : '';
    var h1 = hero && hero.querySelector('h1');
    var sub = h1 && h1.nextElementSibling && h1.nextElementSibling.tagName === 'P' && !h1.nextElementSibling.classList.contains('pz-saludo') ? h1.nextElementSibling : null;
    var cur = hero && hero.querySelector('.pz-saludo');
    if (!name || !sub) {
      if (cur) cur.remove();
      if (sub) sub.removeAttribute('data-pz-oculto');
      return;
    }
    if (!greetingText) greetingText = pickGreeting(name);
    // El texto original queda en su lugar (lo maneja React), solo oculto.
    sub.setAttribute('data-pz-oculto', '1');
    if (cur && cur.previousElementSibling === sub) return;
    if (cur) cur.remove();
    var p = el('p', { class: 'pz-saludo ' + sub.className, text: greetingText });
    sub.parentNode.insertBefore(p, sub.nextSibling);
  }
  window.addEventListener('pz:usuario', function () { placeGreeting(heroSection()); });
  function sync() {
    placePortada();
    var q = hasQuery();
    if (q) root.setAttribute('data-busqueda', '1'); else root.removeAttribute('data-busqueda');
    markEmptyResults();
    // Primera búsqueda desde la portada: la sección de resultados recién se muestra, así que se
    // lleva la vista hasta ella para que la entrada de las tarjetas ocurra a la vista.
    if (q && !hadQuery) {
      requestAnimationFrame(function () {
        var t = document.getElementById('results-title');
        if (!t) return;
        var margin = parseFloat(getComputedStyle(t).scrollMarginTop) || 0;
        var target = Math.max(0, t.getBoundingClientRect().top + window.scrollY - margin);
        quickScroll(target);
      });
    }
    hadQuery = q;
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
  // Todas las búsquedas de la sección llegan juntas en /api/portada (guardada en la red de
  // Vercel), en vez de 9 consultas de a 3. Si algún producto falta, se consulta solo ese.
  // En visitas siguientes se muestra al instante la última copia guardada en el navegador (hasta 3 h)
  // y se pide la nueva por detrás para la próxima vez.
  var bundle = null;
  var LOCAL_KEY = 'pz-portada-v1';
  var LOCAL_MS = 3 * 60 * 60 * 1000;
  function loadBundle() {
    if (!bundle) {
      var url = '/api/portada?' + FEATURED.map(function (it) { return 'q=' + encodeURIComponent(it.q); }).join('&');
      var net = fetch(url)
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (d && d.items) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify({ at: Date.now(), url: url, d: d })); } catch (e) {} }
          return d;
        })
        .catch(function () { return null; });
      var saved = null;
      try {
        var raw = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null');
        if (raw && raw.url === url && Date.now() - raw.at < LOCAL_MS) saved = raw.d;
      } catch (e) {}
      bundle = saved ? Promise.resolve(saved) : net;
    }
    return bundle;
  }
  function loadOne(q) {
    return fetch('/api/search?q=' + encodeURIComponent(q) + '&warm=popular&lite=1')
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }
  function load(q) {
    if (!cache[q]) {
      cache[q] = loadBundle().then(function (b) {
        var hit = b && b.items && b.items.filter(function (i) { return i.q === q; })[0];
        return hit && hit.results ? { results: hit.results } : loadOne(q);
      });
    }
    return cache[q];
  }
  // En la portada se pide apenas carga el archivo, sin esperar a que React termine.
  if (!hasQuery()) loadBundle();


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

  // Carrusel automático de tiendas bajo «Lo más buscado»: se detiene al pasar el mouse, con el
  // botón y cuando no está en pantalla. Con «reducir movimiento» no se mueve: queda en grilla.
  var MARQUEE_ROWS = [
    [['falabella', 'Falabella'], ['plaza-vea', 'Plaza Vea'], ['oechsle', 'Oechsle'], ['promart', 'Promart'], ['mercadolibre', 'Mercado Libre'], ['sodimac', 'Sodimac'], ['tottus', 'Tottus'], ['wong', 'Wong'], ['metro', 'Metro'], ['shopstar', 'Shopstar'], ['topitop', 'Topitop']],
    [['hiraoka', 'Hiraoka'], ['coolbox', 'Coolbox'], ['efe', 'Tiendas EFE', ''], ['lacuracao', 'La Curacao', ''], ['carsa', 'Carsa'], ['mac-center', 'Mac Center'], ['ishop', 'iShop'], ['claro', 'Claro', 'svg'], ['entel', 'Entel'], ['bitel', 'Bitel'], ['estilos', 'Estilos', 'ico']],
  ];
  function storeChip(s) {
    var badge = el('span', { class: 'pz-mq-logo' });
    var initials = function () { var w = s[1].replace(/^Tiendas /, '').split(' '); badge.textContent = (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 3)).toUpperCase(); badge.classList.add('is-text'); };
    // Tercer valor: extensión del logo; vacío = no hay logo guardado (se muestran las iniciales).
    if (s[2] === '') initials();
    else {
      var img = el('img', { src: '/store-logos/' + s[0] + '.' + (s[2] || 'png'), alt: '', width: '28', height: '28', loading: 'lazy', decoding: 'async' });
      img.onerror = function () { img.remove(); initials(); };
      badge.appendChild(img);
    }
    return el('li', { class: 'pz-mq-item' }, [badge, el('span', { class: 'pz-mq-name', text: s[1] })]);
  }
  function storesRow() {
    var all = MARQUEE_ROWS[0].concat(MARQUEE_ROWS[1]);
    var sec = el('div', { class: 'pz-mq pz-hero-stores' });
    var btn = el('button', { type: 'button', class: 'pz-mq-toggle', 'aria-pressed': 'false', 'aria-label': 'Pausar el carrusel de tiendas' });
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor"><rect class="pz-mq-i-pause" x="6" y="5" width="4" height="14" rx="1"/><rect class="pz-mq-i-pause" x="14" y="5" width="4" height="14" rx="1"/><path class="pz-mq-i-play" d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';
    btn.addEventListener('click', function () {
      var paused = sec.classList.toggle('is-paused');
      btn.setAttribute('aria-pressed', String(paused));
      btn.setAttribute('aria-label', paused ? 'Reanudar el carrusel de tiendas' : 'Pausar el carrusel de tiendas');
    });

    // La lista va dos veces para que el bucle no tenga corte; la copia no se lee ni se enfoca.
    var track = el('div', { class: 'pz-mq-track' }, [
      el('ul', { class: 'pz-mq-list', 'aria-label': 'Tiendas que comparamos' }, all.map(storeChip)),
      el('ul', { class: 'pz-mq-list', 'aria-hidden': 'true' }, all.map(storeChip)),
    ]);
    // Sin título: la fila va sola y el botón de pausa queda a su derecha.
    sec.appendChild(el('div', { class: 'pz-hero-stores-row' }, [el('div', { class: 'pz-mq-viewport' }, [track]), btn]));
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { sec.classList.toggle('is-offscreen', !e.isIntersecting); });
      }).observe(sec);
    }
    return sec;
  }

  function trust() {
    var ul = el('ul', { class: 'pz-trust', 'aria-label': 'Cómo comparamos' });
    TRUST.forEach(function (t) { ul.appendChild(el('li', {}, [icon(t.icon, 'pz-trust-icon'), el('span', { text: t.text })])); });
    return ul;
  }

  function categories() {
    var sec = el('section', { class: 'pz-block', 'aria-labelledby': 'pz-cat-title' }, [
      el('div', { class: 'pz-section-head' }, [el('h2', { class: 'pz-section-title', id: 'pz-cat-title', text: 'Explora por categoría' })]),
    ]);
    var row = el('div', { class: 'pz-cats' });
    CATEGORIES.forEach(function (c) {
      row.appendChild(el('a', { class: 'pz-cat', href: searchUrl(c.q), style: '--tint:' + TINTS[c.icon] }, [icon(c.icon, 'pz-cat-icon'), el('span', { class: 'pz-cat-label', text: c.label })]));
    });
    sec.appendChild(row);
    return sec;
  }

  // Aviso de la próxima fecha de compras (Navidad, Cyber Wow, Black Friday…), con cuenta regresiva
  // en hora de Lima. Se puede cerrar; no vuelve a salir para ese evento en ese navegador.
  function hoyLima() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function dias(desde, hasta) {
    return Math.round((Date.parse(hasta + 'T00:00:00Z') - Date.parse(desde + 'T00:00:00Z')) / 864e5);
  }
  function cerrado(id) { try { return localStorage.getItem('pz-evento-cerrado') === id; } catch (e) { return false; } }
  function eventBanner() {
    var hoy = hoyLima();
    var ev = EVENTOS.find(function (e) {
      var faltan = dias(hoy, e.inicio);
      return faltan <= 21 && hoy <= e.fin && !cerrado(e.id);
    });
    if (!ev) return null;
    var faltan = dias(hoy, ev.inicio);
    var titulo, texto;
    if (faltan > 1) { titulo = 'Faltan ' + faltan + ' días para ' + ev.nombre; texto = ev.antes; }
    else if (faltan === 1) { titulo = ev.oferta ? ev.nombre.charAt(0).toUpperCase() + ev.nombre.slice(1) + ' empieza mañana' : 'Mañana es ' + ev.nombre; texto = ev.antes; }
    else { titulo = ev.oferta ? ev.nombre.charAt(0).toUpperCase() + ev.nombre.slice(1) + ' es hoy' : 'Hoy es ' + ev.nombre; texto = ev.durante || ev.antes; }

    var cta = el('button', { type: 'button', class: 'pz-evento-cta', text: ev.cta });
    var close = el('button', { type: 'button', class: 'pz-evento-close', 'aria-label': 'Cerrar aviso' }, [icon('close', 'pz-evento-x')]);
    var box = el('div', { class: 'pz-evento', role: 'note', 'aria-label': 'Próxima fecha de compras' }, [
      icon('calendar', 'pz-evento-icon'),
      el('div', { class: 'pz-evento-text' }, [
        el('p', { class: 'pz-evento-title', text: titulo }),
        el('p', { class: 'pz-evento-sub', text: texto }),
      ]),
      cta,
      close,
    ]);
    cta.addEventListener('click', function () {
      var input = document.getElementById('product-search');
      if (!input) return;
      var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      input.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      input.focus({ preventScroll: true });
    });
    // Al cerrar: se desvanece y luego se pliega, para que lo de abajo suba sin saltar.
    close.addEventListener('click', function () {
      try { localStorage.setItem('pz-evento-cerrado', ev.id); } catch (e) {}
      var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!box.animate) { box.remove(); return; }
      if (reduce) {
        box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' })
          .finished.then(function () { box.remove(); }, function () { box.remove(); });
        return;
      }
      var h = box.offsetHeight;
      var mt = parseFloat(getComputedStyle(box).marginTop) || 0;
      box.style.overflow = 'hidden';
      // Una sola animación: primero se desvanece (40 %) y luego se pliega su espacio.
      box.animate([
        { opacity: 1, transform: 'scale(1)', height: h + 'px', marginTop: mt + 'px', offset: 0 },
        { opacity: 0, transform: 'scale(0.98)', height: h + 'px', marginTop: mt + 'px', offset: 0.4, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        { opacity: 0, transform: 'scale(0.98)', height: '0px', marginTop: '0px', paddingTop: '0px', paddingBottom: '0px', borderWidth: '0px', offset: 1 },
      ], { duration: 380, fill: 'forwards' }).finished.then(function () { box.remove(); }, function () { box.remove(); });
    });
    return box;
  }

  // ───────────── Dónde se ahorra más hoy ─────────────
  // Protagonista de la portada: los productos más buscados, comparados ahora mismo y ordenados por
  // ahorro real (mejor precio frente a la mediana entre tiendas). El N.º 1 va destacado con su
  // escalera de precios; del 2 en adelante, tarjetas compactas. Reemplaza a la comparación en vivo
  // y al carrusel «Comparados hoy», que repetían los mismos productos.
  function deals() {
    var updated = el('span', { class: 'pz-deals-time' });
    var grid = el('div', { class: 'pz-deals-grid', 'aria-busy': 'true' });
    var sec = el('section', { class: 'pz-deals', 'aria-labelledby': 'pz-deals-title' }, [
      el('div', { class: 'pz-deals-head' }, [
        el('div', {}, [
          el('h2', { class: 'pz-deals-title', id: 'pz-deals-title', text: 'Dónde se ahorra más hoy' }),
        ]),
        updated,
      ]),
      grid,
    ]);
    // Siluetas mientras llegan los datos (mismo esqueleto que el resultado, sin saltos).
    grid.appendChild(el('div', { class: 'pz-deal-hero is-skeleton', 'aria-hidden': 'true' }));
    for (var k = 0; k < 6; k++) grid.appendChild(el('div', { class: 'pz-deal is-skeleton', 'aria-hidden': 'true' }));

    // Las consultas empiezan cuando la sección está por verse (no en una búsqueda, donde la
    // portada está oculta, ni antes de que la página termine de cargar).
    if (!hasQuery()) fill(); else whenNear(sec, fill);
    return sec;

    function fill() {
    var jobs = FEATURED.map(function (item) {
      return load(item.q).then(function (data) { return { item: item, s: summarize(data, item.imageFrom) }; });
    });
    var timeout = new Promise(function (r) { setTimeout(r, 12000); });
    var results = [];
    jobs.forEach(function (j) { j.then(function (x) { results.push(x); }); });
    Promise.race([Promise.all(jobs), timeout]).then(function () {
      var list = results.filter(function (x) { return x.s && x.s.saving > 0; })
        .sort(function (a, b) { return b.s.saving - a.s.saving; })
        .slice(0, 7);
      grid.textContent = '';
      grid.removeAttribute('aria-busy');
      if (!list.length) { sec.hidden = true; return; }
      try {
        updated.textContent = 'Actualizado ' + new Intl.DateTimeFormat('es-PE', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Lima' }).format(new Date());
      } catch (e) {}
      list.forEach(function (x, n) { grid.appendChild(n === 0 ? dealHero(x, n) : dealCard(x, n)); });
      requestAnimationFrame(function () { requestAnimationFrame(function () { sec.classList.add('is-in'); }); });
    });
    }
  }

  // Llama a fn una vez, cuando el elemento esté visible o a menos de una pantalla de distancia.
  function whenNear(node, fn) {
    var done = false;
    var run = function () { if (!done) { done = true; fn(); } };
    if (!('IntersectionObserver' in window)) { setTimeout(run, 0); return; }
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); run(); }
    }, { rootMargin: '800px 0px' });
    io.observe(node);
  }

  function pct(s) {
    var typical = s.best.price + s.saving;
    return typical > 0 ? Math.round((s.saving / typical) * 100) : 0;
  }
  function fullName(item) { return item.name + (/GB|TB/.test(item.detail) ? ' ' + item.detail : ''); }

  function dealHero(x, n) {
    var s = x.s, item = x.item;
    var shown = s.perStore.slice(0, 4);
    var max = shown[shown.length - 1].price;
    var min = shown[0].price;
    var ladder = el('ol', { class: 'pz-ladder', 'aria-label': 'Mejores precios por tienda' });
    shown.forEach(function (r, i) {
      // Barra relativa al rango mostrado, con un mínimo visible para el más barato.
      var w = max > min ? 0.18 + 0.82 * ((r.price - min) / (max - min)) : 1;
      var bar = el('span', { class: 'pz-ladder-bar', 'aria-hidden': 'true' }, [el('span', { style: '--w:' + w.toFixed(3) })]);
      ladder.appendChild(el('li', { class: 'pz-ladder-row' + (i === 0 ? ' is-best' : '') }, [
        el('span', { class: 'pz-ladder-store', text: r.store }),
        bar,
        el('span', { class: 'pz-ladder-price', text: soles(r.price) }),
      ]));
    });
    var media = el('div', { class: 'pz-deal-hero-media' });
    if (s.image) media.appendChild(productImage(s.image, fullName(item), true));
    return el('article', { class: 'pz-deal-hero' }, [
      media,
      el('div', { class: 'pz-deal-hero-body' }, [
        el('p', { class: 'pz-deal-rank' }, [el('span', { text: 'N.º 1' }), document.createTextNode(' en ahorro hoy')]),
        el('h3', { class: 'pz-deal-hero-name', text: fullName(item) }),
        el('p', { class: 'pz-deal-save' }, [
          el('span', { class: 'pz-deal-save-label', text: 'Ahorras' }),
          el('span', { class: 'pz-deal-save-amount', text: soles(s.saving) }),
          el('span', { class: 'pz-deal-save-pct', text: '−' + pct(s) + '%' }),
        ]),
        el('p', { class: 'pz-deal-best', text: 'Mejor precio ' + soles(s.best.price) + ' en ' + s.best.store + ' · precio típico ' + soles(s.best.price + s.saving) }),
        ladder,
        el('a', { class: 'pz-deal-cta', href: searchUrl(item.q), text: 'Ver las ' + s.stores + ' tiendas' }),
      ]),
    ]);
  }

  function dealCard(x, n) {
    var s = x.s, item = x.item;
    var media = el('div', { class: 'pz-deal-media' });
    if (s.image) media.appendChild(productImage(s.image, '', false));
    return el('a', { class: 'pz-deal', href: searchUrl(item.q), 'aria-label': fullName(item) + ': ahorras ' + soles(s.saving) + ', desde ' + soles(s.best.price) + ' en ' + s.best.store }, [
      el('span', { class: 'pz-deal-num', 'aria-hidden': 'true', text: String(n + 1) }),
      media,
      el('span', { class: 'pz-deal-pill', 'aria-hidden': 'true', text: 'Ahorras ' + soles(s.saving) + ' · −' + pct(s) + '%' }),
      el('span', { class: 'pz-deal-name', 'aria-hidden': 'true', text: fullName(item) }),
      el('span', { class: 'pz-deal-price', 'aria-hidden': 'true' }, [
        el('strong', { text: soles(s.best.price) }),
        document.createTextNode(' en ' + s.best.store),
      ]),
      el('span', { class: 'pz-deal-meta', 'aria-hidden': 'true', text: s.stores + ' tiendas comparadas' }),
    ]);
  }

  function build() {
    return el('div', { id: 'pz-portada' }, [
      el('div', { class: 'pz-hero-extra' }, [popular(), storesRow()]),
      eventBanner(),
      deals(),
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
    // Al ir a otra sección y volver a Comparar, React vuelve a crear el encabezado: se vuelve a
    // colocar la portada debajo apenas cambia el contenido.
    var main = document.querySelector('main');
    if (main && !main.__pzWatch) {
      main.__pzWatch = true;
      var queued = false;
      new MutationObserver(function () {
        if (queued) return;
        queued = true;
        requestAnimationFrame(function () { queued = false; placePortada(); });
      }).observe(main, { childList: true, subtree: true });
    }
    return true;
  }

  // Pie de página: confianza + enlaces legales (antes en la barra lateral).
  function footer() {
    var f = el('footer', { id: 'pz-footer', class: 'pz-footer' }, [
      el('div', { class: 'pz-footer-trust' }, [
        icon('shield', 'pz-footer-icon'),
        el('div', {}, [
          el('p', { class: 'pz-footer-title', text: 'Sin precios inventados' }),
          el('p', { class: 'pz-footer-text', text: 'Mostramos la fuente y avisamos cuando una tienda requiere registro manual.' })
        ])
      ]),
      el('div', { class: 'pz-footer-meta' }, [
        el('nav', { class: 'pz-footer-links', 'aria-label': 'Información legal' }, [
          el('a', { href: '/privacidad', text: 'Política de privacidad' }),
          el('a', { href: '/terminos', text: 'Términos y condiciones' })
        ]),
        el('p', { class: 'pz-footer-copy', text: '© ' + new Date().getFullYear() + ' Preciazo Perú' })
      ])
    ]);
    return f;
  }
  function placeFooter() {
    var main = document.querySelector('main');
    if (!main || !hydrated(main)) return;
    var f = document.getElementById('pz-footer') || footer();
    if (f.parentNode !== main || main.lastElementChild !== f) main.appendChild(f);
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
        placeFooter();
      });
    }).observe(document.body, { childList: true, subtree: true });
  }

  var tries = 0;
  var timer = setInterval(function () {
    placeFooter();
    if (document.getElementById('pz-footer')) start();
    if (mount()) { clearInterval(timer); start(); } else if (++tries > 150) clearInterval(timer);
  }, 100);
})();
