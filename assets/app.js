(function () {
  'use strict';

  const CFG = window.APP_CONFIG || {};
  const DEMO = !CFG.API_URL;
  const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const DAY_LONG = { MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday', FRI: 'Friday', SAT: 'Saturday', SUN: 'Sunday' };
  const ROW = 52; // px per hour
  const TOPIC_IDEAS = ['Daily stand-up in English', 'Explaining a bug to a customer', 'Code review vocabulary', 'Small talk & weekend plans', 'Presenting a demo', 'Writing clear emails'];

  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- dates: VN wall clock (GMT+7) ---------- */
  const pad = n => String(n).padStart(2, '0');
  const vnNow = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 16);
  const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const ymd = d => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = parseYmd(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
  const mondayOf = s => addDays(s, -((parseYmd(s).getUTCDay() + 6) % 7));
  // Từ thứ 6 trở đi mặc định mở lịch tuần sau (thành viên chọn buổi cho tuần mới)
  const defaultWeek = () => { const t = vnNow().slice(0, 10); const wd = (parseYmd(t).getUTCDay() + 6) % 7; return addDays(mondayOf(t), wd >= 4 ? 7 : 0); };
  const dm = s => { const d = parseYmd(s); return d.getUTCDate() + '/' + (d.getUTCMonth() + 1); };
  const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };

  /* ---------- state ---------- */
  const S = {
    token: localStorage.getItem('ec_token') || '',
    user: JSON.parse(localStorage.getItem('ec_user') || 'null'),
    week: defaultWeek(),
    tab: 'calendar',
    data: null,
    modal: null,
    attSlot: null,
    month: vnNow().slice(0, 7),
    review: null,
    busy: false,
  };

  /* ---------- API ---------- */
  async function api(action, payload) {
    if (DEMO) return window.MockApi.call(action, payload || {}, S.token);
    const res = await fetch(CFG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // tránh CORS preflight với Apps Script
      body: JSON.stringify({ action, payload: payload || {}, token: S.token }),
    });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || 'Request failed');
    return j.data;
  }

  function handleErr(e) {
    const msg = (e && e.message) || String(e);
    if (/Invalid session|Session expired/.test(msg)) { logout(); toast('Phiên đăng nhập đã hết hạn, hãy đăng nhập lại', 'warn'); return; }
    toast(msg, 'err');
  }

  function setBusy(b) {
    S.busy = b;
    document.body.classList.toggle('busy', b);
  }

  async function loadWeek() {
    try {
      setBusy(true);
      S.data = await api('getWeek', { weekStart: S.week });
      S.week = S.data.weekStart;
      if (S.data.user) { S.user = S.data.user; localStorage.setItem('ec_user', JSON.stringify(S.user)); }
    } catch (e) { handleErr(e); } finally { setBusy(false); render(); }
  }

  async function mutate(action, payload, okMsg) {
    try {
      setBusy(true);
      const r = await api(action, Object.assign({ weekStart: S.week }, payload));
      if (r && r.week) S.data = r.week;
      (r && r.warnings || []).forEach(w => toast(w, 'warn'));
      if (r && r.message) toast(r.message, 'ok'); else if (okMsg) toast(okMsg, 'ok');
      return r;
    } catch (e) { handleErr(e); return null; } finally { setBusy(false); render(); }
  }

  function logout() {
    S.token = ''; S.user = null; S.data = null; S.modal = null; S.review = null;
    localStorage.removeItem('ec_token'); localStorage.removeItem('ec_user');
    render();
  }

  /* ---------- derived ---------- */
  const isAdmin = () => S.user && S.user.role === 'admin';
  const nowStr = () => (S.data && S.data.now) || vnNow();
  const slotById = id => S.data.slots.find(s => s.slotId === id);
  const slotDate = s => addDays(S.data.weekStart, DAYS.indexOf(s.day));
  const isPast = s => slotDate(s) + 'T' + s.start <= nowStr();
  const activeRegs = id => S.data.registrations.filter(r => r.slotId === id && (r.status === 'pending' || r.status === 'approved'));
  const myReg = id => S.data.registrations.find(r => r.slotId === id && r.email === S.user.email && r.status !== 'rejected');
  const smallSlotIds = () => S.data.slots.filter(s => s.type === 'small').map(s => s.slotId);

  function weekOpen() {
    const cur = mondayOf(nowStr().slice(0, 10));
    const max = addDays(cur, 7 * (S.data.config.REG_OPEN_WEEKS_AHEAD || 1));
    return S.data.weekStart <= max;
  }

  function level(count, cap) {
    if (count >= cap) return 'full';
    if (count === 0) return 'empty';
    return count / cap >= 0.5 ? 'mid' : 'low';
  }

  function myPicks() {
    const ids = smallSlotIds();
    return S.data.registrations
      .filter(r => r.email === S.user.email && ids.includes(r.slotId) && (r.status === 'pending' || r.status === 'approved'))
      .map(r => ({ r, s: slotById(r.slotId) }))
      .sort((a, b) => (DAYS.indexOf(a.s.day) - DAYS.indexOf(b.s.day)) || (toMin(a.s.start) - toMin(b.s.start)));
  }

  /* ---------- render ---------- */
  function render() {
    const app = $('#app');
    if (!S.token) { app.innerHTML = loginView(); $('#modal-root').innerHTML = ''; return; }
    app.innerHTML = headerView() + (S.data ? (tabsView() + weekBar() + (S.tab === 'admin' && isAdmin() ? adminView() : calendarView())) : '<div class="card loading">Loading…</div>');
    $('#modal-root').innerHTML = S.modal && S.data ? modalView() : '';
  }

  function loginView() {
    return `
    <div class="login-wrap">
      <form class="card login" id="login-form">
        <div class="logo">EN</div>
        <h1>${esc(CFG.CLUB_NAME || 'ENGLISH CLUB')}</h1>
        <p class="muted">Đăng nhập để chọn buổi English trong tuần</p>
        <label>Tên<input name="name" required autocomplete="username" placeholder="VD: Nguyễn Văn An"></label>
        <label>Mật khẩu <span class="muted small">(chính là tên của bạn)</span><input name="password" type="password" required autocomplete="current-password"></label>
        <button class="btn primary block" type="submit">Đăng nhập</button>
        ${DEMO ? `<div class="demo-hint"><b>Demo mode</b> – chưa kết nối Google Sheet.<br>Thử tên <code>Admin</code> (admin) hoặc <code>Nguyễn Văn An</code> – mật khẩu giống tên.</div>` : '<p class="muted small">Có dấu hay không dấu, hoa hay thường đều được.</p>'}
      </form>
    </div>`;
  }

  function headerView() {
    const d = S.data, u = S.user || {};
    const initials = String(u.name || '?').split(/\s+/).map(w => w[0]).slice(-2).join('').toUpperCase();
    return `
    <header class="top">
      <div>
        <h1>${esc(CFG.CLUB_NAME || 'ENGLISH CLUB')} – Weekly Calendar</h1>
        <p class="sub">${esc(CFG.TIMEZONE_LABEL || 'GMT+7')} · ${d ? d.memberCount : '–'} members · ${CFG.SESSION_MINUTES || 60} minutes/session
          ${DEMO ? '<span class="pill demo">DEMO MODE</span>' : ''}</p>
      </div>
      <div class="who">
        <span class="avatar">${esc(initials)}</span>
        <div><b>${esc(u.name)}</b><small>${u.role === 'admin' ? 'Admin' : esc(u.team || 'Member')}</small></div>
        <button class="btn ghost sm" data-act="logout">Đăng xuất</button>
      </div>
    </header>`;
  }

  function tabsView() {
    if (!isAdmin()) return '';
    const pending = S.data.registrations.filter(r => r.status === 'pending').length;
    return `
    <nav class="tabs">
      <button class="${S.tab === 'calendar' ? 'on' : ''}" data-act="tab" data-tab="calendar">Calendar</button>
      <button class="${S.tab === 'admin' ? 'on' : ''}" data-act="tab" data-tab="admin">Admin ${pending ? `<span class="badge">${pending}</span>` : ''}</button>
    </nav>`;
  }

  function weekBar() {
    const ws = S.data.weekStart, we = addDays(ws, 6);
    const cur = mondayOf(nowStr().slice(0, 10));
    let status;
    if (ws < cur) status = '<span class="pill past">Tuần đã qua</span>';
    else if (!weekOpen()) status = '<span class="pill closed">Chưa mở đăng ký</span>';
    else status = '<span class="pill open">Đang mở đăng ký</span>';
    return `
    <div class="weekbar">
      <button class="btn icon" data-act="week" data-d="-1" aria-label="Tuần trước">‹</button>
      <div class="wk"><b>Week ${dm(ws)} – ${dm(we)}/${we.slice(0, 4)}</b>${status}</div>
      <button class="btn icon" data-act="week" data-d="1" aria-label="Tuần sau">›</button>
      ${ws !== cur ? '<button class="btn ghost sm" data-act="thisweek">Tuần này</button>' : ''}
    </div>`;
  }

  function myPanel() {
    const min = S.data.config.MIN_PER_WEEK;
    const picks = myPicks();
    const pct = Math.min(100, Math.round(picks.length / min * 100));
    const ok = picks.length >= min;
    const list = picks.length ? picks.map(({ r, s }) => {
      return `<li>
        <button class="linkish" data-act="open" data-slot="${s.slotId}"><b>${esc(s.label)}</b> · ${s.day} ${dm(slotDate(s))} · ${s.start}–${s.end}</button>
        <span class="chip ${r.status}">${r.status === 'approved' ? 'Approved' : 'Pending'}</span>
        ${r.topic ? `<span class="topic">“${esc(r.topic)}”</span>` : ''}
      </li>`;
    }).join('') : '<li class="muted">Bạn chưa chọn buổi nào tuần này – bấm vào một khung giờ trên lịch để đăng ký.</li>';
    return `
    <section class="card my ${ok ? 'ok' : ''}">
      <div class="my-head">
        <div>
          <h3>My week</h3>
          <p class="muted small">Chọn ít nhất <b>${min}</b> buổi small group mỗi tuần. Buổi All Members được mời tự động.</p>
        </div>
        <div class="score"><b>${picks.length}</b>/${min}<small>${ok ? 'Đạt' : 'Chưa đủ'}</small></div>
      </div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <ul class="picks">${list}</ul>
    </section>`;
  }

  function calendarView() {
    const d = S.data;
    const starts = d.slots.map(s => toMin(s.start) / 60), ends = d.slots.map(s => toMin(s.end) / 60);
    const H0 = Math.max(0, Math.min(7, Math.floor(Math.min(...starts, 9)) - 1));
    const H1 = Math.min(24, Math.max(22, Math.ceil(Math.max(...ends, 18)) + 1));
    const hours = H1 - H0;
    const today = nowStr().slice(0, 10);
    const heads = DAYS.map((day, i) => {
      const date = addDays(d.weekStart, i);
      return `<div class="dh ${date === today ? 'today' : ''}"><b>${day}</b><small>${dm(date)}</small></div>`;
    }).join('');
    const times = Array.from({ length: hours + 1 }, (_, i) => `<div class="t" style="top:${i * ROW}px">${pad(H0 + i)}:00</div>`).join('');
    const cols = DAYS.map((day, i) => {
      const date = addDays(d.weekStart, i);
      return `<div class="dc ${date === today ? 'today' : ''}">${d.slots.filter(s => s.day === day).map(s => slotBlock(s, H0)).join('')}</div>`;
    }).join('');
    const work = H0 <= 9 && H1 >= 18
      ? `<div class="work" style="top:${(9 - H0) * ROW}px;height:${9 * ROW}px"><b>WORKING HOURS</b><span>09:00–18:00</span></div>` : '';
    return `
    ${myPanel()}
    <section class="card cal-card">
      <div class="legend">
        <span><i class="sw empty"></i>Còn trống</span>
        <span><i class="sw low"></i>Ít người</span>
        <span><i class="sw mid"></i>Gần đầy</span>
        <span><i class="sw full"></i>Đã đầy</span>
        <span><i class="sw all"></i>All Members</span>
        <span><i class="sw mine"></i>Buổi của bạn</span>
      </div>
      <div class="cal-scroll">
        <div class="cal">
          <div class="cal-head"><div></div>${heads}</div>
          <div class="cal-body" style="height:${hours * ROW}px">
            <div class="times">${times}</div>
            <div class="cols" style="--row:${ROW}px">${work}${cols}</div>
          </div>
        </div>
      </div>
      <div class="stats">
        <div><small>Small Group / week</small><b>${d.slots.filter(s => s.type === 'small').length} sessions</b></div>
        <div><small>All Members / week</small><b>${d.slots.filter(s => s.type === 'all').length} session</b></div>
        <div><small>Đăng ký tuần này</small><b>${d.registrations.filter(r => r.status === 'pending' || r.status === 'approved').length} lượt</b></div>
      </div>
    </section>`;
  }

  function slotBlock(s, H0) {
    const top = (toMin(s.start) - H0 * 60) / 60 * ROW;
    const h = (toMin(s.end) - toMin(s.start)) / 60 * ROW;
    const past = isPast(s);
    const style = `top:${top + 2}px;height:${h - 4}px`;
    if (s.type === 'all') {
      return `<button class="slot all ${past ? 'past' : ''}" style="${style}" data-act="open" data-slot="${s.slotId}">
        <span class="s-title">${esc(s.label)}</span><span class="s-time">${s.start}–${s.end}</span>
        <span class="s-count">Everyone · ${S.data.memberCount}</span></button>`;
    }
    const n = activeRegs(s.slotId).length, cap = s.capacity;
    const lv = level(n, cap);
    const mine = myReg(s.slotId);
    const dots = cap <= 8 ? Array.from({ length: cap }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('') : '';
    return `<button class="slot ${lv} ${mine ? 'mine' : ''} ${past ? 'past' : ''}" style="${style}" data-act="open" data-slot="${s.slotId}"
        title="${esc(s.label)} · ${n}/${cap} registered">
      <span class="s-title">${esc(s.label)}${mine ? `<span class="s-badge ${mine.status}">${mine.status === 'approved' ? '✓' : '⏳'}</span>` : ''}</span>
      <span class="s-time">${s.start}–${s.end}</span>
      <span class="s-count"><span class="dots">${dots}</span>${n}/${cap}${n >= cap ? ' · Full' : ''}</span>
    </button>`;
  }

  /* ---------- modal ---------- */
  function modalView() {
    const s = slotById(S.modal);
    if (!s) return '';
    const date = slotDate(s);
    const past = isPast(s);
    const head = `
      <header>
        <div>
          <h2>${esc(s.label)} ${s.type === 'all' ? '<span class="pill allp">All Members</span>' : ''}</h2>
          <p class="muted">${DAY_LONG[s.day]} ${dm(date)}/${date.slice(0, 4)} · ${s.start}–${s.end} (GMT+7)</p>
        </div>
        <button class="btn icon" data-act="close" aria-label="Đóng">×</button>
      </header>`;
    if (s.type === 'all') {
      return wrapModal(`${head}
        <p>Buổi sinh hoạt chung cho cả ${S.data.memberCount} thành viên – không cần đăng ký, mọi người đều tham gia.</p>`);
    }
    const regs = S.data.registrations.filter(r => r.slotId === s.slotId);
    const active = regs.filter(r => r.status === 'pending' || r.status === 'approved');
    const n = active.length, cap = s.capacity, lv = level(n, cap);
    const mine = myReg(s.slotId);
    const canEdit = !past && weekOpen();
    const people = regs.length ? regs.map(r => `
      <li class="${r.status}">
        <span class="avatar sm">${esc(String(r.name || '?').split(/\s+/).map(w => w[0]).slice(-2).join('').toUpperCase())}</span>
        <div class="who-t"><b>${esc(r.name)}${r.email === S.user.email ? ' (bạn)' : ''}</b>
          ${r.topic ? `<span class="topic">“${esc(r.topic)}”</span>` : '<span class="muted small">Chưa có chủ đề</span>'}</div>
        <span class="chip ${r.status}">${r.status}</span>
        ${isAdmin() ? `<span class="acts">
          ${r.status !== 'approved' ? `<button class="btn xs ok" data-act="approve" data-id="${r.id}">Approve</button>` : ''}
          ${r.status !== 'rejected' ? `<button class="btn xs danger" data-act="reject" data-id="${r.id}">Reject</button>` : ''}
        </span>` : ''}
      </li>`).join('') : '<li class="muted">Chưa có ai đăng ký – hãy là người đầu tiên!</li>';

    let me;
    if (mine) {
      me = `
        <div class="me-box">
          <h4>Đăng ký của bạn <span class="chip ${mine.status}">${mine.status}</span></h4>
          <label>Chủ đề muốn thảo luận
            <textarea id="topic" maxlength="200" rows="2" ${canEdit ? '' : 'disabled'} placeholder="VD: ${esc(TOPIC_IDEAS[0])}">${esc(mine.topic)}</textarea></label>
          ${canEdit ? `<div class="row">
            <button class="btn primary" data-act="save-topic" data-id="${mine.id}">Lưu chủ đề</button>
            <button class="btn danger ghost" data-act="cancel-reg" data-id="${mine.id}">Huỷ đăng ký</button>
          </div>` : ''}
          ${mine.status === 'pending' ? '<p class="muted small">Đang chờ admin duyệt.</p>' : ''}
        </div>`;
    } else if (!canEdit) {
      me = `<div class="me-box"><p class="muted">${past ? 'Buổi này đã diễn ra.' : 'Tuần này chưa mở đăng ký.'}</p></div>`;
    } else if (n >= cap) {
      me = `<div class="me-box"><p class="muted">Buổi này đã đủ ${cap} người. Hãy chọn khung giờ màu xanh khác.</p></div>`;
    } else {
      me = `
        <div class="me-box">
          <h4>Đăng ký buổi này</h4>
          <label>Chủ đề muốn thảo luận <span class="muted small">(tuỳ chọn, tối đa 200 ký tự)</span>
            <textarea id="topic" maxlength="200" rows="2" placeholder="VD: ${esc(TOPIC_IDEAS[Math.floor(Math.random() * TOPIC_IDEAS.length)])}"></textarea></label>
          <div class="ideas">${TOPIC_IDEAS.map(t => `<button class="chip idea" data-act="idea">${esc(t)}</button>`).join('')}</div>
          <button class="btn primary block" data-act="register" data-slot="${s.slotId}">Đăng ký (${n + 1}/${cap})</button>
        </div>`;
    }

    return wrapModal(`${head}
      <div class="cap ${lv}"><div class="bar"><i style="width:${Math.min(100, n / cap * 100)}%"></i></div><b>${n}/${cap}</b> đã đăng ký</div>
      <h4>Thành viên & chủ đề</h4>
      <ul class="people">${people}</ul>
      ${isAdmin() && regs.some(r => r.status === 'pending') ? `<div class="admin-row"><button class="btn ok" data-act="approve-slot" data-slot="${s.slotId}">Approve tất cả</button></div>` : ''}
      ${me}`);
  }

  const wrapModal = inner => `<div class="modal-bg" data-act="close-bg"><div class="modal" role="dialog" aria-modal="true">${inner}</div></div>`;

  /* ---------- admin ---------- */
  function adminView() {
    const d = S.data;
    const min = d.config.MIN_PER_WEEK;
    const smallIds = smallSlotIds();
    const pending = d.registrations.filter(r => r.status === 'pending')
      .map(r => ({ r, s: slotById(r.slotId) })).filter(x => x.s)
      .sort((a, b) => (DAYS.indexOf(a.s.day) - DAYS.indexOf(b.s.day)) || (toMin(a.s.start) - toMin(b.s.start)));
    const counts = {};
    d.registrations.forEach(r => { if (smallIds.includes(r.slotId) && (r.status === 'pending' || r.status === 'approved')) counts[r.email] = (counts[r.email] || 0) + 1; });
    const below = d.members.filter(m => (counts[m.email] || 0) < min);

    const pendingRows = pending.length ? pending.map(({ r, s }) => `
      <tr>
        <td><input type="checkbox" class="pick" value="${r.id}"></td>
        <td><b>${esc(s.label)}</b><br><small class="muted">${s.day} ${dm(slotDate(s))} · ${s.start}–${s.end}</small></td>
        <td>${esc(r.name)}<br><small class="muted">${esc(r.email)}</small></td>
        <td>${r.topic ? esc(r.topic) : '<span class="muted">—</span>'}</td>
        <td>${activeRegs(s.slotId).length}/${s.capacity}</td>
        <td class="nowrap"><button class="btn xs ok" data-act="approve" data-id="${r.id}">Approve</button>
          <button class="btn xs danger" data-act="reject" data-id="${r.id}">Reject</button></td>
      </tr>`).join('') : '<tr><td colspan="6" class="muted center">Không có đăng ký nào chờ duyệt 🎉</td></tr>';

    return `
    <section class="card">
      <div class="sec-head">
        <div><h3>Chờ duyệt (${pending.length})</h3>
          <p class="muted small">Approve / Reject được ghi vào sheet <code>Registrations</code> trên Google Sheet.</p></div>
        <div class="row">
          <button class="btn" data-act="approve-selected">Approve đã chọn</button>
          <button class="btn ok" data-act="approve-all" ${pending.length ? '' : 'disabled'}>Approve tất cả</button>
        </div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th><input type="checkbox" data-act="pick-all"></th><th>Buổi</th><th>Thành viên</th><th>Chủ đề</th><th>Sĩ số</th><th></th></tr></thead>
        <tbody>${pendingRows}</tbody>
      </table></div>
    </section>

      <section class="card">
        <h3>Chưa đủ ${min} buổi tuần này (${below.length}/${d.members.length})</h3>
        <div class="chips">${below.length ? below.map(m => `<span class="chip warn">${esc(m.name)} · ${counts[m.email] || 0}</span>`).join('') : '<span class="muted">Tất cả đã đủ 👏</span>'}</div>
      </section>

    ${attendanceSection()}
    ${reviewSection()}`;
  }

  function attendanceSection() {
    const d = S.data;
    const slots = d.slots.slice().sort((a, b) => (DAYS.indexOf(a.day) - DAYS.indexOf(b.day)) || (toMin(a.start) - toMin(b.start)));
    if (!S.attSlot || !slotById(S.attSlot)) S.attSlot = (slots.find(s => !isPast(s)) || slots[0] || {}).slotId;
    const s = slotById(S.attSlot);
    let people = [];
    if (s) {
      people = s.type === 'all'
        ? d.members.map(m => ({ email: m.email, name: m.name }))
        : d.registrations.filter(r => r.slotId === s.slotId && r.status === 'approved').map(r => ({ email: r.email, name: r.name }));
      d.attendance.filter(a => a.slotId === s.slotId && !people.some(p => p.email === a.email)).forEach(a => people.push({ email: a.email, name: a.name, extra: true }));
    }
    const rows = people.length ? people.map(p => {
      const a = d.attendance.find(x => x.slotId === s.slotId && x.email === p.email);
      return `<tr>
        <td>${esc(p.name)}${p.extra ? ' <span class="chip">không đăng ký</span>' : ''}<br><small class="muted">${esc(p.email)}</small></td>
        <td>${a && a.minutes !== '' && a.minutes != null ? a.minutes + ' phút' : '—'}</td>
        <td>${a ? esc(a.source) : '—'}</td>
        <td><label class="switch"><input type="checkbox" data-act="att" data-email="${esc(p.email)}" ${a && a.present ? 'checked' : ''}><span></span></label></td>
      </tr>`;
    }).join('') : '<tr><td colspan="4" class="muted center">Chưa có thành viên được duyệt cho buổi này.</td></tr>';
    return `
    <section class="card">
      <div class="sec-head">
        <div><h3>Điểm danh</h3><p class="muted small">Tick tay từng người, hoặc nhập file điểm danh (.csv) – ví dụ <i>Attendance report</i> tải từ Teams.</p></div>
        <div class="row">
          <select data-act="att-slot">${slots.map(x => `<option value="${x.slotId}" ${x.slotId === S.attSlot ? 'selected' : ''}>${esc(x.label)} · ${x.day} ${dm(slotDate(x))} ${x.start}</option>`).join('')}</select>
          <label class="btn">Nhập file CSV<input type="file" accept=".csv,.txt,text/csv" data-act="csv" hidden></label>
        </div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Thành viên</th><th>Thời lượng</th><th>Nguồn</th><th>Có mặt</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </section>`;
  }

  function reviewSection() {
    const rv = S.review && S.review.month === S.month ? S.review : null;
    const rows = rv ? rv.rows.map((r, i) => `
      <tr>
        <td><b>${esc(r.name)}</b><br><small class="muted">${esc(r.team || r.email)}</small></td>
        <td class="num">${r.registered}</td>
        <td class="num">${r.approved}</td>
        <td class="num">${r.attended}</td>
        <td class="num"><span class="rate ${r.attendanceRate >= 90 ? 'good' : r.attendanceRate >= 70 ? 'mid' : 'bad'}">${r.attendanceRate}%</span></td>
        <td class="num">${r.weeksMetTarget}/${r.weeks}</td>
        <td><select data-i="${i}" data-f="rating">
          <option value="">–</option>${[5, 4, 3, 2, 1].map(v => `<option ${String(r.rating) === String(v) ? 'selected' : ''}>${v}</option>`).join('')}
        </select></td>
        <td><input data-i="${i}" data-f="comment" value="${esc(r.comment)}" placeholder="Nhận xét…"></td>
      </tr>`).join('') : '';
    return `
    <section class="card">
      <div class="sec-head">
        <div><h3>Đánh giá cuối tháng</h3>
          <p class="muted small">Số liệu lấy từ đăng ký + điểm danh. Admin chấm điểm (1–5) và nhận xét, bấm Lưu để ghi vào sheet <code>MonthlyReview</code>. Mục tiêu: chuyên cần ≥ 90%.</p></div>
        <div class="row">
          <input type="month" value="${S.month}" data-act="month">
          <button class="btn" data-act="load-review">Tạo báo cáo</button>
          ${rv ? '<button class="btn ghost" data-act="export-review">Xuất CSV</button><button class="btn primary" data-act="save-review">Lưu đánh giá</button>' : ''}
        </div>
      </div>
      ${rv ? `<div class="table-wrap"><table class="review">
        <thead><tr><th>Thành viên</th><th>Đăng ký</th><th>Được duyệt</th><th>Có mặt</th><th>Chuyên cần</th><th>Tuần đạt ≥${S.data.config.MIN_PER_WEEK}</th><th>Điểm</th><th>Nhận xét</th></tr></thead>
        <tbody>${rows}</tbody></table></div>` : '<p class="muted">Chọn tháng và bấm “Tạo báo cáo”.</p>'}
    </section>`;
  }

  /* ---------- CSV điểm danh ---------- */
  async function parseAttendanceCsv(file) {
    const buf = await file.arrayBuffer();
    const b = new Uint8Array(buf);
    const enc = b[0] === 0xFF && b[1] === 0xFE ? 'utf-16le' : b[0] === 0xFE && b[1] === 0xFF ? 'utf-16be' : 'utf-8';
    const text = new TextDecoder(enc).decode(buf);
    const out = {};
    text.split(/\r?\n/).forEach(line => {
      const m = line.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
      if (!m) return;
      const email = m[0].toLowerCase();
      let sec = 0, found = false, t;
      const re = /(\d+)\s*(h|hr|m|min|s|sec)\b/gi;
      while ((t = re.exec(line))) { found = true; const v = +t[1], u = t[2].toLowerCase(); sec += u[0] === 'h' ? v * 3600 : u[0] === 'm' ? v * 60 : v; }
      const mins = found ? Math.round(sec / 60) : null;
      // Bảng Participants có tổng thời lượng – lấy giá trị lớn nhất để tránh cộng trùng với bảng activities
      if (!(email in out) || (mins != null && (out[email] == null || mins > out[email]))) out[email] = mins;
    });
    return Object.keys(out).map(email => ({ email, minutes: out[email] }));
  }

  function exportReview() {
    const rv = S.review;
    const head = ['month', 'email', 'name', 'team', 'registered', 'approved', 'attended', 'attendanceRate', 'weeksMetTarget', 'weeks', 'rating', 'comment'];
    const csv = [head.join(',')].concat(rv.rows.map(r => head.map(h => `"${String(h === 'month' ? rv.month : r[h] == null ? '' : r[h]).replace(/"/g, '""')}"`).join(','))).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = `english-club-review-${rv.month}.csv`;
    a.click();
  }

  /* ---------- toast ---------- */
  function toast(msg, type) {
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    $('#toast-root').appendChild(el);
    setTimeout(() => el.classList.add('out'), type === 'warn' || type === 'err' ? 6000 : 3000);
    setTimeout(() => el.remove(), type === 'warn' || type === 'err' ? 6500 : 3500);
  }

  /* ---------- events ---------- */
  const handlers = {
    logout,
    tab: el => { S.tab = el.dataset.tab; render(); },
    week: el => { S.week = addDays(S.week, 7 * Number(el.dataset.d)); loadWeek(); },
    thisweek: () => { S.week = mondayOf(nowStr().slice(0, 10)); loadWeek(); },
    open: el => { S.modal = el.dataset.slot; render(); },
    close: () => { S.modal = null; render(); },
    'close-bg': (el, e) => { if (e.target === el) { S.modal = null; render(); } },
    idea: el => { const t = $('#topic'); if (t) { t.value = el.textContent; t.focus(); } },
    register: el => mutate('register', { slotId: el.dataset.slot, topic: ($('#topic') || {}).value || '' }),
    'save-topic': el => mutate('updateTopic', { id: el.dataset.id, topic: ($('#topic') || {}).value || '' }),
    'cancel-reg': el => { if (confirm('Huỷ đăng ký buổi này?')) mutate('cancel', { id: el.dataset.id }); },
    approve: el => mutate('approve', { ids: [el.dataset.id] }),
    reject: el => { if (confirm('Từ chối đăng ký này?')) mutate('reject', { ids: [el.dataset.id] }); },
    'approve-slot': el => mutate('approve', { ids: S.data.registrations.filter(r => r.slotId === el.dataset.slot && r.status === 'pending').map(r => r.id) }),
    'approve-all': () => mutate('approve', { ids: S.data.registrations.filter(r => r.status === 'pending').map(r => r.id) }),
    'approve-selected': () => {
      const ids = [...document.querySelectorAll('.pick:checked')].map(x => x.value);
      if (!ids.length) return toast('Chưa chọn đăng ký nào', 'warn');
      mutate('approve', { ids });
    },
    'pick-all': el => document.querySelectorAll('.pick').forEach(x => { x.checked = el.checked; }),
    'load-review': async () => {
      try { setBusy(true); S.review = await api('monthlyReport', { month: S.month }); } catch (e) { handleErr(e); } finally { setBusy(false); render(); }
    },
    'save-review': async () => {
      try {
        setBusy(true);
        const r = await api('saveReview', { month: S.review.month, rows: S.review.rows.map(x => ({ email: x.email, rating: x.rating, comment: x.comment })) });
        S.review = r; toast(r.message || 'Đã lưu', 'ok');
      } catch (e) { handleErr(e); } finally { setBusy(false); render(); }
    },
    'export-review': exportReview,
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || S.busy && el.dataset.act !== 'close') return;
    const h = handlers[el.dataset.act];
    if (!h || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'checkbox')) return;
    if (el.dataset.act === 'att' || el.dataset.act === 'csv') return; // handled on change
    h(el, e);
  });

  document.addEventListener('change', async e => {
    const el = e.target;
    const act = el.dataset && el.dataset.act;
    if (act === 'att') mutate('setAttendance', { slotId: S.attSlot, email: el.dataset.email, present: el.checked });
    else if (act === 'att-slot') { S.attSlot = el.value; render(); }
    else if (act === 'month') { S.month = el.value; render(); }
    else if (act === 'csv' && el.files[0]) {
      try {
        const records = await parseAttendanceCsv(el.files[0]);
        if (!records.length) return toast('Không tìm thấy email nào trong file', 'warn');
        mutate('importAttendance', { slotId: S.attSlot, records });
      } catch (err) { handleErr(err); }
    } else if (el.dataset && el.dataset.f && S.review) {
      S.review.rows[Number(el.dataset.i)][el.dataset.f] = el.value;
    }
  });

  document.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset && el.dataset.f && S.review) S.review.rows[Number(el.dataset.i)][el.dataset.f] = el.value;
  });

  document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.modal) { S.modal = null; render(); } });

  document.addEventListener('submit', async e => {
    if (e.target.id !== 'login-form') return;
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      setBusy(true);
      const r = await api('login', { name: String(f.get('name')).trim(), password: String(f.get('password')).trim() });
      S.token = r.token; S.user = r.user;
      localStorage.setItem('ec_token', r.token); localStorage.setItem('ec_user', JSON.stringify(r.user));
      S.week = defaultWeek();
    } catch (err) { handleErr(err); setBusy(false); return; }
    setBusy(false);
    render();
    loadWeek();
  });

  render();
  if (S.token) loadWeek();
})();
