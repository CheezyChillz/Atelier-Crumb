/* ==========================================================
   auth.js - Member 3: register, login, member dashboard, forgot password.

   DEMO MODE: accounts and the session are kept in the browser
   (localStorage / sessionStorage) so the whole flow is clickable
   before the PHP/MySQL backend exists. Passwords are stored in
   plain text here ONLY because it is a throw-away demo.
   When the backend is ready, replace the four functions marked
   "BACKEND SWAP" with fetch() calls to PHP endpoints that use
   prepared statements + password_hash()/password_verify(), and
   re-validate everything server-side (client checks are for UX only).
   ========================================================== */
(() => {
  'use strict';

  const USERS_KEY = 'ac_users';
  const SESSION_KEY = 'ac_session';
  const LEGACY_SESSION_KEY = 'crumb_session_v1';
  const CART_KEY = 'crumb_cart_v1';
  const PREVIEW_MEMBER_PASSWORD = 'Demo1!';
  const PREVIEW_MEMBER = {
    name: 'Victoria Ngui',
    email: 'victoria@ateliercrumb.test',
    phone: '012-3456789',
    role: 'customer'
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const read = (store, key, fallback) => {
    try { const v = store.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  };
  const write = (store, key, value) => {
    try { store.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  };

  /* ---------- data layer (BACKEND SWAP) ---------- */
  function getUsers() {
    let users = read(localStorage, USERS_KEY, null);
    if (!Array.isArray(users)) {
      users = [
        { name: 'Admin Owner', email: 'admin@ateliercrumb.test', phone: '012-0000000', password: 'Admin1!', role: 'admin', status: 'active' },
        { name: 'Staff Baker', email: 'staff@ateliercrumb.test', phone: '012-0000001', password: 'Staff1!', role: 'staff', status: 'active' }
      ];
      write(localStorage, USERS_KEY, users);
    }
    return users;
  }
  const saveUsers = (users) => write(localStorage, USERS_KEY, users);
  const getSession = () => read(localStorage, SESSION_KEY, null) || read(sessionStorage, SESSION_KEY, null);
  const setSession = (u) => {
    const session = { name: u.name, email: u.email, phone: u.phone, role: u.role };
    const saved = write(localStorage, SESSION_KEY, session);
    write(sessionStorage, SESSION_KEY, session);
    return saved;
  };
  const clearSession = () => {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
    try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
    try { sessionStorage.removeItem(LEGACY_SESSION_KEY); } catch (e) { /* ignore */ }
    try { localStorage.removeItem(LEGACY_SESSION_KEY); } catch (e) { /* ignore */ }
  };

  function getPreviewMember() {
    const users = getUsers();
    let member = users.find((user) => user.email === PREVIEW_MEMBER.email);
    if (!member) {
      member = { ...PREVIEW_MEMBER, password: PREVIEW_MEMBER_PASSWORD, status: 'active' };
      users.push(member);
      saveUsers(users);
    }
    return member;
  }

  function prepareDashboardSession(page) {
    if (page !== 'member-dashboard' && page !== 'dashboard') return;
    const session = getSession() || read(localStorage, SESSION_KEY, null);
    setSession(session || getPreviewMember());
  }

  /* ---------- validation ---------- */
  const RULES = [
    ['6 to 8 characters', (p) => p.length >= 6 && p.length <= 8],
    ['One uppercase letter', (p) => /[A-Z]/.test(p)],
    ['One number', (p) => /[0-9]/.test(p)],
    ['One special character', (p) => /[^A-Za-z0-9\s]/.test(p)],
    ['No spaces', (p) => p.length > 0 && !/\s/.test(p)]
  ];

  const V = {
    name: (v) => !v.trim() ? 'Enter your full name.'
      : !/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(v.trim()) ? 'Use letters only (A to Z), with a single space between names.' : '',
    email: (v) => !v.trim() ? 'Enter your email address.'
      : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? 'Enter a valid email, like name@email.com.' : '',
    phone: (v) => !v.trim() ? 'Enter your phone number.'
      : !/^01\d-?\d{7,8}$/.test(v.trim()) ? 'Use a Malaysian mobile number, like 019-1234567.' : '',
    password: (v) => !v ? 'Create a password.'
      : RULES.every((r) => r[1](v)) ? '' : 'Your password does not meet every rule below.',
    loginPassword: (v) => v ? '' : 'Enter your password.',
    current: (v) => v ? '' : 'Enter your current password.',
    confirm: (v, form) => {
      const pw = (form.elements.password || form.elements.newPassword).value;
      return !v ? 'Re-enter your password.' : v !== pw ? 'Passwords do not match.' : '';
    }
  };
  V.newPassword = V.password;

  /* ---------- UI helpers ---------- */
  function setError(input, msg) {
    const box = document.getElementById(input.id + '-error');
    const shouldShake = Boolean(msg) && (
      input.getAttribute('aria-invalid') !== 'true' || (box && box.textContent !== msg)
    );
    if (box) box.textContent = msg;
    if (msg) {
      input.setAttribute('aria-invalid', 'true');
      if (box) input.setAttribute('aria-describedby', box.id);
      if (shouldShake) triggerValidationShake(input);
    } else {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      input.classList.remove('validation-shake');
    }
  }
  function triggerValidationShake(el) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.classList.remove('validation-shake');
    void el.offsetWidth;
    el.classList.add('validation-shake');
  }
  function clearErrors(form) {
    $$('input', form).forEach((i) => setError(i, ''));
    $$('.form-alert', form).forEach((a) => { a.textContent = ''; });
  }
  function showAlert(el, msg, kind) {
    if (!el) return;
    el.textContent = msg;
    el.className = 'form-alert ' + (msg ? kind : '');
    if (msg && kind === 'bad') triggerValidationShake(el);
    else el.classList.remove('validation-shake');
  }

  /* Validate on blur, then live; keep every value the user typed (NFR-14). */
  function bindForm(form, validators, onValid) {
    const touched = new Set();
    const fields = $$('input', form).filter((el) => validators[el.name]);
    const check = (el) => { const msg = validators[el.name](el.value, form); setError(el, msg); return !msg; };

    fields.forEach((el) => {
      el.addEventListener('blur', () => { touched.add(el.name); check(el); });
      el.addEventListener('input', () => {
        if (touched.has(el.name)) check(el);
        const confirmField = form.elements.confirm || form.elements.confirmPassword;
        if ((el.name === 'password' || el.name === 'newPassword') && confirmField && touched.has(confirmField.name)) check(confirmField);
      });
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let first = null;
      fields.forEach((el) => { touched.add(el.name); if (!check(el) && !first) first = el; });
      if (first) { first.focus(); return; }
      onValid(Object.fromEntries(new FormData(form)));
    });
    form.addEventListener('reset', () => { touched.clear(); clearErrors(form); });
  }

  function bindChecklist(input, list) {
    let items = $$('li[data-rule]', list);
    if (!items.length) {
      list.innerHTML = '';
      items = RULES.map((r) => {
        const li = document.createElement('li');
        li.textContent = r[0];
        list.appendChild(li);
        return li;
      });
    }
    items.forEach((li) => {
      const state = document.createElement('span');
      state.className = 'sr-only';
      li.appendChild(state);
    });
    const update = () => items.forEach((li, i) => {
      const ok = RULES[i][1](input.value);
      li.classList.toggle('met', ok);
      li.classList.toggle('valid', ok);
      li.lastChild.textContent = ok ? ' (met)' : ' (not met)';
    });
    const strength = list.parentElement.querySelector('.strength');
    const updateAll = () => {
      update();
      if (!strength) return;
      const score = RULES.filter((rule) => rule[1](input.value)).length;
      const fill = $('.strength-fill', strength);
      const text = $('.strength-text', strength);
      fill.style.width = (score * 20) + '%';
      fill.style.backgroundColor = score === RULES.length ? '#27623b' : score >= 3 ? 'var(--color-secondary)' : '#b3261e';
      text.textContent = score === 0 ? 'Strength: not set'
        : score < 3 ? 'Strength: weak'
          : score < RULES.length ? 'Strength: fair' : 'Strength: strong';
    };
    input.addEventListener('input', updateAll);
    updateAll();
  }

  function bindToggles(root = document) {
    $$('.toggle-pw', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.target);
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.textContent = show ? 'Hide' : 'Show';
        btn.setAttribute('aria-pressed', String(show));
        btn.setAttribute('aria-label', (show ? 'Hide ' : 'Show ') + (btn.dataset.label || 'password'));
      });
    });
  }

  /* Only allow known redirect targets (no open redirect). */
  function nextUrl() {
    const next = new URLSearchParams(location.search).get('next');
    return next === 'checkout' ? 'cart.html' : 'index.html';
  }
  function withNext(href) {
    return new URLSearchParams(location.search).get('next') === 'checkout' ? href + '?next=checkout' : href;
  }

  function initNav() {
    const nav = $('#mainNav');
    if (!nav) return;
    const s = getSession();
    const isDashboard = document.body.dataset.page === 'member-dashboard' || document.body.dataset.page === 'dashboard';
    const actions = $('#navAuthActions', nav) || nav;
    const login = $('#navLoginLink', nav);
    const profile = $('#navProfileLink', nav);
    const logout = $('#navLogoutBtn', nav);
    const cartCount = $('#navCartCount', nav);
    const updateCartCount = () => {
      if (!cartCount) return;
      const cart = read(localStorage, CART_KEY, []);
      const count = Array.isArray(cart)
        ? cart.reduce((total, item) => total + (Number(item && item.qty) || 0), 0)
        : 0;
      cartCount.textContent = String(count);
    };
    const addLink = (text, href, key) => {
      if ($('[data-auth-nav="' + key + '"]', actions)) return;
      const a = document.createElement('a');
      a.href = href;
      a.textContent = text;
      a.className = 'btn-outline-brand text-decoration-none';
      a.dataset.authNav = key;
      actions.appendChild(a);
    };

    updateCartCount();
    window.addEventListener('storage', (event) => {
      if (event.key === CART_KEY) updateCartCount();
    });

    if (login) login.classList.toggle('d-none', Boolean(s));
    if (profile) {
      profile.classList.toggle('d-none', !(s && s.role === 'customer'));
      if (s && s.role === 'customer') profile.href = 'member_dashboard.html';
    }
    if (logout) {
      logout.classList.toggle('d-none', !s);
      logout.addEventListener('click', () => {
        clearSession();
        location.href = isDashboard ? 'login.html' : 'index.html';
      });
    }

    if (s && s.role === 'customer') {
      if (!profile && !isDashboard) addLink('My account', 'member_dashboard.html', 'account');
    } else if (s && !isDashboard) {
      addLink('Dashboard', 'admin_dashboard.html', 'dashboard');
    } else if (!login) {
      addLink('Log in', 'login.html', 'login');
    }

    if (s && !logout && !isDashboard) {
      const out = document.createElement('button');
      out.type = 'button';
      out.className = 'link';
      out.textContent = 'Log out';
      out.addEventListener('click', () => { clearSession(); location.href = 'index.html'; });
      actions.appendChild(out);
    }
  }

  /* ---------- page: register ---------- */
  function initRegister() {
    const form = $('#registerForm');
    bindChecklist($('#password'), $('#pwRules'));
    const login = $('#loginLink');
    if (login) login.href = withNext('login.html');

    bindForm(form, { name: V.name, fullName: V.name, email: V.email, phone: V.phone, password: V.password, confirm: V.confirm, confirmPassword: V.confirm }, (data) => {
      const email = data.email.trim().toLowerCase();
      const users = getUsers();
      if (users.some((u) => u.email === email)) {
        const input = form.elements.email;
        setError(input, 'This email is already registered. Log in instead.');
        input.focus();
        return;
      }
      const user = { name: (data.name || data.fullName).trim(), email, phone: data.phone.trim(), password: data.password, role: 'customer', status: 'active' };
      users.push(user);
      if (!saveUsers(users)) { showAlert($('#formAlert'), 'We could not save your account. Please try again.', 'bad'); return; }
      setSession(user);
      showAlert($('#formAlert'), 'Account created. Taking you back to your order...', 'good');
      setTimeout(() => { location.href = nextUrl(); }, 900);
    });
  }

  /* ---------- page: login ---------- */
  function initLogin() {
    const form = $('#loginForm');
    const reg = $('#registerLink');
    if (reg) reg.href = withNext('register.html');

    bindForm(form, { email: V.email, password: V.loginPassword }, async (data) => {
      const email = data.email.trim().toLowerCase();
      const submit = form.querySelector('[type="submit"]');
      if (submit) submit.disabled = true;

      // 1) Real login through PHP/MySQL (api/login.php) - needed for the admin/staff dashboard.
      let res = null;
      let body = null;
      try {
        res = await fetch('api/login.php', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
          body: JSON.stringify({ email, password: data.password })
        });
        body = await res.json();
      } catch (e) { body = null; }
      if (submit) submit.disabled = false;

      if (body && body.ok) {
        setSession(body.user);
        location.href = body.user.role === 'customer' ? nextUrl() : 'admin_dashboard.html';
        return;
      }

      // 2) Email not in the database: fall back to customer accounts that were registered
      //    in this browser (demo), until register.html is connected to PHP.
      //    Staff and admin accounts never use this fallback.
      if (!body || body.reason === 'unknown') {
        const user = getUsers().find((u) => u.email === email && u.password === data.password && u.role === 'customer');
        if (user) {
          if (user.status === 'inactive') { showAlert($('#formAlert'), 'This account has been deactivated. Contact the cafe.', 'bad'); return; }
          setSession(user);
          location.href = nextUrl();
          return;
        }
      }
      const msg = body && body.msg ? body.msg
        : 'Could not reach the server. Check your connection and try again.';
      showAlert($('#formAlert'), msg, 'bad');
    });

    const demoCredentials = {
      admin: { email: 'admin@ateliercrumb.test', password: 'Admin1!' },
      staff: { email: 'staff@ateliercrumb.test', password: 'Staff1!' }
    };
    const email = $('#email', form);
    const password = $('#password', form);
    $$('[data-demo]', document).forEach((button) => {
      button.addEventListener('click', () => {
        const credentials = demoCredentials[button.dataset.demo];
        if (!credentials) return;

        email.value = credentials.email;
        password.value = credentials.password;
        clearErrors(form);
        showAlert($('#formAlert', form), '', '');
        [email, password].forEach((input) => {
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
      });
    });
  }

  /* ---------- page: forgot password (FR-02.8, low priority) ---------- */
  function initForgot() {
    const form = $('#forgotForm');
    bindForm(form, { email: V.email }, () => {
      // BACKEND SWAP: POST the email to PHP, which sends a reset link with PHPMailer.
      // The message is the same whether or not the email exists, so it does not reveal who has an account.
      form.reset();
      showAlert($('#formAlert'), 'If that email is registered, a reset link is on its way. Check your inbox.', 'good');
    });
  }

  /* ---------- page: member dashboard ---------- */
  function initDashboard() {
    const s = getSession() || PREVIEW_MEMBER;
    if (!getSession()) setSession(s);
    if (!s || s.role !== 'customer') { location.replace('login.html'); return; }

    const status = $('#dashStatus');
    const money = (n) => 'RM ' + Number(n).toFixed(2);
    const activeStatuses = ['Received', 'Preparing', 'Ready for Pick-up'];
    const progressSteps = [
      ['Received', 'Order Received', "We've received your order and scheduled it for your bake slot."],
      ['Preparing', 'Preparing', 'Our bakers are shaping, baking, and packing your items fresh.'],
      ['Ready for Pick-up', 'Ready for Pick-up', 'Warm and packed! Ready for collection at the counter.'],
      ['Collected', 'Collected', 'Picked up — enjoy your bakes!']
    ];
    const escapeHtml = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (char) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
    ));
    const previewHint = $('#previewPasswordHint');
    if (previewHint) {
      const users = read(localStorage, USERS_KEY, []);
      const previewUser = Array.isArray(users) && users.find((user) => user.email === PREVIEW_MEMBER.email);
      previewHint.hidden = !previewUser || previewUser.password !== PREVIEW_MEMBER_PASSWORD;
    }

    function renderProfile() {
      const cur = getSession();
      $('#profileName').textContent = cur.name;
      $('#profileEmail').textContent = cur.email;
      $('#profilePhone').textContent = cur.phone;
      $('#avatar').textContent = cur.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
    }

    // BACKEND SWAP: Replace the localStorage reads with the member-orders API or a WebSocket subscription.
    function readMemberOrders() {
      const email = String((getSession() || s).email || '').trim().toLowerCase();
      const sharedOrders = read(localStorage, 'ac_orders', []);
      const lastCheckout = read(localStorage, 'crumb_last_order_v1', null);
      const orders = Array.isArray(sharedOrders)
        ? sharedOrders.filter((order) => order && order.customer
          && String(order.customer.email || '').trim().toLowerCase() === email)
        : [];
      if (lastCheckout && lastCheckout.number && Array.isArray(lastCheckout.items)) {
        const orderNo = String(lastCheckout.number);
        const sharedOrder = Array.isArray(sharedOrders)
          ? sharedOrders.find((order) => order && String(order.no) === orderNo)
          : null;
        const checkoutEmail = String(lastCheckout.customer && lastCheckout.customer.email || '').trim().toLowerCase();
        if (checkoutEmail === email || (sharedOrder && !(sharedOrder.customer && sharedOrder.customer.email))) {
          const index = orders.findIndex((order) => String(order.no) === orderNo);
          const mergedOrder = sharedOrder
            ? { ...lastCheckout, ...sharedOrder, no: orderNo, number: orderNo, items: sharedOrder.items || lastCheckout.items }
            : { ...lastCheckout, no: orderNo, number: orderNo, status: lastCheckout.status || 'Received' };
          if (index >= 0) orders[index] = mergedOrder;
          else orders.push(mergedOrder);
        }
      }
      return orders.sort((a, b) => String(b.createdAt || b.pickupDate || '').localeCompare(String(a.createdAt || a.pickupDate || '')));
    }

    function formatPickupDate(value) {
      if (!value) return 'Not scheduled';
      const date = new Date(String(value).slice(0, 10) + 'T12:00:00');
      return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('en-MY', { day: 'numeric', month: 'long', year: 'numeric' });
    }

    function renderOrderSpotlight(order) {
      const container = $('#activeOrderSpotlight');
      container.hidden = !order;
      if (!order) { container.innerHTML = ''; return; }
      const status = String(order.status || 'Received');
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
      const pickup = `${formatPickupDate(order.pickupDate)}${order.pickupSlot ? ` · ${escapeHtml(order.pickupSlot)}` : ''}`;
      const orderNo = order.no || order.number || '';
      container.innerHTML = `<article class="order-spotlight${status === 'Ready for Pick-up' ? ' is-ready' : ''}${cancelled ? ' is-cancelled' : ''}">
        <div class="order-spotlight-heading">
          <div><p class="order-spotlight-kicker">Fresh from our ovens</p><h3 class="brand-font">Your order, in the making</h3></div>
          <div class="order-live-controls"><span class="order-live"><i aria-hidden="true"></i>Live status</span><button class="btn btn-outline-brand btn-sm" type="button" data-order-refresh>Refresh</button></div>
        </div>
        <div class="order-spotlight-meta"><span><small>Order</small><strong>#${escapeHtml(orderNo)}</strong></span><span><small>Scheduled pick-up</small><strong>${pickup}</strong></span></div>
        ${cancelled
          ? `<p class="order-cancel-notice"><span class="order-cancel-badge">Cancelled</span><span>This order was cancelled and is no longer being prepared. Please contact the bakery if you need help.</span></p>`
          : `<ol class="order-stepper" aria-label="Order progress">${steps}</ol>`}
        <div class="order-spotlight-summary"><h4>In this order</h4><ul>${itemRows || '<li><span>Order items</span><strong>—</strong></li>'}</ul><div class="order-summary-total"><span>Total</span><strong>${money(order.total)}</strong></div></div>
      </article>`;
      container.querySelector('[data-order-refresh]').addEventListener('click', renderOrders);
    }

    function renderOrders() {
      const body = $('#orderBody');
      body.innerHTML = '';
      const orders = readMemberOrders();
      const spotlightOrder = orders.find((order) => activeStatuses.includes(order.status)) || orders[0];
      renderOrderSpotlight(spotlightOrder);
      $('#orderEmpty').hidden = orders.length > 0;
      orders.forEach((o) => {
        const tr = document.createElement('tr');
        const cell = (label, node, cls) => {
          const td = document.createElement('td');
          td.dataset.label = label;
          if (cls) td.className = cls;
          td.append(node);
          tr.appendChild(td);
        };
        const orderNo = o.no || o.number || '';
        cell('Order no.', '#' + orderNo);
        cell('Date', formatPickupDate(o.createdAt || o.pickupDate));
        cell('Total', money(o.total), 'num');
        const badge = document.createElement('span');
        badge.className = 'badge member-order-badge';
        const orderStatus = String(o.status || 'Received').toLowerCase();
        if (orderStatus.includes('ready')) badge.classList.add('member-order-ready');
        else if (orderStatus.includes('collected')) badge.classList.add('member-order-collected');
        else if (orderStatus.includes('cancel')) badge.classList.add('member-order-cancelled');
        badge.textContent = o.status || 'Received';
        const a = document.createElement('a');
        a.className = 'btn ghost small'; a.href = 'receipt.html?order=' + encodeURIComponent(orderNo);
        a.textContent = 'View receipt';
        a.setAttribute('aria-label', 'View receipt for order ' + orderNo);
        const statusCell = document.createElement('td');
        statusCell.dataset.label = 'Status';
        const statusContent = document.createElement('div');
        statusContent.className = 'member-order-status';
        statusContent.append(badge, a);
        statusCell.appendChild(statusContent);
        tr.appendChild(statusCell);
        body.appendChild(tr);
      });
    }

    window.addEventListener('storage', (event) => {
      if (event.key === null || event.key === 'ac_orders' || event.key === 'crumb_last_order_v1') renderOrders();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) renderOrders();
    });
    window.setInterval(() => {
      if (!document.hidden) renderOrders();
    }, 5000);

    function flash(msg) { showAlert(status, msg, 'good'); }

    /* Edit profile */
    const editDlg = $('#editDialog'), editForm = $('#editForm');
    $('#openEdit').addEventListener('click', () => {
      editForm.reset();
      const cur = getSession();
      editForm.elements.name.value = cur.name;
      editForm.elements.phone.value = cur.phone;
      editDlg.showModal();
      editForm.elements.name.focus();
    });
    $$('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
    bindForm(editForm, { name: V.name, phone: V.phone }, (data) => {
      const cur = getSession();
      const users = getUsers();
      const u = users.find((x) => x.email === cur.email);
      const updated = { ...cur, name: data.name.trim(), phone: data.phone.trim() };
      if (u) {
        u.name = updated.name;
        u.phone = updated.phone;
        saveUsers(users);
      }
      setSession(u || updated);
      editDlg.close(); renderProfile(); flash('Profile updated.');
    });

    /* Change password */
    const pwDlg = $('#pwDialog'), pwForm = $('#pwForm');
    bindChecklist(pwForm.elements.newPassword, $('#newPwRules'));
    $('#openPw').addEventListener('click', () => {
      pwForm.reset();
      $$('input', pwForm).forEach((i) => { i.type = 'password'; });
      $$('.toggle-pw', pwForm).forEach((b) => {
        b.textContent = 'Show';
        b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-label', 'Show ' + (b.dataset.label || 'password'));
      });
      pwForm.elements.newPassword.dispatchEvent(new Event('input'));
      pwDlg.showModal();
      pwForm.elements.current.focus();
    });
    bindForm(pwForm, { current: V.current, newPassword: V.newPassword, confirm: V.confirm }, (data) => {
      const cur = getSession();
      const users = getUsers();
      const u = users.find((x) => x.email === cur.email);
      if (!u || u.password !== data.current) {
        setError(pwForm.elements.current, 'Current password is incorrect.');
        pwForm.elements.current.focus();
        return;
      }
      u.password = data.newPassword; saveUsers(users);
      if (previewHint) previewHint.hidden = true;
      pwDlg.close(); flash('Password changed.');
    });

    const logout = $('#logoutBtn');
    if (logout) logout.addEventListener('click', () => { clearSession(); location.href = 'login.html'; });

    renderProfile();
    renderOrders();
  }

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const page = document.body.dataset.page;
    prepareDashboardSession(page);
    initNav();
    bindToggles();
    if (page === 'register') initRegister();
    else if (page === 'login') initLogin();
    else if (page === 'forgot') initForgot();
    else if (page === 'dashboard' || page === 'member-dashboard') initDashboard();
  });
})();