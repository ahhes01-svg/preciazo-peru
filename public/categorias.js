// Sección «Categorías»: los productos de las tiendas por categoría (catálogo que se recorre cada
// madrugada, ver engine/catalogo.js). Llena #pz-categorias cuando React muestra la sección.
//
// - Sin categoría elegida: todas las categorías con su cantidad de productos.
// - Con categoría: productos ordenados por descuento o precio, con filtros de descuento, tienda,
//   marca y precio, de 25 en 25. La categoría y los filtros van en la dirección (?cat=…), así un
//   enlace abre la misma vista.
(function () {
  'use strict';

  var STEP = 25;
  var DESCUENTOS = [0, 30, 50, 70];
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
    return 'S/ ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  var int = function (n) { return Number(n).toLocaleString('en-US'); };
  function findCat(cat) {
    if (!tree || !cat) return null;
    var p = cat.split('/');
    var g = tree.filter(function (x) { return x.slug === p[0]; })[0];
    var s = g && g.sub.filter(function (x) { return x.slug === p[1]; })[0];
    return g && s ? { grupo: g, sub: s } : null;
  }

  // ───────── dirección (?cat=…) ─────────
  function readUrl() {
    var q = new URLSearchParams(location.search);
    var list = function (k) { return (q.get(k) || '').split(',').filter(Boolean); };
    var num = function (k) { var v = q.get(k); return v != null && v !== '' && isFinite(+v) ? +v : null; };
    return {
      cat: /^[a-z0-9-]+\/[a-z0-9-]+$/.test(q.get('cat') || '') ? q.get('cat') : null,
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
    ['cat', 'orden', 'dmin', 'tiendas', 'marcas', 'pmin', 'pmax', 'q', 'buscar', 'seccion'].forEach(function (k) { q.delete(k); });
    if (state.cat) {
      q.set('cat', state.cat);
      if (state.orden !== 'descuento') q.set('orden', state.orden);
      if (state.dmin) q.set('dmin', String(state.dmin));
      if (state.tiendas.length) q.set('tiendas', state.tiendas.join(','));
      if (state.marcas.length) q.set('marcas', state.marcas.join(','));
      if (state.pmin != null) q.set('pmin', String(state.pmin));
      if (state.pmax != null) q.set('pmax', String(state.pmax));
      if (state.q) q.set('buscar', state.q);
    } else {
      q.set('seccion', 'categorias');
    }
    var s = q.toString().replace(/%2F/g, '/').replace(/%2C/g, ',');
    var url = location.pathname + (s ? '?' + s : '') + location.hash;
    if (url === location.pathname + location.search + location.hash) return;
    // Cambiar de categoría crea un paso en el historial («atrás» vuelve a la anterior);
    // los filtros solo reemplazan la dirección actual.
    if (push) history.pushState({ pzCat: true }, '', url); else history.replaceState(history.state, '', url);
  }
  function clearUrl() {
    var q = new URLSearchParams(location.search);
    var had = false;
    ['cat', 'orden', 'dmin', 'tiendas', 'marcas', 'pmin', 'pmax', 'buscar', 'seccion'].forEach(function (k) { if (q.has(k)) { had = true; q.delete(k); } });
    if (had) { var s = q.toString(); history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); }
  }

  // ───────── datos ─────────
  function loadTree() {
    if (!treeLoading) {
      treeLoading = fetch('/api/categorias').then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
        .then(function (d) { tree = d.arbol; render(); })
        .catch(function () { treeLoading = null; error = 'No se pudieron cargar las categorías.'; render(); });
    }
    return treeLoading;
  }
  function query(extra) {
    var q = new URLSearchParams();
    q.set('cat', state.cat);
    q.set('orden', state.orden);
    if (state.dmin) q.set('dmin', state.dmin);
    if (state.tiendas.length) q.set('tiendas', state.tiendas.join(','));
    if (state.marcas.length) q.set('marcas', state.marcas.join(','));
    if (state.pmin != null) q.set('pmin', state.pmin);
    if (state.pmax != null) q.set('pmax', state.pmax);
    if (state.q) q.set('q', state.q);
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
  function prefetch(cat) {
    var url = '/api/categoria?cat=' + encodeURIComponent(cat) + '&orden=descuento&desde=0&n=' + STEP;
    if (!cache[url]) getJson(url).catch(function () {});
  }

  function loadList(more) {
    if (!state.cat) return;
    if (ctrl) ctrl.abort();
    ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var desde = more && data ? data.items.length : 0;
    var url = query({ desde: desde, n: STEP });
    error = null;
    if (!more && cache[url]) { data = JSON.parse(JSON.stringify(cache[url])); loading = false; render(); return; }
    loading = more ? 'more' : 'all';
    render();
    getJson(url, ctrl && ctrl.signal)
      .then(function (d) {
        d = JSON.parse(JSON.stringify(d));
        if (more && data) { data.items = data.items.concat(d.items); data.total = d.total; }
        else data = d;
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
    Object.keys(next).forEach(function (k) { state[k] = next[k]; });
    if (catChanged) { state.tiendas = []; state.marcas = []; state.pmin = null; state.pmax = null; state.dmin = next.dmin || 0; state.q = ''; }
    writeUrl(catChanged);
    if (state.cat) loadList(false); else render();
    // Si la lista quedó arriba de la pantalla, se sube sin animación (el menú lateral queda fijo).
    if (catChanged && root) {
      var top = root.getBoundingClientRect().top + window.scrollY - 80;
      if (window.scrollY > top) window.scrollTo(0, top);
    }
  }

  // ───────── vista ─────────
  function render(focusFrom) {
    if (!root) return;
    if (!tree) {
      root.replaceChildren(error ? errorBox(error, function () { error = null; loadTree(); render(); }) : skeleton(true));
      return;
    }
    var found = state.cat ? findCat(state.cat) : null;
    if (state.cat && !found) { state.cat = null; writeUrl(); }
    // El menú lateral se arma una sola vez y solo se actualiza (no se mueve ni se cierra al tocarlo).
    if (!layout || !root.contains(layout.wrap)) {
      var nav = sidebar();
      var main = el('div', { class: 'pz-cat-main' });
      layout = { wrap: el('div', { class: 'pz-catl' }, [nav, main]), nav: nav, main: main };
      root.replaceChildren(layout.wrap);
    }
    syncTree();
    // Conserva el foco (por ejemplo, al escribir en «Buscar en …») aunque se redibuje la lista.
    var act = document.activeElement;
    var key = act && layout.main.contains(act) ? act.getAttribute('data-k') : null;
    var caret = key && act.selectionStart != null ? act.selectionStart : null;
    layout.main.replaceChildren(state.cat ? listing(found) : overview());
    if (key) {
      var back = layout.main.querySelector('[data-k="' + key + '"]');
      if (back) { back.focus({ preventScroll: true }); if (caret != null && back.setSelectionRange) try { back.setSelectionRange(caret, caret); } catch (e) {} }
    }
    if (focusFrom != null) {
      var cards = root.querySelectorAll('.pz-cp');
      var first = cards[focusFrom] && cards[focusFrom].querySelector('a');
      if (first) first.focus({ preventScroll: true });
    }
  }

  function syncTree() {
    var current = state.cat ? state.cat.split('/')[0] : null;
    if (current) openGroups[current] = true;
    layout.nav.querySelectorAll('.pz-cat-block').forEach(function (b) {
      var btn = b.firstChild, list = b.lastChild, o = !!openGroups[b.getAttribute('data-g')];
      btn.setAttribute('aria-expanded', String(o)); list.hidden = !o;
    });
    layout.nav.querySelectorAll('.pz-cat-sub').forEach(function (a) {
      if (a.getAttribute('data-c') === state.cat) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function sidebar() {
    var nav = el('nav', { class: 'pz-cat-tree', 'aria-label': 'Categorías' });
    if (!state.cat && tree[0]) openGroups[tree[0].slug] = true;
    tree.forEach(function (g) {
      var open = !!openGroups[g.slug];
      var id = 'pz-cat-g-' + g.slug;
      var total = g.sub.reduce(function (a, s) { return a + s.productos; }, 0);
      var btn = el('button', { type: 'button', class: 'pz-cat-group', 'aria-expanded': String(open), 'aria-controls': id, onclick: function () {
        var o = btn.getAttribute('aria-expanded') !== 'true';
        openGroups[g.slug] = o;
        btn.setAttribute('aria-expanded', String(o));
        list.hidden = !o;
      } }, [el('span', { text: g.nombre }), el('span', { class: 'pz-cat-count', text: int(total) }), el('span', { class: 'pz-cat-chev', 'aria-hidden': 'true' })]);
      var list = el('ul', { id: id, class: 'pz-cat-subs' });
      list.hidden = !open;
      g.sub.filter(function (s) { return s.productos > 0; }).forEach(function (s) {
        var key = g.slug + '/' + s.slug;
        list.appendChild(el('li', {}, [el('a', {
          href: '?cat=' + key, class: 'pz-cat-sub', 'data-c': key,
          onclick: function (e) { e.preventDefault(); go({ cat: key }); },
          onpointerenter: function () { prefetch(key); }, onfocus: function () { prefetch(key); },
        }, [el('span', { text: s.nombre }), el('span', { class: 'pz-cat-count', text: int(s.productos) })])]));
      });
      nav.appendChild(el('div', { class: 'pz-cat-block', 'data-g': g.slug }, [btn, list]));
    });
    return nav;
  }

  function overview() {
    var box = el('div', { class: 'pz-cat-over' });
    tree.forEach(function (g) {
      var subs = g.sub.filter(function (s) { return s.productos > 0; });
      if (!subs.length) return;
      box.appendChild(el('section', { class: 'pz-cat-over-group', 'aria-labelledby': 'pz-co-' + g.slug }, [
        el('h2', { id: 'pz-co-' + g.slug, class: 'pz-cat-over-title', text: g.nombre }),
        el('ul', { class: 'pz-cat-tiles' }, subs.map(function (s) {
          var key = g.slug + '/' + s.slug;
          return el('li', {}, [el('a', { href: '?cat=' + key, class: 'pz-cat-tile', onclick: function (e) { e.preventDefault(); go({ cat: key }); }, onpointerenter: function () { prefetch(key); }, ontouchstart: function () { prefetch(key); } }, [
            el('span', { class: 'pz-cat-tile-name', text: s.nombre }),
            el('span', { class: 'pz-cat-tile-n', text: int(s.productos) + ' productos' }),
          ])]);
        })),
      ]));
    });
    var hasAny = tree.some(function (g) { return g.sub.some(function (s) { return s.productos > 0; }); });
    if (!hasAny) box.appendChild(el('p', { class: 'pz-cat-empty', text: 'Estamos cargando el catálogo de las tiendas. Vuelve en unas horas.' }));
    return box;
  }

  function listing(found) {
    var box = el('div', { class: 'pz-cat-list' });
    box.appendChild(el('div', { class: 'pz-cat-head' }, [
      el('a', { href: '?seccion=categorias', class: 'pz-cat-back', onclick: function (e) { e.preventDefault(); go({ cat: null }); } }, ['Todas las categorías']),
      el('h2', { class: 'pz-cat-title', text: found.sub.nombre }),
      el('p', { class: 'pz-cat-sub-count', 'aria-live': 'polite', text: data && !loading ? int(data.total) + ' productos' : found.grupo.nombre }),
    ]));
    box.appendChild(findBox(found));
    box.appendChild(toolbar());
    var chips = activeChips();
    if (chips) box.appendChild(chips);
    if (error) { box.appendChild(errorBox(error, function () { loadList(false); })); return box; }
    // Mientras carga se deja lo anterior atenuado (la página no salta); sin nada previo, siluetas.
    if (!data) { box.appendChild(skeleton(false)); return box; }
    if (loading === 'all') { box.classList.add('is-loading'); box.appendChild(el('div', { class: 'pz-cat-progress', role: 'status', 'aria-label': 'Cargando productos' })); }
    if (!data.items.length) {
      box.appendChild(el('div', { class: 'pz-cat-empty' }, [
        el('p', { text: state.q ? 'Ningún producto de ' + found.sub.nombre + ' coincide con «' + state.q + '».' : 'Ningún producto coincide con estos filtros.' }),
        el('div', { class: 'pz-cat-empty-actions' }, [
          state.q ? el('a', { class: 'pz-cat-btn is-primary', href: '/?q=' + encodeURIComponent(state.q), text: 'Buscar en todas las tiendas' }) : null,
          el('button', { type: 'button', class: 'pz-cat-btn', onclick: function () { go({ dmin: 0, tiendas: [], marcas: [], pmin: null, pmax: null, q: '' }); }, text: 'Quitar filtros' }),
        ]),
      ]));
      return box;
    }
    var grid = el('ul', { class: 'pz-cat-grid', 'aria-label': 'Productos' });
    data.items.forEach(function (it) { grid.appendChild(card(it)); });
    box.appendChild(grid);
    box.appendChild(el('p', { class: 'pz-cat-note', text: 'El descuento es el que cada tienda declara frente a su precio «antes». Pronto mostraremos también el descuento frente al precio habitual, según el historial.' }));
    if (data.items.length < data.total) {
      var next = Math.min(STEP, data.total - data.items.length);
      box.appendChild(el('div', { class: 'pz-mas' }, [
        el('p', { class: 'pz-mas-estado', 'aria-live': 'polite', text: 'Viendo ' + int(data.items.length) + ' de ' + int(data.total) + ' productos' }),
        el('button', { type: 'button', class: 'pz-mas-btn', disabled: loading === 'more', onclick: function () { loadList(true); }, text: loading === 'more' ? 'Cargando…' : 'Mostrar ' + next + ' más' }),
      ]));
    }
    return box;
  }

  var findTimer = null;
  function findBox(found) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '16'); svg.setAttribute('height', '16');
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2'); svg.setAttribute('aria-hidden', 'true');
    ['M21 21l-4.3-4.3', 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z'].forEach(function (d) { var p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.appendChild(p); });
    var input = el('input', { type: 'search', 'data-k': 'buscar', enterkeyhint: 'search', autocomplete: 'off', maxlength: '60',
      placeholder: 'Buscar en ' + found.sub.nombre, 'aria-label': 'Buscar en ' + found.sub.nombre, value: state.q || null,
      oninput: function (e) {
        var v = e.target.value;
        clearTimeout(findTimer);
        findTimer = setTimeout(function () { if (v.trim() !== state.q) go({ q: v.trim() }); }, 350);
      },
      onkeydown: function (e) { if (e.key === 'Enter') { clearTimeout(findTimer); var v = e.target.value.trim(); if (v !== state.q) go({ q: v }); } },
    });
    // Comparar es el buscador principal (precios en vivo de todas las tiendas): desde aquí se
    // ofrece pasar la misma búsqueda allá, sin perder el filtro dentro de la categoría.
    var row = [el('div', { class: 'pz-cat-find', role: 'search' }, [svg, input])];
    if (state.q) row.push(el('a', { class: 'pz-cat-golive', href: '/?q=' + encodeURIComponent(state.q) }, ['Buscar «' + state.q + '» en todas las tiendas']));
    return el('div', { class: 'pz-cat-searchrow' }, row);
  }

  function toolbar() {
    var disc = el('div', { class: 'pz-cat-disc', role: 'group', 'aria-label': 'Descuento mínimo' }, DESCUENTOS.map(function (d) {
      return el('button', { type: 'button', class: 'pz-cat-chip', 'data-k': 'd' + d, 'aria-pressed': String(state.dmin === d), onclick: function () { go({ dmin: d }); }, text: d ? d + '% o más' : 'Todos' });
    }));
    var sel = el('select', { class: 'pz-cat-select', 'data-k': 'orden', 'aria-label': 'Ordenar por', onchange: function (e) { go({ orden: e.target.value }); } }, ORDENES.map(function (o) {
      var op = el('option', { value: o.id, text: o.nombre });
      if (o.id === state.orden) op.selected = true;
      return op;
    }));
    var n = state.tiendas.length + state.marcas.length + (state.pmin != null || state.pmax != null ? 1 : 0);
    var fbtn = el('button', { type: 'button', class: 'pz-cat-btn pz-cat-filter-btn', 'aria-haspopup': 'dialog', onclick: openFilters }, ['Filtros', n ? el('span', { class: 'pz-cat-badge', text: String(n) }) : null]);
    return el('div', { class: 'pz-cat-tools' }, [disc, el('div', { class: 'pz-cat-tools-right' }, [el('label', { class: 'pz-cat-sort' }, [el('span', { text: 'Ordenar' }), sel]), fbtn])]);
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

  function card(it) {
    var logo = '/store-logos/' + it.store + '.png';
    var compare = '/?q=' + encodeURIComponent(it.nombre.replace(/\s+/g, ' ').slice(0, 80));
    return el('li', { class: 'pz-cp' }, [
      el('a', { class: 'pz-cp-media', href: it.url, target: '_blank', rel: 'noopener nofollow', tabindex: '-1', 'aria-hidden': 'true' }, [
        it.imagen ? el('img', { src: it.imagen, alt: '', loading: 'lazy', decoding: 'async', width: '300', height: '300' }) : null,
        it.descuento >= 5 ? el('span', { class: 'pz-cp-off', text: '-' + it.descuento + '%' }) : null,
      ]),
      el('div', { class: 'pz-cp-body' }, [
        el('p', { class: 'pz-cp-store' }, [el('img', { src: logo, alt: '', width: '18', height: '18', loading: 'lazy', onerror: function (e) { e.target.remove(); } }), it.tienda]),
        it.marca ? el('p', { class: 'pz-cp-brand', text: it.marca }) : null,
        el('h3', { class: 'pz-cp-name' }, [el('a', { href: it.url, target: '_blank', rel: 'noopener nofollow', text: it.nombre })]),
        el('p', { class: 'pz-cp-price' }, [
          el('span', { class: 'pz-cp-now', text: money(it.precio) }),
          it.antes ? el('span', { class: 'pz-cp-was' }, [el('span', { class: 'pz-sr', text: 'Antes ' }), el('s', { text: money(it.antes) })]) : null,
        ]),
        it.tambien && it.tambien.length ? el('p', { class: 'pz-cp-also' }, ['También en '].concat(it.tambien.map(function (t, i) {
          return [i ? (i === it.tambien.length - 1 ? ' y ' : ', ') : '', el('a', { href: t.url, target: '_blank', rel: 'noopener nofollow', text: t.tienda })];
        }).reduce(function (a, b) { return a.concat(b); }, []).filter(Boolean))) : null,
        el('div', { class: 'pz-cp-actions' }, [
          el('a', { class: 'pz-cp-go', href: it.url, target: '_blank', rel: 'noopener nofollow', text: 'Ver oferta', 'aria-label': 'Ver oferta en ' + it.tienda }),
          el('a', { class: 'pz-cp-compare', href: compare, 'aria-label': 'Comparar precios de este producto en todas las tiendas', title: 'Comparar en todas las tiendas' }, [compareIcon()]),
        ]),
      ]),
    ]);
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
      go({ tiendas: tiendas, marcas: marcas, pmin: a, pmax: b });
    } }, [
      el('div', { class: 'pz-f-head' }, [
        el('h2', { id: 'pz-cat-dlg-t', text: 'Filtros' }),
        el('button', { type: 'button', class: 'pz-f-close', 'aria-label': 'Cerrar', onclick: close }),
      ]),
      el('div', { class: 'pz-f-body' }, [
        el('fieldset', { class: 'pz-f-set' }, [el('legend', { text: 'Precio' }), el('div', { class: 'pz-f-range' }, [
          el('label', { for: 'pz-f-pmin' }, ['Desde (S/)', pmin]), el('label', { for: 'pz-f-pmax' }, ['Hasta (S/)', pmax]),
        ])]),
        el('fieldset', { class: 'pz-f-set' }, [el('legend', { text: 'Tienda' }), el('ul', { class: 'pz-f-list' }, data.facetas.tiendas.map(function (t) { return check(tiendas, t, 't'); }))]),
        data.facetas.marcas.length ? el('fieldset', { class: 'pz-f-set' }, [el('legend', { text: 'Marca' }), brandSearch, brandList]) : null,
      ]),
      el('div', { class: 'pz-f-foot' }, [
        el('button', { type: 'button', class: 'pz-cat-btn', onclick: function () { dlg.close(); go({ tiendas: [], marcas: [], pmin: null, pmax: null }); }, text: 'Limpiar' }),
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
    // estaba); si se llegó con un enlace (?cat=… o ?seccion=categorias) solo se ordena la dirección.
    var q = new URLSearchParams(location.search);
    writeUrl(!q.get('cat') && q.get('seccion') !== 'categorias');
    if (!tree) loadTree();
    if (state.cat) loadList(false); else render();
  }

  // Un enlace con ?cat=… o ?seccion=categorias abre la sección al cargar la página.
  function openFromUrl() {
    var q = new URLSearchParams(location.search);
    if (!q.get('cat') && q.get('seccion') !== 'categorias') return true;
    var btn = document.querySelector('[data-nav="conectores"]');
    // Hasta que React toma la página, el botón no responde al clic.
    if (!btn || !Object.keys(btn).some(function (k) { return k.indexOf('__reactProps') === 0; })) return false;
    if (!document.getElementById('pz-categorias')) btn.click();
    return true;
  }
  var tries = 0;
  var opener = setInterval(function () { if (openFromUrl() || ++tries > 300) clearInterval(opener); }, 100);

  // «Atrás» / «adelante» del navegador dentro de la sección.
  window.addEventListener('popstate', function () {
    if (!root) return;
    var q = new URLSearchParams(location.search);
    if (!q.get('cat') && q.get('seccion') !== 'categorias') {
      var cmp = document.querySelector('[data-nav="comparar"]');
      if (cmp) cmp.click();
      return;
    }
    state = readUrl();
    data = null;
    if (state.cat) loadList(false); else render();
  });

  new MutationObserver(mount).observe(document.documentElement, { childList: true, subtree: true });
  mount();
})();
