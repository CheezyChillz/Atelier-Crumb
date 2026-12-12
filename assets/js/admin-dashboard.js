/* ==========================================================
   admin-dashboard.js - Member 4: UI-07 Admin Dashboard
   Order queue (FR-04.2, FR-04.3, NFR-04), baking plan (FR-04.4),
   sales charts, transactions and reports (FR-04.7 to FR-04.9, NFR-05).
   Depends on admin-data.js (AdminStore), Bootstrap 5, Chart.js, jsPDF.
   ========================================================== */
(() => {
  'use strict';

  const S = window.AdminStore;
  const $ = (id) => document.getElementById(id);
  const esc = S.escapeHtml;
  const REFRESH_MS = 5000; // NFR-04 asks for new orders within 10 s
  const SLOT_CAPACITY = 10; // demo max_orders per PICKUP_SLOT

  let session = null;   // filled in at boot from api/session.php
  let isAdmin = false;

  const state = {
    queueStatus: 'active',
    queueDay: 'today',
    knownOrders: new Set(),
    timer: null,
    loading: false,
    charts: { revenue: null, top: null },
    report: null
  };

  const todayIso = () => S.isoDate(new Date());
  const tomorrowIso = () => S.isoDate(S.addDays(new Date(), 1));
  const prettyDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
  const shortDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-MY', { day: 'numeric', month: 'short' });
  const orderDay = (order) => order.pickupDate || (order.orderType === 'Dine-in' && order.createdAt ? order.createdAt.slice(0, 10) : '');
  const sortByPickup = (a, b) => (orderDay(a).localeCompare(orderDay(b)))
    || (S.slotStartMinutes(a.pickupSlot) - S.slotStartMinutes(b.pickupSlot))
    || a.createdAt.localeCompare(b.createdAt);

  /* ---------------- overview cards ---------------- */
  function renderStats(orders) {
    const today = todayIso();
    const active = orders.filter((o) => orderDay(o) >= today && (o.status === 'Received' || o.status === 'Preparing'));
    const ready = orders.filter((o) => o.status === 'Ready for Pick-up');
    const todays = orders.filter((o) => orderDay(o) === today && o.status !== 'Cancelled');
    const low = S.getMenu().filter((m) => m.available && m.stock <= 5);
    $('statActive').textContent = active.length;
    $('statReady').textContent = ready.length;
    $('statToday').textContent = todays.length;
    $('statLow').textContent = low.length;
    $('statTodayNote').textContent = isAdmin
      ? S.money(todays.reduce((s, o) => s + o.total, 0)) + ' in sales'
      : 'For pick-up today';
  }

  /* ---------------- order queue ---------------- */
  function queueOrders(orders) {
    const today = todayIso();
    const tomorrow = tomorrowIso();
    return orders.filter((o) => {
      if (state.queueDay === 'today' && orderDay(o) !== today) return false;
      if (state.queueDay === 'tomorrow' && orderDay(o) !== tomorrow) return false;
      if (state.queueDay === 'upcoming' && orderDay(o) < today) return false;
      if (state.queueStatus === 'active') return S.ACTIVE_STATUSES.includes(o.status);
      if (state.queueStatus === 'done') return o.status === 'Collected' || o.status === 'Cancelled';
      return o.status === state.queueStatus;
    }).sort(sortByPickup);
  }

  function renderQueue(orders, highlight) {
    const body = $('queueBody');
    const list = queueOrders(orders);
    $('queueEmpty').hidden = list.length > 0;
    body.innerHTML = list.map((o) => {
      const isNew = o.isNew || highlight.has(o.no);
      const options = S.STATUSES.map((st) => `<option value="${esc(st)}"${st === o.status ? ' selected' : ''}>${esc(st)}</option>`).join('');
      const items = o.items.map((it) => `<li>${Number(it.qty)} × ${esc(it.name)}</li>`).join('');
      const notes = o.notes ? `<div class="order-note"><span>Note:</span> ${esc(o.notes)}</div>` : '';
      const orderType = o.orderType || 'Take-out';
      const pickupDetails = orderType === 'Dine-in'
        ? 'Enjoy at the cafe'
        : `${esc(o.pickupSlot || 'No pickup slot')} · ${o.pickupDate ? esc(shortDate(o.pickupDate)) : 'No date'}`;
      return `<tr class="${isNew ? 'row-new' : ''}" data-order="${esc(o.no)}">
        <td data-label="Pick-up"><strong>${esc(orderType)}</strong><div class="small text-muted">${pickupDetails}</div></td>
        <td data-label="Order"><strong>#${esc(o.no)}</strong>${isNew ? ' <span class="new-badge">New</span>' : ''}<div class="small text-muted">${esc(o.customer && o.customer.name)}</div></td>
        <td data-label="Items"><ul class="item-list">${items}</ul>${notes}</td>
        <td data-label="Total" class="text-end">${S.money(o.total)}</td>
        <td data-label="Status">
          <select class="form-select form-select-sm status-select ${S.statusClass(o.status)}" data-status-for="${esc(o.no)}" aria-label="Status for order ${esc(o.no)}">${options}</select>
        </td>
      </tr>`;
    }).join('');
  }

  function stamp(text) {
    $('lastUpdated').textContent = text || ('Updated ' + new Date().toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  }

  /* Re-read the data from the server and redraw the live parts. Skips the table
     while someone is using a status dropdown so their choice is not lost. */
  async function refresh(fromTimer) {
    if (state.loading) return;        // the previous request is still running
    state.loading = true;
    let orders;
    try {
      await Promise.all([S.loadOrders(), S.loadMenu()]);
      orders = S.getOrders();
    } catch (e) {
      stamp('Could not reach the server. Trying again…');
      return;
    } finally {
      state.loading = false;
    }
    const fresh = new Set();
    if (state.knownOrders.size) {
      orders.forEach((o) => { if (!state.knownOrders.has(o.no)) fresh.add(o.no); });
    }
    orders.forEach((o) => state.knownOrders.add(o.no));
    if (fresh.size && fromTimer) S.toast(fresh.size === 1 ? 'New order #' + [...fresh][0] + ' received.' : fresh.size + ' new orders received.', 'info');

    renderStats(orders);
    const editing = document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-status-for]');
    if (!editing) renderQueue(orders, fresh);
    renderBaking();
    stamp();
  }

  function startTimer() {
    stopTimer();
    state.timer = setInterval(() => refresh(true), REFRESH_MS);
  }
  function stopTimer() { clearInterval(state.timer); state.timer = null; }

  function bindQueue() {
    document.querySelectorAll('[data-queue-status]').forEach((btn) => btn.addEventListener('click', () => {
      document.querySelectorAll('[data-queue-status]').forEach((b) => b.classList.toggle('active', b === btn));
      state.queueStatus = btn.dataset.queueStatus;
      renderQueue(S.getOrders(), new Set());
    }));
    $('queueDay').addEventListener('change', (e) => {
      state.queueDay = e.target.value;
      renderQueue(S.getOrders(), new Set());
    });
    $('queueBody').addEventListener('change', async (e) => {
      const sel = e.target.closest('[data-status-for]');
      if (!sel) return;
      sel.disabled = true;
      try {
        const res = await S.updateOrderStatus(sel.dataset.statusFor, sel.value);
        let msg = 'Order #' + res.order.no + ' is now ' + res.order.status + '.';
        if (res.email) msg += res.email.status === 'sent' ? ' Pick-up email sent to the customer.' : ' The pick-up email could not be sent.';
        S.toast(msg, 'good');
      } catch (err) {
        S.toast(err.message || 'Could not update that order.', 'bad');
      }
      sel.disabled = false;
      sel.blur();
      refresh(false);
    });
    $('queueBody').addEventListener('click', (e) => {
      const row = e.target.closest('tr.row-new');
      if (row) { S.markSeen(row.dataset.order); row.classList.remove('row-new'); const b = row.querySelector('.new-badge'); if (b) b.remove(); }
    });
    $('autoRefresh').addEventListener('change', (e) => {
      if (e.target.checked) { startTimer(); refresh(false); } else { stopTimer(); stamp('Auto-refresh paused'); }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopTimer();
      else if ($('autoRefresh').checked) { refresh(true); startTimer(); }
    });
  }

  /* ---------------- baking plan ---------------- */
  function renderBaking() {
    const date = $('bakeDate').value;
    const slot = $('bakeSlot').value;
    const menu = S.getMenu();
    const dayOrders = S.getOrders().filter((o) => orderDay(o) === date && o.status !== 'Cancelled');
    const orders = slot === 'all' ? dayOrders
      : slot === 'Dine-in' ? dayOrders.filter((o) => o.orderType === 'Dine-in')
      : dayOrders.filter((o) => o.orderType !== 'Dine-in' && o.pickupSlot === slot);

    const totals = new Map();
    orders.forEach((o) => o.items.forEach((it) => {
      const row = totals.get(it.id) || { name: it.name, qty: 0, orders: 0 };
      row.qty += Number(it.qty);
      row.orders += 1;
      totals.set(it.id, row);
    }));
    const rows = [...totals.entries()].map(([id, r]) => {
      const m = menu.find((x) => x.id === id);
      return { ...r, category: m ? m.category : '—' };
    }).sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));

    $('bakeBody').innerHTML = rows.map((r) => `<tr>
      <td data-label="Item">${esc(r.name)}</td>
      <td data-label="Category">${esc(r.category)}</td>
      <td data-label="Orders" class="text-end">${r.orders}<span class="unit"> ${r.orders === 1 ? 'order' : 'orders'}</span></td>
      <td data-label="Quantity" class="text-end"><strong>${r.qty}</strong></td>
    </tr>`).join('');
    $('bakeEmpty').hidden = rows.length > 0;
    $('bakeTotal').textContent = rows.reduce((s, r) => s + r.qty, 0);
    $('bakeSummary').textContent = orders.length + (orders.length === 1 ? ' order' : ' orders') + ' on ' + prettyDate(date) + (slot === 'all' ? '' : ', ' + slot);

    // Orders per slot ("General Stats" progress bars in the w3 template)
    $('slotBars').innerHTML = S.SLOTS.map((sl) => {
      const n = dayOrders.filter((o) => o.orderType !== 'Dine-in' && o.pickupSlot === sl).length;
      const pct = Math.min(100, Math.round((n / SLOT_CAPACITY) * 100));
      const full = n >= SLOT_CAPACITY;
      return `<div class="slot-bar${sl === slot ? ' is-selected' : ''}">
        <div class="slot-bar-label"><span>${esc(sl)}</span><span>${n} / ${SLOT_CAPACITY}${full ? ' · Full' : ''}</span></div>
        <div class="progress" role="progressbar" aria-label="${esc(sl)} bookings" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="${SLOT_CAPACITY}">
          <div class="progress-bar${full ? ' is-full' : ''}" style="width:${pct}%"></div>
        </div>
      </div>`;
    }).join('');
  }

  function bindBaking() {
    $('bakeDate').value = todayIso();
    $('bakeSlot').innerHTML = '<option value="all">All slots</option>' + S.SLOTS.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('')
      + '<option value="Dine-in">Dine-in orders</option>';
    $('bakeDate').addEventListener('change', renderBaking);
    $('bakeSlot').addEventListener('change', renderBaking);
    $('printBaking').addEventListener('click', () => printSection('print-baking'));
  }

  /* ---------------- sales, charts and transactions (admin only) ---------------- */
  function rangeData(from, to) {
    const inRange = S.getOrders().filter((o) => orderDay(o) >= from && orderDay(o) <= to);
    const paid = inRange.filter((o) => o.status !== 'Cancelled');
    const days = [];
    for (let d = new Date(from + 'T12:00:00'); S.isoDate(d) <= to; d = S.addDays(d, 1)) days.push(S.isoDate(d));
    const byDay = new Map(days.map((d) => [d, { revenue: 0, orders: 0 }]));
    paid.forEach((o) => { const r = byDay.get(orderDay(o)); if (r) { r.revenue += o.total; r.orders += 1; } });
    const items = new Map();
    paid.forEach((o) => o.items.forEach((it) => {
      const r = items.get(it.id) || { name: it.name, qty: 0, revenue: 0 };
      r.qty += Number(it.qty);
      r.revenue += it.qty * it.price;
      items.set(it.id, r);
    }));
    const top = [...items.values()].sort((a, b) => b.qty - a.qty);
    const revenue = S.round2(paid.reduce((s, o) => s + o.total, 0));
    const statusCounts = {};
    S.STATUSES.forEach((st) => { statusCounts[st] = inRange.filter((o) => o.status === st).length; });
    return {
      from, to, days, byDay, top, inRange, paid, revenue, statusCounts,
      cancelled: inRange.length - paid.length,
      avg: paid.length ? revenue / paid.length : 0
    };
  }

  function validRange() {
    const from = $('rangeFrom').value;
    const to = $('rangeTo').value;
    let msg = '';
    if (!from || !to) msg = 'Choose both dates.';
    else if (from > to) msg = '"From" must be on or before "To".';
    else if ((new Date(to) - new Date(from)) / 86400000 > 366) msg = 'Choose a range of one year or less.';
    $('rangeError').textContent = msg;
    [$('rangeFrom'), $('rangeTo')].forEach((el) => el.toggleAttribute('aria-invalid', Boolean(msg)));
    return msg ? null : { from, to };
  }

  function renderSales() {
    const r = validRange();
    if (!r) return;
    const data = rangeData(r.from, r.to);
    $('kpiRevenue').textContent = S.money(data.revenue);
    $('kpiOrders').textContent = data.paid.length;
    $('kpiAvg').textContent = S.money(data.avg);
    $('kpiCancelled').textContent = data.cancelled;
    drawCharts(data);

    const rows = data.inRange.slice().sort((a, b) => orderDay(b).localeCompare(orderDay(a)) || b.no.localeCompare(a.no));
    $('txBody').innerHTML = rows.map((o) => `<tr>
      <td data-label="Order">#${esc(o.no)}</td>
      <td data-label="Pick-up date">${o.orderType === 'Dine-in' ? 'Dine-in' : esc(shortDate(o.pickupDate))}</td>
      <td data-label="Customer">${esc(o.customer && o.customer.name)}</td>
      <td data-label="Amount" class="text-end">${S.money(o.total)}</td>
      <td data-label="Payment">${esc(o.payment)}</td>
      <td data-label="Status"><span class="status-pill ${S.statusClass(o.status)}">${esc(o.status)}</span></td>
    </tr>`).join('') || '<tr><td colspan="6" class="text-muted">No transactions in this range.</td></tr>';
    $('txCount').textContent = rows.length + ' transactions from ' + prettyDate(r.from) + ' to ' + prettyDate(r.to) + '.';
    // Phones show the first 10 rows; the button (hidden on desktop by CSS) reveals the rest.
    $('txBody').classList.add('is-collapsed');
    $('txMore').hidden = rows.length <= 10;
    $('txMore').textContent = 'Show all ' + rows.length + ' transactions';
  }

  function drawCharts(data) {
    if (typeof window.Chart === 'undefined') {
      document.querySelectorAll('.chart-wrap').forEach((w) => { w.innerHTML = '<p class="empty-note">Charts need an internet connection to load Chart.js.</p>'; });
      return;
    }
    const brown = '#8B4513';
    const grey = '#D9CBBE';
    const labels = data.days.map(shortDate);
    const values = data.days.map((d) => S.round2(data.byDay.get(d).revenue));
    const top5 = data.top.slice(0, 5);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
    Chart.defaults.color = '#6E6259';

    if (state.charts.revenue) state.charts.revenue.destroy();
    state.charts.revenue = new Chart($('revenueChart'), {
      type: 'line',
      data: { labels, datasets: [{ label: 'Revenue (RM)', data: values, borderColor: brown, backgroundColor: 'rgba(139,69,19,0.10)', fill: true, tension: 0.35, pointRadius: 3, pointBackgroundColor: '#fff', pointBorderColor: brown, borderWidth: 2.5 }] },
      options: {
        maintainAspectRatio: false,
        animation: reduce ? false : { duration: 400 },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => S.money(c.parsed.y) } } },
        scales: { y: { beginAtZero: true, grid: { color: '#EEE7DE' } }, x: { grid: { display: false } } }
      }
    });

    if (state.charts.top) state.charts.top.destroy();
    state.charts.top = new Chart($('topChart'), {
      type: 'bar',
      data: { labels: top5.map((t) => t.name), datasets: [{ label: 'Pieces sold', data: top5.map((t) => t.qty), backgroundColor: top5.map((t, i) => (i === 0 ? brown : grey)), borderRadius: 999, barThickness: 18 }] },
      options: {
        indexAxis: 'y',
        maintainAspectRatio: false,
        animation: reduce ? false : { duration: 400 },
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, grid: { color: '#EEE7DE' }, ticks: { precision: 0 } }, y: { grid: { display: false } } }
      }
    });
  }

  function setRangeDays(n) {
    const to = new Date();
    $('rangeTo').value = S.isoDate(to);
    $('rangeFrom').value = S.isoDate(S.addDays(to, -(n - 1)));
  }

  function bindSales() {
    setRangeDays(14);
    document.querySelectorAll('[data-range]').forEach((btn) => btn.addEventListener('click', () => {
      document.querySelectorAll('[data-range]').forEach((b) => b.classList.toggle('active', b === btn));
      setRangeDays(Number(btn.dataset.range));
      renderSales();
    }));
    ['rangeFrom', 'rangeTo'].forEach((id) => $(id).addEventListener('change', () => {
      document.querySelectorAll('[data-range]').forEach((b) => b.classList.remove('active'));
      renderSales();
    }));
    $('txMore').addEventListener('click', () => {
      $('txBody').classList.remove('is-collapsed');
      $('txMore').hidden = true;
    });
    $('openReport').addEventListener('click', openReport);
    $('printReport').addEventListener('click', () => printSection('print-report'));
    $('downloadPdf').addEventListener('click', downloadPdf);

    const reset = $('resetDemo');
    reset.addEventListener('click', async () => {
      if (reset.dataset.confirm !== 'yes') {
        reset.dataset.confirm = 'yes';
        reset.textContent = 'Click again to reset';
        setTimeout(() => { reset.dataset.confirm = ''; reset.textContent = 'Reset demo data'; }, 4000);
        return;
      }
      reset.disabled = true;
      reset.textContent = 'Resetting…';
      try {
        const res = await S.resetDemo();
        state.knownOrders.clear();
        await refresh(false);
        renderSales();
        S.toast('Demo data restored: ' + res.orders + ' sample orders.', 'good');
      } catch (err) {
        S.toast(err.message, 'bad');
      }
      reset.disabled = false;
      reset.dataset.confirm = '';
      reset.textContent = 'Reset demo data';
    });
  }

  /* ---------------- report view + PDF (FR-04.9, NFR-05) ---------------- */
  function openReport() {
    const r = validRange();
    if (!r) { $('rangeFrom').focus(); return; }
    const t0 = performance.now();
    const data = rangeData(r.from, r.to);
    state.report = data;
    const daysWithSales = data.days.filter((d) => data.byDay.get(d).orders > 0);
    $('reportBody').innerHTML = `
      <div class="report">
        <p class="report-meta">Atelier Crumb · ${esc(prettyDate(r.from))} to ${esc(prettyDate(r.to))}<br>
        Generated ${esc(new Date().toLocaleString('en-MY'))} by ${esc(session.name)}</p>
        <h3 class="h6">Summary</h3>
        <table class="table table-sm report-table"><tbody>
          <tr><th scope="row">Revenue</th><td class="text-end">${S.money(data.revenue)}</td></tr>
          <tr><th scope="row">Paid orders</th><td class="text-end">${data.paid.length}</td></tr>
          <tr><th scope="row">Average order value</th><td class="text-end">${S.money(data.avg)}</td></tr>
          <tr><th scope="row">Cancelled orders</th><td class="text-end">${data.cancelled}</td></tr>
          <tr><th scope="row">Best seller</th><td class="text-end">${data.top[0] ? esc(data.top[0].name) + ' (' + data.top[0].qty + ' pcs)' : '—'}</td></tr>
        </tbody></table>
        <h3 class="h6">Orders by status</h3>
        <table class="table table-sm report-table"><tbody>
          ${S.STATUSES.map((st) => `<tr><th scope="row">${esc(st)}</th><td class="text-end">${data.statusCounts[st]}</td></tr>`).join('')}
        </tbody></table>
        <h3 class="h6">Top items</h3>
        <table class="table table-sm report-table">
          <thead><tr><th scope="col">Item</th><th scope="col" class="text-end">Pieces</th><th scope="col" class="text-end">Sales</th></tr></thead>
          <tbody>${data.top.slice(0, 10).map((t) => `<tr><td>${esc(t.name)}</td><td class="text-end">${t.qty}</td><td class="text-end">${S.money(t.revenue)}</td></tr>`).join('') || '<tr><td colspan="3">No sales.</td></tr>'}</tbody>
        </table>
        <h3 class="h6">Daily sales</h3>
        <table class="table table-sm report-table">
          <thead><tr><th scope="col">Date</th><th scope="col" class="text-end">Orders</th><th scope="col" class="text-end">Revenue</th></tr></thead>
          <tbody>${daysWithSales.map((d) => { const v = data.byDay.get(d); return `<tr><td>${esc(prettyDate(d))}</td><td class="text-end">${v.orders}</td><td class="text-end">${S.money(v.revenue)}</td></tr>`; }).join('') || '<tr><td colspan="3">No sales.</td></tr>'}</tbody>
        </table>
      </div>`;
    $('reportTiming').textContent = 'Generated in ' + Math.max(1, Math.round(performance.now() - t0)) + ' ms';
    bootstrap.Modal.getOrCreateInstance($('reportModal')).show();
  }

  function downloadPdf() {
    const data = state.report;
    if (!data) return;
    if (!window.jspdf || !window.jspdf.jsPDF) { S.toast('PDF library did not load. Use Print and choose "Save as PDF".', 'bad'); return; }
    const t0 = performance.now();
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    const left = 18;
    const right = 192;
    let y = 20;
    const line = (h) => { y += h; if (y > 275) { doc.addPage(); y = 20; } };
    const heading = (text) => { line(4); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(text, left, y); line(6); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); };
    const row = (cells, bold) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.text(String(cells[0]), left, y);
      if (cells.length === 2) doc.text(String(cells[1]), right, y, { align: 'right' });
      if (cells.length === 3) { doc.text(String(cells[1]), 150, y, { align: 'right' }); doc.text(String(cells[2]), right, y, { align: 'right' }); }
      line(6);
    };

    doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(139, 69, 19);
    doc.text('Atelier Crumb', left, y); line(8);
    doc.setTextColor(44, 36, 30); doc.setFontSize(13);
    doc.text('Sales and order report', left, y); line(6);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(110, 98, 89);
    doc.text(prettyDate(data.from) + ' to ' + prettyDate(data.to) + '   |   Generated ' + new Date().toLocaleString('en-MY') + ' by ' + session.name, left, y);
    doc.setTextColor(44, 36, 30); line(4);
    doc.setDrawColor(229, 221, 211); doc.line(left, y, right, y); line(4);

    heading('Summary');
    row(['Revenue', S.money(data.revenue)]);
    row(['Paid orders', data.paid.length]);
    row(['Average order value', S.money(data.avg)]);
    row(['Cancelled orders', data.cancelled]);

    heading('Orders by status');
    S.STATUSES.forEach((st) => row([st, data.statusCounts[st]]));

    heading('Top items');
    row(['Item', 'Pieces', 'Sales'], true);
    data.top.slice(0, 10).forEach((t) => row([t.name, t.qty, S.money(t.revenue)]));

    heading('Daily sales');
    row(['Date', 'Orders', 'Revenue'], true);
    data.days.filter((d) => data.byDay.get(d).orders > 0).forEach((d) => {
      const v = data.byDay.get(d);
      row([prettyDate(d), v.orders, S.money(v.revenue)]);
    });

    doc.save('atelier-crumb-report-' + data.from + '-to-' + data.to + '.pdf');
    S.toast('PDF ready in ' + Math.max(1, Math.round(performance.now() - t0)) + ' ms.', 'good');
  }

  function printSection(cls) {
    document.body.classList.add(cls);
    const done = () => { document.body.classList.remove(cls); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
    setTimeout(done, 1000);
  }

  /* ---------------- boot ---------------- */
  document.addEventListener('DOMContentLoaded', async () => {
    session = await S.requireRole(['admin', 'staff']);
    if (!session) return;
    isAdmin = session.role === 'admin';
    S.initSidebar(session);
    $('todayLabel').textContent = new Date().toLocaleDateString('en-MY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (!isAdmin) $('statTodayNote').textContent = 'For pick-up today';
    bindQueue();
    bindBaking();
    await refresh(false);
    if (isAdmin && $('sales')) { bindSales(); renderSales(); }
    startTimer();
  });
})();
