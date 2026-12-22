(function () {
  'use strict';

  const CFG = window.APP_CONFIG || {};
  const DEMO = !CFG.API_URL;
  const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const DAY_LONG = { MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday', FRI: 'Friday', SAT: 'Saturday', SUN: 'Sunday' };
  const ROW = 60; // px per hour (45-min block = 41px)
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
  // From Friday on, open next week by default (members pick sessions for the new week)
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
    move: null, // pending time change from drag & drop: { slotId, day, start, end }
    attSlot: null,
    proc: null, // running "Process" (Admin › Session report)
    teamsAtt: null, // result of "Get from Teams" (Admin › Attendance)
    month: vnNow().slice(0, 7),
    repWeek: '', // week shown in the Weekly report
    weekRep: null,
    review: null,
    fb: null, // my published feedback (all weeks)
    fbSlot: null, // session picked in Admin › Feedback
    prog: null, // weekly progress data (Admin › Weekly progress)
    busy: false,
  };

  /* ---------- API ---------- */
  async function api(action, payload) {
    if (DEMO) return window.MockApi.call(action, payload || {}, S.token);
    const res = await fetch(CFG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // avoids a CORS preflight with Apps Script
      body: JSON.stringify({ action, payload: payload || {}, token: S.token }),
    });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error || 'Request failed');
    return j.data;
  }

  function handleErr(e) {
    const msg = (e && e.message) || String(e);
    if (/Invalid session|Session expired/.test(msg)) { logout(); toast('Your session has expired, please sign in again', 'warn'); return; }
    toast(msg, 'err');
  }

  function setBusy(b) {
    S.busy = b;
    document.body.classList.toggle('busy', b);
  }

  async function loadWeek() {
    const week = S.week, saved = savedWeek(week);
    if (saved) S.data = saved; // show the last known week at once, then refresh it
    S.stale = true; typed = false;
    setBusy(true); render();
    try {
      const data = await api('getWeek', { weekStart: week });
      if (S.week !== week || !S.token) return; // the user moved on to another week
      if (S.stale) setWeek(data); // a save in the meantime already brought newer data
    } catch (e) { if (S.week === week) handleErr(e); } finally { if (S.week === week) { S.stale = false; setBusy(false); renderSoon(); } }
  }

  function setWeek(data) {
    S.data = data; S.week = data.weekStart; S.stale = false;
    if (data.user) { S.user = data.user; localStorage.setItem('ec_user', JSON.stringify(S.user)); }
    keepWeek();
  }

  /* The last few weeks stay in this browser until sign-out, so the calendar opens without waiting */
  const weeks = () => { try { return JSON.parse(localStorage.getItem('ec_weeks') || '{}'); } catch (e) { return {}; } };
  function savedWeek(week) {
    const d = weeks()[week];
    return d && S.user && d.user && d.user.email === S.user.email && d.user.role === S.user.role ? Object.assign(d, { now: vnNow() }) : null;
  }
  function keepWeek() {
    const all = weeks();
    all[S.data.weekStart] = S.data;
    Object.keys(all).sort().slice(0, -4).forEach(k => { if (k !== S.data.weekStart) delete all[k]; });
    try { localStorage.setItem('ec_weeks', JSON.stringify(all)); } catch (e) { localStorage.removeItem('ec_weeks'); }
  }
  /* A background refresh must not wipe a text the user is typing: then the new data shows at the next render */
  let typed = false;
  document.addEventListener('input', e => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) typed = true; });
  function renderSoon() {
    const a = document.activeElement;
    if (S.token && (typed || (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)))) { const u = document.querySelector('.updating'); if (u) u.remove(); return; }
    render();
  }

  async function mutate(action, payload, okMsg) {
    try {
      setBusy(true);
      const r = await api(action, Object.assign({ weekStart: S.data ? S.data.weekStart : S.week }, payload));
      if (r && r.week) { S.data = r.week; if (r.week.weekStart === S.week) S.stale = false; keepWeek(); }
      (r && r.warnings || []).forEach(w => toast(w, 'warn'));
      if (r && r.message) toast(r.message, 'ok'); else if (okMsg) toast(okMsg, 'ok');
      return r;
    } catch (e) { handleErr(e); return null; } finally { setBusy(false); render(); }
  }

  /* ---------- visits: how often and how long the site is used (saved in the Sheet only) ---------- */
  // Counts only while the page is visible and used in the last 5 minutes. A break of 30 minutes starts a new visit.
  const visit = { id: '', seconds: 0, sent: -1, counted: 0, tick: Date.now(), active: Date.now() };
  try { Object.assign(visit, JSON.parse(sessionStorage.getItem('ec_visit') || '{}')); } catch (e) { /* start a new visit */ } // reloading the page continues the visit
  function sendVisit() {
    if (DEMO || !S.token || !visit.id || visit.seconds <= visit.sent) return;
    visit.sent = visit.seconds;
    fetch(CFG.API_URL, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // keepalive: also arrives when the page is closed
      body: JSON.stringify({ action: 'trackVisit', payload: { id: visit.id, seconds: Math.round(visit.seconds) }, token: S.token }) }).catch(() => {});
  }
  function countVisit() {
    const now = Date.now(), passed = Math.min(now - visit.tick, 10000); // a sleeping computer does not count
    visit.tick = now;
    if (!S.token || document.visibilityState !== 'visible' || now - visit.active > 5 * 60000) return;
    if (!visit.id || now - visit.counted > 30 * 60000) {
      sendVisit();
      Object.assign(visit, { id: 'v' + now.toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, '0'), seconds: 0, sent: -1 });
    }
    visit.seconds += passed / 1000; visit.counted = now;
    if (visit.seconds - visit.sent >= (visit.sent < 0 ? 15 : 180)) sendVisit();
    try { sessionStorage.setItem('ec_visit', JSON.stringify({ id: visit.id, seconds: visit.seconds, sent: visit.sent, counted: now })); } catch (e) { /* storage full or blocked */ }
  }
  ['pointerdown', 'pointermove', 'keydown', 'scroll'].forEach(t => document.addEventListener(t, () => { visit.active = Date.now(); }, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { sendVisit(); return; }
    visit.tick = visit.active = Date.now();
  });
  setInterval(countVisit, 5000);

  function logout() {
    sendVisit(); visit.id = ''; sessionStorage.removeItem('ec_visit');
    S.token = ''; S.user = null; S.data = null; S.modal = null; S.review = null; S.fb = null; S.tab = 'calendar';
    localStorage.removeItem('ec_token'); localStorage.removeItem('ec_user'); localStorage.removeItem('ec_weeks');
    render();
  }

  /* ---------- derived ---------- */
  // Link in the invitation message: #2026-12-21/THU1800 opens that session
  const linked = location.hash.match(/^#(\d{4}-\d\d-\d\d)\/([\w%-]+)$/);
  if (linked) { S.week = mondayOf(linked[1]); S.modal = decodeURIComponent(linked[2]); history.replaceState(null, '', location.pathname + location.search); }
  const isAdmin = () => S.user && S.user.role === 'admin';
  /* Tutor = admin who is not one of the learners (no sign-ups, no personal feedback) */
  const isTutor = () => isAdmin() && S.data && !(S.data.members || []).some(m => m.email === S.user.email);
  const nowStr = () => (S.data && S.data.now) || vnNow();
  const slotById = id => S.data.slots.find(s => s.slotId === id);
  const slotDate = s => addDays(S.data.weekStart, DAYS.indexOf(s.day));
  const isPast = s => slotDate(s) + 'T' + s.start <= nowStr(); // started
  const isEnded = s => slotDate(s) + 'T' + s.end <= nowStr(); // members can sign up / cancel until the session ends
  const stCls = st => (st === 'approved' ? 'locked' : st); // locked (blue) must not look like attended (green)
  const ST = { pending: 'Signed up', approved: '🔒 Locked', rejected: 'Rejected', cancelled: 'Cancelled', requested: '⏳ Requested', declined: 'Declined' };
  // Seat limit set by the first member who signed up (per week); full at the limit → others ask to join
  const limitOf = id => (S.data.limits || []).find(l => l.slotId === id) || null;
  const effCap = s => { const l = limitOf(s.slotId); return l ? Math.min(l.limit, s.capacity) : s.capacity; };
  const canManage = id => {
    if (isAdmin()) return true;
    const h = hostOf(id);
    return !!h && h.email === S.user.email;
  };
  // Host = earliest sign-up still in the session. Hosts invite friends and choose Open / Ask first
  const hostOf = id => activeRegs(id).slice().sort((a, b) => (String(a.createdAt) < String(b.createdAt) ? -1 : 1))[0];
  const askFirst = id => (S.data.askFirst || []).includes(id);
  const invitesOf = id => (S.data.invites || []).filter(x => x.slotId === id);
  const myInvite = id => (myReg(id) && myReg(id).status !== 'requested' ? null : invitesOf(id).find(x => x.mine && x.status === 'invited') || null);
  const activeRegs = id => S.data.registrations.filter(r => r.slotId === id && (r.status === 'pending' || r.status === 'approved'));
  const myReg = id => S.data.registrations.find(r => r.slotId === id && r.email === S.user.email && r.status !== 'rejected' && r.status !== 'declined');
  // Private sessions with the tutor: a second session at the same time (slotId "<session>-P"), only for that member and the tutor
  const priv = () => S.data.priv || { ask: [], mine: [], requests: [] };
  const privMine = id => priv().mine.find(x => x.slotId === id) || null;
  const privWaits = id => priv().requests.some(x => x.slotId === id) || (privMine(id) || {}).status === 'requested';
  // Everything at the same time as this session: the public one, private sessions ("<id>-P") and private rooms ("<id>-R1") – shown side by side
  const baseOf = id => String(id).replace(/-(P|R\d+)$/, '');
  const twins = s => S.data.slots.filter(x => baseOf(x.slotId) === baseOf(s.slotId)).sort((a, b) => (a.private ? 1 : 0) - (b.private ? 1 : 0));
  const privTwin = s => twins(s).length > 1;
  const smallSlotIds = () => S.data.slots.filter(s => s.type === 'small').map(s => s.slotId);

  function weekOpen() {
    const cur = mondayOf(nowStr().slice(0, 10));
    const max = addDays(cur, 7 * (S.data.config.REG_OPEN_WEEKS_AHEAD || 1));
    return (S.data.weekStart > cur || !weekLocked()) && S.data.weekStart <= max;
  }
  // The week in progress is not locked: each session stays open until it ends (sign-ups the admin locked stay locked)
  function weekLocked() {
    return false;
  }
  // Status as members see it: once the week is locked, every sign-up is locked
  const effSt = r => (r.status === 'pending' && weekLocked() ? 'approved' : r.status);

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
    if (S.data && isTutor() && S.tab === 'feedback') S.tab = 'calendar';
    app.innerHTML = headerView() + (S.data ? (tabsView() + channelBar() + (S.tab === 'feedback' ? myFeedbackView() : weekBar() + (S.tab === 'admin' && isAdmin() ? adminView() : calendarView()))) : '<div class="card loading">Loading…</div>');
    $('#modal-root').innerHTML = !S.data ? '' : S.move ? moveView() : S.modal ? modalView() : '';
  }

  function loginView() {
    return `
    <div class="login-wrap">
      <form class="card login" id="login-form">
        <div class="logo">EN</div>
        <h1>${esc(CFG.CLUB_NAME || 'ENGLISH CLUB')}</h1>
        <p class="muted">Sign in to pick your English sessions for the week</p>
        <label>Name<input name="name" required autocomplete="username" placeholder="e.g. Nguyễn Văn An"></label>
        <label>Password <span class="muted small">(same as your name)</span><input name="password" type="password" required autocomplete="current-password"></label>
        <button class="btn primary block" type="submit">Sign in</button>
        ${DEMO ? `<div class="demo-hint"><b>Demo mode</b> – not connected to Google Sheets.<br>Try <code>Admin</code> (admin) or <code>Nguyễn Văn An</code> – the password is the same as the name.</div>` : '<p class="muted small">Accents and capital letters are optional.</p>'}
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
          ${DEMO ? '<span class="pill demo">DEMO MODE</span>' : ''}${S.stale ? '<span class="updating" role="status"> · Updating…</span>' : ''}</p>
      </div>
      <div class="who">
        <span class="avatar">${esc(initials)}</span>
        <div><b>${esc(u.name)}</b><small>${u.role === 'admin' ? 'Admin' : esc(u.team || 'Member')}</small></div>
        <button class="btn ghost sm" data-act="logout">Sign out</button>
      </div>
    </header>`;
  }

  // Teams channel where club news is shared (Config → TEAMS_CHANNEL_URL; hidden when empty)
  function channelBar() {
    const url = S.data.config.TEAMS_CHANNEL_URL;
    if (!url) return '';
    return `<div class="channel-bar"><span>📢 Club news, schedule changes and materials are shared in our <b>Teams channel</b> – please join and turn on notifications.</span>
      <a class="btn sm primary" href="${esc(url)}" target="_blank" rel="noopener">Open the channel</a></div>`;
  }

  function tabsView() {
    const pending = !isAdmin() || weekLocked() ? 0 : S.data.registrations.filter(r => r.status === 'pending').length;
    return `
    <nav class="tabs">
      <button class="${S.tab === 'calendar' ? 'on' : ''}" data-act="tab" data-tab="calendar">Calendar</button>
      ${isTutor() ? '' : `<button class="${S.tab === 'feedback' ? 'on' : ''}" data-act="tab" data-tab="feedback">📝 My feedback</button>`}
      ${isAdmin() ? `<button class="${S.tab === 'admin' ? 'on' : ''}" data-act="tab" data-tab="admin">Admin ${pending ? `<span class="badge">${pending}</span>` : ''}</button>` : ''}
    </nav>`;
  }

  /* ---------- feedback ---------- */
  const fbList = (title, cls, arr) => arr && arr.length ? `<div class="fb-col ${cls}"><h5>${title}</h5><ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  const fbStats = f => [f.minutes !== '' && f.minutes != null ? `⏱ ${esc(f.minutes)} min` : '', f.turns !== '' && f.turns != null ? `💬 ${esc(f.turns)} turns` : ''].filter(Boolean).join(' · ');
  function fbBody(f) {
    return `${f.summary ? `<p class="fb-sum">${esc(f.summary)}</p>` : ''}
      <div class="fb-cols">${fbList('✅ What you did well', 'good', f.good)}${fbList('🔧 What to work on', 'imp', f.improve)}${fbList('💡 Try next time', 'tip', f.tips)}</div>`;
  }
  const myFb = slotId => (S.data.feedback || []).find(f => f.slotId === slotId && f.email === S.user.email && f.status === 'published');

  function myFbBox(s) {
    const f = myFb(s.slotId);
    let out = f ? `<div class="fb-card mine"><h4>📝 Feedback for you <small class="muted">${fbStats(f)}</small></h4>${fbBody(f)}</div>` : '';
    if (isAdmin()) {
      const all = (S.data.feedback || []).filter(x => x.slotId === s.slotId);
      if (all.length) out += `<p class="small muted">📝 ${all.length} feedback(s) for this session – ${all.filter(x => x.status === 'published').length} published. <button class="linkish" data-act="fb-goto" data-slot="${s.slotId}">Review in Admin</button></p>`;
    }
    return out;
  }

  function myFeedbackView() {
    if (!S.fb) return '<div class="card loading">Loading your feedback…</div>';
    const items = S.fb.items || [];
    const DL = DAY_LONG;
    return `
    <section class="card">
      <div class="sec-head"><div><h3>📝 My feedback</h3>
        <p class="muted small">Notes from the tutor after each session: what you did well, what to work on, and phrases to try next time. Only you (and the tutor) can see this page.</p></div></div>
      <label class="row small fb-pref"><input type="checkbox" data-act="my-reports" ${S.fb.reports === false ? '' : 'checked'}> 📨 Also send my session feedback to me in Teams</label>
      ${items.length ? items.map(f => `
        <div class="fb-card">
          <h4>${esc(f.label || f.slotId)} · ${f.day ? DL[f.day] + ' ' : ''}${dm(f.date || f.weekStart)}/${String(f.date || f.weekStart).slice(0, 4)} <small class="muted">${fbStats(f)}</small></h4>
          ${fbBody(f)}
        </div>`).join('') : '<p class="muted">No feedback yet. After a session, the tutor reviews the meeting transcript and your notes will appear here.</p>'}
    </section>
    ${(S.fb.weekly || []).length ? `<section class="card">
      <div class="sec-head"><div><h3>📊 My weeks in review</h3><p class="muted small">At the end of each week the tutor looks back at your notes: what got better and what to focus on next.</p></div></div>
      ${S.fb.weekly.map(w => `<div class="fb-card mine"><h4>Week ${dm(w.weekStart)} – ${dm(addDays(w.weekStart, 6))}/${String(w.weekStart).slice(0, 4)}</h4>
        ${w.summary ? `<p class="fb-sum">${esc(w.summary)}</p>` : ''}
        <div class="fb-cols">${fbList('📈 What got better', 'good', w.improved)}${fbList('🎯 Focus for next week', 'tip', w.focus)}</div></div>`).join('')}
    </section>` : ''}`;
  }

  function feedbackSection() {
    const d = S.data;
    const slots = d.slots.slice().sort((a, b) => (DAYS.indexOf(a.day) - DAYS.indexOf(b.day)) || (toMin(a.start) - toMin(b.start)));
    const all = d.feedback || [];
    if (!S.fbSlot || !slotById(S.fbSlot)) S.fbSlot = ((all[0] && slotById(all[0].slotId)) || slots.filter(isPast).pop() || slots[0] || {}).slotId;
    const list = all.filter(f => f.slotId === S.fbSlot);
    const drafts = all.filter(f => f.status !== 'published');
    const slotNow = slotById(S.fbSlot) || {};
    const rep = (d.reports || []).find(r => r.slotId === S.fbSlot) || { summary: '', support: [] };
    const signed = activeRegs(S.fbSlot).length;
    const attRows = (d.attendance || []).filter(a => a.slotId === S.fbSlot);
    const joined = attRows.filter(a => a.present).length;
    const offSet = new Set((d.members || []).filter(m => m.reports === false).map(m => m.email));
    const unsent = list.filter(f => !f.sentAt && !offSet.has(f.email)).map(f => f.id);
    const sentChip = f => offSet.has(f.email) && !f.sentAt ? '<span class="chip" title="This member turned off session feedback in Teams – publishing shows it on the site only">🔕 Teams off</span>' : f.sentAt ? `<span class="chip approved" title="Sent in Teams ${esc(f.sentAt)}">📨 Sent ${esc(String(f.sentAt).slice(8, 10) + '/' + String(f.sentAt).slice(5, 7) + ' ' + String(f.sentAt).slice(11, 16))}</span>` : '';
    const ta = (f, k, rows) => `<textarea rows="${rows}" data-fb="${f.id}" data-k="${k}" placeholder="One point per line">${esc((f[k] || []).join('\n'))}</textarea>`;
    const cards = list.length ? list.map(f => `
      <div class="fb-card edit ${f.status}">
        <div class="fb-top"><h4>${esc(f.name)} <small class="muted">${fbStats(f)}</small></h4>
          <span class="row">${sentChip(f)}<span class="chip ${f.status === 'published' ? 'approved' : 'pending'}">${f.status === 'published' ? '✓ Published' : 'Draft – only admins see it'}</span></span></div>
        <label>Summary<input data-fb="${f.id}" data-k="summary" value="${esc(f.summary)}" placeholder="One friendly sentence"></label>
        <div class="fb-edit">
          <label>✅ Did well${ta(f, 'good', 3)}</label>
          <label>🔧 To work on${ta(f, 'improve', 3)}</label>
          <label>💡 Try next time${ta(f, 'tips', 3)}</label>
        </div>
        <div class="row">
          <button class="btn sm" data-act="fb-save" data-id="${f.id}">💾 Save</button>
          ${f.status === 'published' ? `<button class="btn sm" data-act="fb-publish" data-id="${f.id}" data-on="0">↩ Unpublish</button>` : `<button class="btn ok sm" data-act="fb-publish" data-id="${f.id}" data-on="1">✓ Publish</button>`}
          <button class="btn primary sm" data-act="fb-send" data-id="${f.id}" data-name="${esc(f.name)}">📨 ${f.sentAt ? 'Send again' : 'Send in Teams'}</button>
          <button class="btn danger ghost sm" data-act="fb-delete" data-id="${f.id}">Delete</button>
        </div>
      </div>`).join('') : '<p class="muted">No feedback for this session yet. Import the file Claude prepared from the meeting transcript (see the steps below).</p>';
    return `
    <section class="card">
      <div class="sec-head">
        <div><h3>📝 Session report</h3><p class="muted small">For each session: who joined, what the group needs help with, and notes for each member from the meeting transcript. Imported notes start as a <b>draft</b>; check and edit them, then publish or <b>📨 send them in Teams</b> (sending also publishes).</p></div>
        <div class="row">
          <select data-act="fb-slot">${slots.map(x => { const n = all.filter(f => f.slotId === x.slotId).length; return `<option value="${x.slotId}" ${x.slotId === S.fbSlot ? 'selected' : ''}>${esc(x.label)} · ${x.day} ${dm(slotDate(x))} ${x.start}${n ? ' (' + n + ')' : ''}</option>`; }).join('')}</select>
          <label class="btn">📥 Import file (.json)<input type="file" accept=".json,application/json" data-act="fb-file" hidden></label>
          ${drafts.length ? `<button class="btn ok" data-act="fb-publish-all">✓ Publish ${drafts.length} draft(s) this week</button>` : ''}
        </div>
      </div>
      ${slotNow.slotId ? autoBox(slotNow, list) : ''}
      <div class="stats rep-stats">
        <div><small>Signed up</small><b>${signed}</b></div>
        <div><small>Joined</small><b>${attRows.length ? joined : '–'}</b>${attRows.length ? '' : '<small class="muted">no attendance yet</small>'}</div>
        <div><small>Notes</small><b>${list.length}</b>${list.length ? `<small class="muted">${list.filter(f => f.sentAt).length} sent in Teams</small>` : ''}</div>
      </div>
      <div class="rep-sum">
        <h4>🧭 Session summary</h4>
        <label>How the session went<textarea rows="2" id="rep-summary" placeholder="2–3 sentences: what the group talked about, what went well">${esc(rep.summary)}</textarea></label>
        <label>What the group needs help with<textarea rows="3" id="rep-support" placeholder="One point per line – e.g. past tense of irregular verbs">${esc((rep.support || []).join('\n'))}</textarea></label>
        <div class="row"><button class="btn sm" data-act="rep-save">💾 Save summary</button>${rep.updatedAt ? `<small class="muted">Saved ${esc(rep.updatedAt)} by ${esc(rep.updatedBy || '')}</small>` : ''}</div>
      </div>
      ${list.length ? `<div class="row rep-actions"><h4>👤 Notes for each member</h4>${unsent.length ? `<button class="btn primary sm" data-act="fb-send-all" data-ids="${unsent.join(',')}">📨 Send ${unsent.length} unsent in Teams</button>` : ''}</div>` : ''}
      ${cards}
      <details class="fb-help"><summary>How to make feedback from a Teams meeting</summary>
        <ol class="small">
          <li>During the session, turn on <b>More (⋯) → Record and transcribe → Start transcription</b>.</li>
          <li>Afterwards, open the meeting in the Teams calendar: <b>Recap → Transcript → Download</b> (.vtt or .docx), and <b>Attendance → Download</b> (.csv).</li>
          <li>Give both files to Claude and ask: <i>“feedback for ${esc((slotById(S.fbSlot) || {}).label || 'Session X')}, week ${dm(d.weekStart)}”</i>. Claude makes a .json file (or saves the drafts directly). Or click <b>⚙️ Check &amp; create report</b> above: it does steps 2–4 for you.</li>
          <li>Import the .json here, or paste it below. Check, edit, then publish.</li>
        </ol>
        <textarea id="fb-json" rows="4" placeholder='{"weekStart":"${d.weekStart}","slotId":"${S.fbSlot || ''}","items":[{"email":"…","good":["…"],"improve":["…"],"tips":["…"]}]}'></textarea>
        <button class="btn sm" data-act="fb-paste">📥 Import pasted JSON</button>
      </details>
    </section>`;
  }

  /* Accepts {weekStart, slotId, items:[…]}, {sessions:[…]} or a plain array of items */
  function fbItemsFromJson(text) {
    const j = JSON.parse(text);
    const sessions = Array.isArray(j) ? [{ items: j }] : j.sessions ? j.sessions : [j];
    const out = [];
    sessions.forEach(ss => (ss.items || []).forEach(it => out.push(Object.assign({ weekStart: ss.weekStart || j.weekStart || S.data.weekStart, slotId: ss.slotId || j.slotId || S.fbSlot }, it))));
    return out;
  }
  async function importFb(text) {
    let items;
    try { items = fbItemsFromJson(text); } catch (e) { return toast('That is not valid JSON: ' + e.message, 'err'); }
    if (!items.length) return toast('No feedback items found in the file', 'warn');
    let report = null;
    try { const j = JSON.parse(text); if (j && !Array.isArray(j) && j.report) report = j.report; } catch (e) { /* already checked */ }
    const r = await mutate('saveFeedback', Object.assign({ items }, report ? { report, slotId: String(items[0].slotId), weekStart: items[0].weekStart } : {}));
    if (!r) return;
    if (items[0] && items[0].weekStart && mondayOf(items[0].weekStart) !== S.data.weekStart) toast('Saved for week ' + dm(mondayOf(items[0].weekStart)) + ' – switch to that week to see it', 'warn');
    else if (items[0]) { S.fbSlot = String(items[0].slotId); render(); }
  }
  async function loadMyFb() {
    try { S.fb = await api('myFeedback', {}); } catch (e) { handleErr(e); S.fb = { items: [] }; } finally { render(); }
  }

  function weekBar() {
    const ws = S.data.weekStart, we = addDays(ws, 6);
    const cur = mondayOf(nowStr().slice(0, 10));
    let status;
    if (ws < cur) status = '<span class="pill past">🔒 Past week</span>';
    else if (ws === cur) status = '<span class="pill open">Registration open – until each session ends</span>';
    else if (!weekOpen()) status = '<span class="pill closed">Registration not open yet</span>';
    else status = '<span class="pill open">Registration open</span>';
    return `
    <div class="weekbar">
      <button class="btn icon" data-act="week" data-d="-1" aria-label="Previous week">‹</button>
      <div class="wk"><b>Week ${dm(ws)} – ${dm(we)}/${we.slice(0, 4)}</b>${status}</div>
      <button class="btn icon" data-act="week" data-d="1" aria-label="Next week">›</button>
      ${ws !== cur ? '<button class="btn ghost sm" data-act="thisweek">This week</button>' : ''}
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
        <span class="chip ${stCls(effSt(r))}">${ST[effSt(r)]}</span>
        ${r.topic ? `<span class="topic">“${esc(r.topic)}”</span>` : ''}
      </li>`;
    }).join('') : '<li class="muted">You haven&rsquo;t picked any sessions this week – click a time slot on the calendar to sign up.</li>';
    return `
    <section class="card my ${ok ? 'ok' : ''}">
      <div class="my-head">
        <div>
          <h3>My week</h3>
          <p class="muted small">Pick at least <b>${min}</b> sessions each week.${S.data.slots.some(s => s.type === 'all') ? ' Sign up for the All Members session too if you want to join – only people who sign up get the Teams invite.' : ''}</p>
        </div>
        <div class="score"><b>${picks.length}</b>/${min}<small>${ok ? 'Done' : 'Not yet'}</small></div>
      </div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <ul class="picks">${list}</ul>
    </section>`;
  }

  /* A cake on days with a birthday – the API sends only the days, no names */
  const BDAY_FUN = [
    'Someone levelled up today! 🎮 Find out who – in English, of course.',
    'Warning: free cake possible. Practise saying “Just a small piece, please” 🍰',
    'Somebody here is now a newer version. No bugs found (yet) 🐛',
    'Secret birthday detected 🕵️ Ask around. Accept only answers in English!',
    'Today, one of us may skip grammar rules. Just today. 😎',
    'Calories don’t count today. It’s in the documentation 📄🎂',
    'Sing “Happy Birthday”. Bad singing is a feature, not a bug 🎤',
  ];
  /* Public holidays come from the Holidays sheet */
  const holiday = day => ((S.data.holidays || []).find(h => h.day === day) || {}).name || '';
  const holTag = day => holiday(day) ? `<span class="hol" title="${esc(holiday(day))}">${esc(holiday(day))}</span>` : '';

  const bdayTag = day => {
    if (!(S.data.birthdays || []).includes(day)) return '';
    const n = Date.parse(addDays(S.data.weekStart, DAYS.indexOf(day))) / 864e5; // the same day always shows the same line
    return `<button type="button" class="bday" data-act="bday" aria-label="Birthday" title="${BDAY_FUN[n % BDAY_FUN.length]}">🎂</button>`;
  };

  function calendarView() {
    const d = S.data;
    const starts = d.slots.map(s => toMin(s.start) / 60), ends = d.slots.map(s => toMin(s.end) / 60);
    const H0 = Math.max(0, Math.min(7, Math.floor(Math.min(...starts, 9)) - 1));
    const H1 = Math.min(24, Math.max(22, Math.ceil(Math.max(...ends, 18)) + 1));
    const hours = H1 - H0;
    const today = nowStr().slice(0, 10);
    const heads = DAYS.map((day, i) => {
      const date = addDays(d.weekStart, i);
      return `<div class="dh ${date === today ? 'today' : ''} ${holiday(day) ? 'holiday' : ''}"><b>${day}</b><small>${dm(date)}</small>${holTag(day)}${bdayTag(day)}</div>`;
    }).join('');
    const times = Array.from({ length: hours + 1 }, (_, i) => `<div class="t" style="top:${i * ROW}px">${pad(H0 + i)}:00</div>`).join('');
    const cols = DAYS.map((day, i) => {
      const date = addDays(d.weekStart, i);
      return `<div class="dc ${date === today ? 'today' : ''} ${holiday(day) ? 'holiday' : ''}">${d.slots.filter(s => s.day === day).map(s => slotBlock(s, H0)).join('')}</div>`;
    }).join('');
    const work = H0 <= 9 && H1 >= 18
      ? `<div class="work" style="top:${(9 - H0) * ROW}px;height:${9 * ROW}px"><b>WORKING HOURS</b><span>09:00–18:00</span></div>` : '';
    return `
    ${todoBar()}
    ${isTutor() ? '' : myPanel()}
    <section class="card cal-card">
      ${isAdmin() ? '<p class="muted small drag-hint">✋ Tutors &amp; admins: drag a session to move it, or drag its bottom edge to change the end time.</p>' : ''}
      <div class="legend">
        <span><i class="sw empty"></i>Empty</span>
        <span><i class="sw low"></i>Few people</span>
        <span><i class="sw mid"></i>Almost full</span>
        <span><i class="sw full"></i>Full</span>
        ${d.slots.some(s => s.type === 'all') ? '<span><i class="sw all"></i>All Members</span>' : ''}
        ${isTutor() ? '' : '<span><i class="sw mine"></i>Your sessions</span><span><i class="sw asked"></i>Waiting for approval</span>'}
        ${d.slots.some(s => s.private) ? '<span><i class="sw private"></i>🔒 Private</span>' : ''}
        ${(d.holidays || []).length ? '<span><i class="sw holiday"></i>Public holiday</span>' : ''}
      </div>
      <div class="cal-scroll">
        <div class="cal">
          <div class="cal-head"><div></div>${heads}</div>
          <div class="cal-body" style="height:${hours * ROW}px">
            <div class="times">${times}</div>
            <div class="cols" style="--row:${ROW}px" data-h0="${H0}" data-h1="${H1}">${work}${cols}</div>
          </div>
        </div>
      </div>
      ${agendaView()}
      ${isAdmin() ? `<div class="stats">
        <div><small>Small Group / week</small><b>${d.slots.filter(s => s.type === 'small').length} sessions</b></div>
        ${d.slots.some(s => s.type === 'all') ? `<div><small>All Members / week</small><b>${d.slots.filter(s => s.type === 'all').length} session</b></div>` : ''}
        <div><small>Sign-ups this week</small><b>${d.registrations.filter(r => r.status === 'pending' || r.status === 'approved').length}</b></div>
      </div>` : ''}
    </section>
    ${rosterView()}`;
  }

  /* Mobile: list of sessions per day instead of the time grid */
  function agendaView() {
    const d = S.data, today = nowStr().slice(0, 10);
    const days = DAYS.map((day, i) => {
      const date = addDays(d.weekStart, i);
      const slots = d.slots.filter(s => s.day === day).sort((a, b) => toMin(a.start) - toMin(b.start));
      if (!slots.length && !holiday(day)) return '';
      return `<div class="ag-day ${date === today ? 'today' : ''} ${holiday(day) ? 'holiday' : ''}">
        <div class="ag-dh"><b>${DAY_LONG[day]}</b><small>${dm(date)}${date === today ? ' · Today' : ''}</small>${holTag(day)}${bdayTag(day)}</div>
        ${slots.map(agendaSlot).join('')}
      </div>`;
    }).join('');
    return `<div class="agenda">${days}</div>`;
  }

  function agendaSlot(s) {
    const past = isEnded(s);
    const n = activeRegs(s.slotId).length, cap = s.capacity;
    const mine = myReg(s.slotId);
    const dots = cap <= 8 ? Array.from({ length: cap }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('') : '';
    if (s.private) return `<button class="ag-slot private ${!past && myInvite(s.slotId) ? 'asked' : ''} ${past ? 'past' : ''}" data-act="open" data-slot="${s.slotId}">
      <span class="ag-time">${s.start}<small>${s.end}</small></span>
      <span class="ag-main"><b>${!past && myInvite(s.slotId) ? '📩' : '🔒'} ${esc(s.label)}</b><small>${esc(s.who)}${s.room ? ` · ${n}/${cap}` : ' + tutor'}</small></span><span class="ag-go">›</span></button>`;
    return `<button class="ag-slot ${level(n, cap)} ${s.type === 'all' ? 'all' : ''} ${mine ? (mine.status === 'requested' ? 'asked' : 'mine') : ''} ${past ? 'past' : ''}" data-act="open" data-slot="${s.slotId}">
      <span class="ag-time">${s.start}<small>${s.end}</small></span>
      <span class="ag-main"><b>${esc(s.label)}${mine ? `<span class="s-badge ${effSt(mine)}">${effSt(mine) === 'approved' ? '🔒' : mine.status === 'requested' ? '⏳' : '✓'}</span>` : ''}${!past && myInvite(s.slotId) ? ' 📩' : ''}${!past && privWaits(s.slotId) ? ' 🔒⏳' : ''}</b>
        <small><span class="dots">${dots}</span>${n}/${cap}${n >= cap ? ' · Full' : ''}</small></span>
      <span class="ag-go">›</span></button>`;
  }

  /* Ranking: everyone who signed up this week, most sessions first, with absences marked */
  function rosterView() {
    const d = S.data, min = d.config.MIN_PER_WEEK, now = nowStr();
    const order = {};
    d.slots.forEach((s, i) => { order[s.slotId] = DAYS.indexOf(s.day) * 10000 + toMin(s.start) * 10 + i; });
    const small = new Set(d.slots.filter(s => s.type === 'small').map(s => s.slotId));
    const checked = new Set(d.attendance.map(a => a.slotId)); // sessions where attendance was taken
    // attended | absent | unchecked (ended, no attendance yet) | approved | pending (upcoming)
    const state = x => {
      const s = slotById(x.slotId);
      if (slotDate(s) + 'T' + s.end > now) return effSt(x);
      const a = d.attendance.find(t => t.slotId === x.slotId && t.email === x.email);
      if (a) return a.present ? 'attended' : 'absent';
      return checked.has(x.slotId) ? 'absent' : 'unchecked';
    };
    const by = {};
    const adm = isAdmin();
    d.registrations
      .filter(r => (r.status === 'pending' || r.status === 'approved') && small.has(r.slotId) && (adm || r.email === S.user.email))
      .forEach(r => { (by[r.email] = by[r.email] || { name: r.name, email: r.email, regs: [] }).regs.push(Object.assign({ st: state(r) }, r)); });
    if (!adm) by[S.user.email] = by[S.user.email] || { name: S.user.name, email: S.user.email, regs: [] };
    if (adm) (d.members || []).forEach(m => { by[m.email] = by[m.email] || { name: m.name, email: m.email, regs: [] }; });
    const rows = Object.values(by).map(r => Object.assign(r, {
      n: r.regs.length,
      absent: r.regs.filter(x => x.st === 'absent').length,
      attended: r.regs.filter(x => x.st === 'attended').length,
    })).sort((a, b) => b.n - a.n || a.absent - b.absent || b.attended - a.attended || String(a.name).localeCompare(String(b.name), 'vi'));
    let rank = 0, prev = null;
    rows.forEach((r, i) => { const key = r.n + '|' + r.absent; if (key !== prev) { rank = i + 1; prev = key; } r.rank = r.n ? rank : null; });
    const signed = rows.filter(r => r.n).length;
    const total = rows.reduce((t, r) => t + r.n, 0);
    const absentTotal = rows.reduce((t, r) => t + r.absent, 0);
    const LABEL = { attended: '✓ Attended', absent: '✗ Absent', unchecked: 'Not checked', approved: '🔒 Locked', pending: 'Signed up' };
    const medal = k => k === 1 ? '🥇' : k === 2 ? '🥈' : k === 3 ? '🥉' : '#' + k;
    const items = rows.length ? rows.map(r => {
      const regs = r.regs.slice().sort((a, b) => order[a.slotId] - order[b.slotId]);
      const chips = regs.map(x => {
        const s = slotById(x.slotId);
        return `<button class="chip ${stCls(x.st)} rs" data-act="open" data-slot="${s.slotId}" title="${LABEL[x.st]}">${x.st === 'absent' ? '✗ ' : x.st === 'attended' ? '✓ ' : x.st === 'approved' ? '🔒 ' : ''}${esc(s.label)} · ${s.day} ${s.start}</button>`;
      }).join('') || '<span class="muted small">No sessions yet</span>';
      return `<li class="${adm && r.email === S.user.email ? 'me' : ''} ${r.n ? '' : 'none'} ${adm ? '' : 'solo'}">
        ${adm ? `<span class="rk ${r.rank && r.rank <= 3 ? 'medal' : ''}">${r.rank ? medal(r.rank) : '–'}</span>` : ''}
        <div class="rn"><b>${esc(r.name)}${adm && r.email === S.user.email ? ' (you)' : ''}</b>
          <span class="tags"><span class="cnt ${r.n >= min ? 'ok' : r.n ? 'warn' : 'zero'}">${r.n} session${r.n === 1 ? '' : 's'}</span>${r.absent ? `<span class="cnt bad">${r.absent} absent</span>` : ''}</span></div>
        <div class="rc">${chips}</div>
      </li>`;
    }).join('') : '<li class="muted">Nobody has signed up this week yet.</li>';
    return `
    <section class="card roster">
      <div class="sec-head"><div>${adm ? `<h3>🏆 Sign-up ranking this week</h3>
        <p class="muted small">${signed} member${signed === 1 ? '' : 's'} signed up · ${total} sign-up${total === 1 ? '' : 's'}${absentTotal ? ` · <b class="bad-t">${absentTotal} absence${absentTotal === 1 ? '' : 's'}</b>` : ''} · target ${min} sessions/person. Most sessions on top.</p>` : `<h3>📋 My sessions this week</h3>
        <p class="muted small">Target ${min} sessions. Attendance shows here after each session.</p>`}</div>
        <div class="rs-legend small"><span class="chip attended">✓ Attended</span><span class="chip absent">✗ Absent</span><span class="chip pending">Signed up</span><span class="chip locked">🔒 Locked</span></div></div>
      <ul class="roster-list">${items}</ul>
    </section>`;
  }

  function movedBadge(s) {
    if (!s.moved) return '';
    const t = s.moved === 'week' && s.usual ? `Moved this week only – usual time ${s.usual.day} ${s.usual.start}–${s.usual.end}` : 'Time changed from this week on';
    return `<span class="s-moved" title="${esc(t)}">🕒</span>`;
  }

  // Things waiting for an answer: invitations to me, and people asking to join a session I host
  function todoBar() {
    const open = S.data.slots.filter(s => !isEnded(s) && weekOpen());
    const when = s => `<b>${esc(s.label)}</b> · ${DAY_LONG[s.day]} ${dm(slotDate(s))}, ${s.start}–${s.end}`;
    const inv = open.filter(s => myInvite(s.slotId)).map(s => { const x = myInvite(s.slotId); return `<div class="todo-bar"><span>📩 <b>${esc(x.by)}</b> invites you to ${when(s)}</span><span class="row">
      <button class="btn sm primary" data-act="answer-inv" data-accept="1" data-id="${x.id}">Join</button>
      <button class="btn sm ghost" data-act="answer-inv" data-id="${x.id}">No, thanks</button></span></div>`; });
    const req = open.filter(s => !isAdmin() && canManage(s.slotId)).map(s => {
      const n = S.data.registrations.filter(r => r.slotId === s.slotId && r.status === 'requested').length;
      return n ? `<div class="todo-bar"><span>🙋 ${n} ${n === 1 ? 'person is' : 'people are'} asking to join ${when(s)}</span><button class="btn sm primary" data-act="open" data-slot="${s.slotId}">Answer</button></div>` : '';
    });
    const pr = open.map(s => {
      const m = privMine(s.slotId);
      return priv().requests.filter(x => x.slotId === s.slotId).map(x => `<div class="todo-bar private"><span>🔒 <b>${esc(x.name)}</b> asks for a private session with the tutor · ${when(s)}${x.topic ? `<br><span class="muted small">Topic: ${esc(x.topic)}</span>` : ''}</span><span class="row">
        <button class="btn sm ok" data-act="answer-priv" data-accept="1" data-id="${x.id}">Accept</button>
        <button class="btn sm danger" data-act="answer-priv" data-id="${x.id}">Decline</button></span></div>`).join('')
        + (m && m.status === 'declined' ? `<div class="todo-bar no"><span>The tutor can&rsquo;t do a private session on ${when(s)}. Please choose another session, or join the public one.</span><button class="btn sm primary" data-act="open" data-slot="${s.slotId}">Open the public session</button></div>` : '');
    });
    return inv.concat(req, pr).join('');
  }

  // Host tools in the session window: Open / Ask first, and invite a friend
  function hostBox(s, active) {
    const id = s.slotId, ask = askFirst(id), inv = invitesOf(id), max = (S.data.maxInvites || 5) + (s.room ? s.capacity : 0);
    const inSlot = new Set(active.map(r => r.name)), asked = new Set(inv.map(x => x.name));
    const names = (S.data.names || []).filter(n => n !== S.user.name && !inSlot.has(n) && !asked.has(n)).sort((a, b) => a.localeCompare(b, 'vi'));
    const st = x => (inSlot.has(x.name) || x.status === 'joined' ? ['approved', '✓ joined'] : x.status === 'declined' ? ['', 'No, thanks'] : ['pending', '⏳ waiting']);
    const mode = (v, icon, t, d) => `<button class="mode ${ask === v ? 'on' : ''}" aria-pressed="${ask === v}" data-act="set-mode" data-ask="${v ? 1 : ''}" data-slot="${id}"><b>${icon} ${t}</b><small>${d}</small></button>`;
    return `<div class="host-box">
      ${s.room ? '' : `<h4>${isAdmin() ? 'Who can join' : '⭐ You are the host – who can join?'}</h4>
      <div class="modes">${mode(false, '🟢', 'Open', 'Anyone can join')}${mode(true, '✋', 'Ask first', 'You accept or decline')}</div>`}
      <h4>Invite a friend</h4>
      ${active.length >= s.capacity ? '<p class="muted small">This session is full.</p>' : inv.length >= max ? `<p class="muted small">You have invited ${max} people – that is the maximum for one session.</p>` : `<div class="row">
        <select id="invite-name" aria-label="Friend to invite"><option value="">➕ Choose a member…</option>${names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select>
        <button class="btn sm primary" data-act="invite" data-slot="${id}">Send invitation</button></div>
        <p class="muted small">They get a Teams message with your name and can join right away. Up to ${max} people per session, once each.</p>`}
      ${inv.length ? `<div class="inv-list">${inv.map(x => `<span class="chip ${st(x)[0]}">${esc(x.name)} · ${st(x)[1]}</span>`).join('')}</div>` : ''}
    </div>`;
  }

  // Private room: pick several members, they are invited; runs next to the public session
  function roomBox(s) {
    const max = (priv().roomMax || 4) - 1, pick = S.pick && S.pick.slot === s.slotId ? S.pick.names : [];
    const names = (S.data.names || []).filter(x => x !== S.user.name).sort((a, b) => a.localeCompare(b, 'vi'));
    return `<details class="me-box private" ${pick.length ? 'open' : ''}>
      <summary><b>🔒 Or: create a private room</b></summary>
      <p class="muted small">Choose up to ${max} ${max === 1 ? 'person' : 'people'}. Only they can see and join the room – no approval needed. It runs at the same time as the public session, with its own Teams meeting. Create it at least 1 hour before the start. One room per week.</p>
      <div class="pick-list">${names.map(x => `<label class="chip"><input type="checkbox" data-act="room-pick" data-slot="${s.slotId}" value="${esc(x)}" ${pick.includes(x) ? 'checked' : ''}> ${esc(x)}</label>`).join('')}</div>
      <button class="btn private block" data-act="create-room" data-slot="${s.slotId}">Create the room and invite${pick.length ? ` (${pick.length})` : ''}</button>
    </details>`;
  }

  function slotBlock(s, H0) {
    const top = (toMin(s.start) - H0 * 60) / 60 * ROW;
    const h = (toMin(s.end) - toMin(s.start)) / 60 * ROW;
    const past = isEnded(s);
    const tw = twins(s);
    const style = `top:${top + 2}px;height:${h - 4}px` + (tw.length > 1 ? `;left:calc(${tw.indexOf(s) * 100 / tw.length}% + 2px);right:calc(${100 - (tw.indexOf(s) + 1) * 100 / tw.length}% + 2px)` : '');
    const drag = isAdmin() && !isPast(s) && !s.private ? 'drag' : '';
    const rz = drag ? '<span class="rz" aria-hidden="true"></span>' : '';
    const n = activeRegs(s.slotId).length, cap = effCap(s), lim = limitOf(s.slotId);
    const lv = level(n, cap);
    const mine = myReg(s.slotId);
    if (s.private) {
      const inv = !past && myInvite(s.slotId), who = esc(String(s.who || '').split(/\s+/).pop());
      return `<button class="slot private ${inv ? 'asked' : ''} ${past ? 'past' : ''}" style="${style}" data-act="open" data-slot="${s.slotId}" title="${esc(s.label)} · ${s.start}–${s.end} · ${esc(s.who)}${s.room ? `, ${n}/${s.capacity}` : ' + tutor'}">
      <span class="s-title">${inv ? '📩' : '🔒'} ${s.room ? 'Room' : mine ? 'Private' : who}</span><span class="s-meta">${s.room ? `${who} · 👤 ${n}` : s.start}</span></button>`;
    }
    return `<button class="slot ${lv} ${s.type === 'all' ? 'all' : ''} ${mine ? (mine.status === 'requested' ? 'asked' : 'mine') : ''} ${past ? 'past' : ''} ${drag}" style="${style}" data-act="open" data-slot="${s.slotId}"
        title="${esc(s.label)} · ${s.start}–${s.end} · ${n}/${cap} registered${n >= cap ? ' (full)' : ''}${lim ? ' · limit ' + lim.limit + ' set by ' + esc(lim.setByName) : ''}">
      <span class="s-title">${esc(s.label)}${movedBadge(s)}${joinUrl(s.slotId) ? ' <span title="Teams meeting ready">🎥</span>' : ''}${mine ? `<span class="s-badge ${effSt(mine)}">${effSt(mine) === 'approved' ? '🔒' : mine.status === 'requested' ? '⏳' : '✓'}</span>` : ''}${!past && myInvite(s.slotId) ? ' <span title="You are invited">📩</span>' : ''}${!past && privWaits(s.slotId) ? ' <span title="Private session: waiting for the tutor">🔒⏳</span>' : ''}</span>
      <span class="s-meta"><span class="s-time">${s.start}${privTwin(s) ? '' : '–' + s.end}</span>${n ? ` · <span class="s-count">👤 ${n}</span>` : ''}</span>${rz}
    </button>`;
  }

  /* ---------- modal ---------- */
  function modalView() {
    const s = slotById(S.modal);
    if (!s) return '';
    const date = slotDate(s);
    const past = isEnded(s);
    const head = `
      <header>
        <div>
          <h2>${esc(s.label)} ${s.type === 'all' ? '<span class="pill allp">All Members</span>' : ''}</h2>
          <p class="muted">${DAY_LONG[s.day]} ${dm(date)}/${date.slice(0, 4)} · ${s.start}–${s.end} (GMT+7)</p>
          ${s.moved === 'week' && s.usual ? `<p class="small moved-note">🕒 Moved this week only – usual time ${DAY_LONG[s.usual.day]} ${s.usual.start}–${s.usual.end}</p>` : s.moved ? '<p class="small moved-note">🕒 New time from this week on</p>' : ''}
        </div>
        <button class="btn icon" data-act="close" aria-label="Close">×</button>
      </header>`;
    const regs = S.data.registrations.filter(r => r.slotId === s.slotId);
    const active = regs.filter(r => r.status === 'pending' || r.status === 'approved');
    const lim = limitOf(s.slotId), manage = canManage(s.slotId);
    const n = active.length, cap = effCap(s), lv = level(n, cap);
    const mine = myReg(s.slotId);
    const locked = mine && effSt(mine) === 'approved' && !isAdmin();
    const canEdit = !past && weekOpen() && !locked;
    const people = regs.length ? regs.map(r => `
      <li class="${r.status}">
        <span class="avatar sm">${esc(String(r.name || '?').split(/\s+/).map(w => w[0]).slice(-2).join('').toUpperCase())}</span>
        <div class="who-t"><b>${esc(r.name)}${r.email === S.user.email ? ' (you)' : ''}</b>
          ${r.topic ? `<span class="topic">“${esc(r.topic)}”</span>` : '<span class="muted small">No topic yet</span>'}</div>
        <span class="chip ${stCls(effSt(r))}">${ST[effSt(r)] || r.status}</span>
        ${r.status === 'requested' && manage && !past ? `<span class="acts">
          <button class="btn xs ok" data-act="answer-req" data-accept="1" data-id="${r.id}">Accept</button>
          <button class="btn xs danger" data-act="answer-req" data-id="${r.id}">Decline</button>
        </span>` : isAdmin() ? `<span class="acts">
          ${effSt(r) !== 'approved' && r.status !== 'rejected' ? `<button class="btn xs ok" data-act="approve" data-id="${r.id}">Approve &amp; lock</button>` : ''}
          ${r.status !== 'rejected' && r.status !== 'declined' ? `<button class="btn xs danger" data-act="reject" data-id="${r.id}">Reject</button>` : ''}
        </span>` : ''}
      </li>`).join('') : '<li class="muted">Nobody has signed up yet – be the first!</li>';

    const host = hostOf(s.slotId), hostName = host ? host.name : '', needAsk = (lim && n >= cap) || (askFirst(s.slotId) && n > 0 && n < s.capacity);
    const invited = myInvite(s.slotId), pm = privMine(s.slotId);
    let me;
    if (s.private && !mine && !invited) {
      me = priv().tutor && !isAdmin() && !past && active[0] ? `<div class="me-box private"><p class="muted small">You are the tutor of this session.</p><button class="btn danger ghost" data-act="cancel-priv" data-id="${active[0].id}">Cancel this private session</button></div>` : '';
    } else if (pm && pm.status === 'requested') {
      me = `
        <div class="me-box private">
          <h4>🔒⏳ Waiting for the tutor</h4>
          <p class="muted small">You asked for a private session at this time. If the tutor does not answer 2 hours before the start, the request is declined automatically. The public session stays open for everyone else.</p>
          <button class="btn danger ghost" data-act="cancel-reg" data-priv="1" data-id="${pm.id}">Cancel request</button>
        </div>`;
    } else if (invited && !past && weekOpen()) {
      me = `
        <div class="me-box">
          <h4>📩 ${esc(invited.by)} invited you to this session</h4>
          ${n >= s.capacity ? '<p class="muted small">The session is full right now. You can join if someone cancels.</p>' : `<label>Topic you want to discuss <span class="muted small">(optional)</span>
            <textarea id="topic" maxlength="200" rows="2"></textarea></label>`}
          <div class="row">${n >= s.capacity ? '' : `<button class="btn primary" data-act="answer-inv" data-accept="1" data-id="${invited.id}">Join</button>`}
            <button class="btn ghost" data-act="answer-inv" data-id="${invited.id}">No, thanks</button></div>
        </div>`;
    } else if (mine) {
      me = `
        <div class="me-box">
          <h4>Your sign-up <span class="chip ${stCls(effSt(mine))}">${ST[effSt(mine)] || mine.status}</span></h4>
          <label>Topic you want to discuss
            <textarea id="topic" maxlength="200" rows="2" ${canEdit ? '' : 'disabled'} placeholder="e.g. ${esc(TOPIC_IDEAS[0])}">${esc(mine.topic)}</textarea></label>
          ${canEdit ? `<div class="row">
            <button class="btn primary" data-act="save-topic" data-id="${mine.id}">Save topic</button>
            <button class="btn danger ghost" data-act="cancel-reg" data-id="${mine.id}">${mine.status === 'requested' ? 'Cancel request' : 'Cancel sign-up'}</button>
          </div>` : ''}
          ${mine.status === 'requested' ? `<p class="muted small">⏳ You asked to join. ${hostName ? esc(hostName) + ' (the host) or an admin will accept or decline your request.' : 'Nobody is in this session now – cancel the request and sign up directly.'}</p>` : ''}
          ${locked ? (weekLocked() ? '<p class="muted small">🔒 This week has started, so the schedule is locked – the topic and sign-up can no longer be changed.</p>' : '<p class="muted small">🔒 The admin has approved and locked this sign-up, so it can no longer be changed. Ask an admin if you really need to change it.</p>') : (s.room && !past ? `<p class="muted small">${n < 2 ? 'Waiting for somebody to join. The Teams invite is sent after the first person joins. If you are still alone 30 minutes before the start, the room is cancelled.' : 'If you cancel, you leave the room and the others get a message.'}</p>` : s.private && !past ? '<p class="muted small">✅ The tutor accepted this session. If you cancel, the tutor gets a message.</p>' : mine.status === 'pending' && !past ? '<p class="muted small">You&rsquo;re signed up – no approval needed. You can change the topic or cancel until the admin locks the schedule.</p>' : '')}
        </div>`;
    } else if (!canEdit) {
      me = `<div class="me-box"><p class="muted">${past ? 'This session has already taken place.' : weekLocked() ? '🔒 This week has started – the schedule is locked.' : 'Registration for this week is not open yet.'}</p></div>`;
    } else if (n && regs.some(r => r.email === S.user.email && r.status === 'declined')) {
      me = '<div class="me-box"><p class="muted">Your request for this session was declined. Please pick another session.</p></div>';
    } else if (needAsk) {
      me = `
        <div class="me-box">
          <h4>Ask to join</h4>
          <p class="muted small">${lim && n >= cap ? `${esc(lim.setByName)} set a limit of ${lim.limit} for this session and it is full.` : 'The host decides who joins this session.'} Send a request – ${hostName ? esc(hostName) + ' or an admin' : 'an admin'} can let you in.</p>
          <label>Topic you want to discuss <span class="muted small">(optional)</span>
            <textarea id="topic" maxlength="200" rows="2"></textarea></label>
          <button class="btn primary block" data-act="register" data-slot="${s.slotId}">🙋 Ask to join</button>
        </div>`;
    } else if (n >= cap) {
      me = `<div class="me-box"><p class="muted">This session is full (${cap} people). Please pick another green slot.</p></div>`;
    } else {
      me = `
        <div class="me-box">
          <h4>Sign up for this session</h4>
          <label>Topic you want to discuss <span class="muted small">(optional, max 200 characters)</span>
            <textarea id="topic" maxlength="200" rows="2" placeholder="e.g. ${esc(TOPIC_IDEAS[Math.floor(Math.random() * TOPIC_IDEAS.length)])}"></textarea></label>
          <div class="ideas">${TOPIC_IDEAS.map(t => `<button class="chip idea" data-act="idea">${esc(t)}</button>`).join('')}</div>
          <button class="btn primary block" data-act="register" data-slot="${s.slotId}">Sign up (${n + 1}/${cap})</button>
        </div>`;
    }

    if (!s.private && !mine && priv().ask.includes(s.slotId)) me += `
        <div class="me-box private">
          <h4>🔒 Or: private session with the tutor</h4>
          <p class="muted small">Only you and the tutor, at the same time as the public session. Ask at least 1 day before; the tutor has to accept first.${me.includes('id="topic"') ? ' Your topic above is sent too.' : ''} One private session per week.</p>
          <button class="btn private block" data-act="ask-priv" data-slot="${s.slotId}">Ask the tutor for a private session</button>
        </div>`;
    if (!s.private && !mine && !(pm && pm.status === 'requested') && (priv().rooms || []).includes(s.slotId)) me += roomBox(s);
    return wrapModal(`${head}
      ${s.private ? `<p class="priv-note">🔒 ${s.room ? `${esc(s.who)}&rsquo;s private room. Other members can&rsquo;t see or join it.` : `${esc(s.who)} + tutor. Other members can&rsquo;t see or join this session.`}</p>` : ''}<div class="cap ${lv}" ${s.private && !s.room ? 'hidden' : ''}><div class="bar"><i style="width:${Math.min(100, n / cap * 100)}%"></i></div><b>${n}/${cap}</b> signed up${lim ? ` · limit ${lim.limit} set by ${esc(lim.setByName)}` : ''}${regs.some(r => r.status === 'requested') ? ` · ${regs.filter(r => r.status === 'requested').length} asking to join` : ''}</div>
      ${manage && !s.private && !past && s.type !== 'all' && (lim || active.length) ? `<div class="limit-row small">
        <label>Seat limit <input id="limit-n" type="number" min="1" max="${s.capacity}" value="${lim ? lim.limit : ''}" placeholder="${s.capacity}"></label>
        <button class="btn xs" data-act="set-limit" data-slot="${s.slotId}">Set limit</button>
        ${lim ? `<button class="btn xs ghost" data-act="set-limit" data-clear="1" data-slot="${s.slotId}">Remove limit</button>` : ''}
        <span class="muted">${isAdmin() ? 'Limit the seats this week – others then have to ask to join.' : 'You signed up first, so you can limit how many join – others then have to ask.'}</span></div>` : ''}
      ${manage && (!s.private || s.room) && !past && weekOpen() && s.type !== 'all' ? hostBox(s, active) : ''}
      <h4>Members & topics</h4>
      <ul class="people">${people}</ul>
      ${addMemberBox(s, past, active)}
      ${isAdmin() && !weekLocked() && regs.some(r => r.status === 'pending') ? `<div class="admin-row"><button class="btn ok" data-act="approve-slot" data-slot="${s.slotId}">Approve &amp; lock all</button></div>` : ''}
      ${joinBox(s)}${myFbBox(s)}${meetingTools(s, past)}
      ${me}
      ${timeEditor(s, past)}`);
  }

  /* Latest successful invite send per session (history keeps every send) */
  function lastSent(slotId) {
    let last;
    (S.data.meetings || []).filter(m => m.slotId === slotId).forEach(m => { if (m.status === 'reset') last = undefined; else if (m.status !== 'failed') last = m; });
    return last;
  }
  function inviteeNames(list) {
    const by = {};
    (S.data.members || []).forEach(m => { [m.invite, m.email].filter(Boolean).forEach(e => { by[String(e).toLowerCase()] = m.name; }); });
    return String(list || '').split(/[;,]/).map(e => e.trim()).filter(Boolean).map(e => by[e.toLowerCase()] || e);
  }
  function sendHistory(slotId) {
    const list = (S.data.meetings || []).filter(m => !slotId || m.slotId === slotId).slice().reverse();
    if (!list.length) return '';
    const label = id => (slotById(id) || {}).label || id;
    const st = m => m.status === 'reset' ? '<span class="chip">↺ Reset</span>' : m.status === 'failed' ? '<span class="chip rejected">✗ Failed</span>' : m.status === 'resent' ? '<span class="chip pending">↻ Sent again</span>' : '<span class="chip approved">✓ Sent</span>';
    return `
      <details class="send-hist">
        <summary>📜 Send history (${list.length})</summary>
        <p class="muted small">✓ Sent = the Power Automate flow accepted it. If a meeting does not show up in Teams, open the flow's run history in Power Automate to see why.</p>
        <div class="table-wrap"><table>
          <thead><tr><th>When</th>${slotId ? '' : '<th>Session</th>'}<th>By</th><th>Result</th><th>Sent to</th></tr></thead>
          <tbody>${list.map(m => {
            const names = m.status === 'reset' ? [] : inviteeNames(m.attendees);
            return `<tr><td class="nowrap">${esc(m.sentAt)}</td>${slotId ? '' : `<td class="nowrap">${esc(label(m.slotId))}<br><small class="muted">${esc(m.start)}–${esc(m.end)}</small></td>`}<td>${esc(m.sentBy)}</td><td>${st(m)}${m.note ? `<br><small class="muted">${esc(m.note)}</small>` : ''}</td><td>${m.status === 'reset' ? '<span class="muted">Marked as not sent</span>' : `<b>${names.length}</b>: ${names.map(esc).join(', ')}`}</td></tr>`;
          }).join('')}</tbody></table></div>
      </details>`;
  }

  /* Admin tab: Teams meetings for every session of the week shown */
  function meetingsSection() {
    const d = S.data;
    const list = d.slots.slice().sort((a, b) => (DAYS.indexOf(a.day) - DAYS.indexOf(b.day)) || (toMin(a.start) - toMin(b.start)));
    const upcoming = list.filter(s => !isEnded(s) && attendees(s).length);
    const sentBy = {};
    list.forEach(s => { const m = lastSent(s.slotId); if (m) sentBy[s.slotId] = m; });
    const toSend = upcoming.filter(s => !sentBy[s.slotId]);
    const rows = list.map(s => {
      const past = isEnded(s), emails = attendees(s), sent = sentBy[s.slotId];
      const jl = joinUrl(s.slotId);
      const status = (jl ? `<a class="btn xs primary" href="${esc(jl)}" target="_blank" rel="noopener">🎥 Join</a> ` : '') + (sent ? `<span class="chip approved" title="Sent ${esc(sent.sentAt)} by ${esc(sent.sentBy)} to: ${esc(inviteeNames(sent.attendees).join(', '))}">✓ Invite sent ${esc(String(sent.sentAt).slice(8, 10) + '/' + String(sent.sentAt).slice(5, 7) + ' ' + String(sent.sentAt).slice(11, 16))}</span>${sent.start && sent.start !== s.start ? ' <span class="chip warn">time changed</span>' : ''}` : '');
      const who = activeRegs(s.slotId).map(r => esc(r.name)).join(', ');
      return `
        <tr class="${past ? 'muted' : ''}">
          <td><b>${esc(s.label)}</b><br><small class="muted">${DAY_LONG[s.day]} ${dm(slotDate(s))} · ${s.start}–${s.end}</small></td>
          <td class="num">${activeRegs(s.slotId).length}/${s.capacity}</td>
          <td>${who || '<span class="muted">Nobody yet</span>'}</td>
          <td class="nowrap">${status} ${past ? '<span class="muted small">Already took place</span>' : emails.length ? `
            <button class="btn xs ok" data-act="send-meetings" data-slot="${s.slotId}">🤖 ${sent ? 'Send again' : 'Send invite'}</button>
            ${sent ? `<button class="btn xs" data-act="reset-meetings" data-slot="${s.slotId}" title="Mark as not sent (history is kept)">↺ Reset</button>` : ''}
            <a class="btn xs primary" href="${esc(teamsLink(s, emails))}" target="_blank" rel="noopener">📅 Open in Teams</a>
            <button class="btn xs" data-act="copy-emails" data-slot="${s.slotId}">📋 Emails</button>` : '<span class="muted small">Nothing to invite</span>'}</td>
        </tr>`;
    }).join('');
    return `
    <section class="card">
      <div class="sec-head">
        <div><h3>📅 Teams meetings – week ${dm(d.weekStart)} – ${dm(addDays(d.weekStart, 6))}</h3>
          <p class="muted small"><b>🤖 Send</b> creates the Teams meetings and sends the invites automatically (via the Power Automate flow in <code>Config → MEETING_FLOW_URL</code>); sessions already sent or already over are skipped. Sending never locks sign-ups: members can still sign up or cancel until the session ends, and the invite is updated for them. <b>📅 Open in Teams</b> opens a pre-filled meeting form instead. Use the arrows at the top to pick another week.</p></div>
        <div class="row">
          <a class="btn ghost" href="${esc(teamsLink(Object.assign({}, list.find(s => !isPast(s)) || list[0] || {}, { label: 'TEST meeting (no attendees)' }), []))}" target="_blank" rel="noopener" title="Opens a Teams meeting form with nobody invited – just to check that it works">🧪 Test (no attendees)</a>
          <button class="btn" data-act="copy-week-emails" ${upcoming.length ? '' : 'disabled'}>📋 All emails this week</button>
          <button class="btn" data-act="open-week-meetings" ${upcoming.length ? '' : 'disabled'}>📅 Open all ${upcoming.length} in Teams</button>
          <button class="btn ok" data-act="send-meetings" ${toSend.length ? '' : 'disabled'}>🤖 Send all invitations this week (${toSend.length})</button>
          ${Object.keys(sentBy).length ? `<button class="btn ghost" data-act="reset-meetings" title="Mark every session of this week as not sent (history is kept)">↺ Reset week</button>` : ''}
        </div>
      </div>
      <div class="table-wrap"><table class="meet-tbl">
        <thead><tr><th>Session</th><th>Size</th><th>Who</th><th></th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      ${sendHistory()}
    </section>`;
  }

  /* Teams join link (written back by the Power Automate flow) */
  const joinUrl = slotId => ((S.data && S.data.meetingLinks) || {})[slotId] || '';
  function joinBox(s) {
    const url = joinUrl(s.slotId);
    if (!url) return '';
    return `<div class="join-row"><a class="btn primary" href="${esc(url)}" target="_blank" rel="noopener">🎥 Join Teams meeting</a>
      <button class="btn sm" data-act="copy-join" data-slot="${s.slotId}">🔗 Copy link</button></div>`;
  }

  /* Tutor/admin: invite the people who signed up to a Teams meeting */
  function attendees(s) {
    const invite = email => (S.data.members.find(m => m.email === email) || {}).invite || email;
    const list = activeRegs(s.slotId).map(r => invite(r.email));
    return [...new Set(list.filter(Boolean))];
  }

  function teamsLink(s, emails) {
    const date = slotDate(s);
    const at = hm => hm === '24:00' ? `${addDays(date, 1)}T00:00:00+07:00` : `${date}T${hm}:00+07:00`;
    const topics = activeRegs(s.slotId).map(r => `- ${r.name}${r.topic ? ': ' + r.topic : ''}`);
    const q = {
      subject: `${CFG.CLUB_NAME || 'English Club'} – ${s.label}`,
      startTime: at(s.start),
      endTime: at(s.end),
      content: `${s.label} · ${DAY_LONG[s.day]} ${dm(date)} · ${s.start}–${s.end} (GMT+7)` + (topics.length ? `\n\nTopics:\n${topics.join('\n')}` : ''),
      attendees: emails.join(','),
    };
    return 'https://teams.microsoft.com/l/meeting/new?' + Object.keys(q).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
  }

  // Tutor: add a member to a session that hasn't started yet – also after the week is locked.
  // The sign-up is locked right away; if the invite was already sent, the Teams meeting is updated for them.
  function addMemberBox(s, past, active) {
    if (!isAdmin() || past || s.private) return '';
    const inSlot = new Set(active.map(r => r.email));
    const opts = (S.data.members || []).filter(m => !inSlot.has(m.email)).sort((a, b) => a.name.localeCompare(b.name));
    if (!opts.length) return '';
    const sent = lastSent(s.slotId);
    return `<div class="admin-row add-member"><div class="row">
        <select id="add-member" aria-label="Member to add"><option value="">➕ Add a member…</option>${opts.map(m => `<option value="${esc(m.email)}">${esc(m.name)}</option>`).join('')}</select>
        <button class="btn ok sm" data-act="add-member" data-slot="${s.slotId}">Add &amp; lock</button></div>
        <p class="muted small">${sent ? 'The invite for this session was already sent – the person you add gets the Teams invite for the same meeting. Reject does not change the Teams meeting.' : 'The person you add is included when the invite is sent.'}</p></div>`;
  }

  function meetingTools(s, past) {
    if (!isAdmin() || past) return '';
    const emails = attendees(s);
    if (!emails.length) return '<div class="admin-row meet-row"><p class="muted small">📅 Nobody has signed up yet – nothing to invite.</p></div>';
    const sent = lastSent(s.slotId);
    return `
      <div class="admin-row meet-row">
        <div class="row">
          ${sent ? `<span class="chip approved" title="Sent ${esc(sent.sentAt)} by ${esc(sent.sentBy)}">✓ Invite sent</span><button class="btn sm" data-act="reset-meetings" data-slot="${s.slotId}" title="Mark as not sent (history is kept)">↺ Reset</button>` : ''}
          <button class="btn ok sm" data-act="send-meetings" data-slot="${s.slotId}">🤖 ${sent ? 'Send again' : 'Send invite automatically'}</button>
          <a class="btn sm" href="${esc(teamsLink(s, emails))}" target="_blank" rel="noopener">📅 Open in Teams</a>
          <button class="btn sm" data-act="copy-emails" data-slot="${s.slotId}">📋 Copy emails (${emails.length})</button>
        </div>
        <p class="muted small"><b>🤖</b> creates the Teams meeting and sends the invite for you · <b>📅</b> only opens a pre-filled form in Teams. Invitees: ${emails.map(esc).join('; ')}</p>
        ${sent ? `<p class="small">✓ Last sent <b>${esc(sent.sentAt)}</b> by ${esc(sent.sentBy)} to: ${inviteeNames(sent.attendees).map(esc).join(', ')}</p>` : ''}
        ${sendHistory(s.slotId)}
      </div>`;
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) { /* fall back below */ }
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    ta.remove();
    return ok;
  }

  /* Tutor/admin: change a session's day & time (same as drag & drop, also works on mobile) */
  function timeEditor(s, past) {
    if (!isAdmin() || past || s.private) return '';
    return `
      <details class="me-box time-edit">
        <summary><b>🕒 Change day &amp; time</b> <span class="muted small">(tutor / admin)</span></summary>
        <div class="row tm-row">
          <select id="mv-day">${DAYS.map((d, i) => `<option value="${d}" ${d === s.day ? 'selected' : ''}>${DAY_LONG[d]} ${dm(addDays(S.data.weekStart, i))}</option>`).join('')}</select>
          <input id="mv-start" type="time" step="300" value="${s.start}"> – <input id="mv-end" type="time" step="300" value="${s.end}">
        </div>
        <div class="row">
          <button class="btn primary sm" data-act="move-save" data-slot="${s.slotId}" data-scope="week">Only this week</button>
          <button class="btn sm" data-act="move-save" data-slot="${s.slotId}" data-scope="from">This &amp; following weeks</button>
          ${s.moved === 'week' ? `<button class="btn ghost sm" data-act="move-reset" data-slot="${s.slotId}">Back to usual time</button>` : ''}
        </div>
        <p class="muted small">Members keep their sign-ups. Past weeks are not changed.</p>
      </details>
      <details class="me-box time-edit">
        <summary><b>🗑 Remove this session</b> <span class="muted small">(tutor / admin)</span></summary>
        <p class="small">${(() => { const n = activeRegs(s.slotId).length; return n ? `<b>${n}</b> sign-up(s) this week will be cancelled.` : 'Nobody has signed up this week.'; })()} You can restore it later from the Admin tab.</p>
        <div class="row">
          <button class="btn danger sm" data-act="slot-remove" data-slot="${s.slotId}" data-scope="week">Only this week</button>
          <button class="btn danger ghost sm" data-act="slot-remove" data-slot="${s.slotId}" data-scope="from">This &amp; following weeks</button>
        </div>
        <p class="muted small">Past weeks are not changed.</p>
      </details>`;
  }

  /* Confirm dialog after a drag & drop */
  function moveView() {
    const m = S.move, s = slotById(m.slotId);
    if (!s) return '';
    const fmt = (day, a, b) => `${DAY_LONG[day]} ${dm(addDays(S.data.weekStart, DAYS.indexOf(day)))} · ${a}–${b}`;
    const people = activeRegs(s.slotId).map(r => r.name);
    return wrapModal(`
      <header>
        <div><h2>Move ${esc(s.label)}?</h2><p class="muted">Week ${dm(S.data.weekStart)} – ${dm(addDays(S.data.weekStart, 6))}</p></div>
        <button class="btn icon" data-act="close" aria-label="Close">×</button>
      </header>
      <div class="move-ft">
        <div><small>From</small><b>${fmt(s.day, s.start, s.end)}</b></div>
        <span class="arrow">→</span>
        <div class="to"><small>To</small><b>${fmt(m.day, m.start, m.end)}</b></div>
      </div>
      ${`<p class="small">${people.length ? `<b>${people.length}</b> signed up (${people.map(esc).join(', ')}) – they keep their spot.` : 'Nobody has signed up yet.'}</p>`}
      <div class="row move-btns">
        <button class="btn primary" data-act="move-confirm" data-scope="week">Only this week</button>
        <button class="btn" data-act="move-confirm" data-scope="from">This &amp; following weeks</button>
        <button class="btn ghost" data-act="close">Cancel</button>
      </div>
      <p class="muted small">Past weeks are never changed. The Teams group chat gets a notice (if set up).</p>`);
  }

  const wrapModal = inner => `<div class="modal-bg" data-act="close-bg"><div class="modal" role="dialog" aria-modal="true">${inner}</div></div>`;

  /* ---------- admin ---------- */
  function adminView() {
    const d = S.data;
    const min = d.config.MIN_PER_WEEK;
    const smallIds = smallSlotIds();
    const pending = d.registrations.filter(r => r.status === 'pending' && !weekLocked())
      .map(r => ({ r, s: slotById(r.slotId) })).filter(x => x.s)
      .sort((a, b) => (DAYS.indexOf(a.s.day) - DAYS.indexOf(b.s.day)) || (toMin(a.s.start) - toMin(b.s.start)));
    const counts = {};
    d.registrations.forEach(r => { if (smallIds.includes(r.slotId) && (r.status === 'pending' || r.status === 'approved')) counts[r.email] = (counts[r.email] || 0) + 1; });
    const below = d.members.filter(m => (counts[m.email] || 0) < min);

    const pendingRows = pending.length ? pending.map(({ r, s }) => `
      <tr>
        <td><input type="checkbox" class="pick" value="${r.id}"></td>
        <td><b>${esc(s.label)}</b><br><small class="muted">${s.day} ${dm(slotDate(s))} · ${s.start}–${s.end}</small></td>
        <td>${esc(r.name)}</td>
        <td>${r.topic ? esc(r.topic) : '<span class="muted">—</span>'}</td>
        <td>${activeRegs(s.slotId).length}/${s.capacity}</td>
        <td class="nowrap"><button class="btn xs ok" data-act="approve" data-id="${r.id}">Approve &amp; lock</button>
          <button class="btn xs danger" data-act="reject" data-id="${r.id}">Reject</button></td>
      </tr>`).join('') : `<tr><td colspan="6" class="muted center">${weekLocked() ? '🔒 This week has started – all sign-ups are locked automatically.' : 'Everything is locked 🎉'}</td></tr>`;

    const removed = (d.removedSlots || []).slice().sort((a, b) => (DAYS.indexOf(a.day) - DAYS.indexOf(b.day)) || (toMin(a.start) - toMin(b.start)));
    const removedSec = `
    <section class="card">
      <h3>Removed sessions this week (${removed.length})</h3>
      <p class="muted small">To remove a session, open it in the calendar and choose <b>🗑 Remove this session</b>. Removed sessions are hidden from members.</p>
      ${removed.length ? `<ul class="removed">${removed.map(s => `
        <li><div><b>${esc(s.label)}</b> <small class="muted">${DAY_LONG[s.day]} ${dm(slotDate(s))} · ${s.start}–${s.end} · ${s.off === 'week' ? 'only this week' : 'from an earlier week on'}</small></div>
          <div class="row">${s.off === 'week'
            ? `<button class="btn xs ok" data-act="slot-restore" data-slot="${s.slotId}" data-scope="week">Restore</button>`
            : `<button class="btn xs ok" data-act="slot-restore" data-slot="${s.slotId}" data-scope="week">Restore this week</button>
               <button class="btn xs" data-act="slot-restore" data-slot="${s.slotId}" data-scope="from">Restore from this week on</button>`}</div></li>`).join('')}</ul>` : '<p class="muted">None – every session takes place this week.</p>'}
    </section>`;

    return `
    <section class="card">
      <div class="sec-head">
        <div><h3>Not locked yet (${pending.length})</h3>
          <p class="muted small">Sign-ups count right away – no approval needed. Approve before the week starts to lock the schedule: locked sign-ups can no longer be cancelled or edited by members. Saved to the <code>Registrations</code> sheet.</p></div>
        <div class="row">
          <button class="btn" data-act="approve-selected">Lock selected</button>
          <button class="btn ok" data-act="approve-all" ${pending.length ? '' : 'disabled'}>Approve &amp; lock all</button>
        </div>
      </div>
      <div class="table-wrap"><table class="pend">
        <thead><tr><th><input type="checkbox" data-act="pick-all"></th><th>Session</th><th>Member</th><th>Topic</th><th>Size</th><th></th></tr></thead>
        <tbody>${pendingRows}</tbody>
      </table></div>
    </section>

      <section class="card">
        <h3>Fewer than ${min} sessions this week (${below.length}/${d.members.length})</h3>
        <div class="chips">${below.length ? below.map(m => `<span class="chip warn">${esc(m.name)} · ${counts[m.email] || 0}</span>`).join('') : '<span class="muted">Everyone has enough 👏</span>'}</div>
      </section>

    ${meetingsSection()}
    ${removedSec}
    ${attendanceSection()}
    ${feedbackSection()}
    ${progressSection()}
    ${weekReportSection()}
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
        : d.registrations.filter(r => r.slotId === s.slotId && (r.status === 'approved' || r.status === 'pending')).map(r => ({ email: r.email, name: r.name }));
      d.attendance.filter(a => a.slotId === s.slotId && !people.some(p => p.email === a.email)).forEach(a => people.push({ email: a.email, name: a.name, extra: true }));
    }
    const rows = people.length ? people.map(p => {
      const a = d.attendance.find(x => x.slotId === s.slotId && x.email === p.email);
      return `<tr>
        <td>${esc(p.name)}${p.extra ? ' <span class="chip">not signed up</span>' : ''}</td>
        <td>${a && a.minutes !== '' && a.minutes != null ? a.minutes + ' min' : '—'}</td>
        <td>${a ? esc(a.source) : '—'}</td>
        <td><label class="switch"><input type="checkbox" data-act="att" data-email="${esc(p.email)}" ${a && a.present ? 'checked' : ''}><span></span></label></td>
      </tr>`;
    }).join('') : '<tr><td colspan="4" class="muted center">Nobody signed up for this session.</td></tr>';
    return `
    <section class="card">
      <div class="sec-head">
        <div><h3>Attendance</h3><p class="muted small">Tick each person by hand, click <b>Get from Teams</b> (who joined the call, after the meeting), or import an attendance file (.csv) – e.g. the <i>Attendance report</i> downloaded from Teams.</p></div>
        <div class="row">
          <select data-act="att-slot">${slots.map(x => `<option value="${x.slotId}" ${x.slotId === S.attSlot ? 'selected' : ''}>${esc(x.label)} · ${x.day} ${dm(slotDate(x))} ${x.start}</option>`).join('')}</select>
          ${s && d.meetingLinks && d.meetingLinks[s.slotId] && isPast(s) ? '<button class="btn" data-act="att-teams">Get from Teams</button>' : ''}
          <label class="btn">Import CSV<input type="file" accept=".csv,.txt,text/csv" data-act="csv" hidden></label>
        </div>
      </div>
      ${teamsAttView(s)}
      <div class="table-wrap"><table>
        <thead><tr><th>Member</th><th>Duration</th><th>Source</th><th>Present</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </section>`;
  }

  // Result of "Get from Teams" for the picked session: who joined the call (no minutes). Nothing is saved until Apply.
  function teamsAttView(s) {
    const t = S.teamsAtt;
    if (!s || !t || t.slotId !== s.slotId || t.week !== S.data.weekStart) return '';
    if (t.waiting) return '<p class="small muted">⏳ Asking Teams who joined the call… (this takes up to a minute)</p>';
    if (!t.calls) return '<p class="small muted">Teams has no finished call for this meeting yet. Try again after the meeting has ended.</p>';
    return `<div class="fb-card"><h4>Teams: ${t.present.length} joined the call</h4>
      <p class="small">${t.present.length ? t.present.map(x => esc(x.name)).join(', ') : 'Nobody from the member list joined.'}</p>
      ${t.unknown.length ? `<p class="small muted">Not in the member list (ignored): ${t.unknown.map(esc).join(', ')}</p>` : ''}
      <p class="small muted">Apply marks these people present and everyone else signed up for this session absent. Teams does not give minutes, so the ${'≥'} minutes rule is not used.</p>
      <div class="row"><button class="btn primary" data-act="att-teams-apply">Apply</button> <button class="btn" data-act="att-teams-close">Cancel</button></div></div>`;
  }

  // "Process" in Session report: the backend gets attendance + transcript and Claude writes the report.
  const PROC_TEXT = { new: 'Starting…', fetching: 'Getting the attendance and transcript from Teams…', writing: 'Claude is writing the report…', written: 'Checking the report…', sending: 'Sending the notes in Teams…' };
  /* Always visible: what happens by itself for this session, and the button to start it now */
  function autoBox(s, list) {
    const auto = S.data.auto || { mode: 'false', rows: [] };
    const row = auto.rows.find(r => r.slotId === s.slotId) || {};
    const mine = S.proc && S.proc.slotId === s.slotId && S.proc.week === S.data.weekStart;
    const ended = slotDate(s) + 'T' + s.end <= nowStr();
    const has = list.length || (S.data.reports || []).some(r => r.slotId === s.slotId);
    const running = mine ? S.proc.status : PROC_TEXT[row.status] && (!has || row.status === 'sending') ? row.status : '';
    const mode = auto.mode === 'true' ? 'Automatic: ON – about 15 minutes after each meeting ends the report is made, published and sent in Teams to everyone who spoke.'
      : auto.mode === 'draft' ? 'Automatic: DRAFTS ONLY – about 15 minutes after each meeting ends the report is made and saved here. Nothing is sent.'
      : 'Automatic: OFF – click the button after the session.';
    const absent = isNoShow(s);
    const now = running ? '⏳ ' + PROC_TEXT[running] + ' You can close this page – it continues by itself.'
      : absent ? '🚫 Nobody joined: no transcript 2 hours after the session ended, so everyone who signed up is marked absent. If that is wrong, correct the attendance by hand or click the button to check again.'
      : has ? '✓ This session already has a report.'
      : !ended ? `🕒 You can create the report after the session ends (${s.day} ${dm(slotDate(s))} ${s.end}).`
      : row.status === 'failed' || row.status === 'skipped' ? '⚠️ No report: ' + (row.note || row.status) + '. Click the button to try again.'
      : 'This session has no report yet.';
    return `<div class="rep-sum"><h4>⚙️ Create report from Teams</h4>
        <p class="small" role="status">${esc(now)}</p>
        <div class="row"><button class="btn primary" data-act="fb-process" ${S.proc || !canProcess(s, list) ? 'disabled' : ''}>⚙️ ${mine ? 'Creating…' : 'Check & create report'}</button></div>
        <p class="muted small">${mode}</p></div>`;
  }
  // Marked absent automatically (and the tutor has not changed the summary): can be checked again
  const isNoShow = s => ((S.data.auto || { rows: [] }).rows.find(r => r.slotId === s.slotId) || {}).status === 'absent' && (S.data.reports || []).some(r => r.slotId === s.slotId && r.updatedBy === 'Auto report');
  const canProcess = (s, list) => s.slotId && slotDate(s) + 'T' + s.end <= nowStr() && !list.length && (isNoShow(s) || !(S.data.reports || []).some(r => r.slotId === s.slotId));
  async function processReport() {
    const slotId = S.fbSlot, week = S.data.weekStart;
    S.proc = { slotId, week, status: 'new' };
    render();
    let r = null;
    try {
      r = await api('processReport', { weekStart: week, slotId, start: true });
      for (let i = 0; i < 40 && r.open; i++) {
        if (S.proc.status !== r.status) { S.proc.status = r.status; if (!document.activeElement || !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) render(); }
        await new Promise(ok => setTimeout(ok, 20000));
        if (!S.user) return;
        r = await api('processReport', { weekStart: week, slotId });
      }
      if (r.week && S.data && S.data.weekStart === week) { S.data = r.week; keepWeek(); }
      if (r.open) toast('Still working – check again in about 15 minutes', 'warn');
      else if (r.status === 'absent') toast(r.note, 'warn');
      else toast(r.status === 'done' ? (r.note || 'Report ready') : 'No report: ' + (r.note || r.status), r.status === 'done' ? 'ok' : 'err');
    } catch (e) { handleErr(e); } finally { S.proc = null; render(); }
  }

  async function getTeamsAttendance() {
    const slotId = S.attSlot, week = S.data.weekStart;
    S.teamsAtt = { slotId, week, waiting: true };
    try {
      setBusy(true); render();
      const req = await api('fetchTeamsAttendance', { weekStart: week, slotId });
      for (let i = 0; i < 24; i++) {
        await new Promise(r => setTimeout(r, 5000));
        const r = await api('teamsAttendancePreview', { weekStart: week, slotId, since: req.requestedAt });
        if (r.found) { S.teamsAtt = Object.assign({ slotId, week }, r); return; }
      }
      S.teamsAtt = null;
      toast('Teams did not answer in time – check the flow "English Club – Get attendance" in Power Automate', 'err');
    } catch (e) { S.teamsAtt = null; handleErr(e); } finally { setBusy(false); render(); }
  }

  function weekReportSection() {
    const w = S.repWeek || mondayOf(nowStr().slice(0, 10));
    const wr = S.weekRep && S.weekRep.weekStart === w ? S.weekRep : null;
    const min = wr ? wr.min : S.data.config.MIN_PER_WEEK;
    const medal = k => k === 1 ? '🥇' : k === 2 ? '🥈' : k === 3 ? '🥉' : '#' + k;
    const sum = k => wr.rows.reduce((t, r) => t + r[k], 0);
    const rows = wr ? wr.rows.map(r => `
      <tr class="${r.n < min ? 'below' : ''}">
        <td class="num">${r.rank ? medal(r.rank) : '–'}</td>
        <td><b>${esc(r.name)}</b><br><small class="muted">${esc(r.team || '')}</small></td>
        <td class="num">${r.n}</td>
        <td class="num">${r.attended || '<span class="muted">0</span>'}</td>
        <td class="num">${r.absent ? `<span class="rate bad">${r.absent}</span>` : '<span class="muted">0</span>'}</td>
        <td class="num">${r.unchecked || '<span class="muted">0</span>'}</td>
        <td class="num">${r.upcoming || '<span class="muted">0</span>'}</td>
        <td>${r.n >= min ? '<span class="rate good">✓</span>' : `<span class="rate bad">⚠️ ${r.n}/${min}</span>`}</td>
      </tr>`).join('') : '';
    return `
    <section class="card">
      <div class="sec-head">
        <div><h3>Weekly report</h3>
          <p class="muted small">Who signed up for how many small-group sessions in a week, who attended and who was absent. Pick any day of the week.</p></div>
        <div class="row">
          <input type="date" value="${w}" data-act="rep-week" title="Any day of the week">
          <button class="btn" data-act="load-week-rep">Generate report</button>
          ${wr ? '<button class="btn ghost" data-act="export-week-rep">Export CSV</button>' : ''}
          <button class="btn ok" data-act="send-week">📤 Send to Teams</button>
          <button class="btn ghost" data-act="test-teams" title="Send a short test message to check the Teams connection">🔔 Test Teams</button>
        </div>
      </div>
      ${wr ? `<p class="small">Week <b>${dm(w)} – ${dm(addDays(w, 6))}</b>: ${wr.rows.filter(r => r.n).length}/${wr.rows.length} members signed up · ${sum('n')} sign-ups · ${sum('attended')} attended · ${sum('absent')} absent · <b>${wr.rows.filter(r => r.n < min).length}</b> below ${min} sessions</p>
      <div class="table-wrap"><table class="review week-rep">
        <thead><tr><th>#</th><th>Member</th><th>Sessions</th><th>Attended</th><th>Absent</th><th>Not checked</th><th>Upcoming</th><th>≥${min} / week</th></tr></thead>
        <tbody>${rows}</tbody></table></div>` : '<p class="muted">Pick a week and click “Generate report”.</p>'}
    </section>`;
  }

  function exportWeekReport() {
    const wr = S.weekRep;
    const head = ['weekStart', 'rank', 'email', 'name', 'team', 'n', 'attended', 'absent', 'unchecked', 'upcoming'];
    const csv = [head.join(',').replace(',n,', ',sessions,')].concat(wr.rows.map(r => head.map(h => `"${String(h === 'weekStart' ? wr.weekStart : r[h] == null ? '' : r[h]).replace(/"/g, '""')}"`).join(','))).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = `english-club-week-${wr.weekStart}.csv`;
    a.click();
  }

  function reviewSection() {
    const rv = S.review && S.review.month === S.month ? S.review : null;
    const rows = rv ? rv.rows.map((r, i) => `
      <tr>
        <td><b>${esc(r.name)}</b><br><small class="muted">${esc(r.team || '')}</small></td>
        <td class="num">${r.registered}</td>
        <td class="num">${r.approved}</td>
        <td class="num">${r.attended}</td>
        <td class="num"><span class="rate ${r.attendanceRate >= 90 ? 'good' : r.attendanceRate >= 70 ? 'mid' : 'bad'}">${r.attendanceRate}%</span></td>
        <td class="num">${r.weeksMetTarget}/${r.weeks}</td>
        <td><select data-i="${i}" data-f="rating">
          <option value="">–</option>${[5, 4, 3, 2, 1].map(v => `<option ${String(r.rating) === String(v) ? 'selected' : ''}>${v}</option>`).join('')}
        </select></td>
        <td><input data-i="${i}" data-f="comment" value="${esc(r.comment)}" placeholder="Comment…"></td>
      </tr>`).join('') : '';
    return `
    <section class="card">
      <div class="sec-head">
        <div><h3>Monthly review</h3>
          <p class="muted small">Figures come from sign-ups + attendance. The admin gives a score (1–5) and a comment, then clicks Save to write them to the <code>MonthlyReview</code> sheet. Target: attendance ≥ 90%.</p></div>
        <div class="row">
          <input type="month" value="${S.month}" data-act="month">
          <button class="btn" data-act="load-review">Generate report</button>
          ${rv ? '<button class="btn ghost" data-act="export-review">Export CSV</button><button class="btn primary" data-act="save-review">Save review</button>' : ''}
          <button class="btn ok" data-act="send-review">📤 Send to Teams</button>
        </div>
      </div>
      <label class="small muted send-opt"><input type="checkbox" id="rv-comments"> Include comments when sending to Teams</label>
      ${rv ? `<div class="table-wrap"><table class="review">
        <thead><tr><th>Member</th><th>Signed up</th><th>Locked</th><th>Attended</th><th>Attendance</th><th>Weeks ≥${S.data.config.MIN_PER_WEEK}</th><th>Score</th><th>Comment</th></tr></thead>
        <tbody>${rows}</tbody></table></div>` : '<p class="muted">Pick a month and click “Generate report”.</p>'}
    </section>`;
  }

  /* ---------- Attendance CSV ---------- */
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
      // The Participants table has total duration – take the max to avoid double counting with the activities table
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
    const ms = ['warn', 'err', 'party'].includes(type) ? 6000 : 3000;
    setTimeout(() => el.classList.add('out'), ms);
    setTimeout(() => el.remove(), ms + 500);
  }

  /* ---------- weekly progress (Sunday review) ---------- */
  function progressSection() {
    const d = S.data;
    const isSun = nowStr().slice(0, 10) === addDays(d.weekStart, 6);
    const P = S.prog && S.prog.weekStart === d.weekStart ? S.prog : null;
    const head = `
      <div class="sec-head">
        <div><h3>📊 Weekly progress</h3><p class="muted small">End of the week (Sunday): for each member, the sessions they joined, the notes from this week next to last week's focus, and a short week-in-review note – what got better and what to focus on next week. No scores or rankings. Send each note in Teams when it looks right.</p></div>
        <div class="row"><button class="btn ${isSun ? 'primary' : ''}" data-act="prog-load">${P ? '↻ Refresh' : '📊 Open weekly progress'}</button></div>
      </div>`;
    if (!P) return `<section class="card">${head}</section>`;
    const lbl = id => (slotById(id) || {}).label || id;
    const people = P.people.slice().sort((a, b) => a.name.localeCompare(b.name));
    const notes = people.map(p => p.weeks[0].note).filter(Boolean);
    const unsent = notes.filter(n => !n.sentAt).map(n => n.id);
    const ta = (n, k) => `<textarea rows="3" data-pg="${n.id}" data-k="${k}" placeholder="One point per line">${esc((n[k] || []).join('\n'))}</textarea>`;
    const rows = people.map(p => {
      const [cur, prev] = p.weeks;
      const n = cur.note;
      const lastFocus = prev && prev.note ? prev.note.focus : [];
      const lastImprove = prev ? prev.feedback.flatMap(f => f.improve) : [];
      const trend = p.weeks.map(w => `<span class="tw" title="Week ${dm(w.weekStart)}: joined ${w.present.length} of ${w.signedUp.length} signed up">${dm(w.weekStart)} · ${w.present.length}/${w.signedUp.length}</span>`).reverse().join('');
      return `
      <div class="fb-card pg ${n ? n.status : ''}">
        <div class="fb-top"><h4>${esc(p.name)} <small class="muted">${esc(p.team)}</small></h4>
          <span class="row"><span class="trend" title="Joined / signed up, oldest → this week">${trend}</span>
          ${n && n.sentAt ? `<span class="chip approved">📨 Sent ${esc(String(n.sentAt).slice(8, 10) + '/' + String(n.sentAt).slice(5, 7))}</span>` : ''}
          ${n ? `<span class="chip ${n.status === 'published' ? 'approved' : 'pending'}">${n.status === 'published' ? '✓ Published' : 'Draft'}</span>` : ''}</span></div>
        <p class="small"><b>This week:</b> ${cur.present.length ? cur.present.map(id => esc(lbl(id))).join(', ') : `<span class="muted">${cur.signedUp.length ? 'no attendance recorded yet' : 'no sessions this week'}</span>`}${cur.signedUp.length > cur.present.length ? ` <span class="muted">(signed up for ${cur.signedUp.length}: ${cur.signedUp.map(id => esc(lbl(id))).join(', ')})</span>` : ''}</p>
        <div class="fb-cols">
          ${fbList('🎯 Last week\u2019s focus', 'tip', lastFocus.length ? lastFocus : lastImprove)}
          ${fbList('✅ Did well this week', 'good', cur.feedback.flatMap(f => f.good))}
          ${fbList('🔧 To work on this week', 'imp', cur.feedback.flatMap(f => f.improve))}
        </div>
        ${n ? `
        <label>Week in review<input data-pg="${n.id}" data-k="summary" value="${esc(n.summary)}" placeholder="One or two friendly sentences"></label>
        <div class="fb-edit two">
          <label>📈 What got better${ta(n, 'improved')}</label>
          <label>🎯 Focus for next week${ta(n, 'focus')}</label>
        </div>
        <div class="row">
          <button class="btn sm" data-act="pg-save" data-id="${n.id}">💾 Save</button>
          <button class="btn primary sm" data-act="pg-send" data-id="${n.id}" data-name="${esc(p.name)}">📨 ${n.sentAt ? 'Send again' : 'Send in Teams'}</button>
          <button class="btn danger ghost sm" data-act="pg-delete" data-id="${n.id}">Delete</button>
        </div>` : `<div class="row"><button class="btn sm" data-act="pg-new" data-email="${esc(p.email)}">✏️ Write a week-in-review note</button></div>`}
      </div>`;
    }).join('');
    return `
    <section class="card">${head}
      <div class="row rep-actions">
        <small class="muted">${notes.length} of ${people.length} members have a note for this week.</small>
        ${unsent.length ? `<button class="btn primary sm" data-act="pg-send-all" data-ids="${unsent.join(',')}">📨 Send ${unsent.length} unsent in Teams</button>` : ''}
      </div>
      ${rows}
      <details class="fb-help"><summary>Let Claude draft the week-in-review notes</summary>
        <ol class="small">
          <li>Ask Claude: <i>“weekly progress for week ${dm(d.weekStart)}”</i>. Claude reads this week's and earlier weeks' notes and writes a draft for each member.</li>
          <li>Or import a .json file: <code>{"weekStart":"${d.weekStart}","items":[{"email":"…","summary":"…","improved":["…"],"focus":["…"]}]}</code></li>
        </ol>
        <label class="btn sm">📥 Import file (.json)<input type="file" accept=".json,application/json" data-act="pg-file" hidden></label>
      </details>
    </section>`;
  }
  async function loadProgress() {
    try { setBusy(true); S.prog = await api('progressData', { weekStart: S.data.weekStart, weeks: 4 }); }
    catch (e) { handleErr(e); } finally { setBusy(false); render(); }
  }
  async function progMutate(action, payload) {
    const r = await mutate(action, payload);
    if (r && r.progress) { S.prog = r.progress; render(); }
    return r;
  }
  async function importProg(text) {
    let j;
    try { j = JSON.parse(text); } catch (e) { return toast('That is not valid JSON: ' + e.message, 'err'); }
    const items = Array.isArray(j) ? j : (j.items || []);
    if (!items.length) return toast('No items found in the file', 'warn');
    progMutate('saveProgress', { weekStart: (j.weekStart && mondayOf(j.weekStart)) || S.data.weekStart, items });
  }

  /* ---------- events ---------- */
  const handlers = {
    logout,
    bday: el => { document.querySelectorAll('.toast.party').forEach(t => t.remove()); toast(el.title, 'party'); },
    tab: el => { S.tab = el.dataset.tab; if (S.tab === 'feedback') { S.fb = null; loadMyFb(); } render(); },
    'fb-goto': el => { S.fbSlot = el.dataset.slot; S.modal = null; S.tab = 'admin'; render(); setTimeout(() => { const x = $('.fb-help'); if (x) x.closest('.card').scrollIntoView({ behavior: 'smooth' }); }, 50); },
    'fb-save': el => {
      const id = el.dataset.id, item = { id };
      document.querySelectorAll(`[data-fb="${id}"]`).forEach(x => { item[x.dataset.k] = x.dataset.k === 'summary' ? x.value.trim() : x.value.split('\n').map(t => t.trim()).filter(Boolean); });
      mutate('saveFeedback', { items: [item] });
    },
    'att-teams': () => getTeamsAttendance(),
    'att-teams-apply': async () => { const t = S.teamsAtt; const r = await mutate('applyTeamsAttendance', { slotId: t.slotId }); if (r) S.teamsAtt = null; render(); },
    'att-teams-close': () => { S.teamsAtt = null; render(); },
    'fb-publish': el => mutate('publishFeedback', { ids: [el.dataset.id], publish: el.dataset.on === '1' }),
    'fb-publish-all': () => {
      const ids = (S.data.feedback || []).filter(f => f.status !== 'published').map(f => f.id);
      if (confirm(`Publish ${ids.length} draft feedback(s) for this week? Each member will see their own notes.`)) mutate('publishFeedback', { ids, publish: true });
    },
    'fb-delete': el => { if (confirm('Delete this feedback?')) mutate('deleteFeedback', { ids: [el.dataset.id] }); },
    'fb-process': () => { if (confirm('Make the report for this session from its Teams transcript?\n\nIf automatic sending is on, the notes are also published and sent to each person in Teams. Otherwise they are saved as drafts.')) processReport(); },
    'fb-paste': () => importFb((($('#fb-json') || {}).value || '').trim()),
    'my-reports': async el => {
      const on = el.checked;
      try { const r = await api('setMyReports', { on }); S.fb.reports = r.reports; toast(r.message, 'ok'); }
      catch (e) { el.checked = !on; handleErr(e); }
    },
    'fb-send': el => { if (confirm(`Send this feedback to ${el.dataset.name} in Teams? It will also be published on the site.`)) mutate('sendFeedback', { ids: [el.dataset.id] }); },
    'fb-send-all': el => { const ids = el.dataset.ids.split(','); if (confirm(`Send ${ids.length} feedback note(s) in Teams, each to its own member? They will also be published on the site.`)) mutate('sendFeedback', { ids }); },
    'rep-save': () => mutate('saveReport', { slotId: S.fbSlot, summary: ($('#rep-summary') || {}).value || '', support: (($('#rep-support') || {}).value || '').split('\n').map(t => t.trim()).filter(Boolean) }),
    'prog-load': () => loadProgress(),
    'pg-new': el => progMutate('saveProgress', { weekStart: S.data.weekStart, items: [{ email: el.dataset.email, summary: '', improved: [], focus: [] }] }),
    'pg-save': el => {
      const id = el.dataset.id, item = { id };
      document.querySelectorAll(`[data-pg="${id}"]`).forEach(x => { item[x.dataset.k] = x.dataset.k === 'summary' ? x.value.trim() : x.value.split('\n').map(t => t.trim()).filter(Boolean); });
      progMutate('saveProgress', { weekStart: S.data.weekStart, items: [item] });
    },
    'pg-send': el => { if (confirm(`Send this week-in-review note to ${el.dataset.name} in Teams?`)) progMutate('sendProgress', { weekStart: S.data.weekStart, ids: [el.dataset.id] }); },
    'pg-send-all': el => { const ids = el.dataset.ids.split(','); if (confirm(`Send ${ids.length} week-in-review note(s) in Teams, each to its own member?`)) progMutate('sendProgress', { weekStart: S.data.weekStart, ids }); },
    'pg-delete': el => { if (confirm('Delete this week-in-review note?')) progMutate('deleteProgress', { weekStart: S.data.weekStart, ids: [el.dataset.id] }); },
    week: el => { S.week = addDays(S.week, 7 * Number(el.dataset.d)); loadWeek(); },
    thisweek: () => { S.week = mondayOf(nowStr().slice(0, 10)); loadWeek(); },
    open: el => { S.modal = el.dataset.slot; render(); },
    close: () => { if (S.move) S.move = null; else S.modal = null; render(); },
    'close-bg': (el, e) => { if (e.target === el) { if (S.move) S.move = null; else S.modal = null; render(); } },
    'move-confirm': async el => {
      const m = S.move;
      const r = await mutate('moveSlot', { slotId: m.slotId, day: m.day, start: m.start, end: m.end, scope: el.dataset.scope });
      if (r) { S.move = null; render(); }
    },
    'move-save': el => {
      const day = ($('#mv-day') || {}).value, start = ($('#mv-start') || {}).value, end = ($('#mv-end') || {}).value;
      if (!start || !end) return toast('Please enter a start and end time', 'warn');
      if (end <= start) return toast('The end time must be after the start time', 'warn');
      mutate('moveSlot', { slotId: el.dataset.slot, day, start, end, scope: el.dataset.scope });
    },
    'copy-emails': async el => {
      const s = slotById(el.dataset.slot);
      const text = attendees(s).join('; ');
      if (await copyText(text)) toast('Copied ' + attendees(s).length + ' email(s) – paste them into "Required" in Outlook/Teams', 'ok');
      else window.prompt('Copy these emails:', text);
    },
    'send-meetings': el => {
      const one = el.dataset.slot ? slotById(el.dataset.slot) : null;
      const sent = one && !!lastSent(one.slotId);
      const msg = one
        ? `${sent ? 'Send the invite for ' + one.label + ' AGAIN? People will get a second meeting.' : 'Create the Teams meeting for ' + one.label + ' and send the invite now?'}`
        : 'Create a Teams meeting for every session this week that has sign-ups, has not ended and has not been sent yet, and send the invites now? Sign-ups are not locked.';
      if (!confirm(msg)) return;
      mutate('sendMeetings', one ? { slotIds: [one.slotId], force: sent } : {}).then(r => { if (r && S.modal) { S.modal = null; render(); } });
    },
    'copy-join': async el => {
      const url = joinUrl(el.dataset.slot);
      if (await copyText(url)) toast('Join link copied', 'ok'); else window.prompt('Copy the join link:', url);
    },
    'reset-meetings': el => {
      const one = el.dataset.slot ? slotById(el.dataset.slot) : null;
      if (!confirm(one ? `Mark ${one.label} as not sent, so it can be sent again? (Nothing is sent or cancelled in Teams; the history is kept.)` : 'Mark every session of this week as not sent, so they can be sent again? (Nothing is sent or cancelled in Teams; the history is kept.)')) return;
      mutate('resetMeetings', one ? { slotIds: [one.slotId] } : {});
    },
    'copy-week-emails': async () => {
      const all = [...new Set(S.data.slots.filter(s => !isPast(s) && s.type !== 'all').flatMap(attendees))];
      const text = all.join('; ');
      if (await copyText(text)) toast('Copied ' + all.length + ' email(s) of everyone signed up this week', 'ok');
      else window.prompt('Copy these emails:', text);
    },
    'open-week-meetings': () => {
      const list = S.data.slots.slice().sort((a, b) => (DAYS.indexOf(a.day) - DAYS.indexOf(b.day)) || (toMin(a.start) - toMin(b.start))).filter(s => !isPast(s) && attendees(s).length);
      if (!confirm(`Open ${list.length} Teams meeting form(s), one tab per session?\nYou still check each one and click Send in Teams. If only one tab opens, allow pop-ups for this site.`)) return;
      let blocked = 0;
      list.forEach(s => { const w = window.open(teamsLink(s, attendees(s)), '_blank'); if (w) w.opener = null; else blocked++; });
      if (blocked) toast(`The browser blocked ${blocked} tab(s) – allow pop-ups for this site, or use the 📅 Create meeting buttons one by one`, 'warn');
    },
    'move-reset': el => mutate('moveSlot', { slotId: el.dataset.slot, reset: true }),
    'slot-remove': async el => {
      const s = slotById(el.dataset.slot), from = el.dataset.scope === 'from';
      if (!s || !confirm(`Remove ${s.label} (${DAY_LONG[s.day]} ${s.start}) ${from ? 'from this week on' : 'for this week only'}? Sign-ups for it will be cancelled.`)) return;
      const r = await mutate('removeSlot', { slotId: s.slotId, scope: el.dataset.scope });
      if (r) { S.modal = null; render(); }
    },
    'slot-restore': el => mutate('removeSlot', { slotId: el.dataset.slot, scope: el.dataset.scope, restore: true }),
    idea: el => { const t = $('#topic'); if (t) { t.value = el.textContent; t.focus(); } },
    register: el => mutate('register', { slotId: el.dataset.slot, topic: ($('#topic') || {}).value || '' }),
    'save-topic': el => mutate('updateTopic', { id: el.dataset.id, topic: ($('#topic') || {}).value || '' }),
    'cancel-reg': el => { if (confirm(el.dataset.priv ? 'Cancel your request for a private session?' : 'Cancel your sign-up for this session?')) mutate('cancel', { id: el.dataset.id }); },
    'set-limit': el => {
      const v = el.dataset.clear ? 0 : Number(($('#limit-n') || {}).value || 0);
      if (!el.dataset.clear && !(v >= 1)) return toast('Enter a number of seats', 'warn');
      mutate('setLimit', { slotId: el.dataset.slot, limit: v });
    },
    'set-mode': el => { if (askFirst(el.dataset.slot) !== !!el.dataset.ask) mutate('setMode', { slotId: el.dataset.slot, ask: !!el.dataset.ask }); },
    invite: el => {
      const sel = $('#invite-name');
      if (!sel || !sel.value) return toast('Choose a member to invite', 'warn');
      if (confirm(`Invite ${sel.value}? They get a Teams message with your name.`)) mutate('inviteFriend', { slotId: el.dataset.slot, name: sel.value });
    },
    'answer-inv': el => mutate('answerInvite', { id: el.dataset.id, accept: !!el.dataset.accept, topic: ($('#topic') || {}).value || '' }),
    'cancel-priv': el => { if (confirm('Cancel this private session? The member gets a Teams message.')) mutate('cancel', { id: el.dataset.id }).then(r => { if (r) { S.modal = null; render(); } }); },
    'create-room': el => {
      const names = S.pick && S.pick.slot === el.dataset.slot ? S.pick.names : [];
      if (!names.length) return toast('Choose at least one person', 'warn');
      if (confirm(`Create a private room and invite ${names.join(', ')}? They get a Teams message with your name.`)) {
        const base = el.dataset.slot;
        mutate('createRoom', { slotId: base, names, topic: ($('#topic') || {}).value || '' }).then(r => {
          if (!r) return;
          const room = S.data.slots.find(x => x.room && baseOf(x.slotId) === base && myReg(x.slotId));
          S.pick = null; S.modal = room ? room.slotId : null; render();
        });
      }
    },
    'ask-priv': el => mutate('askPrivate', { slotId: el.dataset.slot, topic: ($('#topic') || {}).value || '' }),
    'answer-priv': el => { if (el.dataset.accept || confirm('Decline this request? The member gets a Teams message and can choose another session.')) mutate('answerPrivate', { id: el.dataset.id, accept: !!el.dataset.accept }); },
    'answer-req': el => mutate('answerRequest', { id: el.dataset.id, accept: !!el.dataset.accept }),
    approve: el => mutate('approve', { ids: [el.dataset.id] }),
    reject: el => { if (confirm('Reject this sign-up?')) mutate('reject', { ids: [el.dataset.id] }); },
    'add-member': el => {
      const sel = $('#add-member');
      if (!sel || !sel.value) return toast('Pick a member to add', 'warn');
      mutate('addToSession', { slotId: el.dataset.slot, email: sel.value });
    },
    'approve-slot': el => mutate('approve', { ids: S.data.registrations.filter(r => r.slotId === el.dataset.slot && r.status === 'pending').map(r => r.id) }),
    'approve-all': () => mutate('approve', { ids: S.data.registrations.filter(r => r.status === 'pending').map(r => r.id) }),
    'approve-selected': () => {
      const ids = [...document.querySelectorAll('.pick:checked')].map(x => x.value);
      if (!ids.length) return toast('No sign-ups selected', 'warn');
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
        S.review = r; toast(r.message || 'Saved', 'ok');
      } catch (e) { handleErr(e); } finally { setBusy(false); render(); }
    },
    'send-review': async () => {
      const comments = !!($('#rv-comments') || {}).checked;
      const rv = S.review && S.review.month === S.month ? S.review : null;
      if (!confirm(`Send the ${S.month} review to the Teams channel?\nIt shows each member's attendance and score${comments ? ' and comment' : ''}.${rv ? ' Your current scores are saved first.' : ''}`)) return;
      try {
        setBusy(true);
        const r = await api('sendReview', { month: S.month, comments, rows: rv ? rv.rows.map(x => ({ email: x.email, rating: x.rating, comment: x.comment })) : null });
        S.review = r; toast(r.message || 'Sent', 'ok');
      } catch (e) { handleErr(e); } finally { setBusy(false); render(); }
    },
    'load-week-rep': async () => {
      const w = S.repWeek || mondayOf(nowStr().slice(0, 10));
      try { setBusy(true); S.weekRep = await api('weekReport', { weekStart: w }); } catch (e) { handleErr(e); } finally { setBusy(false); render(); }
    },
    'export-week-rep': () => exportWeekReport(),
    'send-week': async () => {
      const w = S.repWeek || mondayOf(nowStr().slice(0, 10));
      if (!confirm(`Send the report for week ${dm(w)} – ${dm(addDays(w, 6))} to the Teams channel?\nIt lists who signed up for how many sessions, who attended and who was absent.`)) return;
      try { setBusy(true); const r = await api('sendWeekReport', { weekStart: w }); S.weekRep = r; toast(r.message || 'Sent', 'ok'); } catch (e) { handleErr(e); } finally { setBusy(false); render(); }
    },
    'test-teams': async () => {
      try { setBusy(true); const r = await api('testTeams', {}); toast(r.message || 'Sent', 'ok'); } catch (e) { handleErr(e); } finally { setBusy(false); render(); }
    },
    'export-review': exportReview,
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || S.busy && !['close', 'bday'].includes(el.dataset.act)) return;
    const h = handlers[el.dataset.act];
    if (!h || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'checkbox')) return;
    if (el.dataset.act === 'att' || el.dataset.act === 'csv' || el.dataset.act === 'fb-file' || el.dataset.act === 'pg-file') return; // handled on change
    h(el, e);
  });

  document.addEventListener('change', async e => {
    const el = e.target;
    const act = el.dataset && el.dataset.act;
    if (act === 'room-pick') {
      const id = el.dataset.slot, max = (priv().roomMax || 4) - 1;
      if (!S.pick || S.pick.slot !== id) S.pick = { slot: id, names: [] };
      if (el.checked && S.pick.names.length >= max) { el.checked = false; return toast(`You can choose up to ${max} people`, 'warn'); }
      S.pick.names = S.pick.names.filter(x => x !== el.value).concat(el.checked ? [el.value] : []);
      const btn = $('[data-act="create-room"]');
      if (btn) btn.textContent = 'Create the room and invite' + (S.pick.names.length ? ` (${S.pick.names.length})` : '');
    } else if (act === 'att') mutate('setAttendance', { slotId: S.attSlot, email: el.dataset.email, present: el.checked });
    else if (act === 'att-slot') { S.attSlot = el.value; S.teamsAtt = null; render(); }
    else if (act === 'fb-slot') { S.fbSlot = el.value; render(); }
    else if (act === 'fb-file' && el.files[0]) { importFb(await el.files[0].text()); }
    else if (act === 'pg-file' && el.files[0]) { importProg(await el.files[0].text()); }
    else if (act === 'month') { S.month = el.value; render(); }
    else if (act === 'rep-week') { S.repWeek = el.value ? mondayOf(el.value) : ''; render(); }
    else if (act === 'csv' && el.files[0]) {
      try {
        const records = await parseAttendanceCsv(el.files[0]);
        if (!records.length) return toast('No emails found in the file', 'warn');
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

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (drag) { cancelDrag(); return; }
    if (S.move) { S.move = null; render(); } else if (S.modal) { S.modal = null; render(); }
  });

  /* ---------- drag & drop (tutor / admin) ---------- */
  const SNAP = 15; // minutes
  let drag = null, eatClick = false;
  const fromMin = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);

  function cancelDrag() {
    if (!drag) return;
    drag = null;
    document.body.classList.remove('dragging');
    render();
  }

  document.addEventListener('pointerdown', e => {
    const el = e.target.closest('.slot.drag');
    if (!el || S.busy || e.button !== 0) return;
    const s = slotById(el.dataset.slot), cols = el.closest('.cols');
    if (!s || !cols) return;
    drag = {
      el, s, cols, id: e.pointerId, x0: e.clientX, y0: e.clientY, started: false,
      mode: e.target.closest('.rz') ? 'resize' : 'move',
      h0: Number(cols.dataset.h0), h1: Number(cols.dataset.h1),
      start: toMin(s.start), end: toMin(s.end), day: s.day,
    };
    drag.out = { day: s.day, start: drag.start, end: drag.end };
  });

  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.started) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.started = true;
      drag.el.classList.add('dragging');
      document.body.classList.add('dragging');
      try { drag.el.setPointerCapture(drag.id); } catch (_) { /* ignore */ }
    }
    e.preventDefault();
    const dm_ = Math.round(dy / ROW * 60 / SNAP) * SNAP;
    const lo = drag.h0 * 60, hi = drag.h1 * 60, dur = drag.end - drag.start;
    const o = drag.out;
    if (drag.mode === 'move') {
      o.start = Math.max(lo, Math.min(hi - dur, drag.start + dm_));
      o.end = o.start + dur;
      const cols = [...drag.cols.querySelectorAll('.dc')];
      const i = cols.findIndex(c => { const r = c.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; });
      if (i >= 0) { o.day = DAYS[i]; if (drag.el.parentElement !== cols[i]) cols[i].appendChild(drag.el); }
    } else {
      o.end = Math.max(drag.start + SNAP, Math.min(hi, drag.end + dm_));
    }
    drag.el.style.top = ((o.start - lo) / 60 * ROW + 2) + 'px';
    drag.el.style.height = ((o.end - o.start) / 60 * ROW - 4) + 'px';
    const t = drag.el.querySelector('.s-time');
    if (t) t.textContent = (o.day !== drag.day ? o.day + ' ' : '') + fromMin(o.start) + '–' + fromMin(o.end);
  });

  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag;
    drag = null;
    document.body.classList.remove('dragging');
    if (!d.started) return; // plain click → opens the session as before
    eatClick = true; setTimeout(() => { eatClick = false; }, 0);
    const o = d.out;
    const changed = o.day !== d.day || o.start !== d.start || o.end !== d.end;
    if (e && e.type === 'pointerup' && changed) {
      const startStr = fromMin(o.start);
      if (addDays(S.data.weekStart, DAYS.indexOf(o.day)) + 'T' + startStr <= nowStr()) { toast('The new time is already in the past', 'warn'); render(); return; }
      S.move = { slotId: d.s.slotId, day: o.day, start: startStr, end: fromMin(o.end) };
    }
    render();
  }
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', endDrag);
  // a drag must not also open the session
  document.addEventListener('click', e => { if (eatClick) { e.stopPropagation(); e.preventDefault(); eatClick = false; } }, true);

  document.addEventListener('submit', async e => {
    if (e.target.id !== 'login-form') return;
    e.preventDefault();
    const f = new FormData(e.target);
    let first = null;
    try {
      setBusy(true);
      const r = await api('login', { name: String(f.get('name')).trim(), password: String(f.get('password')).trim(), weekStart: defaultWeek() });
      S.token = r.token; S.user = r.user;
      localStorage.setItem('ec_token', r.token); localStorage.setItem('ec_user', JSON.stringify(r.user));
      S.week = defaultWeek(); first = r.week;
    } catch (err) { handleErr(err); setBusy(false); return; }
    setBusy(false);
    if (first) { setWeek(first); render(); } else loadWeek();
  });

  render();
  if (S.token) loadWeek();
})();
