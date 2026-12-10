/* ==========================================================
   admin-data.js - Member 4: shared data layer for the admin and
   staff dashboard (UI-07, UI-08).

   DEMO MODE: like auth.js, everything is kept in localStorage so
   the dashboard is clickable before the PHP/MySQL backend exists.
   Functions marked "BACKEND SWAP" are the ones to replace with
   fetch() calls to PHP endpoints (prepared statements, role check
   on the server for every request - NFR-08, NFR-11).

   Storage keys used here:
     ac_users            shared with auth.js (accounts + roles)
     ac_session          shared with auth.js (who is logged in)
     ac_menu             menu items (MENU_ITEM table)
     ac_orders           orders with their items (ORDER + ORDER_ITEM + PAYMENT)
     ac_email_log        EMAIL_NOTIFICATION records
     crumb_last_order_v1 written by checkout.js; imported into ac_orders
   ========================================================== */
(function (global) {
  'use strict';

  const KEYS = {
    users: 'ac_users',
    session: 'ac_session',
    menu: 'ac_menu',
    orders: 'ac_orders',
    emails: 'ac_email_log',
    lastCheckout: 'crumb_last_order_v1',
    seeded: 'ac_admin_seed_v1'
  };

  const STATUSES = ['Received', 'Preparing', 'Ready for Pick-up', 'Collected', 'Cancelled'];
  const ACTIVE_STATUSES = ['Received', 'Preparing', 'Ready for Pick-up'];
  const CATEGORIES = ['Pastries', 'Beverages', 'Seasonal'];

  /* Same slot labels as checkout.js so imported orders line up. */
  const SLOTS = [
    '9:00–10:00 AM', '10:00–11:00 AM', '11:00 AM–12:00 PM', '12:00–1:00 PM',
    '2:00–3:00 PM', '3:00–4:00 PM', '4:00–5:00 PM', '5:00–6:00 PM'
  ];

  /* Starting menu: same ids, prices and images as browse.js. */
  const SEED_MENU = [
    ['pastry-croissant', 'Classic Butter Croissant', 'Pastries', 4.5, 14, 'Flaky, laminated cultured-butter layers baked golden every morning.', 'classic_butter_croissant'],
    ['pastry-pain-chocolat', 'Pain au Chocolat', 'Pastries', 5.2, 4, 'Crisp pastry folded around two batons of dark couverture chocolate.', 'pain_au_chocolat'],
    ['beverage-iced-latte', 'House Iced Latte', 'Beverages', 5.5, 20, 'Double espresso poured over cold milk and ice.', 'house_iced_latte'],
    ['beverage-matcha-cloud', 'Ceremonial Matcha Latte', 'Beverages', 6.2, 3, 'Whisked green tea over chilled oat or dairy milk.', 'ceremonial_matcha_latte'],
    ['seasonal-spiced-brioche', 'Cinnamon Spiced Brioche', 'Seasonal', 6.0, 8, 'Tender brioche swirl glazed with warm cinnamon and vanilla bean.', 'cinnamon_spiced_brioche'],
    ['seasonal-berry-danish', 'Wild Berry Custard Danish', 'Seasonal', 5.8, 0, 'Crisp puff pastry filled with pastry cream and glazed berries.', 'wild_berry_custard_danish'],
    ['pastry-almond-frangipane-bostock', 'Almond Frangipane Bostock', 'Pastries', 11.5, 10, 'Twice-baked brioche soaked in orange blossom syrup, topped with roasted almond cream.', 'almond_frangipane_bostock'],
    ['pastry-cardamom-sugar-knot', 'Cardamom Sugar Knot', 'Pastries', 9.8, 10, 'Hand-twisted laminated dough with green cardamom, cultured butter and pearl sugar.', 'cardamom_sugar_knot'],
    ['pastry-brown-butter-financier', 'Brown Butter Financier', 'Pastries', 7.5, 10, 'Crisp-edged French almond cake baked with browned butter and vanilla bean.', 'brown_butter_financier'],
    ['beverage-yuzu-honey-sparkling-tonic', 'Yuzu Honey Sparkling Tonic', 'Beverages', 12.0, 10, 'Yuzu citrus and wildflower honey topped with sparkling water and rosemary.', 'yuzu_honey_sparkling_tonic'],
    ['beverage-salted-caramel-oat-flat-white', 'Salted Caramel Oat Flat White', 'Beverages', 13.5, 10, 'Double ristretto over steamed oat milk with sea salt caramel.', 'salted_caramel_oat_flat_white'],
    ['beverage-roasted-hojicha-latte', 'Roasted Hojicha Latte', 'Beverages', 13.0, 10, 'Roasted Kyoto green tea whisked with creamy milk.', 'roasted_hojicha_latte'],
    ['seasonal-pistachio-raspberry-croissant', 'Pistachio Raspberry Croissant', 'Seasonal', 14.9, 10, 'Croissant filled with pistachio praline cream and raspberry compote.', 'pistachio_raspberry_croissant'],
    ['seasonal-earl-grey-bergamot-tart', 'Earl Grey Bergamot Tart', 'Seasonal', 14.5, 10, 'Pâte sucrée shell with Earl Grey dark chocolate ganache and candied citrus.', 'earl_grey_bergamot_tart'],
    ['seasonal-pandan-kaya-cruffin', 'Pandan Kaya Cruffin', 'Seasonal', 12.5, 10, 'Sugar-rolled cruffin filled with pandan coconut custard.', 'pandan_kaya_cruffin']
  ].map(([id, name, category, price, stock, description, img]) => ({
    id, name, category, price, stock, description,
    image: 'assets/images/' + img + '.jpg',
    available: true
  }));

  const SAMPLE_CUSTOMERS = [
    { name: 'Victoria Ngui', email: 'victoria@ateliercrumb.test', phone: '012-3456789' },
    { name: 'Aiman Hakim', email: 'aiman@example.test', phone: '013-8812345' },
    { name: 'Grace Lim', email: 'grace@example.test', phone: '016-2233445' },
    { name: 'Nurul Izzah', email: 'nurul@example.test', phone: '019-7788123' },
    { name: 'Jason Ting', email: 'jason@example.test', phone: '014-5566778' },
    { name: 'Melissa Jong', email: 'melissa@example.test', phone: '017-9900112' }
  ];

  /* ---------- storage helpers ---------- */
  const read = (key, fallback) => {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  };

  const pad = (n) => String(n).padStart(2, '0');
  const isoDate = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDays = (d, n) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };
  const round2 = (n) => Math.round(n * 100) / 100;

  /* Small seeded random generator so the sample data is the same every time. */
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- session / roles ---------- */
  function getSession() {
    let s = read(KEYS.session, null);
    if (!s) { try { s = JSON.parse(sessionStorage.getItem(KEYS.session) || 'null'); } catch (e) { s = null; } }
    return s;
  }
  function clearSession() {
    ['ac_session', 'crumb_session_v1'].forEach((k) => {
      try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
      try { sessionStorage.removeItem(k); } catch (e) { /* ignore */ }
    });
  }
  /* NFR-11: anyone without the right role goes back to the login page.
     BACKEND SWAP: the PHP page must also check $_SESSION['role'] before sending anything. */
  function requireRole(allowed) {
    const s = getSession();
    if (!s || !allowed.includes(s.role)) {
      location.replace('login.html');
      return null;
    }
    return s;
  }

  /* ---------- users (BACKEND SWAP: /api/users.php) ---------- */
  function getUsers() {
    let users = read(KEYS.users, null);
    if (!Array.isArray(users)) {
      users = [
        { name: 'Admin Owner', email: 'admin@ateliercrumb.test', phone: '012-0000000', password: 'Admin1!', role: 'admin', status: 'active' },
        { name: 'Staff Baker', email: 'staff@ateliercrumb.test', phone: '012-0000001', password: 'Staff1!', role: 'staff', status: 'active' }
      ];
    }
    users.forEach((u) => { if (!u.status) u.status = 'active'; if (!u.createdAt) u.createdAt = '2026-11-01'; });
    return users;
  }
  const saveUsers = (users) => write(KEYS.users, users);

  function setUserStatus(email, status) {
    const users = getUsers();
    const u = users.find((x) => x.email === email);
    if (!u) return false;
    u.status = status;
    return saveUsers(users);
  }

  function addStaff(data) {
    const users = getUsers();
    const email = data.email.trim().toLowerCase();
    if (users.some((u) => u.email === email)) return { ok: false, field: 'email', msg: 'This email already has an account.' };
    users.push({
      name: data.name.trim(), email, phone: data.phone.trim(), password: data.password,
      role: 'staff', status: 'active', createdAt: isoDate(new Date())
    });
    return saveUsers(users) ? { ok: true } : { ok: false, msg: 'Could not save. Storage may be full.' };
  }

  /* ---------- menu (BACKEND SWAP: /api/menu.php) ---------- */
  function getMenu() {
    const menu = read(KEYS.menu, null);
    return Array.isArray(menu) ? menu : SEED_MENU.map((m) => ({ ...m }));
  }
  const saveMenu = (menu) => write(KEYS.menu, menu);

  function slugify(name) {
    return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  }

  function upsertMenuItem(item) {
    const menu = getMenu();
    if (item.id) {
      const i = menu.findIndex((m) => m.id === item.id);
      if (i === -1) return false;
      menu[i] = { ...menu[i], ...item };
    } else {
      let id = item.category.toLowerCase() + '-' + slugify(item.name);
      while (menu.some((m) => m.id === id)) id += '-2';
      menu.push({ ...item, id });
    }
    return saveMenu(menu);
  }

  function deleteMenuItem(id) {
    return saveMenu(getMenu().filter((m) => m.id !== id));
  }

  /* ---------- orders (BACKEND SWAP: /api/orders.php) ---------- */
  function getOrders() {
    const orders = read(KEYS.orders, []);
    return Array.isArray(orders) ? orders : [];
  }
  const saveOrders = (orders) => write(KEYS.orders, orders);

  /* Pull the newest order placed through cart.html into the shared list,
     so the staff queue shows it (NFR-04 demo). */
  function importCheckoutOrder() {
    const o = read(KEYS.lastCheckout, null);
    if (!o || !o.number || !Array.isArray(o.items)) return false;
    const orders = getOrders();
    if (orders.some((x) => x.no === String(o.number))) return false;
    const s = getSession();
    const customer = o.customer && o.customer.email
      ? { name: o.customer.name || 'Online customer', email: o.customer.email }
      : s && s.role === 'customer'
        ? { name: s.name, email: s.email }
        : { name: 'Online customer', email: '' };
    orders.push({
      no: String(o.number),
      createdAt: o.createdAt || new Date().toISOString(),
      pickupDate: o.pickupDate || isoDate(new Date()),
      pickupSlot: o.pickupSlot || SLOTS[0],
      customer,
      notes: o.notes || '',
      items: o.items.map((it) => ({ id: it.id || slugify(it.name), name: it.name, price: Number(it.price), qty: Number(it.qty) })),
      total: round2(Number(o.total) || o.items.reduce((s2, it) => s2 + it.price * it.qty, 0)),
      status: 'Received',
      payment: 'Paid',
      isNew: true
    });
    return saveOrders(orders);
  }

  function updateOrderStatus(no, status) {
    if (!STATUSES.includes(status)) return null;
    const orders = getOrders();
    const o = orders.find((x) => x.no === no);
    if (!o) return null;
    o.status = status;
    o.isNew = false;
    o.updatedAt = new Date().toISOString();
    saveOrders(orders);
    let email = null;
    if (status === 'Ready for Pick-up') email = logEmail(o, 'ready_for_pickup');
    return { order: o, email };
  }

  function markSeen(no) {
    const orders = getOrders();
    const o = orders.find((x) => x.no === no);
    if (o && o.isNew) { o.isNew = false; saveOrders(orders); }
  }

  /* EMAIL_NOTIFICATION record (FR-03.10).
     BACKEND SWAP: PHP sends with PHPMailer and stores send_status 'sent' or 'failed' (NFR-19). */
  function logEmail(order, type) {
    const log = read(KEYS.emails, []);
    const rec = {
      id: log.length + 1,
      orderNo: order.no,
      to: order.customer && order.customer.email,
      type,
      sentAt: new Date().toISOString(),
      status: order.customer && order.customer.email ? 'queued (demo)' : 'failed'
    };
    log.push(rec);
    write(KEYS.emails, log.slice(-200));
    return rec;
  }

  /* ---------- sample data ---------- */
  function buildSampleOrders(menu) {
    const rand = rng(20261210);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const orders = [];
    let counter = 1001;
    // Popularity weights so the "top-selling" chart has a clear shape.
    const weighted = [];
    menu.forEach((m, i) => { const w = [9, 6, 8, 5, 4, 3, 3, 4, 5, 2, 4, 3, 6, 3, 5][i] || 2; for (let k = 0; k < w; k++) weighted.push(m); });

    for (let d = -60; d <= 1; d++) {
      const day = addDays(today, d);
      const weekend = day.getDay() === 0 || day.getDay() === 6;
      const count = d > 0 ? 5 : d === 0 ? 11 : (weekend ? 7 : 4) + Math.floor(rand() * 5);
      for (let n = 0; n < count; n++) {
        const slotIndex = Math.floor(rand() * SLOTS.length);
        const lines = 1 + Math.floor(rand() * 3);
        const items = [];
        for (let l = 0; l < lines; l++) {
          const m = pick(weighted);
          const existing = items.find((it) => it.id === m.id);
          if (existing) existing.qty += 1;
          else items.push({ id: m.id, name: m.name, price: m.price, qty: 1 + Math.floor(rand() * 3) });
        }
        const total = round2(items.reduce((s, it) => s + it.price * it.qty, 0));
        let status;
        if (d < 0) status = rand() < 0.06 ? 'Cancelled' : 'Collected';
        else if (d === 0) status = slotIndex < 3 ? (rand() < 0.5 ? 'Collected' : 'Ready for Pick-up') : pick(['Received', 'Received', 'Preparing', 'Ready for Pick-up']);
        else status = 'Received';
        const created = addDays(day, d > 0 ? -1 : 0);
        created.setHours(7 + Math.floor(rand() * 9), Math.floor(rand() * 60));
        const c = pick(SAMPLE_CUSTOMERS);
        orders.push({
          no: String(counter++),
          createdAt: created.toISOString(),
          pickupDate: isoDate(day),
          pickupSlot: SLOTS[slotIndex],
          customer: { name: c.name, email: c.email },
          notes: rand() < 0.12 ? pick(['No nuts please.', 'Less sugar for the latte.', 'Birthday - please add a candle.', 'Oat milk instead of dairy.']) : '',
          items,
          total,
          status,
          payment: status === 'Cancelled' ? 'Refunded' : 'Paid'
        });
      }
    }
    return orders;
  }

  function seedIfNeeded(force) {
    if (!force && read(KEYS.seeded, false)) { importCheckoutOrder(); return; }
    const menu = force ? SEED_MENU.map((m) => ({ ...m })) : getMenu();
    saveMenu(menu);
    saveOrders(buildSampleOrders(menu));
    write(KEYS.emails, []);
    const users = getUsers();
    SAMPLE_CUSTOMERS.forEach((c, i) => {
      if (!users.some((u) => u.email === c.email)) {
        users.push({ ...c, password: 'Demo1!', role: 'customer', status: i === 5 ? 'inactive' : 'active', createdAt: '2026-11-' + pad(5 + i * 3) });
      }
    });
    saveUsers(users);
    write(KEYS.seeded, true);
    importCheckoutOrder();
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
      clearSession();
      location.href = 'login.html';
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
    KEYS, STATUSES, ACTIVE_STATUSES, CATEGORIES, SLOTS,
    read, write, isoDate, addDays, round2, money, escapeHtml, statusClass, stockLabel, slotStartMinutes,
    getSession, clearSession, requireRole, initSidebar, toast,
    getUsers, saveUsers, setUserStatus, addStaff,
    getMenu, saveMenu, upsertMenuItem, deleteMenuItem,
    getOrders, saveOrders, importCheckoutOrder, updateOrderStatus, markSeen, logEmail,
    seedIfNeeded,
    resetDemo: () => seedIfNeeded(true)
  };
})(window);
