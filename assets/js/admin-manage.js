/* ==========================================================
   admin-manage.js - Member 4: UI-08 Menu & Account Management
   Menu items: add / edit / hide / remove (FR-04.5)
   Accounts: view customers, activate / deactivate, add staff (FR-04.6)
   Admin only. Staff are sent back to the dashboard (NFR-11).
   ========================================================== */
(() => {
  'use strict';

  const S = window.AdminStore;
  const $ = (id) => document.getElementById(id);
  const esc = S.escapeHtml;
  const MAX_IMAGE_BYTES = 1024 * 1024;

  let session = null;   // filled in at boot from api/session.php

  const state = { cat: 'All', search: '', editingImage: '', imageFile: null, deleteId: null };

  function renderPickupSlotSettings() {
    const availability = S.getPickupSlotAvailability();
    $('pickupSlotSettings').innerHTML = S.SLOTS.map((slot, index) => {
      const available = availability[slot];
      return `<div class="pickup-slot-setting">
        <strong>${esc(slot)}</strong>
        <label class="form-check form-switch mb-0">
          <input class="form-check-input" type="checkbox" role="switch" data-pickup-slot="${esc(slot)}" id="pickupSlotToggle${index}" ${available ? 'checked' : ''} aria-label="${esc(slot)}: ${available ? 'Available' : 'Not available'}">
          <span class="form-check-label">${available ? 'Available' : 'Not available'}</span>
        </label>
      </div>`;
    }).join('');
  }

  function bindPickupSlotSettings() {
    $('pickupSlotSettings').addEventListener('change', async (event) => {
      const toggle = event.target.closest('[data-pickup-slot]');
      if (!toggle) return;
      toggle.disabled = true;
      try {
        await S.savePickupSlotAvailability(toggle.dataset.pickupSlot, toggle.checked);
        renderPickupSlotSettings();
        S.toast(toggle.dataset.pickupSlot + ' is ' + (toggle.checked ? 'Available.' : 'Not available.'), 'good');
      } catch (err) {
        renderPickupSlotSettings();
        S.toast(err.message, 'bad');
      }
    });
  }

  async function syncPickupSlotAvailability() {
    try {
      const response = await S.api('slots.php');
      const availability = {};
      response.slots.forEach((slot) => {
        availability[slot.label] = slot.status === 'Available';
      });
      S.replacePickupSlotAvailability(availability);
      renderPickupSlotSettings();
    } catch (err) {
      // Local settings remain usable when PHP or the database is unavailable.
    }
  }

  /* ---------------- form helpers (same idea as auth.js, NFR-14) ---------------- */
  function setError(input, msg) {
    const box = $(input.id + '-error');
    if (box) box.textContent = msg;
    input.classList.toggle('is-invalid', Boolean(msg));
    if (msg) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', input.id + '-error'); }
    else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
    return !msg;
  }
  function clearErrors(form) {
    form.querySelectorAll('input, select, textarea').forEach((el) => { if (el.id) setError(el, ''); });
  }

  /* ---------------- menu table ---------------- */
  function renderMenu() {
    const q = state.search.trim().toLowerCase();
    const list = S.getMenu().filter((m) => (state.cat === 'All' || m.category === state.cat)
      && (!q || m.name.toLowerCase().includes(q)));
    $('menuEmpty').hidden = list.length > 0;
    $('menuBody').innerHTML = list.map((m) => {
      const label = S.stockLabel(m);
      const img = m.image
        ? `<img class="menu-thumb" src="${esc(m.image)}" alt="" loading="lazy">`
        : '<span class="menu-thumb menu-thumb-empty" aria-hidden="true"></span>';
      return `<tr class="${m.available ? '' : 'row-muted'}">
        <td data-label="Item"><div class="d-flex align-items-center gap-2">${img}<div><strong>${esc(m.name)}</strong><div class="small text-muted text-truncate menu-desc">${esc(m.description)}</div></div></div></td>
        <td data-label="Category">${esc(m.category)}</td>
        <td data-label="Price" class="text-end">${S.money(m.price)}</td>
        <td data-label="Stock" class="text-end">${Number(m.stock)}</td>
        <td data-label="Status"><span class="stock-badge ${label.cls}">${label.text}</span></td>
        <td data-label="Actions" class="text-end">
          <div class="action-btns">
            <button type="button" class="btn btn-sm btn-outline-brand" data-edit="${esc(m.id)}" aria-label="Edit ${esc(m.name)}">Edit</button>
            <button type="button" class="btn btn-sm btn-outline-secondary" data-toggle="${esc(m.id)}" aria-label="${m.available ? 'Hide' : 'Show'} ${esc(m.name)}">${m.available ? 'Hide' : 'Show'}</button>
            <button type="button" class="btn btn-sm btn-outline-danger" data-delete="${esc(m.id)}" aria-label="Remove ${esc(m.name)}">Remove</button>
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  function bindMenu() {
    $('menuSearch').addEventListener('input', (e) => { state.search = e.target.value; renderMenu(); });
    document.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => {
      document.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('active', x === b));
      state.cat = b.dataset.cat;
      renderMenu();
    }));
    $('addItem').addEventListener('click', () => openItem(null));
    $('menuBody').addEventListener('click', (e) => {
      const edit = e.target.closest('[data-edit]');
      const toggle = e.target.closest('[data-toggle]');
      const del = e.target.closest('[data-delete]');
      if (edit) openItem(edit.dataset.edit);
      if (toggle) {
        const m = S.getMenu().find((x) => x.id === toggle.dataset.toggle);
        if (!m) return;
        toggle.disabled = true;
        S.toggleMenuItem(m.id)
          .then((item) => S.toast(item.name + (item.available ? ' is back on the menu.' : ' is hidden from the menu.'), 'good'))
          .catch((err) => S.toast(err.message, 'bad'))
          .finally(renderMenu);
      }
      if (del) {
        const m = S.getMenu().find((x) => x.id === del.dataset.delete);
        if (!m) return;
        state.deleteId = m.id;
        $('deleteName').textContent = m.name;
        bootstrap.Modal.getOrCreateInstance($('deleteModal')).show();
      }
    });
    $('confirmDelete').addEventListener('click', async () => {
      const m = S.getMenu().find((x) => x.id === state.deleteId);
      bootstrap.Modal.getOrCreateInstance($('deleteModal')).hide();
      if (!m) return;
      try {
        const res = await S.deleteMenuItem(m.id);
        S.toast(res.archived
          ? m.name + ' is in past orders, so it was hidden from the menu instead of deleted.'
          : m.name + ' was removed.', 'good');
      } catch (err) {
        S.toast(err.message, 'bad');
      }
      renderMenu();
    });
  }

  /* ---------------- add / edit item ---------------- */
  const form = () => $('itemForm');

  function showPreview(src) {
    const img = $('imgPreview');
    img.hidden = !src;
    $('imgPlaceholder').hidden = Boolean(src);
    if (src) img.src = src; else img.removeAttribute('src');
  }

  function openItem(id) {
    const f = form();
    f.reset();
    clearErrors(f);
    const m = id ? S.getMenu().find((x) => x.id === id) : null;
    $('itemModalTitle').textContent = m ? 'Edit ' + m.name : 'Add menu item';
    f.elements.id.value = m ? m.id : '';
    f.elements.name.value = m ? m.name : '';
    f.elements.category.value = m ? m.category : 'Pastries';
    f.elements.price.value = m ? Number(m.price).toFixed(2) : '';
    f.elements.stock.value = m ? m.stock : '';
    f.elements.description.value = m ? m.description : '';
    f.elements.available.checked = m ? m.available : true;
    $('descCount').textContent = f.elements.description.value.length;
    state.editingImage = m ? m.image : '';
    state.imageFile = null;
    showPreview(state.editingImage);
    bootstrap.Modal.getOrCreateInstance($('itemModal')).show();
  }

  const itemRules = {
    itemName: (v, id) => {
      const name = v.trim();
      if (!name) return 'Enter the item name.';
      if (name.length < 3) return 'Use at least 3 characters.';
      if (/[<>]/.test(name)) return 'Do not use < or > in the name.';
      const clash = S.getMenu().some((m) => m.name.toLowerCase() === name.toLowerCase() && m.id !== id);
      return clash ? 'Another item already has this name.' : '';
    },
    itemPrice: (v) => {
      if (v === '') return 'Enter a price.';
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0.5) return 'Price must be at least RM 0.50.';
      if (n > 999) return 'Price must be RM 999 or less.';
      return /^\d+(\.\d{1,2})?$/.test(String(v)) ? '' : 'Use up to 2 decimal places, like 12.50.';
    },
    itemStock: (v) => {
      if (v === '') return 'Enter the stock quantity (0 if sold out).';
      return /^\d+$/.test(String(v)) && Number(v) <= 9999 ? '' : 'Stock must be a whole number from 0 to 9999.';
    }
  };

  /* Check the photo and make a small preview. The original file is uploaded
     with the form; api/menu.php checks the real MIME type with finfo and
     saves it under assets/images/uploads/ with a generated name. */
  function readImage(file) {
    return new Promise((resolve, reject) => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { reject(new Error('Choose a JPG, PNG or WebP image.')); return; }
      if (file.size > MAX_IMAGE_BYTES) { reject(new Error('That image is over 1 MB. Choose a smaller one.')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read that file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('That file is not a valid image.'));
        img.onload = () => {
          const scale = Math.min(1, 600 / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function bindItemForm() {
    const f = form();
    const fields = ['itemName', 'itemPrice', 'itemStock'];
    const check = (fid) => setError($(fid), itemRules[fid]($(fid).value, f.elements.id.value));
    fields.forEach((fid) => {
      $(fid).addEventListener('blur', () => check(fid));
      $(fid).addEventListener('input', () => { if ($(fid).getAttribute('aria-invalid')) check(fid); });
    });
    f.elements.description.addEventListener('input', (e) => { $('descCount').textContent = e.target.value.length; });

    $('itemImage').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      setError($('itemImage'), '');
      if (!file) return;
      try {
        state.editingImage = await readImage(file);
        state.imageFile = file;
        showPreview(state.editingImage);
      } catch (err) {
        e.target.value = '';
        state.imageFile = null;
        setError($('itemImage'), err.message);
      }
    });

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      let first = null;
      fields.forEach((fid) => { if (!check(fid) && !first) first = $(fid); });
      if (first) { first.focus(); return; }
      const isEdit = Boolean(f.elements.id.value);
      const fd = new FormData();
      fd.set('id', f.elements.id.value);
      fd.set('name', f.elements.name.value.trim());
      fd.set('category', f.elements.category.value);
      fd.set('price', f.elements.price.value);
      fd.set('stock', f.elements.stock.value);
      fd.set('description', f.elements.description.value.trim());
      fd.set('available', f.elements.available.checked ? '1' : '0');
      if (state.imageFile) fd.set('image', state.imageFile);

      const submit = f.querySelector('[type="submit"]');
      if (submit) submit.disabled = true;
      const res = await S.saveMenuItem(fd);
      if (submit) submit.disabled = false;
      if (!res.ok) {
        // Show the server's message next to each field it rejected (NFR-14).
        const keys = Object.keys(res.errors);
        keys.forEach((fid) => { if ($(fid)) setError($(fid), res.errors[fid]); });
        if (keys.length && $(keys[0])) $(keys[0]).focus();
        else S.toast(res.msg, 'bad');
        return;
      }
      bootstrap.Modal.getOrCreateInstance($('itemModal')).hide();
      S.toast(res.item.name + (isEdit ? ' was updated.' : ' was added to the menu.'), 'good');
      renderMenu();
    });
  }

  /* ---------------- accounts ---------------- */
  function statusPill(status) {
    return status === 'inactive'
      ? '<span class="status-pill pill-cancelled">Deactivated</span>'
      : '<span class="status-pill pill-ready">Active</span>';
  }
  function actionBtn(u) {
    if (u.email === session.email) return '<span class="small text-muted">You</span>';
    const active = u.status !== 'inactive';
    return `<button type="button" class="btn btn-sm ${active ? 'btn-outline-danger' : 'btn-outline-brand'}" data-account="${esc(u.email)}" data-next="${active ? 'inactive' : 'active'}" aria-label="${active ? 'Deactivate' : 'Activate'} ${esc(u.name)}">${active ? 'Deactivate' : 'Activate'}</button>`;
  }

  function renderAccounts() {
    const users = S.getUsers();
    const customers = users.filter((u) => u.role === 'customer');
    const team = users.filter((u) => u.role !== 'customer');
    $('countCustomers').textContent = customers.length;
    $('countStaff').textContent = team.length;
    $('customerBody').innerHTML = customers.map((u) => `<tr class="${u.status === 'inactive' ? 'row-muted' : ''}">
      <td data-label="Name"><strong>${esc(u.name)}</strong></td>
      <td data-label="Email">${esc(u.email)}</td>
      <td data-label="Phone">${esc(u.phone)}</td>
      <td data-label="Orders" class="text-end">${Number(u.orderCount) || 0}</td>
      <td data-label="Status">${statusPill(u.status)}</td>
      <td data-label="Action" class="text-end">${actionBtn(u)}</td>
    </tr>`).join('') || '<tr><td colspan="6" class="text-muted">No customers yet.</td></tr>';
    $('staffBody').innerHTML = team.map((u) => `<tr class="${u.status === 'inactive' ? 'row-muted' : ''}">
      <td data-label="Name"><strong>${esc(u.name)}</strong></td>
      <td data-label="Email">${esc(u.email)}</td>
      <td data-label="Phone">${esc(u.phone)}</td>
      <td data-label="Role">${u.role === 'admin' ? 'Administrator' : 'Café staff'}</td>
      <td data-label="Status">${statusPill(u.status)}</td>
      <td data-label="Action" class="text-end">${actionBtn(u)}</td>
    </tr>`).join('');
  }

  function bindAccounts() {
    document.querySelector('#accounts').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-account]');
      if (!b) return;
      const u = S.getUsers().find((x) => x.email === b.dataset.account);
      if (!u || u.email === session.email) return;
      b.disabled = true;
      try {
        await S.setUserStatus(u.email, b.dataset.next);
        S.toast(u.name + (b.dataset.next === 'inactive' ? ' can no longer log in.' : ' can log in again.'), 'good');
      } catch (err) {
        S.toast(err.message, 'bad');
      }
      renderAccounts();
    });

    const f = $('staffForm');
    const rules = {
      staffName: (v) => !v.trim() ? 'Enter the full name.' : (!/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(v.trim()) ? 'Use letters only, with a single space between names.' : ''),
      staffEmail: (v) => !v.trim() ? 'Enter an email address.' : (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? 'Enter a valid email, like name@email.com.' : ''),
      staffPhone: (v) => !v.trim() ? 'Enter a phone number.' : (!/^01\d-?\d{7,8}$/.test(v.trim()) ? 'Use a Malaysian mobile number, like 019-1234567.' : ''),
      staffPassword: (v) => {
        if (!v) return 'Set a temporary password.';
        const ok = v.length >= 6 && v.length <= 8 && /[A-Z]/.test(v) && /\d/.test(v) && /[^A-Za-z0-9\s]/.test(v) && !/\s/.test(v);
        return ok ? '' : 'The password does not meet the rules below.';
      }
    };
    const check = (fid) => setError($(fid), rules[fid]($(fid).value));
    Object.keys(rules).forEach((fid) => {
      $(fid).addEventListener('blur', () => check(fid));
      $(fid).addEventListener('input', () => { if ($(fid).getAttribute('aria-invalid')) check(fid); });
    });
    $('toggleStaffPw').addEventListener('click', (e) => {
      const input = $('staffPassword');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      e.target.textContent = show ? 'Hide' : 'Show';
      e.target.setAttribute('aria-pressed', String(show));
      e.target.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
    $('addStaff').addEventListener('click', () => {
      f.reset();
      clearErrors(f);
      $('staffPassword').type = 'password';
      bootstrap.Modal.getOrCreateInstance($('staffModal')).show();
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      let first = null;
      Object.keys(rules).forEach((fid) => { if (!check(fid) && !first) first = $(fid); });
      if (first) { first.focus(); return; }
      const res = await S.addStaff(Object.fromEntries(new FormData(f)));
      if (!res.ok) {
        const keys = Object.keys(res.errors);
        keys.forEach((fid) => { if ($(fid)) setError($(fid), res.errors[fid]); });
        if (keys.length && $(keys[0])) $(keys[0]).focus();
        else S.toast(res.msg, 'bad');
        return;
      }
      bootstrap.Modal.getOrCreateInstance($('staffModal')).hide();
      S.toast('Staff account created. They can log in now.', 'good');
      renderAccounts();
      bootstrap.Tab.getOrCreateInstance($('tabStaff')).show();
    });
  }

  /* ---------------- boot ---------------- */
  document.addEventListener('DOMContentLoaded', async () => {
    session = await S.requireRole(['admin', 'staff']);
    if (!session) return;
    if (session.role !== 'admin') { location.replace('admin_dashboard.html'); return; }
    S.initSidebar(session);
    bindPickupSlotSettings();
    renderPickupSlotSettings();
    syncPickupSlotAvailability();
    bindMenu();
    bindItemForm();
    bindAccounts();
    try {
      await Promise.all([S.loadMenu(), S.loadUsers()]);
    } catch (err) {
      S.toast(err.message, 'bad');
    }
    renderMenu();
    renderAccounts();
    if (location.hash === '#accounts') $('accounts').scrollIntoView();
  });
})();
