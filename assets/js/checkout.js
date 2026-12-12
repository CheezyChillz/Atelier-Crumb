/* ==========================================================
   checkout.js - cart, pick-up slots, dummy payment and the live receipt.
   Connected to PHP/MySQL:
     api/menu.php      current prices and stock (the cart is checked against them)
     api/slots.php     pick-up slots for a date, with full ones marked (FR-03.2, FR-03.3)
     api/checkout.php  saves the order, payment and stock in one transaction (FR-03.4 to FR-03.9)
     api/my_orders.php the receipt and its live status (FR-03.8)
   ========================================================== */
(() => {
  'use strict';
  const CART_KEY = 'crumb_cart_v1';
  const ORDER_KEY = 'crumb_last_order_v1';
  const SESSION_KEY = 'ac_session';
  const LEGACY_SESSION_KEY = 'crumb_session_v1';
  const SLOT_CACHE_KEY = 'crumb_pickup_slots_v1';
  const SLOT_CACHE_TTL_MS = 5 * 60 * 1000;
  const SLOT_LABELS = window.AdminStore ? window.AdminStore.SLOTS : [
    '9:00–10:00 AM', '10:00–11:00 AM', '11:00 AM–12:00 PM', '12:00–1:00 PM',
    '2:00–3:00 PM', '3:00–4:00 PM', '4:00–5:00 PM', '5:00–6:00 PM'
  ];
  const $ = (id) => document.getElementById(id);
  const money = (value) => 'RM ' + Number(value || 0).toFixed(2);
  const read = (storage, key) => { try { return JSON.parse(storage.getItem(key) || 'null'); } catch { return null; } };
  const localRead = (key) => read(localStorage, key);
  const localWrite = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be unavailable */ } };
  const cartRead = () => { const value = read(localStorage, CART_KEY); return Array.isArray(value) ? value : []; };
  const cartWrite = (items) => { localStorage.setItem(CART_KEY, JSON.stringify(items)); const badge = $('navCartCount'); if (badge) badge.textContent = items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0); };
  const validItems = (items) => items.filter((item) => item && typeof item.name === 'string' && Number(item.price) >= 0 && Number(item.qty) > 0);
  const totalFor = (items) => items.reduce((sum, item) => sum + Number(item.price) * Number(item.qty), 0);
  const setFeedback = (message, kind = 'alert-warning') => { const box = $('cartFeedback'); if (!box) return; box.className = `alert ${kind}`; box.textContent = message; };
  const getSession = () => read(localStorage, SESSION_KEY) || read(sessionStorage, SESSION_KEY) || read(localStorage, LEGACY_SESSION_KEY) || read(sessionStorage, LEGACY_SESSION_KEY);
  const clearLocalSession = () => {
    [SESSION_KEY, LEGACY_SESSION_KEY].forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
  };
  const clearSession = () => { clearLocalSession(); return api('logout.php', {}); };

  /* Returns { ok, status, data }. Never throws: a network failure gives status 0. */
  async function api(path, body) {
    const opts = { credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' } };
    if (body !== undefined) {
      opts.method = 'POST';
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    try {
      const res = await fetch('api/' + path, opts);
      let data = {};
      try { data = await res.json(); } catch (e) { data = {}; }
      return { ok: res.ok && data.ok !== false, status: res.status, data };
    } catch (e) {
      return { ok: false, status: 0, data: { msg: 'Could not reach the server. Check your connection and try again.' } };
    }
  }
  const serverMsg = (r) => (r.data && r.data.msg) || 'Something went wrong. Please try again.';

  /* The navbar copy of the session can go stale (PHP session expired, logged out
     in another tab): ask PHP once per page and fix the navbar if they disagree. */
  async function verifySession() {
    const r = await api('session.php');
    if (!r.ok) return getSession();
    const user = r.data.user;
    if (!user) { if (getSession()) { clearLocalSession(); syncNavbarAuthState(); } return null; }
    const s = { name: user.name, email: user.email, phone: user.phone, role: user.role };
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    syncNavbarAuthState();
    return s;
  }
  function syncNavbarAuthState() {
    const session = getSession();
    const loggedIn = Boolean(session && (session.loggedIn || session.user || session.email || session.role));
    const isCustomer = loggedIn && (!session.role || session.role === 'customer');
    const login = $('navLoginLink');
    const profile = $('navProfileLink');
    const logout = $('navLogoutBtn');
    if (login) login.classList.toggle('d-none', loggedIn);
    if (profile) {
      profile.href = isCustomer ? 'member_dashboard.html' : 'admin_dashboard.html';
      profile.textContent = isCustomer ? 'Profile' : 'Dashboard';
      profile.classList.toggle('d-none', !loggedIn);
    }
    if (logout) logout.classList.toggle('d-none', !loggedIn);
  }

  function initCart() {
    const itemsEl = $('cartItems');
    if (!itemsEl) return;
    const cartContent = $('cartContent');
    const empty = $('emptyState');
    const date = $('pickupDate');
    const pickupSchedule = $('pickupSchedule');
    const dineInNote = $('dineInNote');
    const orderTypeInputs = Array.from(document.querySelectorAll('input[name="orderType"]'));
    let menuById = new Map();
    let today = '';
    let orderType = 'Take-out';
    let slotRequestId = 0;
    let currentSlotData = null;

    function pickupAvailability() {
      return window.AdminStore ? window.AdminStore.getPickupSlotAvailability() : {};
    }

    function setOrderType(value) {
      orderType = value === 'Dine-in' ? 'Dine-in' : 'Take-out';
      orderTypeInputs.forEach((input) => {
        input.checked = input.value === orderType;
        input.closest('.order-type-option').classList.toggle('is-selected', input.checked);
      });
      const dineIn = orderType === 'Dine-in';
      pickupSchedule.classList.toggle('is-hidden', dineIn);
      pickupSchedule.setAttribute('aria-hidden', String(dineIn));
      pickupSchedule.inert = dineIn;
      date.disabled = dineIn;
      dineInNote.hidden = !dineIn;
      $('summaryOrderType').textContent = orderType;
      document.querySelectorAll('input[name="pickupSlot"]').forEach((input) => {
        input.disabled = dineIn || input.dataset.available !== 'true';
      });
    }

    function cachedSlotsFor(selectedDate) {
      const cache = localRead(SLOT_CACHE_KEY);
      const entry = cache && cache[selectedDate];
      if (!entry || Number(entry.cachedAt) + SLOT_CACHE_TTL_MS < Date.now()) return null;
      return entry;
    }

    function fallbackSlots() {
      const configured = pickupAvailability();
      return SLOT_LABELS.map((label) => ({
        id: null,
        label,
        status: configured[label] === false ? 'Not available' : 'Available',
        available: configured[label] !== false,
        fallback: true
      }));
    }

    function cacheSlots(selectedDate, response) {
      const cache = localRead(SLOT_CACHE_KEY);
      const next = cache && typeof cache === 'object' ? cache : {};
      next[selectedDate] = {
        cachedAt: Date.now(),
        today: response.today,
        lastDate: response.lastDate,
        slots: response.slots
      };
      Object.keys(next).forEach((key) => {
        if (Number(next[key].cachedAt) + SLOT_CACHE_TTL_MS < Date.now()) delete next[key];
      });
      localWrite(SLOT_CACHE_KEY, next);
    }

    function ensureSlotCards() {
      const box = $('pickupSlots');
      if (box.dataset.ready === 'true') return;
      box.innerHTML = SLOT_LABELS.map((label) => `
        <div class="col-6">
          <label class="slot-option" data-slot-card>
            <input type="radio" name="pickupSlot" data-label="${escapeHtml(label)}" disabled>
            <span><span class="slot-label">${escapeHtml(label)}</span><small class="slot-status">Available</small></span>
          </label>
        </div>`).join('');
      box.dataset.ready = 'true';
    }

    function renderSlots(slotData, loading) {
      ensureSlotCards();
      if (slotData) currentSlotData = slotData;
      const box = $('pickupSlots');
      const configured = pickupAvailability();
      const byLabel = new Map((slotData || []).map((slot) => [slot.label, slot]));
      const selectedLabel = box.querySelector('input[name="pickupSlot"]:checked')?.dataset.label;
      let firstAvailable = null;
      let availableCount = 0;

      box.querySelectorAll('[data-slot-card]').forEach((card) => {
        const input = card.querySelector('input');
        const label = input.dataset.label;
        const serverSlot = byLabel.get(label);
        const serverStatus = serverSlot && (serverSlot.status || (serverSlot.available ? 'Available' : 'Not available'));
        const available = serverSlot
          ? serverStatus === 'Available' && serverSlot.available
          : configured[label] !== false;
        const ready = Boolean(serverSlot);
        input.value = serverSlot && serverSlot.id != null ? serverSlot.id : label;
        input.dataset.available = String(available);
        input.dataset.ready = String(ready);
        input.disabled = !ready || !available || orderType === 'Dine-in';
        card.classList.toggle('opacity-50', !available);
        card.classList.toggle('is-selected', input.checked);
        card.classList.toggle('is-loading', loading && !ready);
        let note = available ? 'Available' : 'Not available';
        if (serverSlot && serverStatus === 'Available' && !available) note = serverSlot.closed ? 'Closed' : serverSlot.full ? 'Full' : note;
        else if (serverSlot && available && Number.isFinite(serverSlot.max)) note = (serverSlot.max - serverSlot.booked) + ' left';
        card.querySelector('.slot-status').textContent = note;
        if (available && ready) {
          availableCount += 1;
          if (!firstAvailable) firstAvailable = label;
        }
      });

      box.setAttribute('aria-busy', String(loading));
      const selected = selectedLabel
        ? Array.from(box.querySelectorAll('input[name="pickupSlot"]')).find((input) => input.dataset.label === selectedLabel)
        : null;
      if (selected && selected.dataset.ready === 'true' && selected.dataset.available === 'true' && orderType === 'Take-out') {
        selected.checked = true;
      } else {
        const next = firstAvailable
          ? Array.from(box.querySelectorAll('input[name="pickupSlot"]')).find((input) => input.dataset.label === firstAvailable)
          : null;
        if (next) next.checked = true;
        else box.querySelectorAll('input[name="pickupSlot"]').forEach((input) => { input.checked = false; });
      }
      $('slotAvailabilityMessage').textContent = availableCount === 0 && !loading
        ? 'No pickup slots are currently available. Try another date.'
        : '';
    }

    function syncLocalAvailability(slotData) {
      if (!window.AdminStore || !Array.isArray(slotData)) return;
      const availability = {};
      slotData.forEach((slot) => {
        availability[slot.label] = slot.status === 'Available';
      });
      window.AdminStore.replacePickupSlotAvailability(availability);
    }

    async function loadSlots(initialRequest) {
      const selectedDate = date.value;
      if (!selectedDate) return;
      const requestId = ++slotRequestId;
      const cached = cachedSlotsFor(selectedDate);
      currentSlotData = cached ? cached.slots : fallbackSlots();
      $('slotAvailabilityMessage').textContent = '';
      renderSlots(currentSlotData, true);
      let r;
      try {
        r = initialRequest ? await initialRequest : await api('slots.php?date=' + encodeURIComponent(selectedDate));
      } catch (error) {
        r = { ok: false, status: 0, data: { msg: 'Using saved pickup slot availability.' } };
      }
      if (requestId !== slotRequestId) return;
      if (!r.ok) {
        renderSlots(cached ? cached.slots : fallbackSlots(), false);
        $('slotAvailabilityMessage').textContent = cached
          ? 'Showing saved availability. Refreshing it failed.'
          : 'Using saved availability. Live slot data is temporarily unavailable.';
        return;
      }
      today = r.data.today;
      date.min = r.data.today;
      date.max = r.data.lastDate;
      if (r.data.date !== selectedDate) {
        date.value = r.data.date;
        if (requestId !== slotRequestId) return;
      }
      cacheSlots(r.data.date, r.data);
      syncLocalAvailability(r.data.slots);
      renderSlots(r.data.slots, false);
    }
    date.addEventListener('change', () => loadSlots());
    orderTypeInputs.forEach((input) => input.addEventListener('change', () => {
      setOrderType(input.value);
      resetCheckoutArea();
    }));
    window.addEventListener('storage', (event) => {
      if (event.key === 'ac_pickup_slot_availability' && date.value) {
        renderSlots(currentSlotData, false);
      }
    });
    $('pickupSlots').addEventListener('click', (event) => {
      const card = event.target.closest('[data-slot-card]');
      if (!card) return;
      const input = card.querySelector('input');
      if (!input || input.disabled) return;
      input.checked = true;
      $('pickupSlots').querySelectorAll('[data-slot-card]').forEach((item) => {
        item.classList.toggle('is-selected', item === card);
      });
    });

    /* ---------- keep the cart in line with the real menu ---------- */
    async function syncCartWithMenu() {
      const r = await api('menu.php');
      if (!r.ok) return [];
      menuById = new Map(r.data.items.map((m) => [String(m.id), m]));
      const byName = new Map(r.data.items.map((m) => [m.name.toLowerCase(), m]));
      const notes = [];
      const cart = [];
      validItems(cartRead()).forEach((item) => {
        // Old carts saved ids like "pastry-croissant"; match those by name.
        const m = menuById.get(String(item.id)) || byName.get(String(item.name).toLowerCase());
        if (!m) { notes.push(`${item.name} is no longer on the menu and was removed.`); return; }
        if (m.stock <= 0) { notes.push(`${m.name} is sold out and was removed.`); return; }
        const qty = Math.min(Number(item.qty), m.stock);
        if (qty < Number(item.qty)) notes.push(`Only ${m.stock} ${m.name} left, so your quantity was lowered.`);
        const existing = cart.find((c) => c.id === String(m.id));
        if (existing) existing.qty = Math.min(existing.qty + qty, m.stock);
        else cart.push({ id: String(m.id), name: m.name, price: m.price, qty, image: m.image });
      });
      cartWrite(cart);
      return notes;
    }

    function render() {
      const cart = validItems(cartRead());
      cartWrite(cart);
      empty.classList.toggle('d-none', cart.length > 0);
      cartContent.classList.toggle('d-none', cart.length === 0);
      if (!cart.length) return;
      itemsEl.innerHTML = cart.map((item, index) => {
        const img = item.image ? `<img class="cart-thumb" src="${escapeHtml(item.image)}" alt="" onerror="this.style.display='none'">` : '';
        const m = menuById.get(String(item.id));
        const atMax = m && Number(item.qty) >= m.stock;
        return `<article class="d-flex gap-3 align-items-center ${index ? 'border-top pt-3 mt-3' : ''}">${img}<div class="flex-grow-1"><h3 class="h6 mb-1">${escapeHtml(item.name)}</h3><div class="small" style="color:var(--color-text-muted)">${money(item.price)} each</div><div class="d-flex align-items-center gap-3 mt-2"><div class="qty-stepper"><button type="button" data-action="minus" data-index="${index}" aria-label="Decrease ${escapeHtml(item.name)} quantity">−</button><input value="${Number(item.qty)}" readonly aria-label="Quantity"><button type="button" data-action="plus" data-index="${index}" aria-label="Increase ${escapeHtml(item.name)} quantity" ${atMax ? 'disabled' : ''}>+</button></div><button type="button" data-action="remove" data-index="${index}" class="btn btn-link p-0 small" style="color:var(--color-primary)">Remove</button></div></div><strong>${money(item.price * item.qty)}</strong></article>`;
      }).join('');
      $('subtotal').textContent = money(totalFor(cart)); $('total').textContent = money(totalFor(cart));
    }
    itemsEl.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]'); if (!button) return;
      const cart = validItems(cartRead()); const i = Number(button.dataset.index); const action = button.dataset.action;
      if (!cart[i]) return;
      const m = menuById.get(String(cart[i].id));
      if (action === 'remove') cart.splice(i, 1);
      else if (action === 'minus') cart[i].qty = Math.max(1, Number(cart[i].qty) - 1);
      else cart[i].qty = Math.min(Number(cart[i].qty) + 1, m ? m.stock : 99);
      cartWrite(cart); render();
    });

    const checkoutArea = $('checkoutArea');
    const checkoutButtonHtml = checkoutArea.innerHTML;
    function resetCheckoutArea() {
      checkoutArea.innerHTML = checkoutButtonHtml;
      $('checkoutStep').classList.remove('active');
      $('checkoutButton').addEventListener('click', startCheckout);
    }

    async function startCheckout() {
      const cart = validItems(cartRead()); if (!cart.length) return;
      const session = await verifySession();
      if (!session || session.role !== 'customer') {
        if (session) { setFeedback('Staff and admin accounts cannot place orders. Log in with a customer account.'); return; }
        location.href = 'login.html?next=checkout'; return;
      }
      let selected = null;
      if (orderType === 'Take-out') {
        if (!date.value || (today && date.value < today)) { setFeedback('Choose a valid pickup date.'); date.focus(); return; }
        selected = document.querySelector('input[name="pickupSlot"]:checked');
        if (!selected || pickupAvailability()[selected.dataset.label] === false) { setFeedback('Choose an available pickup slot.'); return; }
      }
      $('cartFeedback').className = 'alert d-none';
      $('checkoutStep').classList.add('active');
      const notes = $('orderNotes').value.trim();
      const prettyDate = selected ? new Date(date.value + 'T12:00:00').toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
      const scheduleSummary = orderType === 'Dine-in'
        ? '<div class="small">Dine-in: <strong>Enjoy at the cafe</strong></div>'
        : `<div class="small">Take-out pickup: <strong>${escapeHtml(prettyDate)}, ${escapeHtml(selected.dataset.label)}</strong></div>`;
      // FR-03.4: show the order summary for confirmation before payment.
      checkoutArea.innerHTML = `<div class="border rounded p-3 mb-3" style="border-color:var(--color-border)!important;background:var(--color-bg)">
          <strong>Confirm your order</strong>
          <ul class="small mb-2 mt-2 ps-3">${cart.map((it) => `<li>${Number(it.qty)} × ${escapeHtml(it.name)}</li>`).join('')}</ul>
          <div class="small">Order type: <strong>${escapeHtml(orderType)}</strong></div>
          ${scheduleSummary}
          ${notes ? `<div class="small">Notes: ${escapeHtml(notes)}</div>` : ''}
        </div>
        <fieldset class="mb-3"><legend class="form-label fw-semibold small mb-1">Payment method (demo)</legend>
          ${['Card', 'Online Banking', 'E-Wallet'].map((pm, i) => `<label class="me-3 small"><input type="radio" name="payMethod" value="${pm}" ${i === 0 ? 'checked' : ''}> ${pm}</label>`).join('')}
        </fieldset>
        <div class="d-grid gap-2"><button id="paySuccess" class="btn btn-brand">Pay ${money(totalFor(cart))}</button><button id="payFailure" class="btn btn-outline-brand">Simulate failed payment</button><button id="payBack" class="btn btn-link btn-sm">Back to cart</button></div>`;
      $('payBack').addEventListener('click', resetCheckoutArea);
      $('payFailure').addEventListener('click', () => setFeedback('Payment failed. Your cart and pickup slot have been kept. You can try again.', 'alert-danger'));
      $('paySuccess').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true; btn.textContent = 'Processing payment...';
        const method = (document.querySelector('input[name="payMethod"]:checked') || {}).value || 'Card';
        if (orderType === 'Take-out' && (!selected || pickupAvailability()[selected.dataset.label] === false)) {
          setFeedback('That pickup slot is no longer available. Choose another slot.', 'alert-danger');
          await loadSlots();
          resetCheckoutArea();
          return;
        }
        const r = await api('checkout.php', {
          items: validItems(cartRead()).map((it) => ({ id: it.id, qty: Number(it.qty) })),
          orderType,
          slotId: selected ? Number(selected.value) : null,
          notes,
          paymentMethod: method
        });
        if (r.ok) {
          localStorage.setItem(ORDER_KEY, JSON.stringify({ number: r.data.order.no }));
          cartWrite([]);
          location.href = 'receipt.html?order=' + encodeURIComponent(r.data.order.no);
          return;
        }
        if (r.status === 401) { location.href = 'login.html?next=checkout'; return; }
        // Stock or slot changed since the page loaded: fix the cart/slots and let them try again (FR-03.6).
        if (r.data.stock) {
          const cart2 = validItems(cartRead());
          r.data.stock.forEach((p) => {
            const i = cart2.findIndex((c) => String(c.id) === String(p.id));
            if (i === -1) return;
            if (p.stock <= 0) cart2.splice(i, 1); else cart2[i].qty = p.stock;
          });
          cartWrite(cart2);
          await syncCartWithMenu();
        }
        if (r.data.field === 'slot') await loadSlots();
        setFeedback(serverMsg(r), 'alert-danger');
        resetCheckoutArea();
        render();
      });
    }

    const logout = $('navLogoutBtn'); if (logout) logout.addEventListener('click', async () => { await clearSession(); syncNavbarAuthState(); location.reload(); });
    syncNavbarAuthState();
    window.addEventListener('storage', (event) => {
      if (event.key === SESSION_KEY || event.key === LEGACY_SESSION_KEY) syncNavbarAuthState();
    });
    $('checkoutButton').addEventListener('click', startCheckout);
    setOrderType(orderType);

    // Render cached/local slots immediately, then refresh them from the server.
    render();
    (async () => {
      const localToday = new Date();
      const localDate = localToday.getFullYear() + '-' + String(localToday.getMonth() + 1).padStart(2, '0') + '-' + String(localToday.getDate()).padStart(2, '0');
      date.value = localDate;
      const initialSlots = loadSlots(api('slots.php'));
      const notes = await syncCartWithMenu();
      render();
      if (notes.length) setFeedback(notes.join(' '));
      await initialSlots;
      verifySession();
    })();
  }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char])); }
  function initReceipt() {
    const target = $('receiptItems'); if (!target) return;
    const progressSteps = [
      ['Received', 'Order Received', "We've received your order and scheduled it for your bake slot."],
      ['Preparing', 'Preparing', 'Our bakers are shaping, baking, and packing your items fresh.'],
      ['Ready for Pick-up', 'Ready for Pick-up', 'Warm and packed! Ready for collection at the counter.'],
      ['Collected', 'Collected', 'Picked up — enjoy your bakes!']
    ];

    /* The order comes from api/my_orders.php; the status refreshes every few seconds (live tracker). */
    let receiptError = '';
    async function fetchReceiptOrder() {
      const requestedNo = new URLSearchParams(location.search).get('order');
      const last = read(localStorage, ORDER_KEY);
      const number = requestedNo || (last && last.number && String(last.number));
      if (!number) { receiptError = 'No order selected. Open a receipt from your account page.'; return null; }
      const r = await api('my_orders.php?no=' + encodeURIComponent(number));
      if (r.ok) { receiptError = ''; return { ...r.data.order, number: r.data.order.no }; }
      receiptError = r.status === 401
        ? 'Please <a href="login.html">log in</a> to see this receipt.'
        : escapeHtml(serverMsg(r));
      return null;
    }

    function renderReceiptSpotlight(order) {
      const container = $('receiptOrderSpotlight');
      const statusBadge = $('receiptStatus');
      const status = String(order.status || 'Received');
      const statusClasses = {
        Received: 'pill-received',
        Preparing: 'pill-preparing',
        'Ready for Pick-up': 'pill-ready',
        Collected: 'pill-collected',
        Cancelled: 'pill-cancelled'
      };
      statusBadge.className = 'status-pill ' + (statusClasses[status] || 'pill-received');
      statusBadge.textContent = status;
      container.hidden = false;
      const cancelled = status === 'Cancelled';
      const currentStep = progressSteps.findIndex((step) => step[0] === status);
      const steps = progressSteps.map((step, index) => {
        const state = index < currentStep ? 'is-complete' : index === currentStep ? 'is-current' : '';
        return `<li class="order-step ${state}"${index === currentStep ? ' aria-current="step"' : ''}>
          <span class="order-step-marker" aria-hidden="true">${index < currentStep ? '&#10003;' : index + 1}</span>
          <span class="order-step-copy"><strong>${step[1]}</strong><span>${step[2]}</span></span>
        </li>`;
      }).join('');
      const items = Array.isArray(order.items) ? order.items : [];
      const itemRows = items.map((item) => `<li><span>${Number(item.qty) || 0} × ${escapeHtml(item.name)}</span><strong>${money((Number(item.price) || 0) * (Number(item.qty) || 0))}</strong></li>`).join('');
      const pickupDate = order.pickupDate
        ? new Date(String(order.pickupDate).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-MY', { day: 'numeric', month: 'long', year: 'numeric' })
        : 'Not scheduled';
      const orderType = order.orderType || 'Take-out';
      const pickup = orderType === 'Dine-in' ? 'Enjoy at the cafe' : `${pickupDate}${order.pickupSlot ? ' · ' + escapeHtml(order.pickupSlot) : ''}`;
      const orderNo = order.no || order.number || '';
      container.innerHTML = `<article class="order-spotlight${status === 'Ready for Pick-up' ? ' is-ready' : ''}${cancelled ? ' is-cancelled' : ''}">
        <div class="order-spotlight-heading">
          <div><p class="order-spotlight-kicker">Fresh from our ovens</p><h2 class="brand-font">Your order, in the making</h2></div>
          <div class="order-live-controls"><span class="order-live"><i aria-hidden="true"></i>Live status</span><button class="btn btn-outline-brand btn-sm" type="button" data-receipt-refresh>Refresh</button></div>
        </div>
        <div class="order-spotlight-meta"><span><small>Order</small><strong>#${escapeHtml(orderNo)}</strong></span><span><small>Order type</small><strong>${escapeHtml(orderType)}</strong></span><span><small>${orderType === 'Dine-in' ? 'Service' : 'Scheduled pick-up'}</small><strong>${pickup}</strong></span></div>
        ${cancelled
          ? `<p class="order-cancel-notice"><span class="order-cancel-badge">Cancelled</span><span>This order was cancelled and is no longer being prepared. Please contact the bakery if you need help.</span></p>`
          : `<ol class="order-stepper" aria-label="Order progress">${steps}</ol>`}
        <div class="order-spotlight-summary"><h3>In this order</h3><ul>${itemRows || '<li><span>Order items</span><strong>—</strong></li>'}</ul><div class="order-summary-total"><span>Total</span><strong>${money(order.total)}</strong></div></div>
      </article>`;
      container.querySelector('[data-receipt-refresh]').addEventListener('click', renderReceipt);
    }

    let loading = false;
    async function renderReceipt() {
      if (loading) return;
      loading = true;
      const order = await fetchReceiptOrder();
      loading = false;
      if (!order || !Array.isArray(order.items)) {
        target.innerHTML = `<p style="color:var(--color-text-muted)">${receiptError || 'No order found.'}</p>`;
        $('receiptNotesWrap').classList.add('d-none');
        $('receiptOrderSpotlight').hidden = true;
        return;
      }
      const orderNo = order.no || order.number;
      $('receiptNumber').textContent = '#' + orderNo;
      $('receiptDate').textContent = order.createdAt ? new Date(order.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
      const orderType = order.orderType || 'Take-out';
      $('receiptOrderType').textContent = orderType;
      $('receiptPickup').textContent = orderType === 'Dine-in'
        ? 'Enjoy at the cafe'
        : (order.pickupDate ? new Date(String(order.pickupDate).slice(0, 10) + 'T12:00:00').toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Not scheduled') + (order.pickupSlot ? ' · ' + order.pickupSlot : '');
      $('receiptPayment').textContent = (order.payment || '—') + (order.paymentMethod ? ' · ' + order.paymentMethod + ' (demo)' : '');
      target.innerHTML = order.items.map((item) => `<div class="d-flex justify-content-between gap-3 py-2"><span>${escapeHtml(item.name)} <span class="small" style="color:var(--color-text-muted)">× ${Number(item.qty)}</span></span><strong>${money(item.price * item.qty)}</strong></div>`).join('');
      $('receiptSubtotal').textContent = money(order.total); $('receiptTotal').textContent = money(order.total);
      if (order.notes) {
        $('receiptNotes').textContent = order.notes;
        $('receiptNotesWrap').classList.remove('d-none');
      } else $('receiptNotesWrap').classList.add('d-none');
      renderReceiptSpotlight(order);
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) renderReceipt();
    });
    window.setInterval(() => {
      if (!document.hidden) renderReceipt();
    }, 5000);
    renderReceipt();
  }
  document.addEventListener('DOMContentLoaded', () => { initCart(); initReceipt(); });
})();
