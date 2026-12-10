// Sección «Descuentos»: ofertas de las tiendas (catálogo que se recorre cada madrugada, ver
// engine/catalogo.js). Llena #pz-categorias cuando React muestra la sección.
//
// - Dos vistas: «Mayor descuento» (rebaja que declara la tienda, con 30/50/70 %) y «Bajaron de
//   precio» (bajó frente al recorrido anterior, medido por nosotros).
// - Las categorías filtran: todo, un grupo (Tecnología…) o una subcategoría (Celulares…).
// - Filtros de tienda, marca y precio; de 25 en 25. Todo va en la dirección
//   (/descuentos/<categoría>/<subcategoría>?orden=…), así un enlace abre la misma vista.
(function () {
  'use strict';

  var STEP = 25;
  var DEFAULT_CAT = 'tecnologia/celulares';
  var DESCUENTOS = [0, 30, 50, 70];
  var VISTAS = ['descuento', 'bajaron', 'subieron'];
  // Pestaña por defecto: «Ofertas de las tiendas» hasta tener 10 días de registro propio (17 dic);
  // desde entonces, «Bajaron de precio» (lo comprobado por nosotros).
  var VISTA_DEF = Date.now() >= Date.UTC(2026, 11, 17, 5) ? 'bajaron' : 'descuento';
  var ORDENES = [
    { id: 'descuento', nombre: 'Mayor descuento' },
    { id: 'precio-asc', nombre: 'Menor precio' },
    { id: 'precio-desc', nombre: 'Mayor precio' },
  ];

  var tree = null;           // [{slug, nombre, sub:[{slug, nombre, productos}]}]
  var treeLoading = null;
  var state = readUrl();
  var data = null;           // respuesta de /api/categoria para el estado actual
  var loading = false;
  var error = null;
  var ctrl = null;
  var layout = null;         // {wrap, nav, main}: el menú lateral se conserva entre vistas
  var openGroups = {};       // grupos abiertos en el menú lateral
  var syncedGroup = null;    // grupo de la categoría elegida la última vez
  var root = null;

  // ───────── utilidades ─────────
  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  var money = function (n) {
    // «S/ 1,399» y «S/ 1,865.50»: los decimales solo cuando existen.
    var v = Number(n);
    var whole = Math.abs(v - Math.round(v)) < 0.005;
    return 'S/ ' + v.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
  };
  var int = function (n) { return Number(n).toLocaleString('en-US'); };
  // {grupo, sub} para «grupo/sub», {grupo, sub: null} para «grupo», null si no existe.
  function findCat(cat) {
    if (!tree || !cat) return null;
    var p = cat.split('/');
    var g = tree.filter(function (x) { return x.slug === p[0]; })[0];
    if (!g) return null;
    if (!p[1]) return { grupo: g, sub: null };
    var s = g.sub.filter(function (x) { return x.slug === p[1]; })[0];
    return s ? { grupo: g, sub: s } : null;
  }
  function firstSub(g) {
    var s = g.sub.filter(function (x) { return subCount(x) > 0; })[0] || g.sub[0];
    return g.slug + '/' + s.slug;
  }
  function subCount(s) { return s.descuentos != null ? s.descuentos : s.productos; }

  // ───────── dirección (/descuentos/<categoría>/<subcategoría>?orden=…&dmin=…) ─────────
  // rutas.js abre la sección según la dirección; aquí se lee y escribe la categoría y los filtros.
  var PARAMS = ['cat', 'vista', 'orden', 'dmin', 'tiendas', 'marcas', 'pmin', 'pmax', 'buscar', 'seccion'];
  function enRuta() { return /^\/descuentos(\/|$)/.test(location.pathname); }
  function catDeRuta() {
    var m = location.pathname.match(/^\/descuentos\/([a-z0-9-]+\/[a-z0-9-]+)\/?$/);
    return m ? m[1] : null;
  }
  function readUrl() {
    var q = new URLSearchParams(location.search);
    var list = function (k) { return (q.get(k) || '').split(',').filter(Boolean); };
    var num = function (k) { var v = q.get(k); return v != null && v !== '' && isFinite(+v) ? +v : null; };
    return {
      // Siempre hay una subcategoría elegida; sin ninguna en la dirección se abre Celulares.
      cat: catDeRuta() || (/^[a-z0-9-]+\/[a-z0-9-]+$/.test(q.get('cat') || '') ? q.get('cat') : DEFAULT_CAT),
      // «Bajaron» / «Subieron»: cambios medidos por nosotros frente al recorrido anterior.
      vista: VISTAS.indexOf(q.get('vista')) >= 0 ? q.get('vista') : VISTA_DEF,
      orden: ORDENES.some(function (o) { return o.id === q.get('orden'); }) ? q.get('orden') : 'descuento',
      dmin: DESCUENTOS.indexOf(num('dmin')) >= 0 ? num('dmin') : 0,
      tiendas: list('tiendas'), marcas: list('marcas'),
      pmin: num('pmin'), pmax: num('pmax'),
      q: (q.get('buscar') || '').slice(0, 60),
      n: STEP,
    };
  }
  function writeUrl(push) {
    var q = new URLSearchParams(location.search);
    PARAMS.concat(['q']).forEach(function (k) { q.delete(k); });
    if (state.vista !== VISTA_DEF) q.set('vista', state.vista);
    {
      if (state.orden !== 'descuento') q.set('orden', state.orden);
      if (state.dmin) q.set('dmin', String(state.dmin));
      if (state.tiendas.length) q.set('tiendas', state.tiendas.join(','));
      if (state.marcas.length) q.set('marcas', state.marcas.join(','));
      if (state.pmin != null) q.set('pmin', String(state.pmin));
      if (state.pmax != null) q.set('pmax', String(state.pmax));
      if (state.q) q.set('buscar', state.q);
    }
    var s = q.toString().replace(/%2F/g, '/').replace(/%2C/g, ',');
    var ruta = '/descuentos' + (state.cat ? '/' + state.cat : '');
    var url = ruta + (s ? '?' + s : '') + location.hash;
    if (url === location.pathname + location.search + location.hash) return;
    // Cambiar de categoría crea un paso en el historial («atrás» vuelve a la anterior);
    // los filtros solo reemplazan la dirección actual.
    if (push) history.pushState({ pzCat: true }, '', url); else history.replaceState(history.state, '', url);
  }
  function clearUrl() {
    var q = new URLSearchParams(location.search);
    var had = false;
    PARAMS.forEach(function (k) { if (q.has(k)) { had = true; q.delete(k); } });
    if (had && !enRuta()) { var s = q.toString(); history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); }
  }

  // ───────── datos ─────────
  // Copia del árbol en el navegador (hasta 6 h): al volver, Categorías se muestra al instante
  // y la versión nueva se pide por detrás.
  var TREE_LS = 'pz-cat-arbol-v2';
  try {
    var saved = JSON.parse(localStorage.getItem(TREE_LS) || 'null');
    if (saved && Date.now() - saved.t < 6 * 3600 * 1000 && Array.isArray(saved.arbol)) tree = saved.arbol;
  } catch (e) {}
  // Desde cualquier página, cuando el navegador está libre, se deja listo el árbol (una respuesta
  // de pocos KB guardada en la red de Vercel): al abrir Categorías aparece sin esperar.
  (function () {
    var c = navigator.connection;
    if (c && (c.saveData || /2g|3g/.test(c.effectiveType || ''))) return;
    var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 2500); };
    setTimeout(function () { idle(function () { if (!tree || !root) loadTree(); }); }, 2000);
  })();
  function loadTree() {
    if (!treeLoading) {
      treeLoading = fetch('/api/categorias').then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
        .then(function (d) {
          try { localStorage.setItem(TREE_LS, JSON.stringify({ t: Date.now(), arbol: d.arbol })); } catch (e) {}
          var changed = JSON.stringify(d.arbol) !== JSON.stringify(tree);
          tree = d.arbol;
          if (changed) { layout = null; render(); }
        })
        .catch(function () { treeLoading = null; if (!tree) { error = 'No se pudieron cargar las categorías.'; render(); } });
    }
    return treeLoading;
  }
  function query(extra, st) {
    st = st || state;
    var q = new URLSearchParams();
    q.set('cat', st.cat || '');
    if (st.vista !== 'descuento') q.set('vista', st.vista);   // la API entiende «descuento» sin parámetro
    q.set('orden', st.orden);
    if (st.dmin) q.set('dmin', st.dmin);
    if (st.tiendas.length) q.set('tiendas', st.tiendas.join(','));
    if (st.marcas.length) q.set('marcas', st.marcas.join(','));
    if (st.pmin != null) q.set('pmin', st.pmin);
    if (st.pmax != null) q.set('pmax', st.pmax);
    if (st.q) q.set('q', st.q);
    Object.keys(extra || {}).forEach(function (k) { q.set(k, extra[k]); });
    return '/api/categoria?' + q.toString();
  }
  // Respuestas ya pedidas (volver a una categoría es instantáneo) y precarga al pasar el puntero.
  var cache = {};
  function getJson(url, signal) {
    if (cache[url]) return Promise.resolve(cache[url]);
    return fetch(url, { signal: signal })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) { cache[url] = d; return d; });
  }
  // Lo que se vería al elegir esa categoría (misma vista, sin filtros): misma dirección que pedirá.
  function prefetch(cat) {
    var url = query({ desde: 0, n: STEP }, { cat: cat, vista: state.vista, orden: state.orden, dmin: 0, tiendas: [], marcas: [], pmin: null, pmax: null, q: '' });
    if (!cache[url]) getJson(url).catch(function () {});
  }

  function loadList(more) {
    if (ctrl) ctrl.abort();
    ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var desde = more && data ? data.items.length : 0;
    var url = query({ desde: desde, n: STEP });
    error = null;
    if (!more && cache[url]) { data = JSON.parse(JSON.stringify(cache[url])); data._fresh = true; data._from = 0; loading = false; render(); return; }
    loading = more ? 'more' : 'all';
    render();
    getJson(url, ctrl && ctrl.signal)
      .then(function (d) {
        d = JSON.parse(JSON.stringify(d));
        if (more && data) { data.items = data.items.concat(d.items); data.total = d.total; }
        else data = d;
        data._fresh = true; data._from = more ? desde : 0;
        loading = false;
        render(more ? desde : null);
      })
      .catch(function (e) {
        if (e && e.name === 'AbortError') return;
        loading = false;
        error = 'No se pudieron cargar los productos. Revisa tu conexión e inténtalo otra vez.';
        render();
      });
  }

  function go(next) {
    var catChanged = next.cat !== undefined && next.cat !== state.cat;
    var viewChanged = next.vista !== undefined && next.vista !== state.vista;
    Object.keys(next).forEach(function (k) { state[k] = next[k]; });
    // Al cambiar de categoría se empiezan de cero tienda, marca y precio; al cambiar el tipo de
    // oferta (descuento o bajaron) se conservan.
    if (catChanged) { state.tiendas = []; state.marcas = []; state.pmin = null; state.pmax = null; state.dmin = next.dmin || 0; state.q = ''; }
    writeUrl(catChanged || viewChanged);
    loadList(false);
    // Si la lista quedó arriba de la pantalla, se sube sin animación (el menú lateral queda fijo).
    if (catChanged && root) {
      var top = root.getBoundingClientRect().top + window.scrollY - 80;
      if (window.scrollY > top) window.scrollTo(0, top);
    }
  }

  // ───────── íconos de subcategoría (trazos de Lucide) ─────────
  var ICON = {
    celulares: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
    tablets: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M12 18h.01"/>',
    smartwatch: '<circle cx="12" cy="12" r="6"/><path d="M12 10v2l1 1"/><path d="m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05"/><path d="m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05"/>',
    audifonos: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
    parlantes: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M12 6h.01"/><circle cx="12" cy="14" r="4"/><path d="M12 14h.01"/>',
    'barras-de-sonido': '<rect x="2" y="9" width="20" height="6" rx="2"/><path d="M6 12h.01M10 12h.01M14 12h.01M18 12h.01"/>',
    televisores: '<rect width="20" height="15" x="2" y="7" rx="2"/><path d="m17 2-5 5-5-5"/>',
    proyectores: '<path d="M5 7 3 5"/><path d="M9 6V3"/><path d="m13 7 2-2"/><circle cx="9" cy="13" r="3"/><path d="M11.83 12H20a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h2.17"/><path d="M16 16h2"/>',
    camaras: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    consolas: '<path d="M6 12h4M8 10v4M15 13h.01M18 11h.01"/><rect width="20" height="12" x="2" y="6" rx="2"/>',
    videojuegos: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2"/>',
    'accesorios-celulares': '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
    laptops: '<path d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"/>',
    computadoras: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M10 6h4M10 10h4"/><circle cx="12" cy="16" r="1"/>',
    monitores: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8M12 17v4"/>',
    impresoras: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
    almacenamiento: '<path d="M22 12H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><path d="M6 16h.01M10 16h.01"/>',
    'teclados-mouse': '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
    componentes: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
    redes: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.86a10 10 0 0 1 14 0"/><path d="M8.5 16.43a5 5 0 0 1 7 0"/>',
    refrigeradoras: '<path d="M5 6a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6Z"/><path d="M5 10h14"/><path d="M15 7v6"/>',
    'congeladoras-frigobares': '<path d="M2 12h20M12 2v20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1"/>',
    lavadoras: '<path d="M3 6h3"/><path d="M17 6h.01"/><rect width="18" height="20" x="3" y="2" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5"/>',
    secadoras: '<rect width="18" height="20" x="3" y="2" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M7 6h.01M10 6h.01"/>',
    lavavajillas: '<rect width="18" height="20" x="3" y="2" rx="2"/><path d="M3 7h18M8 12h8M8 16h8"/>',
    cocinas: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    microondas: '<rect width="20" height="15" x="2" y="4" rx="2"/><rect width="8" height="7" x="6" y="8" rx="1"/><path d="M18 8v7M6 19v2M18 19v2"/>',
    'hornos-electricos': '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 8h18"/><rect x="7" y="11" width="10" height="6" rx="1"/>',
    'freidoras-de-aire': '<path d="M6 4h12l1 16H5Z"/><path d="M9 4V2h6v2"/><path d="M8 14h8"/>',
    licuadoras: '<path d="M7 2h10l-2 12H9Z"/><path d="M8 14h8l1 8H7Z"/>',
    cafeteras: '<path d="M10 2v2M14 2v2M6 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
    aspiradoras: '<circle cx="8" cy="17" r="4"/><path d="M12 17h8M16 3l-4 10"/>',
    climatizacion: '<path d="M12.8 19.6A2 2 0 1 0 14 16H2"/><path d="M17.5 8a2.5 2.5 0 1 1 2 4H2"/><path d="M9.8 4.4A2 2 0 1 1 11 8H2"/>',
    termas: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    planchas: '<path d="M3 17h18l-1.5-6A5 5 0 0 0 14.6 7H8"/><path d="M3 17l2.5-6H20"/>',
    'pequenos-cocina': '<path d="M6 13.87A4 4 0 0 1 7.41 6a5.11 5.11 0 0 1 1.05-1.54 5 5 0 0 1 7.08 0A5.11 5.11 0 0 1 16.59 6 4 4 0 0 1 18 13.87V21H6Z"/><path d="M6 17h12"/>',
  };
  var TAG = '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5"/>';
  function subIcon(slug) {
    var span = document.createElement('span');
    span.className = 'pz-ct-icon';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (ICON[slug] || TAG) + '</svg>';
    return span;
  }

  // ───────── vista ─────────
  function render(focusFrom) {
    if (!root) return;
    if (!tree) {
      root.replaceChildren(error ? errorBox(error, function () { error = null; loadTree(); render(); }) : skeleton(true));
      return;
    }
    var found = state.cat ? findCat(state.cat) : null;
    if (!found || !found.sub) { state.cat = found ? firstSub(found.grupo) : DEFAULT_CAT; found = findCat(state.cat); writeUrl(); }
    // El menú lateral se arma una sola vez y solo se actualiza (no se mueve ni se cierra al tocarlo).
    if (!layout || !root.contains(layout.wrap)) {
      var nav = sidebar();
      var main = el('div', { class: 'pz-cat-main' });
      // Columna lateral (computadora): categorías y, debajo, todos los filtros.
      var filters = el('div', { class: 'pz-cat-side-filters' });
      var side = el('aside', { class: 'pz-cat-side', 'aria-label': 'Categorías y filtros' }, [nav, filters]);
      layout = { wrap: el('div', { class: 'pz-catl' }, [side, main]), nav: nav, main: main, filters: filters, side: side };
      root.replaceChildren(layout.wrap);
    }
    syncTree();
    // Conserva el foco (por ejemplo, al escribir en «Buscar en …») aunque se redibuje la lista.
    var act = document.activeElement;
    var key = act && layout.wrap.contains(act) && act !== document.body ? act.getAttribute('data-k') : null;
    var caret = key && act.selectionStart != null ? act.selectionStart : null;
    layout.main.replaceChildren(listing(found));
    layout.filters.replaceChildren.apply(layout.filters, sideFilters());
    placeThumb();
    if (key) {
      var back = layout.wrap.querySelector('[data-k="' + key + '"]');
      if (back) { back.focus({ preventScroll: true }); if (caret != null && back.setSelectionRange) try { back.setSelectionRange(caret, caret); } catch (e) {} }
    }
    layout.main.querySelectorAll('.pz-cat-sib[aria-current="page"], .pz-cat-disc [aria-pressed="true"]').forEach(function (cur) {
      if (cur.parentNode.scrollWidth > cur.parentNode.clientWidth) cur.parentNode.scrollLeft = cur.offsetLeft - 16;
    });
    if (focusFrom != null) {
      var cards = root.querySelectorAll('.pz-cp');
      var first = cards[focusFrom] && cards[focusFrom].querySelector('a');
      if (first) first.focus({ preventScroll: true });
    }
  }

  function syncTree() {
    var current = state.cat ? state.cat.split('/')[0] : null;
    // Al pasar a una categoría de otro grupo, queda abierto solo ese grupo (acordeón). Si la
    // persona abre otro grupo a mano, se respeta hasta que elija una categoría.
    if (current && current !== syncedGroup) {
      Object.keys(openGroups).forEach(function (k) { openGroups[k] = false; });
      openGroups[current] = true;
      syncedGroup = current;
    }
    layout.nav.querySelectorAll('.pz-cat-block').forEach(function (b) {
      var btn = b.firstChild, list = b.lastChild, o = !!openGroups[b.getAttribute('data-g')];
      btn.setAttribute('aria-expanded', String(o)); list.hidden = !o;
    });
    layout.nav.querySelectorAll('[data-c]').forEach(function (a) {
      if (a.getAttribute('data-c') === (state.cat || '')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function sidebar() {
    var nav = el('nav', { class: 'pz-cat-tree', 'aria-label': 'Categorías' });
    // Grupos sin productos todavía (el recorrido aún no llega) no se muestran.
    tree.filter(function (g) { return g.sub.some(function (x) { return subCount(x) > 0; }); }).forEach(function (g) {
      var open = !!openGroups[g.slug];
      var id = 'pz-cat-g-' + g.slug;
      var total = g.sub.reduce(function (a, s) { return a + subCount(s); }, 0);
      var btn = el('button', { type: 'button', class: 'pz-cat-group', 'aria-expanded': String(open), 'aria-controls': id, onclick: function () {
        var o = btn.getAttribute('aria-expanded') !== 'true';
        // Acordeón: al abrir un grupo se cierran los demás (el menú no crece y los filtros quedan cerca).
        if (o) Object.keys(openGroups).forEach(function (k) { openGroups[k] = false; });
        openGroups[g.slug] = o;
        if (o) syncTree();
        btn.setAttribute('aria-expanded', String(o));
        list.hidden = !o;
      } }, [el('span', { text: g.nombre }), el('span', { class: 'pz-cat-count', text: int(total) }), el('span', { class: 'pz-cat-chev', 'aria-hidden': 'true' })]);
      var list = el('ul', { id: id, class: 'pz-cat-subs' });
      list.hidden = !open;
      g.sub.filter(function (s) { return subCount(s) > 0; }).forEach(function (s) {
        var key = g.slug + '/' + s.slug;
        list.appendChild(el('li', {}, [el('a', {
          href: '/descuentos/' + key, class: 'pz-cat-sub', 'data-c': key,
          onclick: function (e) { e.preventDefault(); go({ cat: key }); },
          onpointerenter: function () { prefetch(key); }, onfocus: function () { prefetch(key); },
        }, [el('span', { text: s.nombre }), el('span', { class: 'pz-cat-count', text: int(subCount(s)) })])]));
      });
      nav.appendChild(el('div', { class: 'pz-cat-block', 'data-g': g.slug }, [btn, list]));
    });
    return nav;
  }

  // En celular y tablet no hay menú lateral: los grupos van en una fila deslizable y, si hay un
  // grupo elegido, sus subcategorías en una segunda fila.
  function catChips() {
    var g = state.cat ? state.cat.split('/')[0] : '';
    var chip = function (key, label, current) {
      return el('a', { href: '/descuentos/' + key, class: 'pz-cat-sib', 'aria-current': current ? 'page' : null,
        onclick: function (e) { e.preventDefault(); if (state.cat !== key) go({ cat: key }); }, ontouchstart: function () { prefetch(key); }, text: label });
    };
    // Grupo (abre su primera subcategoría) y, debajo, las subcategorías del grupo.
    var rows = [el('nav', { class: 'pz-cat-sibs', 'aria-label': 'Grupos de categorías' }, tree.map(function (x) { return chip(firstSub(x), x.nombre, x.slug === g); }))];
    var grp = g && tree.filter(function (x) { return x.slug === g; })[0];
    if (grp) rows.push(el('nav', { class: 'pz-cat-sibs is-sub', 'aria-label': 'Categorías de ' + grp.nombre },
      grp.sub.filter(function (s) { return subCount(s) > 0; }).map(function (s) { var k = grp.slug + '/' + s.slug; return chip(k, s.nombre, k === state.cat); })));
    return el('div', { class: 'pz-cat-chiprows' }, rows);
  }

  // Un solo grupo de opciones: Todos, 30/50/70 % (descuento que declara la tienda) y «Bajaron de
  // precio» (frente al recorrido anterior). Se usa en la columna lateral y, en celular, sobre la lista.
  function offerOptions(cls, prefix) {
    if (state.vista !== 'descuento') return [];
    var opts = DESCUENTOS.map(function (d) { return { k: 'd' + d, label: d ? d + ' % o más' : 'Todos', on: state.dmin === d, go: { vista: 'descuento', dmin: d, orden: 'descuento' } }; });
    return opts.map(function (o) {
      return el('button', { type: 'button', class: cls + (o.drop ? ' is-drop' : '') + (o.rise ? ' is-rise' : ''), 'data-k': prefix + o.k, 'aria-pressed': String(o.on), onclick: function () { if (!o.on) go(o.go); }, text: o.label });
    });
  }

  // Pestañas: lo que medimos nosotros (bajaron / subieron) y lo que anuncian las tiendas.
  function viewSwitch() {
    var opts = [['bajaron', 'Bajaron de precio', 'Bajaron'], ['descuento', 'Ofertas de las tiendas', 'De las tiendas'], ['subieron', 'Subieron', 'Subieron']];
    return el('div', { class: 'pz-cat-views', role: 'group', 'aria-label': 'Tipo de oferta' }, [el('span', { class: 'pz-cat-views-thumb', 'aria-hidden': 'true' })].concat(opts.map(function (o) {
      return el('button', { type: 'button', class: 'pz-cat-view', 'aria-label': o[1], 'data-k': 'v-' + o[0], 'aria-pressed': String(state.vista === o[0]), onclick: function () { if (state.vista !== o[0]) go({ vista: o[0], dmin: 0, orden: 'descuento' }); } }, [
        el('span', { class: 'pz-v-largo', text: o[1] }), el('span', { class: 'pz-v-corto', text: o[2] })]);
    })));
  }
  // El fondo blanco del botón elegido se desliza al otro (parte de donde estaba).
  var thumbAt = null;
  function placeThumb() {
    var box = layout && layout.main.querySelector('.pz-cat-views');
    var thumb = box && box.querySelector('.pz-cat-views-thumb');
    var on = box && box.querySelector('[aria-pressed="true"]');
    if (!thumb || !on) return;
    var to = { x: on.offsetLeft, w: on.offsetWidth };
    if (thumbAt && (thumbAt.x !== to.x || thumbAt.w !== to.w)) {
      thumb.style.transition = 'none';
      thumb.style.transform = 'translateX(' + thumbAt.x + 'px)'; thumb.style.width = thumbAt.w + 'px';
      thumb.getBoundingClientRect();
      thumb.style.transition = '';
    }
    thumb.style.transform = 'translateX(' + to.x + 'px)'; thumb.style.width = to.w + 'px';
    thumbAt = to;
  }

  // ───────── filtros en la columna lateral (computadora) ─────────
  var openFacet = {};   // «Ver todas» abierto por faceta
  var openSection = {}; // Tienda / Marca desplegadas
  function fieldset(title, body, extra) {
    return el('fieldset', { class: 'pz-sf-set' }, [el('legend', { class: 'pz-sf-legend', text: title })].concat(body, extra ? [extra] : []));
  }
  function sideFilters() {
    var out = [];
    var active = state.dmin || state.tiendas.length || state.marcas.length || state.pmin != null || state.pmax != null;
    out.push(el('div', { class: 'pz-sf-head' }, [
      el('h2', { class: 'pz-sf-title', text: 'Filtros' }),
      active ? el('button', { type: 'button', class: 'pz-sf-clear', 'data-k': 'sf-clear', onclick: function () { go({ dmin: 0, tiendas: [], marcas: [], pmin: null, pmax: null, orden: 'descuento' }); }, text: 'Quitar todos' }) : null,
    ]));
    // Tipo de oferta: Todos, 30/50/70 % o «Bajaron de precio».
    if (state.vista === 'descuento') out.push(fieldset('Descuento que anuncia la tienda', [el('div', { class: 'pz-sf-pills', role: 'group', 'aria-label': 'Descuento que anuncia la tienda' }, offerOptions('pz-sf-pill', 's'))]));
    // Precio
    var f = data && data.facetas;
    var pmin = el('input', { type: 'number', inputmode: 'decimal', min: '0', class: 'pz-sf-num', id: 'pz-sf-pmin', 'data-k': 'sf-pmin', placeholder: f ? String(Math.floor(f.precio.min)) : 'Mín.', value: state.pmin != null ? String(state.pmin) : null });
    var pmax = el('input', { type: 'number', inputmode: 'decimal', min: '0', class: 'pz-sf-num', id: 'pz-sf-pmax', 'data-k': 'sf-pmax', placeholder: f ? String(Math.ceil(f.precio.max)) : 'Máx.', value: state.pmax != null ? String(state.pmax) : null });
    var priceOpen = openSection.precio != null ? openSection.precio : (state.pmin != null || state.pmax != null);
    var priceDet = el('details', { class: 'pz-sf-det' }, [el('summary', { class: 'pz-sf-sum', 'data-k': 'sf-sum-precio' }, [el('span', { text: 'Precio' }), state.pmin != null || state.pmax != null ? el('span', { class: 'pz-sf-badge', text: '1' }) : null, el('span', { class: 'pz-sf-chev', 'aria-hidden': 'true' })])]);
    priceDet.open = priceOpen;
    priceDet.addEventListener('toggle', function () { openSection.precio = priceDet.open; });
    out.push(priceDet);
    priceDet.appendChild(el('div', { class: 'pz-sf-det-body' }, [el('form', { class: 'pz-sf-range', onsubmit: function (e) {
      e.preventDefault();
      var a = pmin.value === '' ? null : +pmin.value, b = pmax.value === '' ? null : +pmax.value;
      if (a != null && b != null && a > b) { var t = a; a = b; b = t; }
      go({ pmin: a, pmax: b });
    } }, [
      el('label', { class: 'pz-sr', for: 'pz-sf-pmin', text: 'Precio mínimo' }), pmin,
      el('span', { class: 'pz-sf-dash', 'aria-hidden': 'true', text: '–' }),
      el('label', { class: 'pz-sr', for: 'pz-sf-pmax', text: 'Precio máximo' }), pmax,
      el('button', { type: 'submit', class: 'pz-sf-go', 'data-k': 'sf-go', 'aria-label': 'Aplicar precio' }, ['OK']),
    ])]));
    // Tienda y marca: casillas que se aplican al marcar.
    var facet = function (name, title, list, selected) {
      if (!list || !list.length) return null;
      var max = 6;
      var shown = openFacet[name] ? list : list.slice(0, max);
      // Lo elegido siempre a la vista, aunque esté más abajo de la lista.
      selected.forEach(function (id) { if (!shown.some(function (x) { return x.id === id; })) { var it = list.filter(function (x) { return x.id === id; })[0]; if (it) shown = shown.concat([it]); } });
      var body = [el('ul', { class: 'pz-sf-list' }, shown.map(function (x) {
        var id = 'pz-sf-' + name + '-' + x.id.replace(/[^a-z0-9]/gi, '');
        var input = el('input', { type: 'checkbox', id: id, 'data-k': id, value: x.id });
        input.checked = selected.indexOf(x.id) >= 0;
        input.addEventListener('change', function () {
          var next = selected.filter(function (y) { return y !== x.id; });
          if (input.checked) next.push(x.id);
          var o = {}; o[name] = next; go(o);
        });
        return el('li', {}, [el('label', { class: 'pz-sf-opt', for: id }, [input, el('span', { class: 'pz-sf-box', 'aria-hidden': 'true' }), el('span', { class: 'pz-sf-name', text: x.nombre }), el('span', { class: 'pz-cat-count', text: int(x.n) })])]);
      }))];
      var more = list.length > max ? el('button', { type: 'button', class: 'pz-sf-more', 'data-k': 'sf-more-' + name, 'aria-expanded': String(!!openFacet[name]), onclick: function () { openFacet[name] = !openFacet[name]; render(); }, text: openFacet[name] ? 'Ver menos' : 'Ver todas (' + list.length + ')' }) : null;
      // Plegable: cerrado de entrada (salvo que haya algo marcado) para que los filtros ocupen poco.
      var isOpen = openSection[name] != null ? openSection[name] : selected.length > 0;
      var det = el('details', { class: 'pz-sf-det' }, [
        el('summary', { class: 'pz-sf-sum', 'data-k': 'sf-sum-' + name }, [el('span', { text: title }), selected.length ? el('span', { class: 'pz-sf-badge', text: String(selected.length) }) : null, el('span', { class: 'pz-sf-chev', 'aria-hidden': 'true' })]),
        el('div', { class: 'pz-sf-det-body' }, body.concat(more ? [more] : [])),
      ]);
      det.open = isOpen;
      det.addEventListener('toggle', function () { openSection[name] = det.open; });
      return det;
    };
    if (f) {
      out.push(facet('tiendas', 'Tienda', f.tiendas, state.tiendas));
      out.push(facet('marcas', 'Marca', f.marcas, state.marcas));
    }
    return out.filter(Boolean);
  }

  function listing(found) {
    var box = el('div', { class: 'pz-cat-list' });
    var title = found.sub ? found.sub.nombre : found.grupo.nombre;
    if (enRuta()) document.title = 'Ofertas en ' + title + ' | Preciazo';
    box.appendChild(el('div', { class: 'pz-cat-head' }, [
      el('h2', { class: 'pz-cat-title', text: title }),
      el('p', { class: 'pz-cat-sub-count', 'aria-live': 'polite', text: data && !loading ? int(data.total) + (data.total === 1 ? ' producto' : ' productos') : '' }),
    ]));
    box.appendChild(viewSwitch());
    // Celular y tablet: una sola fila con «Categoría» y «Filtros» (cada uno abre una hoja).
    box.appendChild(mobileBar(found));
    var chips = activeChips();
    if (chips) box.appendChild(chips);
    if (error) { box.appendChild(errorBox(error, function () { loadList(false); })); return box; }
    // Mientras carga se deja lo anterior atenuado (la página no salta); sin nada previo, siluetas.
    if (!data) { box.appendChild(skeleton(false)); return box; }
    if (loading === 'all') { box.classList.add('is-loading'); box.appendChild(el('div', { class: 'pz-cat-progress', role: 'status', 'aria-label': 'Cargando productos' })); }
    if (!data.items.length && state.vista !== 'descuento' && !state.tiendas.length && !state.marcas.length && state.pmin == null && state.pmax == null) {
      var sube = state.vista === 'subieron';
      box.appendChild(el('div', { class: 'pz-cat-empty' }, [
        el('p', { class: 'pz-cat-empty-title', text: sube ? 'Ningún producto de esta categoría subió de precio estos días.' : 'Todavía no hay bajadas de precio que mostrar.' }),
        el('p', { text: 'Cada madrugada comparamos el precio de cada producto con el de la noche anterior. Los cambios aparecen aquí al día siguiente y se quedan 3 días.' }),
        el('button', { type: 'button', class: 'pz-cat-btn', onclick: function () { go({ vista: 'descuento', orden: 'descuento' }); }, text: 'Ver todos los descuentos' }),
      ]));
      return box;
    }
    if (!data.items.length) {
      box.appendChild(el('div', { class: 'pz-cat-empty' }, [
        el('p', { text: 'Ningún producto coincide con estos filtros.' }),
        el('div', { class: 'pz-cat-empty-actions' }, [
          state.q ? el('a', { class: 'pz-cat-btn is-primary', href: '/?q=' + encodeURIComponent(state.q), text: 'Buscar en todas las tiendas' }) : null,
          el('button', { type: 'button', class: 'pz-cat-btn', onclick: function () { go({ dmin: 0, tiendas: [], marcas: [], pmin: null, pmax: null, q: '' }); }, text: 'Quitar filtros' }),
        ]),
      ]));
      return box;
    }
    var grid = el('ul', { class: 'pz-cat-grid', 'aria-label': 'Productos' });
    // Entrada: solo las tarjetas nuevas (al cambiar de filtro o al mostrar más), en cascada corta.
    var from = data._fresh ? (data._from || 0) : -1;
    data.items.forEach(function (it, i) {
      var li = card(it);
      if (from >= 0 && i >= from) { li.classList.add('pz-in'); li.style.setProperty('--i', String(Math.min(i - from, 11))); }
      grid.appendChild(li);
    });
    data._fresh = false;
    box.appendChild(grid);
    if (data.items.length < data.total) {
      var next = Math.min(STEP, data.total - data.items.length);
      box.appendChild(el('div', { class: 'pz-mas' }, [
        el('p', { class: 'pz-mas-estado', 'aria-live': 'polite', text: 'Viendo ' + int(data.items.length) + ' de ' + int(data.total) + ' productos' }),
        el('button', { type: 'button', class: 'pz-mas-btn', disabled: loading === 'more', onclick: function () { loadList(true); }, text: loading === 'more' ? 'Cargando…' : 'Mostrar ' + next + ' más' }),
      ]));
    }
    return box;
  }

  function filterCount() {
    return (state.dmin ? 1 : 0) + state.tiendas.length + state.marcas.length + (state.pmin != null || state.pmax != null ? 1 : 0);
  }
  function mobileBar(found) {
    var n = filterCount();
    var chev = el('span', { class: 'pz-mb-chev', 'aria-hidden': 'true' });
    return el('div', { class: 'pz-mb' }, [
      el('button', { type: 'button', class: 'pz-mb-btn pz-mb-cat', 'aria-haspopup': 'dialog', onclick: openCategories }, [
        el('span', { class: 'pz-mb-label', text: 'Categoría' }), el('span', { class: 'pz-mb-value', text: found.sub.nombre }), chev,
      ]),
      el('button', { type: 'button', class: 'pz-mb-btn pz-cat-filter-btn', 'aria-haspopup': 'dialog', onclick: openFilters }, [
        el('span', { class: 'pz-mb-label', text: 'Filtros' }),
        el('span', { class: 'pz-mb-value', text: n ? n + (n === 1 ? ' activo' : ' activos') : 'Ninguno' }),
        n ? el('span', { class: 'pz-cat-badge', text: String(n) }) : el('span', { class: 'pz-mb-icon', 'aria-hidden': 'true' }),
      ]),
    ]);
  }
  // Hoja con todas las categorías, agrupadas; la actual marcada.
  function openCategories() {
    var dlg = el('dialog', { class: 'pz-cat-dialog', 'aria-labelledby': 'pz-cat-dlg-c' });
    var groups = tree.filter(function (g) { return g.sub.some(function (x) { return subCount(x) > 0; }); }).map(function (g) {
      var subs = g.sub.filter(function (s) { return subCount(s) > 0; });
      return el('section', { class: 'pz-cs-group' }, [
        el('h3', { class: 'pz-cs-title', text: g.nombre }),
        el('ul', { class: 'pz-cs-list' }, subs.map(function (s) {
          var key = g.slug + '/' + s.slug;
          var cur = key === state.cat;
          return el('li', {}, [el('button', { type: 'button', class: 'pz-cs-item', 'aria-current': cur ? 'true' : null, onclick: function () { dlg.close(); if (!cur) go({ cat: key }); }, ontouchstart: function () { prefetch(key); } }, [
            el('span', { class: 'pz-cs-name', text: s.nombre }), el('span', { class: 'pz-cat-count', text: int(subCount(s)) }),
          ])]);
        })),
      ]);
    });
    dlg.appendChild(el('div', { class: 'pz-f-form' }, [
      el('div', { class: 'pz-f-head' }, [el('h2', { id: 'pz-cat-dlg-c', text: 'Categorías' }), el('button', { type: 'button', class: 'pz-f-close', 'aria-label': 'Cerrar', onclick: function () { dlg.close(); } })]),
      el('div', { class: 'pz-f-body' }, groups),
    ]));
    dlg.addEventListener('close', function () { dlg.remove(); var b = root && root.querySelector('.pz-mb-cat'); if (b) b.focus(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    document.body.appendChild(dlg);
    dlg.showModal();
    // La categoría actual a la vista dentro de la hoja. Sin scrollIntoView: en iPhone mueve toda la
    // pantalla y la hoja queda fuera de la vista (solo se ve el fondo gris).
    var curBtn = dlg.querySelector('[aria-current="true"]');
    var body = dlg.querySelector('.pz-f-body');
    if (curBtn && body) requestAnimationFrame(function () {
      var top = curBtn.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
      body.scrollTop = Math.max(0, top - body.clientHeight / 2 + curBtn.offsetHeight / 2);
    });
  }

  function toolbar() {
    var disc = el('div', { class: 'pz-cat-disc', role: 'group', 'aria-label': 'Descuento' }, offerOptions('pz-cat-chip', ''));
    var n = state.tiendas.length + state.marcas.length + (state.pmin != null || state.pmax != null ? 1 : 0);
    var fbtn = el('button', { type: 'button', class: 'pz-cat-btn pz-cat-filter-btn', 'aria-haspopup': 'dialog', onclick: openFilters }, ['Filtros', n ? el('span', { class: 'pz-cat-badge', text: String(n) }) : null]);
    return el('div', { class: 'pz-cat-tools' }, [disc, el('div', { class: 'pz-cat-tools-right' }, [fbtn])]);
  }

  function activeChips() {
    var chips = [];
    var names = {};
    if (data) {
      data.facetas.tiendas.forEach(function (t) { names['t:' + t.id] = t.nombre; });
      data.facetas.marcas.forEach(function (m) { names['m:' + m.id] = m.nombre; });
    }
    state.tiendas.forEach(function (t) { chips.push({ text: names['t:' + t] || t, rm: function () { go({ tiendas: state.tiendas.filter(function (x) { return x !== t; }) }); } }); });
    state.marcas.forEach(function (m) { chips.push({ text: names['m:' + m] || m, rm: function () { go({ marcas: state.marcas.filter(function (x) { return x !== m; }) }); } }); });
    if (state.pmin != null || state.pmax != null) chips.push({ text: (state.pmin != null ? money(state.pmin) : 'S/ 0') + ' – ' + (state.pmax != null ? money(state.pmax) : 'más'), rm: function () { go({ pmin: null, pmax: null }); } });
    if (!chips.length) return null;
    return el('div', { class: 'pz-cat-active' }, chips.map(function (c) {
      return el('button', { type: 'button', class: 'pz-cat-active-chip', 'aria-label': 'Quitar filtro ' + c.text, onclick: c.rm }, [c.text, el('span', { 'aria-hidden': 'true', class: 'pz-cat-x' })]);
    }).concat([el('button', { type: 'button', class: 'pz-cat-clear', onclick: function () { go({ tiendas: [], marcas: [], pmin: null, pmax: null }); }, text: 'Quitar todos' })]));
  }

  var fecha = function (iso) {
    try { return new Date(iso).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', timeZone: 'America/Lima' }); } catch (e) { return ''; }
  };
  function card(it) {
    // En «Bajaron de precio» se muestra la bajada medida por nosotros (precio del recorrido anterior).
    var drop = it.anterior && it.anterior > it.precio;
    var rise = state.vista === 'subieron' && it.subio > 0 && it.anterior > 0;
    var pct = drop ? it.bajo : rise ? it.subio : it.descuento;
    var before = drop ? it.anterior : it.antes;
    var tag = it.etiqueta;
    if (tag && ((drop && tag.tipo === 'bajo') || (rise && tag.tipo === 'subio'))) tag = null;   // ya va en la línea «según Preciazo»
    var logo = '/store-logos/' + it.store + '.png';
    // Al comparador va el nombre común («Televisor Samsung 55"») y el producto, para resaltarlo allá.
    var compare = '/?q=' + encodeURIComponent(it.comun || nombreComun(it)) + '&ver=' + encodeURIComponent(it.id) + '&verurl=' + encodeURIComponent(it.url);
    return el('li', { class: 'pz-cp' }, [
      el('a', { class: 'pz-cp-media', href: it.url, target: '_blank', rel: 'noopener nofollow', tabindex: '-1', 'aria-hidden': 'true' }, [
        it.imagen ? el('img', { src: it.imagen, alt: '', loading: 'lazy', decoding: 'async', width: '300', height: '300' }) : null,
      ]),
      el('div', { class: 'pz-cp-body' }, [
        el('p', { class: 'pz-cp-store' }, [el('img', { src: logo, alt: '', width: '18', height: '18', loading: 'lazy', onerror: function (e) { e.target.remove(); } }), it.tienda]),
        it.estado ? el('p', { class: 'pz-cp-estado', text: it.estado }) : null,
        el('h3', { class: 'pz-cp-name' }, [el('a', { href: it.url, target: '_blank', rel: 'noopener nofollow', title: it.nombre, text: it.corto || it.nombre })]),
        el('p', { class: 'pz-cp-price' }, [
          el('span', { class: 'pz-cp-now', text: money(it.precio) }),
          // Lo nuestro se dice con palabras («Lo vimos a»); el tachado queda para el «antes» de la tienda.
          drop ? null
            : before && !rise ? el('span', { class: 'pz-cp-was' }, [el('span', { class: 'pz-sr', text: 'Antes ' }), el('s', { class: 'pz-nw', text: money(before) }),
              it.descuento >= 5 ? el('span', { class: 'pz-cp-store-pct', title: 'Descuento que anuncia la tienda frente a su precio «antes»', text: '−' + it.descuento + ' % según la tienda' }) : null]) : null,
        ]),
        // Etiqueta de nuestro registro (más bajo en N días, bajó, subió, mismo precio).
        tag && tag.tipo === 'minimo' ? minimoTag(tag) : tag ? tagLine(tag) : null,
        // Lo medido por nosotros, en una línea y diciendo de quién es el dato (como «según la tienda»).
        drop || rise ? el('p', { class: 'pz-cp-save' + (rise ? ' is-rise' : '') }, [
          (drop ? 'Bajó ' : 'Subió ') + money(Math.abs(it.precio - it.anterior)) + ' (' + (drop ? '−' : '+') + pct + ' %) ',
          el('span', { class: 'pz-cp-src' }, ['según Preciazo', it.bajoEl ? ' · ' + fecha(it.bajoEl) : '']),
          el('span', { class: 'pz-cp-when' }, [' Antes ', el('span', { class: 'pz-nw', text: money(it.anterior) })])]) : null,
        it.colores && it.colores.length > 1 ? el('p', { class: 'pz-cp-colors', text: 'Colores: ' + lista(it.colores) }) : null,
        it.tambien && it.tambien.length ? el('p', { class: 'pz-cp-also' }, ['También en '].concat(it.tambien.map(function (t, i) {
          return [i ? (i === it.tambien.length - 1 ? ' y ' : ', ') : '', el('a', { href: t.url, target: '_blank', rel: 'noopener nofollow', text: t.tienda })];
        }).reduce(function (a, b) { return a.concat(b); }, []).filter(Boolean))) : null,
        el('div', { class: 'pz-cp-actions' }, [
          el('a', { class: 'pz-cp-go', href: it.url, target: '_blank', rel: 'noopener nofollow', text: 'Ver oferta', 'aria-label': 'Ver oferta en ' + it.tienda }),
          el('a', { class: 'pz-cp-compare', href: compare, onclick: function () { recordarElegido(it); }, 'aria-label': 'Comparar precios de este producto en todas las tiendas', title: 'Comparar en todas las tiendas' }, [compareIcon(), el('span', { class: 'pz-cp-compare-t', text: 'Comparar' })]),
        ]),
      ]),
    ]);
  }

  function lista(a) { return a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : a[0] || ''; }

  // Datos del producto para el comparador: si la búsqueda no lo trae, se muestra igual arriba.
  function recordarElegido(it) {
    try {
      sessionStorage.setItem('pz-elegido', JSON.stringify({ id: it.id, url: it.url, nombre: it.nombre, tienda: it.tienda,
        store: it.store, precio: it.precio, antes: it.antes, imagen: it.imagen, at: Date.now() }));
    } catch (e) { /* sin almacenamiento: el comparador solo no podrá mostrar la tarjeta fija */ }
  }

  // Etiquetas de nuestro registro con el mismo formato que «según la tienda»:
  // «Bajó S/ 80 según Preciazo · 8 dic.», «Mismo precio hace 16 días según Preciazo».
  function tagLine(tag) {
    var d = /\bel (\d{1,2} [a-zé]+\.?)/i.exec(tag.detalle || '');
    return el('p', { class: 'pz-cp-save is-' + tag.tipo, title: tag.detalle || '' }, [tag.texto + ' ',
      el('span', { class: 'pz-cp-src' }, ['según Preciazo', d ? ' · ' + d[1].replace(/\.?$/, '.') : '']),
      tag.detalle ? el('span', { class: 'pz-sr', text: '. ' + tag.detalle }) : null]);
  }

  // «El más bajo en N días»: sello propio, con ícono de flecha al piso.
  function minimoTag(tag) {
    var m = /(\d+)\s*d[ií]as?/.exec(tag.texto || '');
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('width', '14'); svg.setAttribute('height', '14');
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
    ['M8 2v8', 'm4.5 6.5 3.5 3.5 3.5-3.5', 'M3 14h10'].forEach(function (d) {
      var path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); svg.appendChild(path);
    });
    return el('p', { class: 'pz-cp-min', title: tag.detalle || '' }, [
      el('span', { class: 'pz-cp-min-ico' }, [svg]),
      el('span', { class: 'pz-cp-min-txt' }, [el('strong', { text: 'Precio más bajo' + (m ? ' en ' + m[1] + ' días' : '') }), el('span', { text: 'según Preciazo' })]),
      tag.detalle ? el('span', { class: 'pz-sr', text: '. ' + tag.detalle }) : null,
    ]);
  }

  // Nombre común para buscar en el comparador: tipo + marca + lo que lo distingue.
  // «Televisor SAMSUNG Mini LED 55" UHD 4K» → «Televisor Samsung 55"»;
  // «Celular Samsung Galaxy S25 Ultra 256GB» → «Celular Samsung Galaxy S25».
  function nombreComun(it) {
    var name = String(it.nombre || '').replace(/[″”“]|''/g, '"').replace(/\s+/g, ' ').trim();
    var t = name.split(' ');
    var cap = function (w) { return w.length > 3 && w === w.toUpperCase() && /[A-Z]/.test(w) ? w.charAt(0) + w.slice(1).toLowerCase() : w; };
    var brand = String(it.marca || '').toLowerCase().split(' ')[0];
    var bi = brand ? t.findIndex(function (w, i) { return i < 8 && w.toLowerCase() === brand; }) : -1;
    var head = bi > 1 ? [t[0], cap(t[bi])] : t.slice(0, bi + 1).map(function (w, i) { return i === bi ? cap(w) : w; });
    var rest = t.slice(bi + 1);
    // Televisores y monitores: el tamaño en pulgadas basta.
    if (/^(televisor|tv|smart|monitor)/i.test(name)) {
      var size = rest.map(function (w) { return /^(\d{2,3}(?:[.,]\d)?)(?:"|pulgadas|pulg\.?)$/i.exec(w); }).find(Boolean);
      if (!size) { var pm = /\b(\d{2,3})\s*(?:"|pulgadas|pulg)/i.exec(name); size = pm; }
      if (size) return head.concat(size[1] + '"').join(' ');
    }
    var out = [];
    for (var i = 0; i < rest.length && out.length < 3; i++) {
      // Código de modelo de tienda («15-fb2063dx»): demasiado específico, se corta antes.
      if (/^\d+-[a-z0-9]{4,}$/i.test(rest[i])) break;
      if (/^(de|del|para|con|y|e|la|el|los|las|en|a)$/i.test(rest[i])) continue;
      out.push(rest[i]);
      if (/\d/.test(rest[i])) break;
    }
    if (!out.some(function (w) { return /\d/.test(w); })) out = out.slice(0, 2);
    var q = head.concat(out).join(' ').replace(/[,;:(]+$/, '');
    return q.length >= 4 ? q.slice(0, 80) : name.slice(0, 80);
  }

  // Ícono «comparar» (flechas en sentidos opuestos, como arrow-left-right de Lucide).
  function compareIcon() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '20'); svg.setAttribute('height', '20');
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
    ['M8 3 4 7l4 4', 'M4 7h16', 'm16 21 4-4-4-4', 'M20 17H4'].forEach(function (d) {
      var path = document.createElementNS(ns, 'path'); path.setAttribute('d', d); svg.appendChild(path);
    });
    return svg;
  }

  function skeleton(withTree) {
    var g = el('ul', { class: 'pz-cat-grid', 'aria-hidden': 'true' });
    for (var i = 0; i < 8; i++) g.appendChild(el('li', { class: 'pz-cp is-skeleton' }, [el('div', { class: 'pz-cp-media' }), el('div', { class: 'pz-cp-body' }, [el('span', { class: 'pz-sk-line' }), el('span', { class: 'pz-sk-line is-short' })])]));
    var box = el('div', { class: withTree ? 'pz-catl' : '' }, [el('p', { class: 'pz-sr', role: 'status', text: 'Cargando productos…' }), g]);
    return box;
  }
  function errorBox(msg, retry) {
    return el('div', { class: 'pz-cat-empty', role: 'alert' }, [el('p', { text: msg }), el('button', { type: 'button', class: 'pz-cat-btn', onclick: retry, text: 'Reintentar' })]);
  }

  // ───────── panel de filtros (tienda, marca, precio) ─────────
  function openFilters() {
    if (!data) return;
    var tiendas = state.tiendas.slice();
    var marcas = state.marcas.slice();
    var offer = { vista: state.vista, dmin: state.dmin };
    var offerOpts = state.vista === 'descuento' ? DESCUENTOS.map(function (d) { return { v: 'descuento', d: d, label: d ? d + ' % o más' : 'Todos' }; }) : [];
    var offerBox = el('div', { class: 'pz-sf-pills', role: 'radiogroup', 'aria-label': 'Descuento' });
    var paintOffer = function () {
      Array.prototype.forEach.call(offerBox.children, function (b, i) { var o = offerOpts[i]; b.setAttribute('aria-checked', String(offer.vista === o.v && (o.v !== 'descuento' || offer.dmin === o.d))); });
    };
    offerOpts.forEach(function (o) {
      offerBox.appendChild(el('button', { type: 'button', role: 'radio', class: 'pz-sf-pill pz-f-pill' + (o.drop ? ' is-drop' : '') + (o.rise ? ' is-rise' : ''), onclick: function () { offer = { vista: o.v, dmin: o.d }; paintOffer(); }, text: o.label }));
    });
    paintOffer();
    var dlg = el('dialog', { class: 'pz-cat-dialog', 'aria-labelledby': 'pz-cat-dlg-t' });
    var check = function (list, f, name) {
      var id = 'pz-f-' + name + '-' + f.id.replace(/[^a-z0-9]/gi, '');
      var input = el('input', { type: 'checkbox', id: id, value: f.id });
      input.checked = list.indexOf(f.id) >= 0;
      input.addEventListener('change', function () {
        var i = list.indexOf(f.id);
        if (input.checked && i < 0) list.push(f.id);
        if (!input.checked && i >= 0) list.splice(i, 1);
      });
      return el('li', {}, [el('label', { for: id, class: 'pz-f-check' }, [input, el('span', { text: f.nombre }), el('span', { class: 'pz-cat-count', text: int(f.n) })])]);
    };
    var brandList = el('ul', { class: 'pz-f-list' }, data.facetas.marcas.map(function (m) { return check(marcas, m, 'm'); }));
    var brandSearch = el('input', { type: 'search', class: 'pz-f-search', placeholder: 'Buscar marca', 'aria-label': 'Buscar marca', oninput: function (e) {
      var t = e.target.value.trim().toLowerCase();
      Array.prototype.forEach.call(brandList.children, function (li) { li.hidden = t && li.textContent.toLowerCase().indexOf(t) < 0; });
    } });
    var pmin = el('input', { type: 'number', inputmode: 'decimal', min: '0', id: 'pz-f-pmin', class: 'pz-f-num', placeholder: String(Math.floor(data.facetas.precio.min)), value: state.pmin != null ? String(state.pmin) : null });
    var pmax = el('input', { type: 'number', inputmode: 'decimal', min: '0', id: 'pz-f-pmax', class: 'pz-f-num', placeholder: String(Math.ceil(data.facetas.precio.max)), value: state.pmax != null ? String(state.pmax) : null });
    var close = function () { dlg.close(); };
    dlg.appendChild(el('form', { method: 'dialog', class: 'pz-f-form', onsubmit: function (e) {
      e.preventDefault();
      var a = pmin.value === '' ? null : +pmin.value;
      var b = pmax.value === '' ? null : +pmax.value;
      if (a != null && b != null && a > b) { var t = a; a = b; b = t; }
      dlg.close();
      go({ vista: offer.vista, dmin: offer.dmin, tiendas: tiendas, marcas: marcas, pmin: a, pmax: b });
    } }, [
      el('div', { class: 'pz-f-head' }, [
        el('h2', { id: 'pz-cat-dlg-t', text: 'Filtros' }),
        el('button', { type: 'button', class: 'pz-f-close', 'aria-label': 'Cerrar', onclick: close }),
      ]),
      el('div', { class: 'pz-f-body' }, [
        offerOpts.length ? el('fieldset', { class: 'pz-f-set' }, [el('legend', { text: 'Descuento que anuncia la tienda' }), offerBox]) : null,
        el('fieldset', { class: 'pz-f-set' }, [el('legend', { text: 'Precio' }), el('div', { class: 'pz-f-range' }, [
          el('label', { for: 'pz-f-pmin' }, ['Desde (S/)', pmin]), el('label', { for: 'pz-f-pmax' }, ['Hasta (S/)', pmax]),
        ])]),
        el('fieldset', { class: 'pz-f-set' }, [el('legend', { text: 'Tienda' }), el('ul', { class: 'pz-f-list' }, data.facetas.tiendas.map(function (t) { return check(tiendas, t, 't'); }))]),
        data.facetas.marcas.length ? el('fieldset', { class: 'pz-f-set' }, [el('legend', { text: 'Marca' }), brandSearch, brandList]) : null,
      ]),
      el('div', { class: 'pz-f-foot' }, [
        el('button', { type: 'button', class: 'pz-cat-btn', onclick: function () { dlg.close(); go({ dmin: 0, tiendas: [], marcas: [], pmin: null, pmax: null }); }, text: 'Limpiar' }),
        el('button', { type: 'submit', class: 'pz-cat-btn is-primary', text: 'Aplicar filtros' }),
      ]),
    ]));
    dlg.addEventListener('close', function () { dlg.remove(); var b = root && root.querySelector('.pz-cat-filter-btn'); if (b) b.focus(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  // ───────── montaje ─────────
  function mount() {
    var node = document.getElementById('pz-categorias');
    if (!node) {
      if (root) { root = null; clearUrl(); }
      return;
    }
    if (node === root) return;
    root = node;
    state = readUrl();
    // Al abrir la sección desde el menú se crea un paso en el historial («atrás» vuelve a donde
    // estaba); si se llegó con un enlace (/descuentos/…) solo se ordena la dirección.
    writeUrl(!enRuta());
    loadTree();   // con copia guardada se dibuja al instante; esto solo la renueva
    loadList(false);
  }

  // «Atrás» / «adelante» del navegador dentro de la sección.
  window.addEventListener('pz-popstate', function () {
    // Fuera de /descuentos, rutas.js cambia de pestaña.
    if (!root || !enRuta() || !document.body.contains(root)) return;
    state = readUrl();
    loadList(false);
  });

  new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
