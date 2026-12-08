// Cuenta en la cabecera: «Iniciar sesión» con Google, o el menú de la cuenta.
// Se monta después de que React toma la página (como portada.js) y vuelve a montarse si
// React rehace la cabecera.
(function () {
  'use strict';

  var MESSAGES = {
    ok: 'Sesión iniciada. Tus productos monitoreados ahora se guardan en tu cuenta.',
    cancelado: 'No se inició sesión.',
    error: 'No se pudo iniciar sesión. Intenta de nuevo.',
    'no-disponible': 'El inicio de sesión no está disponible en este momento.',
    'correo-sin-verificar': 'Tu cuenta de Google no tiene el correo verificado.',
    salida: 'Cerraste sesión.',
    eliminada: 'Tu cuenta y tu lista de monitoreo se eliminaron.',
  };

  var state = { enabled: false, user: null, loaded: false };
  var root = null;

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'html') n.innerHTML = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  // Logotipo «G» de Google, en sus colores oficiales.
  var G = '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 9 0 9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>';

  function toast(text) {
    var t = el('div', { class: 'pz-toast', role: 'status', text: text });
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('is-in'); });
    setTimeout(function () { t.classList.remove('is-in'); setTimeout(function () { t.remove(); }, 300); }, 4200);
  }

  function next() {
    return location.pathname + location.search;
  }

  function initials(user) {
    var s = (user.name || user.email || '?').trim();
    return s.charAt(0).toUpperCase();
  }

  // Con sesión iniciada, el botón de tema de la cabecera (.pz-tema) se oculta y el cambio
  // de tema vive en el menú de la cuenta. El menú pulsa ese mismo botón para que React
  // guarde la preferencia como siempre.
  var MOON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
  var SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  function isDark() { return document.documentElement.classList.contains('dark'); }
  function paintTheme(item) {
    item.innerHTML = (isDark() ? SUN : MOON) + '<span>' + (isDark() ? 'Modo claro' : 'Modo oscuro') + '</span>';
  }

  function render() {
    if (!root) return;
    root.textContent = '';
    document.documentElement.classList.toggle('pz-con-cuenta', !!(state.enabled && state.user));
    if (!state.loaded || !state.enabled) return;

    if (!state.user) {
      root.appendChild(el('a', {
        class: 'pz-login', href: '/api/auth/google?next=' + encodeURIComponent(next()),
        html: G + '<span class="pz-login-long">Iniciar sesión</span><span class="pz-login-short">Entrar</span>',
      }));
      return;
    }

    var u = state.user;
    var avatar = u.picture
      ? el('img', { src: u.picture, alt: '', width: '32', height: '32', referrerpolicy: 'no-referrer' })
      : el('span', { class: 'pz-avatar-letter', text: initials(u) });
    var btn = el('button', { type: 'button', class: 'pz-avatar', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'Tu cuenta: ' + (u.name || u.email || '') }, [avatar]);
    var theme = el('button', { type: 'button', role: 'menuitem', class: 'pz-menu-item pz-menu-tema' });
    paintTheme(theme);
    var logout = el('button', { type: 'button', role: 'menuitem', class: 'pz-menu-item', text: 'Cerrar sesión' });
    var del = el('button', { type: 'button', role: 'menuitem', class: 'pz-menu-item is-danger', text: 'Eliminar mi cuenta' });
    var menu = el('div', { class: 'pz-menu', role: 'menu', hidden: '' }, [
      el('div', { class: 'pz-menu-head' }, [
        el('p', { class: 'pz-menu-name', text: u.name || 'Tu cuenta' }),
        u.email ? el('p', { class: 'pz-menu-email', text: u.email }) : null,
      ]),
      el('p', { class: 'pz-menu-note', text: 'Tus productos monitoreados se guardan en tu cuenta y los ves en cualquier dispositivo.' }),
      theme,
      el('div', { class: 'pz-menu-sep', role: 'separator' }),
      logout,
      del,
    ]);

    function open(v) {
      menu.hidden = !v;
      btn.setAttribute('aria-expanded', v ? 'true' : 'false');
      if (v) { paintTheme(theme); theme.focus(); }
    }
    btn.addEventListener('click', function (e) { e.stopPropagation(); open(menu.hidden); });
    document.addEventListener('click', function (e) { if (!root.contains(e.target)) open(false); });
    menu.addEventListener('keydown', function (e) {
      var items = [theme, logout, del];
      var i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { open(false); btn.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i + items.length - 1) % items.length].focus(); }
    });

    theme.addEventListener('click', function () {
      var b = document.querySelector('.pz-tema');
      if (b) b.click();
      else {
        var dark = !isDark();
        document.documentElement.classList.toggle('dark', dark);
        try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) {}
      }
      requestAnimationFrame(function () { paintTheme(theme); });
    });
    logout.addEventListener('click', function () {
      fetch('/api/auth/logout', { method: 'POST' }).finally(function () {
        location.href = location.pathname + '?cuenta=salida';
      });
    });
    del.addEventListener('click', function () {
      if (!window.confirm('¿Eliminar tu cuenta de Preciazo? Se borrarán tu cuenta y tu lista de productos monitoreados. Esto no se puede deshacer.')) return;
      fetch('/api/auth/delete', { method: 'POST' }).then(function (r) {
        if (!r.ok) throw new Error();
        location.href = location.pathname + '?cuenta=eliminada';
      }).catch(function () { toast('No se pudo eliminar la cuenta. Intenta de nuevo.'); });
    });

    root.appendChild(btn);
    root.appendChild(menu);
  }

  function hydrated() {
    var main = document.querySelector('main');
    return !!main && Object.keys(main).some(function (k) { return k.indexOf('__reactFiber') === 0; });
  }

  function mount() {
    var slot = document.querySelector('header .ml-auto');
    if (!slot) return false;
    if (root && slot.contains(root)) return true;
    root = root || el('div', { id: 'pz-cuenta', class: 'pz-cuenta' });
    slot.appendChild(root);
    render();
    return true;
  }

  // Cambio de tema con un fundido corto (View Transitions) en lugar de un salto. Envuelve el clic
  // del botón de tema de React: se espera a que cambie la clase de <html> para tomar la foto nueva.
  var themeFlag = false;
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('.pz-tema');
    if (!btn || themeFlag || !document.startViewTransition) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    e.stopPropagation();
    document.startViewTransition(function () {
      return new Promise(function (resolve) {
        var html = document.documentElement;
        var mo = new MutationObserver(function () { mo.disconnect(); resolve(); });
        mo.observe(html, { attributes: true, attributeFilter: ['class'] });
        setTimeout(function () { mo.disconnect(); resolve(); }, 300);
        themeFlag = true;
        try { btn.click(); } finally { themeFlag = false; }
      });
    });
  }, true);

  // ───────────── Monitorear exige iniciar sesión ─────────────
  // Sin sesión, «Monitorear», «Agregar enlace» y las secciones Monitoreados, Alertas y Cupones abren una
  // ventana para entrar con Google; al volver, la persona queda en la misma página. El servidor
  // también rechaza guardar sin sesión (401), así que esto es la cara amable de esa regla.
  var dialog = null;
  var lastFocus = null;
  function closeLogin() {
    if (!dialog) return;
    dialog.remove();
    dialog = null;
    document.removeEventListener('keydown', onDialogKey, true);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onDialogKey(e) {
    if (!dialog) return;
    if (e.key === 'Escape') { e.preventDefault(); closeLogin(); return; }
    if (e.key === 'Tab') {
      var f = dialog.querySelectorAll('a[href], button');
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  function askLogin(reason) {
    if (dialog) return;
    lastFocus = document.activeElement;
    var TITLES = { lista: 'Inicia sesión para ver lo que monitoreas', cupones: 'Inicia sesión para ver los cupones', monitor: 'Inicia sesión para monitorear' };
    var TEXTS = {
      cupones: 'Los cupones y descuentos de las tiendas son para usuarios con cuenta. Solo necesitas tu cuenta de Google.',
    };
    var title = el('h2', { id: 'pz-login-title', class: 'pz-login-title', text: TITLES[reason] || TITLES.monitor });
    var go = el('a', { class: 'pz-login pz-login-big', href: '/api/auth/google?next=' + encodeURIComponent(next()), html: G + '<span>Continuar con Google</span>' });
    var later = el('button', { type: 'button', class: 'pz-login-later', text: 'Ahora no' });
    later.addEventListener('click', closeLogin);
    var card = el('div', { class: 'pz-login-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pz-login-title', 'aria-describedby': 'pz-login-text' }, [
      title,
      el('p', { id: 'pz-login-text', class: 'pz-login-text', text: TEXTS[reason] || 'Guarda productos, recibe avisos cuando bajen de precio y míralos en cualquier dispositivo. Solo necesitas tu cuenta de Google.' }),
      go,
      later,
    ]);
    dialog = el('div', { class: 'pz-login-scrim' }, [card]);
    dialog.addEventListener('mousedown', function (e) { if (e.target === dialog) closeLogin(); });
    document.body.appendChild(dialog);
    document.addEventListener('keydown', onDialogKey, true);
    go.focus();
  }
  function needsLogin() { return state.loaded && state.enabled && !state.user; }
  document.addEventListener('click', function (e) {
    if (!needsLogin() || !e.target.closest) return;
    var btn = e.target.closest('button, a');
    if (!btn || (dialog && dialog.contains(btn))) return;
    var text = (btn.textContent || '').trim();
    var label = btn.getAttribute('aria-label') || '';
    var nav = btn.getAttribute('data-nav') || '';
    var monitor = (btn.closest('main article') && /^Monitorear$/.test(text)) || label === 'Agregar enlace';
    var lista = nav === 'monitoreo' || nav === 'alertas' || /-trigger-(monitoreo|alertas)$/.test(btn.id || '');
    var cupones = nav === 'cupones' || /-trigger-cupones$/.test(btn.id || '');
    if (!monitor && !lista && !cupones) return;
    e.preventDefault();
    e.stopPropagation();
    askLogin(cupones ? 'cupones' : lista ? 'lista' : 'monitor');
  }, true);

  function start() {
    // Aviso del resultado al volver de Google, y se quita de la dirección.
    var params = new URLSearchParams(location.search);
    var msg = params.get('cuenta');
    if (msg) {
      params.delete('cuenta');
      var clean = location.pathname + (params.toString() ? '?' + params : '') + location.hash;
      try { history.replaceState(history.state, '', clean); } catch (e) {}
      if (MESSAGES[msg]) setTimeout(function () { toast(MESSAGES[msg]); }, 400);
    }

    fetch('/api/auth/me', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      state = { enabled: !!d.enabled, user: d.user || null, loaded: true };
      render();
      // Otras partes de la página (el saludo de la portada) usan la sesión sin volver a pedirla.
      window.__pzUsuario = state.user;
      try { window.dispatchEvent(new CustomEvent('pz:usuario', { detail: state.user })); } catch (e) {}
    }).catch(function () {});

    mount();
    new MutationObserver(function () { mount(); }).observe(document.body, { childList: true, subtree: true });
  }

  (function wait() {
    if (hydrated()) start();
    else setTimeout(wait, 60);
  })();
})();
