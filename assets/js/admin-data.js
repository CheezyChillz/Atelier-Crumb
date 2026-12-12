/* ==========================================================
   admin-data.js - Member 4: shared data layer for the admin and
   staff dashboard (UI-07, UI-08).

   CONNECTED TO PHP/MySQL: every read and change goes through the
   PHP endpoints in /api (prepared statements and a role check on the
   server for every request - NFR-08, NFR-11).

     api/session.php   who is logged in
     api/logout.php    sign out
     api/menu.php      MENU_ITEM          (FR-04.5)
     api/orders.php    ORDER + ORDER_ITEM + PAYMENT (FR-04.2 to FR-04.4, FR-04.7 to FR-04.9)
     api/users.php     USER accounts      (FR-04.6)
     api/demo_seed.php "Reset demo data"

   The pages call loadMenu() / loadOrders() / loadUsers() (async),
   then read the results with getMenu() / getOrders() / getUsers().
   ========================================================== */
(function (global) {
  'use strict';

  const API = 'api/';
  const SEEN_KEY = 'ac_seen_orders';          // per-browser "already looked at" marks for the New badge
  const PICKUP_AVAILABILITY_KEY = 'ac_pickup_slot_availability';
  const NEW_FOR_MS = 30 * 60 * 1000;          // an order counts as new for 30 minutes

  const STATUSES = ['Received', 'Preparing', 'Ready for Pick-up', 'Collected', 'Cancelled'];
  const ACTIVE_STATUSES = ['Received', 'Preparing', 'Ready for Pick-up'];
  const CATEGORIES = ['Pastries', 'Beverages', 'Seasonal'];

  /* Same slot labels as checkout.js and api/_bootstrap.php slot_label(). */
  const SLOTS = [
    '9:00–10:00 AM', '10:00–11:00 AM', '11:00 AM–12:00 PM', '12:00–1:00 PM',
    '2:00–3:00 PM', '3:00–4:00 PM', '4:00–5:00 PM', '5:00–6:00 PM'
  ];
  const DEFAULT_PICKUP_AVAILABILITY = Object.fromEntries(SLOTS.map((slot) => [slot, true]));

  /* ---------- small helpers ---------- */
  const read = (key, fallback) => {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  };

  function getPickupSlotAvailability() {
    const saved = read(PICKUP_AVAILABILITY_KEY, {});
    return SLOTS.reduce((availability, slot) => {
      availability[slot] = saved && typeof saved[slot] === 'boolean'
        ? saved[slot]
        : DEFAULT_PICKUP_AVAILABILITY[slot];
      return availability;
    }, {});
  }

  function setPickupSlotAvailability(slot, available) {
    if (!SLOTS.includes(slot) || typeof available !== 'boolean') {
      throw new Error('Choose a valid pickup slot and availability.');
    }
    const availability = getPickupSlotAvailability();
    availability[slot] = available;
    if (!write(PICKUP_AVAILABILITY_KEY, availability)) {
      throw new Error('Pickup slot availability could not be saved in this browser.');
    }
    return availability;
  }

  function replacePickupSlotAvailability(availability) {
    const next = SLOTS.reduce((result, slot) => {
      result[slot] = availability && typeof availability[slot] === 'boolean'
        ? availability[slot]
        : DEFAULT_PICKUP_AVAILABILITY[slot];
      return result;
    }, {});
    if (!write(PICKUP_AVAILABILITY_KEY, next)) {
      throw new Error('Pickup slot availability could not be saved in this browser.');
    }
    return next;
  }

  /* Saves on the server first; the browser copy only changes once the server agreed,
     so a failed save never leaves the switch showing the wrong state. */
  async function savePickupSlotAvailability(slot, available) {
    if (!SLOTS.includes(slot) || typeof available !== 'boolean') {
      throw new Error('Choose a valid pickup slot and availability.');
    }
    const next = { ...getPickupSlotAvailability(), [slot]: available };
    const payload = Object.fromEntries(SLOTS.map((label) => [
      label,
      next[label] ? 'Available' : 'Not available'
    ]));
    await api('slots.php', { action: 'availability', availability: payload });
    return replacePickupSlotAvailability(next);
  }

  const pad = (n) => String(n).padStart(2, '0');
  const isoDate = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDays = (d, n) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };
  const round2 = (n) => Math.round(n * 100) / 100;

  /* ---------- talking to PHP ---------- */
  /* GET when no body; POST with JSON or FormData otherwise.
     Throws an Error with .status and .data (the server's JSON) on failure. */
  async function api(path, body) {
    const opts = { credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' } };
    if (body !== undefined) {
      opts.method = 'POST';
      if (body instanceof FormData) opts.body = body;
      else { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
    }
    let res;
    try { res = await fetch(API + path, opts); }
    catch (e) { const err = new Error('Cannot reach the server. Check your connection.'); err.status = 0; throw err; }
    let data = null;
    try { data = await res.json(); } catch (e) { /* not JSON, e.g. a host error page */ }
    if (res.status === 401) { location.replace('login.html'); }
    if (!res.ok || !data || data.ok === false) {
      const err = new Error((data && data.msg) || 'The server returned an error (' + res.status + ').');
      err.status = res.status;
      err.data = data || {};
      throw err;
    }
    return data;
  }

  /* ---------- session / roles ---------- */
  let currentUser = null;
  function getSession() { return currentUser; }

  /* NFR-11: anyone without the right role goes back to the login page.
     The PHP endpoints check the role again on every request. */
  async function requireRole(allowed) {
    try {
      const data = await api('session.php');
      currentUser = data.user;
    } catch (e) {
      currentUser = null;
    }
    if (!currentUser || !allowed.includes(currentUser.role)) {
      location.replace('login.html');
      return null;
    }
    return currentUser;
  }

  function clearSession() {
    ['ac_session', 'crumb_session_v1'].forEach((k) => {
      try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
      try { sessionStorage.removeItem(k); } catch (e) { /* ignore */ }
    });
  }
  async function logout() {
    clearSession();
    try { await api('logout.php', {}); } catch (e) { /* already signed out */ }
  }

  /* ---------- cached data from the server ---------- */
  const cache = { menu: [], orders: [], users: [] };

  /* ---------- users (api/users.php, admin only) ---------- */
  async function loadUsers() {
    cache.users = (await api('users.php')).users;
    return cache.users;
  }
  const getUsers = () => cache.users;

  async function setUserStatus(email, status) {
    await api('users.php', { action: 'status', email, status });
    return loadUsers();
  }

  /* Returns { ok: true } or { ok: false, errors: {fieldId: message}, msg } */
  async function addStaff(data) {
    try {
      await api('users.php', { action: 'add_staff', ...data });
      await loadUsers();
      return { ok: true };
    } catch (e) {
      return { ok: false, errors: (e.data && e.data.errors) || {}, msg: e.message };
    }
  }

  /* ---------- menu (api/menu.php) ---------- */
  async function loadMenu() {
    cache.menu = (await api('menu.php?all=1')).items;
    return cache.menu;
  }
  const getMenu = () => cache.menu;

  /* formData: action=save plus the item fields and an optional image file.
     Returns { ok: true, item } or { ok: false, errors, msg } */
  async function saveMenuItem(formData) {
    formData.set('action', 'save');
    try {
      const data = await api('menu.php', formData);
      await loadMenu();
      return { ok: true, item: data.item };
    } catch (e) {
      return { ok: false, errors: (e.data && e.data.errors) || {}, msg: e.message };
    }
  }

  async function toggleMenuItem(id) {
    const fd = new FormData();
    fd.set('action', 'toggle');
    fd.set('id', id);
    const data = await api('menu.php', fd);
    await loadMenu();
    return data.item;
  }

  /* Returns { archived: true } when the item is in past orders and was hidden instead. */
  async function deleteMenuItem(id) {
    const fd = new FormData();
    fd.set('action', 'delete');
    fd.set('id', id);
    const data = await api('menu.php', fd);
    await loadMenu();
    return data;
  }

  /* ---------- orders (api/orders.php) ---------- */
  async function loadOrders() {
    const seen = new Set(read(SEEN_KEY, []));
    const now = Date.now();
    cache.orders = (await api('orders.php')).orders.map((o) => ({
      ...o,
      isNew: o.status === 'Received' && !seen.has(o.no) && (now - new Date(o.createdAt).getTime()) < NEW_FOR_MS
    }));
    return cache.orders;
  }
  const getOrders = () => cache.orders;

  /* Returns { order, email } where email is null or { status: 'sent' | 'failed', error } */
  async function updateOrderStatus(no, status) {
    if (!STATUSES.includes(status)) throw new Error('Choose a valid status.');
    markSeen(no);
    const data = await api('orders.php', { action: 'status', no, status });
    const i = cache.orders.findIndex((x) => x.no === no);
    if (i !== -1) cache.orders[i] = { ...data.order, isNew: false };
    return { order: data.order, email: data.email };
  }

  function markSeen(no) {
    const seen = read(SEEN_KEY, []);
    if (!seen.includes(no)) { seen.push(no); write(SEEN_KEY, seen.slice(-500)); }
    const o = cache.orders.find((x) => x.no === no);
    if (o) o.isNew = false;
  }

  /* "Reset demo data": replaces all orders with two months of sample orders. */
  async function resetDemo() {
    const data = await api('demo_seed.php', {});
    try { localStorage.removeItem(SEEN_KEY); } catch (e) { /* ignore */ }
    return data;
  }

  /* ---------- helpers for pages ---------- */
  function slotStartMinutes(label) {
    const idx = SLOTS.indexOf(label);
    if (idx !== -1) return [540, 600, 660, 720, 840, 900, 960, 1020][idx];
    const m = String(label).match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!m) return 9999;
    let h = Number(m[1]);
    const suffix = (m[3] || (String(label).match(/(AM|PM)/i) || [])[1] || 'AM').toUpperCase();
    if (suffix === 'PM' && h < 12) h += 12;
    if (suffix === 'AM' && h === 12) h = 0;
    return h * 60 + Number(m[2]);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
  }

  const money = (n) => 'RM ' + Number(n || 0).toFixed(2);

  function statusClass(status) {
    const s = String(status).toLowerCase();
    if (s.startsWith('ready')) return 'pill-ready';
    if (s.startsWith('prep')) return 'pill-preparing';
    if (s.startsWith('coll')) return 'pill-collected';
    if (s.startsWith('canc')) return 'pill-cancelled';
    return 'pill-received';
  }

  function stockLabel(item) {
    if (!item.available) return { text: 'Hidden', cls: 'badge-hidden' };
    if (item.stock <= 0) return { text: 'Sold Out', cls: 'badge-soldout' };
    if (item.stock <= 5) return { text: 'Low Stock', cls: 'badge-low' };
    return { text: 'Available', cls: 'badge-available' };
  }

  /* Sidebar: highlight the current link, hide admin-only links for staff,
     wire the mobile toggle and sign out. */
  function initSidebar(session) {
    document.querySelectorAll('[data-role="admin"]').forEach((el) => {
      if (session.role !== 'admin') el.remove();
    });
    const nameEl = document.getElementById('sidebarUserName');
    const roleEl = document.getElementById('sidebarUserRole');
    const avatar = document.getElementById('sidebarAvatar');
    if (nameEl) nameEl.textContent = session.name || 'Team member';
    if (roleEl) roleEl.textContent = session.role === 'admin' ? 'Administrator / Owner' : 'Café Staff / Baker';
    if (avatar) avatar.textContent = String(session.name || '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

    const here = location.pathname.split('/').pop() || 'admin_dashboard.html';
    document.querySelectorAll('.admin-nav-link').forEach((a) => {
      const href = a.getAttribute('href') || '';
      if (href.split('#')[0] === here && !href.includes('#')) { a.classList.add('active'); a.setAttribute('aria-current', 'page'); }
    });

    const toggle = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('adminSidebar');
    if (toggle && sidebar) {
      // Dimmed backdrop behind the slide-in menu: tap it (or press Escape) to close.
      const backdrop = document.createElement('div');
      backdrop.className = 'admin-backdrop';
      backdrop.hidden = true;
      sidebar.after(backdrop);

      const setOpen = (open, returnFocus) => {
        sidebar.classList.toggle('is-open', open);
        backdrop.hidden = !open;
        document.body.classList.toggle('admin-menu-open', open);
        toggle.setAttribute('aria-expanded', String(open));
        if (open) { const first = sidebar.querySelector('a'); if (first) first.focus(); }
        else if (returnFocus) toggle.focus();
      };
      toggle.addEventListener('click', () => setOpen(!sidebar.classList.contains('is-open')));
      backdrop.addEventListener('click', () => setOpen(false, true));
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebar.classList.contains('is-open')) setOpen(false, true);
      });
      sidebar.querySelectorAll('a[href*="#"]').forEach((a) => a.addEventListener('click', () => setOpen(false)));
      // Leaving phone width with the menu open should not leave the page locked.
      window.matchMedia('(min-width: 992px)').addEventListener('change', (e) => { if (e.matches) setOpen(false); });
    }
    document.querySelectorAll('[data-signout]').forEach((b) => b.addEventListener('click', (e) => {
      e.preventDefault();
      logout().finally(() => { location.href = 'login.html'; });
    }));
  }

  function toast(message, kind) {
    let box = document.getElementById('adminToast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'adminToast';
      box.className = 'admin-toast';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      document.body.appendChild(box);
    }
    box.textContent = message;
    box.dataset.kind = kind || 'info';
    box.classList.add('is-visible');
    clearTimeout(box._t);
    box._t = setTimeout(() => box.classList.remove('is-visible'), 3200);
  }

  global.AdminStore = {
    STATUSES, ACTIVE_STATUSES, CATEGORIES, SLOTS,
    getPickupSlotAvailability, setPickupSlotAvailability, replacePickupSlotAvailability, savePickupSlotAvailability,
    api, read, write, isoDate, addDays, round2, money, escapeHtml, statusClass, stockLabel, slotStartMinutes,
    getSession, clearSession, logout, requireRole, initSidebar, toast,
    loadUsers, getUsers, setUserStatus, addStaff,
    loadMenu, getMenu, saveMenuItem, toggleMenuItem, deleteMenuItem,
    loadOrders, getOrders, updateOrderStatus, markSeen,
    resetDemo
  };
})(window);
