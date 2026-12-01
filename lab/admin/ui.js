// Lab admin frame, shared by the dashboard and the apps: toast, copy buttons, dialogs, menus,
// the account menu, the phone menu, the command palette and keyboard shortcuts.
// Screens add their own behavior on top through window.LabUI (see admin.js).
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var UI = window.LabUI = { $: $, $$: $$ };

  // ---------- toast ----------
  var toast = $('#toast'), toastTimer;
  function hideToast() { if (toast) toast.hidden = true; }
  function armToast() {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, toast.querySelector('form') ? 8000 : 4000);
  }
  function showToast(text) {
    if (!toast) return;
    var form = toast.querySelector('form');
    if (form) form.remove();
    toast.querySelector('.toast-text').textContent = text;
    toast.hidden = false;
    armToast();
  }
  if (toast) {
    toast.querySelector('.toast-close').addEventListener('click', hideToast);
    toast.addEventListener('mouseenter', function () { clearTimeout(toastTimer); });
    toast.addEventListener('mouseleave', armToast);
    if (!toast.hidden) armToast();
  }
  UI.showToast = showToast;

  function copy(text, done) {
    navigator.clipboard.writeText(text).then(function () { showToast(done); }, function () {
      window.prompt('Copy this:', text);
    });
  }
  UI.copy = copy;

  $$('[data-copy-url]').forEach(function (b) {
    b.addEventListener('click', function () { copy(b.getAttribute('data-copy-url'), 'Link copied'); });
  });

  // ---------- dialogs ----------
  function openDialog(id) {
    $$('dialog[open]').forEach(function (d) { d.close(); }); // never stack modals
    var d = document.getElementById(id);
    d.showModal();
    var first = d.querySelector('input:not([type=hidden]), textarea, select');
    if (first) { first.focus(); if (first.select) first.select(); }
    return d;
  }
  UI.openDialog = openDialog;
  $$('[data-open]').forEach(function (b) {
    b.addEventListener('click', function () { openDialog(b.getAttribute('data-open')); });
  });
  $$('dialog').forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); }); // backdrop
    $$('[data-close]', d).forEach(function (b) { b.addEventListener('click', function () { d.close(); }); });
  });

  // ---------- menus ----------
  // showMenu(menu, owner, position): position = true places a fixed menu under its button
  // (and closes it when the page scrolls); false leaves it to CSS.
  var openMenu = null, menuOwner = null, menuFixed = false;
  function closeMenu(focusBack) {
    if (!openMenu) return;
    openMenu.hidden = true;
    if (menuOwner) { menuOwner.setAttribute('aria-expanded', 'false'); if (focusBack) menuOwner.focus(); }
    openMenu = menuOwner = null;
  }
  function showMenu(menu, owner, position) {
    closeMenu();
    menu.hidden = false;
    if (position) {
      var r = owner.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
      var top = r.bottom + 4, left = r.right - w;
      if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
      menu.style.top = top + 'px';
      menu.style.left = Math.max(8, left) + 'px';
    }
    owner.setAttribute('aria-expanded', 'true');
    openMenu = menu; menuOwner = owner; menuFixed = !!position;
    var items = menuItems(menu);
    if (items[0]) items[0].focus();
  }
  function menuItems(menu) {
    return $$('[role^="menuitem"]', menu).filter(function (i) { return !i.closest('[hidden]') && i.offsetParent !== null; });
  }
  UI.showMenu = showMenu;
  UI.closeMenu = closeMenu;
  UI.isMenuOpen = function (menu, owner) { return openMenu === menu && (!owner || menuOwner === owner); };

  document.addEventListener('click', function (e) {
    if (openMenu && !openMenu.contains(e.target) && !menuOwner.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (!openMenu) return;
    var items = menuItems(openMenu), i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Tab') closeMenu();
  });
  window.addEventListener('scroll', function () { if (openMenu && menuFixed) closeMenu(); }, true);

  var account = $('[data-account]');
  if (account) {
    account.addEventListener('click', function () {
      var m = $('.account-menu');
      m.hidden ? showMenu(m, account, false) : closeMenu();
    });
  }

  // ---------- phone menu ----------
  // At 760px and below the sidebar is a drawer. While it's open the rest of the page is inert,
  // so Tab stays inside it; Esc, the close button or a tap outside closes it.
  var navToggle = $('[data-nav-toggle]'), side = $('#side');
  var phone = window.matchMedia('(max-width: 760px)');
  function navOpen() { return document.documentElement.classList.contains('nav-open'); }
  function setNav(open, focusBack) {
    if (!navToggle || !side) return;
    document.documentElement.classList.toggle('nav-open', open);
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    $$('.topbar, .main-col').forEach(function (el) { if (open) el.setAttribute('inert', ''); else el.removeAttribute('inert'); });
    if (open) {
      var here = $('.nav a[aria-current="page"]', side) || $('.nav a', side);
      if (here) here.focus();
    } else if (focusBack) navToggle.focus();
  }
  if (navToggle && side) {
    navToggle.addEventListener('click', function () { setNav(!navOpen()); });
    $$('[data-nav-close]').forEach(function (b) { b.addEventListener('click', function () { setNav(false, true); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && navOpen() && !openMenu) { e.preventDefault(); setNav(false, true); }
    });
    var onWidth = function () { if (!phone.matches && navOpen()) setNav(false); };
    if (phone.addEventListener) phone.addEventListener('change', onWidth); else phone.addListener(onWidth);
  }

  // ---------- command palette ----------
  // Items come from window.LAB.palette: {kind: 'page', id, name, url, row, list} or {kind: 'place', name, url}.
  // A page item scrolls to its row when the screen has it (UI.revealRow), else opens its list.
  var palette = $('#dlg-palette'), pInput = $('[data-palette-input]'), pList = $('[data-palette-list]'), pItems = [], pIndex = 0;
  function renderPalette() {
    var q = pInput.value.trim().toLowerCase();
    pItems = ((window.LAB && window.LAB.palette) || []).filter(function (it) {
      return !q || ((it.id || '') + ' ' + it.name).toLowerCase().indexOf(q) >= 0;
    }).slice(0, 12);
    pIndex = 0;
    pList.innerHTML = '';
    pItems.forEach(function (it, i) {
      var li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
      var id = document.createElement('span'); id.className = 'pid'; id.textContent = it.id || '';
      var name = document.createElement('span'); name.textContent = it.name;
      var kind = document.createElement('span'); kind.className = 'ptype'; kind.textContent = it.kind === 'page' ? 'page' : 'go to';
      li.appendChild(id); li.appendChild(name); li.appendChild(kind);
      li.addEventListener('mousemove', function () { selectPalette(i); });
      li.addEventListener('click', function () { choosePalette(i); });
      pList.appendChild(li);
    });
    if (!pItems.length) { var none = document.createElement('li'); none.textContent = 'Nothing matches.'; none.className = 'muted'; pList.appendChild(none); }
  }
  function selectPalette(i) {
    pIndex = i;
    $$('li', pList).forEach(function (li, j) { li.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
  }
  function choosePalette(i) {
    var it = pItems[i];
    if (!it) return;
    palette.close();
    if (it.kind === 'page') { if (document.getElementById(it.row) && UI.revealRow) UI.revealRow(it.row); else location.href = it.list + '#' + it.row; }
    else if (it.url.charAt(0) === '#') {
      var target = document.querySelector(it.url);
      if (target) { target.scrollIntoView({ behavior: 'smooth' }); if (target.focus) target.focus({ preventScroll: true }); }
    } else location.href = it.url;
  }
  function openPalette() {
    if (!palette) return;
    setNav(false);
    openDialog('dlg-palette');
    pInput.value = '';
    renderPalette();
    pInput.focus();
  }
  UI.openPalette = openPalette;
  if (palette) {
    pInput.addEventListener('input', renderPalette);
    pInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); selectPalette(Math.min(pIndex + 1, pItems.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); selectPalette(Math.max(pIndex - 1, 0)); }
      else if (e.key === 'Enter') { e.preventDefault(); choosePalette(pIndex); }
    });
  }
  $$('[data-open-palette]').forEach(function (b) { b.addEventListener('click', openPalette); });

  // The header search: on screens with a filterable list ([data-table]) the screen's own script
  // wires it to the list; everywhere else it opens the palette.
  var global = $('#global-search');
  if (global && !$('[data-table]')) {
    global.addEventListener('focus', function () { global.blur(); openPalette(); });
  }

  // ---------- shortcuts ----------
  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  $$('[data-mod-key]').forEach(function (k) { k.textContent = isMac ? '⌘K' : 'Ctrl K'; });
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && palette) { e.preventDefault(); openPalette(); return; }
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
    if (e.metaKey || e.ctrlKey || e.altKey || $('dialog[open]')) return;
    if (e.key === '/' && global) { e.preventDefault(); global.focus(); }
  });
})();
