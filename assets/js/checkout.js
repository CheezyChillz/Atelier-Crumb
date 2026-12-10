(() => {
  'use strict';
  const CART_KEY = 'crumb_cart_v1';
  const ORDER_KEY = 'crumb_last_order_v1';
  const SESSION_KEY = 'ac_session';
  const LEGACY_SESSION_KEY = 'crumb_session_v1';
  const $ = (id) => document.getElementById(id);
  const money = (value) => 'RM ' + Number(value || 0).toFixed(2);
  const read = (storage, key) => { try { return JSON.parse(storage.getItem(key) || 'null'); } catch { return null; } };
  const cartRead = () => { const value = read(localStorage, CART_KEY); return Array.isArray(value) ? value : []; };
  const cartWrite = (items) => { localStorage.setItem(CART_KEY, JSON.stringify(items)); const badge = $('navCartCount'); if (badge) badge.textContent = items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0); };
  const validItems = (items) => items.filter((item) => item && typeof item.name === 'string' && Number(item.price) >= 0 && Number(item.qty) > 0);
  const totalFor = (items) => items.reduce((sum, item) => sum + Number(item.price) * Number(item.qty), 0);
  const setFeedback = (message, kind = 'alert-warning') => { const box = $('cartFeedback'); if (!box) return; box.className = `alert ${kind}`; box.textContent = message; };
  const getSession = () => read(localStorage, SESSION_KEY) || read(sessionStorage, SESSION_KEY) || read(localStorage, LEGACY_SESSION_KEY) || read(sessionStorage, LEGACY_SESSION_KEY);
  const clearSession = () => {
    [SESSION_KEY, LEGACY_SESSION_KEY].forEach((key) => {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    });
  };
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
    const today = new Date();
    date.min = today.toISOString().slice(0, 10);
    date.value = date.min;
    const slots = [
      { time: '9:00–10:00 AM', full: false }, { time: '10:00–11:00 AM', full: false },
      { time: '11:00 AM–12:00 PM', full: true }, { time: '12:00–1:00 PM', full: false },
      { time: '2:00–3:00 PM', full: false }, { time: '3:00–4:00 PM', full: true },
      { time: '4:00–5:00 PM', full: false }, { time: '5:00–6:00 PM', full: false }
    ];
    $('pickupSlots').innerHTML = slots.map((slot, index) => `<div class="col-6"><label class="slot-option ${slot.full ? 'opacity-50' : ''}"><input type="radio" name="pickupSlot" value="${slot.time}" ${index === 0 ? 'checked' : ''} ${slot.full ? 'disabled' : ''}><span>${slot.time}<br>${slot.full ? '<small>Full</small>' : '<small>Available</small>'}</span></label></div>`).join('');

    function render() {
      const cart = validItems(cartRead());
      cartWrite(cart);
      empty.classList.toggle('d-none', cart.length > 0);
      cartContent.classList.toggle('d-none', cart.length === 0);
      if (!cart.length) return;
      itemsEl.innerHTML = cart.map((item, index) => `<article class="d-flex gap-3 align-items-center ${index ? 'border-top pt-3 mt-3' : ''}"><img class="cart-thumb" src="assets/img/${encodeURIComponent(item.id || '')}.jpg" alt="" onerror="this.style.display='none'"><div class="flex-grow-1"><h3 class="h6 mb-1">${escapeHtml(item.name)}</h3><div class="small" style="color:var(--color-text-muted)">${money(item.price)} each</div><div class="d-flex align-items-center gap-3 mt-2"><div class="qty-stepper"><button type="button" data-action="minus" data-index="${index}" aria-label="Decrease ${escapeHtml(item.name)} quantity">−</button><input value="${Number(item.qty)}" readonly aria-label="Quantity"><button type="button" data-action="plus" data-index="${index}" aria-label="Increase ${escapeHtml(item.name)} quantity">+</button></div><button type="button" data-action="remove" data-index="${index}" class="btn btn-link p-0 small" style="color:var(--color-primary)">Remove</button></div></div><strong>${money(item.price * item.qty)}</strong></article>`).join('');
      $('subtotal').textContent = money(totalFor(cart)); $('total').textContent = money(totalFor(cart));
    }
    itemsEl.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]'); if (!button) return;
      const cart = validItems(cartRead()); const i = Number(button.dataset.index); const action = button.dataset.action;
      if (!cart[i]) return;
      if (action === 'remove') cart.splice(i, 1);
      else if (action === 'minus') cart[i].qty = Math.max(1, Number(cart[i].qty) - 1);
      else cart[i].qty = Number(cart[i].qty) + 1;
      cartWrite(cart); render();
    });
    $('checkoutButton').addEventListener('click', () => {
      const cart = validItems(cartRead()); if (!cart.length) return;
      const session = getSession();
      if (!session || session.role !== 'customer') { location.href = 'login.html?next=checkout'; return; }
      if (!date.value || date.value < date.min) { setFeedback('Choose a valid pickup date.'); date.focus(); return; }
      const selected = document.querySelector('input[name="pickupSlot"]:checked');
      if (!selected) { setFeedback('Choose an available pickup slot.'); return; }
      $('checkoutStep').classList.add('active');
      $('checkoutArea').innerHTML = `<div class="border rounded p-3 mb-3" style="border-color:var(--color-border)!important;background:var(--color-bg)"><strong>Ready to pay</strong><p class="small mb-0 mt-1" style="color:var(--color-text-muted)">Demo payment for ${money(totalFor(cart))}. Your cart and pickup slot are saved if payment fails.</p></div><div class="d-grid gap-2"><button id="paySuccess" class="btn btn-brand">Pay ${money(totalFor(cart))}</button><button id="payFailure" class="btn btn-outline-brand">Simulate failed payment</button></div>`;
      $('paySuccess').addEventListener('click', () => {
        const order = { number: String(Date.now()).slice(-8), createdAt: new Date().toISOString(), pickupDate: date.value, pickupSlot: selected.value, notes: $('orderNotes').value.trim(), items: cart, total: totalFor(cart), payment: 'Demo payment successful', customer: { name: session.name || '', email: session.email || '' } };
        localStorage.setItem(ORDER_KEY, JSON.stringify(order)); cartWrite([]); location.href = 'receipt.html';
      });
      $('payFailure').addEventListener('click', () => setFeedback('Payment failed. Your cart and pickup slot have been kept. You can try again.', 'alert-danger'));
    });
    const logout = $('navLogoutBtn'); if (logout) logout.addEventListener('click', () => { clearSession(); syncNavbarAuthState(); location.reload(); });
    syncNavbarAuthState();
    window.addEventListener('storage', (event) => {
      if (event.key === SESSION_KEY || event.key === LEGACY_SESSION_KEY) syncNavbarAuthState();
    });
    render();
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

    // BACKEND SWAP: Replace the order-store lookup with an API request or a WebSocket status subscription.
    function fetchReceiptOrder() {
      const requestedNo = new URLSearchParams(location.search).get('order');
      const lastCheckout = read(localStorage, ORDER_KEY);
      const sharedOrders = read(localStorage, 'ac_orders');
      const sharedList = Array.isArray(sharedOrders) ? sharedOrders : [];
      const number = requestedNo || (lastCheckout && String(lastCheckout.number));
      const sharedOrder = number && sharedList.find((order) => order && String(order.no) === String(number));
      if (!sharedOrder && (!lastCheckout || (requestedNo && String(lastCheckout.number) !== String(requestedNo)))) return null;
      if (!sharedOrder) return lastCheckout;
      return {
        ...(lastCheckout && String(lastCheckout.number) === String(sharedOrder.no) ? lastCheckout : {}),
        ...sharedOrder,
        number: String(sharedOrder.no),
        payment: lastCheckout && String(lastCheckout.number) === String(sharedOrder.no)
          ? lastCheckout.payment
          : sharedOrder.payment
      };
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
      const pickup = `${pickupDate}${order.pickupSlot ? ' · ' + escapeHtml(order.pickupSlot) : ''}`;
      const orderNo = order.no || order.number || '';
      container.innerHTML = `<article class="order-spotlight${status === 'Ready for Pick-up' ? ' is-ready' : ''}${cancelled ? ' is-cancelled' : ''}">
        <div class="order-spotlight-heading">
          <div><p class="order-spotlight-kicker">Fresh from our ovens</p><h2 class="brand-font">Your order, in the making</h2></div>
          <div class="order-live-controls"><span class="order-live"><i aria-hidden="true"></i>Live status</span><button class="btn btn-outline-brand btn-sm" type="button" data-receipt-refresh>Refresh</button></div>
        </div>
        <div class="order-spotlight-meta"><span><small>Order</small><strong>#${escapeHtml(orderNo)}</strong></span><span><small>Scheduled pick-up</small><strong>${pickup}</strong></span></div>
        ${cancelled
          ? `<p class="order-cancel-notice"><span class="order-cancel-badge">Cancelled</span><span>This order was cancelled and is no longer being prepared. Please contact the bakery if you need help.</span></p>`
          : `<ol class="order-stepper" aria-label="Order progress">${steps}</ol>`}
        <div class="order-spotlight-summary"><h3>In this order</h3><ul>${itemRows || '<li><span>Order items</span><strong>—</strong></li>'}</ul><div class="order-summary-total"><span>Total</span><strong>${money(order.total)}</strong></div></div>
      </article>`;
      container.querySelector('[data-receipt-refresh]').addEventListener('click', renderReceipt);
    }

    function renderReceipt() {
      const order = fetchReceiptOrder();
      if (!order || !Array.isArray(order.items)) {
        target.innerHTML = '<p style="color:var(--color-text-muted)">No completed order is available in this browser.</p>';
        $('receiptNotesWrap').classList.add('d-none');
        $('receiptOrderSpotlight').hidden = true;
        return;
      }
      const orderNo = order.no || order.number;
      $('receiptNumber').textContent = '#' + orderNo;
      $('receiptDate').textContent = order.createdAt ? new Date(order.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
      $('receiptPickup').textContent = (order.pickupDate ? new Date(String(order.pickupDate).slice(0, 10) + 'T12:00:00').toLocaleDateString(undefined, { dateStyle: 'medium' }) : 'Not scheduled') + (order.pickupSlot ? ' · ' + order.pickupSlot : '');
      $('receiptPayment').textContent = order.payment || '—';
      target.innerHTML = order.items.map((item) => `<div class="d-flex justify-content-between gap-3 py-2"><span>${escapeHtml(item.name)} <span class="small" style="color:var(--color-text-muted)">× ${Number(item.qty)}</span></span><strong>${money(item.price * item.qty)}</strong></div>`).join('');
      $('receiptSubtotal').textContent = money(order.total); $('receiptTotal').textContent = money(order.total);
      if (order.notes) {
        $('receiptNotes').textContent = order.notes;
        $('receiptNotesWrap').classList.remove('d-none');
      } else $('receiptNotesWrap').classList.add('d-none');
      renderReceiptSpotlight(order);
    }

    window.addEventListener('storage', (event) => {
      if (event.key === null || event.key === 'ac_orders' || event.key === ORDER_KEY) renderReceipt();
    });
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
