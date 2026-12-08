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
  const getSession = () => read(sessionStorage, SESSION_KEY, null);
  const setSession = (u) => write(sessionStorage, SESSION_KEY, { name: u.name, email: u.email, phone: u.phone, role: u.role });
  const clearSession = () => { try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ } };

  /* Sample orders for the dashboard table (BACKEND SWAP: fetch the member's orders) */
  const SAMPLE_ORDERS = [
    { no: '0003', date: '2026-12-05', total: 24.5, status: 'Ready for Pick-up' },
    { no: '0002', date: '2026-12-02', total: 18.0, status: 'Collected' },
    { no: '0001', date: '2026-11-28', total: 12.9, status: 'Collected' }
  ];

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
    if (box) box.textContent = msg;
    if (msg) { input.setAttribute('aria-invalid', 'true'); if (box) input.setAttribute('aria-describedby', box.id); }
    else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
  }
  function clearErrors(form) {
    $$('input', form).forEach((i) => setError(i, ''));
    $$('.form-alert', form).forEach((a) => { a.textContent = ''; });
  }
  function showAlert(el, msg, kind) {
    if (!el) return;
    el.textContent = msg;
    el.className = 'form-alert ' + (msg ? kind : '');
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
        if ((el.name === 'password' || el.name === 'newPassword') && form.elements.confirm && touched.has('confirm')) check(form.elements.confirm);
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
    list.innerHTML = '';
    const items = RULES.map((r) => {
      const li = document.createElement('li');
      const label = document.createElement('span');
      const state = document.createElement('span');
      label.textContent = r[0];
      state.className = 'sr-only';
      li.append(label, state);
      list.appendChild(li);
      return li;
    });
    const update = () => items.forEach((li, i) => {
      const ok = RULES[i][1](input.value);
      li.classList.toggle('met', ok);
      li.lastChild.textContent = ok ? ' (met)' : ' (not met)';
    });
    input.addEventListener('input', update);
    update();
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
    const add = (el) => nav.appendChild(el);
    const link = (text, href) => { const a = document.createElement('a'); a.href = href; a.textContent = text; return a; };
    if (s && s.role === 'customer') {
      add(link('My account', 'member_dashboard.html'));
      const out = document.createElement('button');
      out.type = 'button'; out.className = 'link'; out.textContent = 'Log out';
      out.addEventListener('click', () => { clearSession(); location.href = 'index.html'; });
      add(out);
    } else if (s) {
      add(link('Dashboard', 'admin_dashboard.html'));
    } else {
      add(link('Log in', 'login.html'));
    }
  }

  /* ---------- page: register ---------- */
  function initRegister() {
    const form = $('#registerForm');
    bindChecklist($('#password'), $('#pwRules'));
    const login = $('#loginLink');
    if (login) login.href = withNext('login.html');

    bindForm(form, { name: V.name, email: V.email, phone: V.phone, password: V.password, confirm: V.confirm }, (data) => {
      const email = data.email.trim().toLowerCase();
      const users = getUsers();
      if (users.some((u) => u.email === email)) {
        const input = form.elements.email;
        setError(input, 'This email is already registered. Log in instead.');
        input.focus();
        return;
      }
      const user = { name: data.name.trim(), email, phone: data.phone.trim(), password: data.password, role: 'customer', status: 'active' };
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

    bindForm(form, { email: V.email, password: V.loginPassword }, (data) => {
      const email = data.email.trim().toLowerCase();
      const user = getUsers().find((u) => u.email === email && u.password === data.password);
      if (!user) { showAlert($('#formAlert'), 'Email or password is incorrect. Check both and try again.', 'bad'); return; }
      if (user.status === 'inactive') { showAlert($('#formAlert'), 'This account has been deactivated. Contact the cafe.', 'bad'); return; }
      setSession(user);
      location.href = user.role === 'customer' ? nextUrl() : 'admin_dashboard.html';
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
    const s = getSession();
    if (!s || s.role !== 'customer') { location.replace('login.html'); return; }

    const status = $('#dashStatus');
    const money = (n) => 'RM ' + Number(n).toFixed(2);

    function renderProfile() {
      const cur = getSession();
      $('#profileName').textContent = cur.name;
      $('#profileEmail').textContent = cur.email;
      $('#profilePhone').textContent = cur.phone;
      $('#avatar').textContent = cur.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
    }

    function renderOrders() {
      const body = $('#orderBody');
      body.innerHTML = '';
      $('#orderEmpty').hidden = SAMPLE_ORDERS.length > 0;
      SAMPLE_ORDERS.forEach((o) => {
        const tr = document.createElement('tr');
        const cell = (label, node, cls) => {
          const td = document.createElement('td');
          td.dataset.label = label;
          if (cls) td.className = cls;
          td.append(node);
          tr.appendChild(td);
        };
        cell('Order no.', '#' + o.no);
        cell('Date', o.date);
        cell('Total', money(o.total), 'num');
        const badge = document.createElement('span');
        badge.className = 'badge'; badge.textContent = o.status;
        cell('Status', badge);
        const a = document.createElement('a');
        a.className = 'btn ghost small'; a.href = 'receipt.html?order=' + encodeURIComponent(o.no);
        a.textContent = 'View receipt';
        a.setAttribute('aria-label', 'View receipt for order ' + o.no);
        cell('Receipt', a);
        body.appendChild(tr);
      });
    }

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
      if (u) { u.name = data.name.trim(); u.phone = data.phone.trim(); saveUsers(users); setSession(u); }
      editDlg.close(); renderProfile(); flash('Profile updated.');
    });

    /* Change password */
    const pwDlg = $('#pwDialog'), pwForm = $('#pwForm');
    bindChecklist(pwForm.elements.newPassword, $('#newPwRules'));
    $('#openPw').addEventListener('click', () => {
      pwForm.reset();
      $$('input', pwForm).forEach((i) => { i.type = 'password'; });
      $$('.toggle-pw', pwForm).forEach((b) => { b.textContent = 'Show'; b.setAttribute('aria-pressed', 'false'); });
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
      pwDlg.close(); flash('Password changed.');
    });

    $('#logoutBtn').addEventListener('click', () => { clearSession(); location.href = 'index.html'; });

    renderProfile();
    renderOrders();
  }

  /* ---------- boot ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    initNav();
    bindToggles();
    const page = document.body.dataset.page;
    if (page === 'register') initRegister();
    else if (page === 'login') initLogin();
    else if (page === 'forgot') initForgot();
    else if (page === 'dashboard') initDashboard();
  });
})();