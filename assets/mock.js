// DEMO backend: mô phỏng Google Apps Script bằng localStorage.
// Chỉ dùng khi APP_CONFIG.API_URL để trống. Logic giống apps-script/Code.gs.
window.MockApi = (function () {
  'use strict';
  const KEY = 'ec_mock_db_v8';
  const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const MIN_PER_WEEK = 2, AHEAD = 1, ATTEND_MIN = 20;

  const vnNow = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 16);
  const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const mondayOf = s => addDays(s, -((parseYmd(s).getUTCDay() + 6) % 7));
  const slotDate = (w, day) => addDays(w, DAYS.indexOf(day));
  const lc = s => String(s || '').trim().toLowerCase();
  const nameKey = s => lc(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ');
  const uid = () => Math.random().toString(36).slice(2, 10);
  const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

  const NAMES = ['Nguyễn Văn An', 'Trần Thị Bình', 'Lê Minh Châu', 'Phạm Quốc Dũng', 'Hoàng Thu Hà', 'Vũ Đức Huy', 'Đặng Ngọc Khánh',
    'Bùi Thanh Lam', 'Đỗ Hải Long', 'Ngô Phương Mai', 'Dương Tuấn Nam', 'Lý Bảo Ngọc', 'Trịnh Gia Phúc'];
  const TOPICS = ['Daily stand-up in English', 'Explaining a bug to a customer', 'Weekend plans', 'Code review vocabulary', '', 'Presenting a demo', ''];

  function seed() {
    const members = [{ email: 'admin@demo.vn', name: 'Admin', team: 'Dev VN', role: 'admin' }];
    NAMES.forEach(n => {
      const p = n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().split(' ');
      // Teams ID dùng thử: mọi thành viên = hieu.nguyen (→ hieu.nguyen@cisbox.com). Sẽ thay bằng danh sách thật.
      members.push({ email: `${p[p.length - 1]}.${p[0]}@demo.vn`, name: n, team: ['Backend', 'Frontend', 'QA', 'Mobile'][members.length % 4], role: 'member', teams: 'hieu.nguyen' });
    });
    const slots = [
      ['S2', 'MON', '20:00', '21:00'], ['S11', 'TUE', '08:00', '09:00'], ['S3', 'TUE', '20:00', '21:00'], ['S4', 'WED', '08:00', '09:00'], ['S12', 'WED', '20:00', '21:00'],
      ['S5', 'THU', '20:00', '21:00'], ['S6', 'FRI', '08:00', '09:00'], ['S8', 'SAT', '10:00', '11:00'],
      ['S9', 'SAT', '20:00', '21:00'], ['S10', 'SUN', '20:00', '21:00'],
    ].map(([id, day, start, end], i) => ({ slotId: id, label: 'Session ' + (i + 1), day, start, end, type: 'small', capacity: 4 }));
    slots.push({ slotId: 'ALL', label: 'All Members', day: 'SUN', start: '10:00', end: '11:00', type: 'all', capacity: 99 });

    const db = { members, slots, registrations: [], attendance: [], reviews: [] };
    const thisWeek = mondayOf(vnNow().slice(0, 10));
    // Số người đăng ký mỗi buổi (10 small-group sessions) để demo đủ các màu xanh / vàng / đỏ
    const plans = [[3, 1, 2, 1, 2, 2, 0, 1, 4, 2], [4, 2, 1, 2, 1, 0, 4, 1, 3, 2]];
    [thisWeek, addDays(thisWeek, 7)].forEach((week, wi) => {
      let mi = wi * 5;
      plans[wi].forEach((n, si) => {
        for (let j = 0; j < n; j++) {
          const m = members[1 + (mi++ % (members.length - 1))];
          if (wi === 1 && si === 0 && m.email === 'an.nguyen@demo.vn') continue;
          db.registrations.push({ id: uid(), weekStart: week, slotId: slots[si].slotId, email: m.email, name: m.name,
            topic: TOPICS[mi % TOPICS.length], status: (mi + wi) % 3 === 0 ? 'pending' : 'approved', createdAt: vnNow() });
        }
      });
    });
    return db;
  }

  const load = () => { let db; try { db = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch (e) { db = seed(); } db.overrides = db.overrides || []; return db; };
  const save = db => localStorage.setItem(KEY, JSON.stringify(db));

  function userFrom(db, token) {
    const email = String(token || '').replace(/^mock:/, '');
    const m = db.members.find(x => x.email === email);
    if (!m) throw new Error('Invalid session');
    return { email: m.email, name: m.name, team: m.team, role: m.role };
  }

  // Giờ thực tế của 1 buổi trong 1 tuần – giống effSlot_ trong Code.gs
  function effSlot(db, b, week) {
    if (!b) return b;
    const out = Object.assign({}, b, { moved: '' });
    const mine = db.overrides.filter(o => o.slotId === b.slotId && o.weekStart <= week);
    const from = mine.filter(o => o.scope === 'from').sort((x, y) => (x.weekStart < y.weekStart ? 1 : -1))[0];
    const wk = mine.filter(o => o.scope === 'week' && o.weekStart === week).pop();
    const apply = o => { out.day = o.day; out.start = o.start; out.end = o.end; out.off = !!o.off; };
    if (from) { apply(from); out.moved = 'from'; }
    if (wk) { out.usual = { day: out.day, start: out.start, end: out.end }; apply(wk); out.moved = 'week'; }
    return out;
  }
  const byTime = (a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || (a.start < b.start ? -1 : 1);
  // tên buổi theo thứ-giờ ("2-18", "7-7", "CN-8") – giống weekLabels_ trong Code.gs
  const DAY_NO = { MON: '2', TUE: '3', WED: '4', THU: '5', FRI: '6', SAT: '7', SUN: 'CN' };
  const dayHour = s => { const p = s.start.split(':'); return DAY_NO[s.day] + '-' + Number(p[0]) + (p[1] !== '00' ? ':' + p[1] : ''); };
  function weekSlots(db, week) {
    return db.slots.map(s => effSlot(db, s, week)).sort(byTime).map(s => /^Session \d+$/.test(s.label) ? Object.assign(s, { label: dayHour(s) }) : s);
  }
  const slotAt = (db, w, id) => effSlot(db, db.slots.find(s => s.slotId === String(id).replace(/-(P|R\d+)$/, '')), w);

  const active = (db, w, id) => db.registrations.filter(r => r.weekStart === w && r.slotId === id && (r.status === 'pending' || r.status === 'approved'));

  const hostOf = (db, w, id) => active(db, w, id).sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))[0];
  const manages = (db, w, id, u) => u.role === 'admin' || (hostOf(db, w, id) || {}).email === u.email;
  const MAX_INVITES = 5;
  // Buổi private: demo cho An và Bình (giống PRIVATE_USERS trong Config)
  const PRIV_USERS = ['Nguyễn Văn An', 'Trần Thị Bình'], isPriv = id => /-(P|R\d+)$/.test(id), isRoom = id => /-R\d+$/.test(id), baseId = id => id.replace(/-(P|R\d+)$/, ''), ROOM_MAX = 4;
  const busy = (db, w, base, email) => db.registrations.some(r => r.weekStart === w && baseId(r.slotId) === base && r.email === email && openSt(r));
  const canRoom = (db, w, s, u) => u.role !== 'admin' && w > mondayOf(vnNow().slice(0, 10)) && s.type === 'small' && !busy(db, w, s.slotId, u.email) && !db.registrations.some(r => r.weekStart === w && isRoom(r.slotId) && r.email === u.email && r.creator && openSt(r));
  const privRegs = (db, w) => db.registrations.filter(r => r.weekStart === w && /-P$/.test(r.slotId)), openSt = r => ['requested', 'pending', 'approved'].includes(r.status);
  const canAsk = (db, w, s, u) => PRIV_USERS.includes(u.name) && w > mondayOf(vnNow().slice(0, 10)) && s.type === 'small' && !active(db, w, s.slotId).length
    && !privRegs(db, w).some(r => openSt(r) && (r.email === u.email || r.slotId === s.slotId + '-P')) && !privRegs(db, w).some(r => r.email === u.email && r.slotId === s.slotId + '-P' && r.status === 'declined');

  function weekData(db, weekStart, user) {
    const week = mondayOf(weekStart || vnNow().slice(0, 10));
    const admin = user.role === 'admin';
    const pr = privRegs(db, week), pub = weekSlots(db, week).filter(s => !s.off), out = r => ({ id: r.id, slotId: baseId(r.slotId), name: r.name, topic: r.topic, status: r.status });
    const inRoom = new Set(db.registrations.filter(r => r.weekStart === week && isRoom(r.slotId) && r.email === user.email && openSt(r)).map(r => r.slotId).concat((db.invites || []).filter(x => x.weekStart === week && isRoom(x.slotId) && x.email === user.email && x.status === 'invited').map(x => x.slotId)));
    const sees = r => !isPriv(r.slotId) || ((admin || (isRoom(r.slotId) ? inRoom.has(r.slotId) : r.email === user.email)) && (r.status === 'pending' || r.status === 'approved'));
    const privSlots = [...new Set(db.registrations.filter(r => r.weekStart === week && isPriv(r.slotId) && sees(r)).map(r => r.slotId))].map(id => { const b = pub.find(s => s.slotId === baseId(id)), room = isRoom(id); return b && Object.assign({}, b, { slotId: id, label: b.label + (room ? ' Room ' + id.match(/\d+$/)[0] : ' Private'), capacity: room ? ROOM_MAX : 1, private: true, room, who: (hostOf(db, week, id) || {}).name }); }).filter(Boolean);
    const regs = db.registrations.filter(r => r.weekStart === week && r.status !== 'cancelled' && sees(r) && (r.status !== 'declined' || r.email === user.email || manages(db, week, r.slotId, user))).map(r => Object.assign({}, r));
    return {
      weekStart: week, now: vnNow(), user,
      config: { MIN_PER_WEEK, REG_OPEN_WEEKS_AHEAD: AHEAD, AUTO_LOCK_SEND: true, TEAMS_CHANNEL_URL: 'https://teams.microsoft.com/l/channel/demo' },
      memberCount: db.members.length,
      birthdays: ['TUE', 'SUN'],
      holidays: [{ day: 'TUE', name: 'Demo holiday' }, { day: 'FRI', name: 'Tết Nguyên Đán (Mùng 1)' }],
      members: admin ? db.members.map(m => ({ email: m.email, name: m.name, team: m.team, invite: !m.teams ? m.email : m.teams.includes('@') ? m.teams : m.teams + '@cisbox.com', reports: m.reports !== 'no' })) : [],
      slots: pub.concat(privSlots).sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || (a.start < b.start ? -1 : a.start > b.start ? 1 : 0)),
      priv: { ask: pub.filter(s => canAsk(db, week, s, user)).map(s => s.slotId), mine: pr.filter(r => r.email === user.email && (r.status === 'requested' || r.status === 'declined')).map(out), requests: admin ? pr.filter(r => r.status === 'requested').map(out) : [], rooms: pub.filter(s => canRoom(db, week, s, user)).map(s => s.slotId), roomMax: ROOM_MAX },
      removedSlots: admin ? weekSlots(db, week).filter(s => s.off).map(s => Object.assign(s, { off: s.moved })) : [],
      registrations: regs,
      limits: (db.limits || []).filter(l => l.weekStart === week && l.limit > 0).map(l => Object.assign({}, l)),
      askFirst: (db.modes || []).filter(k => k.startsWith(week + '|')).map(k => k.split('|')[1]),
      names: db.members.map(m => m.name),
      maxInvites: MAX_INVITES,
      invites: (db.invites || []).filter(x => x.weekStart === week && (x.email === user.email || manages(db, week, x.slotId, user)))
        .map(x => ({ id: x.id, slotId: x.slotId, name: x.name, by: x.by, status: x.status, mine: x.email === user.email })),
      attendance: db.attendance.filter(a => a.weekStart === week).map(a => Object.assign({}, a)),
      meetingLinks: Object.fromEntries((db.meetings || []).filter(m => m.weekStart === week && m.status !== 'failed' && m.status !== 'reset').map(m => [m.slotId, 'https://teams.microsoft.com/l/meetup-join/demo-' + m.slotId])),
      meetings: admin ? (db.meetings || []).filter(m => m.weekStart === week) : [],
      auto: admin ? { mode: 'true', rows: [] } : null,
      feedback: (db.feedback || []).filter(f => f.weekStart === week && (admin || (f.email === lc(user.email) && f.status === 'published'))).map(f => Object.assign({}, f)),
    };
  }

  // Giống weekRows_ trong Code.gs
  function weekReport(db, w, u) {
    const d = weekData(db, w, u), now = vnNow();
    const slot = Object.fromEntries(d.slots.map(s => [s.slotId, s]));
    const checked = new Set(d.attendance.map(a => a.slotId));
    const state = r => {
      const s = slot[r.slotId];
      if (slotDate(w, s.day) + 'T' + s.end > now) return 'upcoming';
      const a = d.attendance.find(t => t.slotId === r.slotId && t.email === r.email);
      if (a) return a.present ? 'attended' : 'absent';
      return checked.has(r.slotId) ? 'absent' : 'unchecked';
    };
    const blank = (email, name, team) => ({ email, name, team: team || '', n: 0, attended: 0, absent: 0, unchecked: 0, upcoming: 0 });
    const by = {};
    d.members.forEach(m => { by[m.email] = blank(m.email, m.name, m.team); });
    d.registrations.filter(r => (r.status === 'pending' || r.status === 'approved') && slot[r.slotId] && slot[r.slotId].type === 'small').forEach(r => {
      const o = by[r.email] = by[r.email] || blank(r.email, r.name);
      o.n++; o[state(r)]++;
    });
    const rows = Object.values(by).sort((a, b) => b.attended - a.attended || b.n - a.n || a.absent - b.absent || String(a.name).localeCompare(String(b.name)));
    let rank = 0, prev = null;
    rows.forEach((r, i) => { const key = r.attended + '|' + r.n + '|' + r.absent; if (key !== prev) { rank = i + 1; prev = key; } r.rank = r.n ? rank : null; });
    return { weekStart: w, min: MIN_PER_WEEK, rows };
  }

  function assertOpen(w, slot) {
    if (slotDate(w, slot.day) + 'T' + slot.start <= vnNow()) throw new Error('This session has already started or ended');
    if (w <= mondayOf(vnNow().slice(0, 10))) throw new Error('This week has started – the schedule is locked');
  }

  function upsertAtt(db, w, slot, email, minutes, source, present) {
    const m = db.members.find(x => x.email === lc(email));
    if (!m) return false;
    const has = minutes !== null && minutes !== undefined && minutes !== '';
    const p = present != null ? present : (!has || minutes >= ATTEND_MIN);
    let a = db.attendance.find(x => x.weekStart === w && x.slotId === slot.slotId && x.email === m.email);
    if (!a) { a = { weekStart: w, slotId: slot.slotId, date: slotDate(w, slot.day), email: m.email, name: m.name, minutes: '' }; db.attendance.push(a); }
    if (source !== 'manual') a.minutes = has ? Math.round(minutes) : '';
    a.present = p; a.source = source;
    return true;
  }

  function review(db, month) {
    const slots = Object.fromEntries(db.slots.map(s => [s.slotId, s]));
    const at = (w, id) => effSlot(db, slots[id], w);
    const inMonth = (w, id) => slots[id] && slotDate(w, at(w, id).day).slice(0, 7) === month;
    const regs = db.registrations.filter(r => !['cancelled', 'rejected', 'requested', 'declined'].includes(r.status) && inMonth(r.weekStart, r.slotId));
    const att = db.attendance.filter(a => String(a.date).slice(0, 7) === month && a.present);
    const weeks = [];
    for (let w = mondayOf(month + '-01'), i = 0; i < 6; i++, w = addDays(w, 7)) if (w.slice(0, 7) === month && w <= vnNow().slice(0, 10)) weeks.push(w);
    const today = vnNow().slice(0, 10);
    let allCount = 0;
    for (let w = mondayOf(month + '-01'), i = 0; i < 6; i++, w = addDays(w, 7)) {
      db.slots.filter(s => s.type === 'all').forEach(b => { const e = effSlot(db, b, w), d = slotDate(w, e.day); if (!e.off && d.slice(0, 7) === month && d <= today) allCount++; });
    }
    const saved = Object.fromEntries(db.reviews.filter(r => r.month === month).map(r => [r.email, r]));
    return db.members.map(m => {
      const mine = regs.filter(r => r.email === m.email);
      const approved = mine.filter(r => r.status === 'approved');
      const attended = att.filter(a => a.email === m.email).length;
      const done = mine.filter(r => { const sl = at(r.weekStart, r.slotId); return slotDate(r.weekStart, sl.day) + 'T' + sl.end <= vnNow(); });
      const expected = done.length + allCount;
      const s = saved[m.email] || {};
      return {
        email: m.email, name: m.name, team: m.team, registered: mine.length, approved: approved.length, attended,
        attendanceRate: expected ? Math.round(attended / expected * 100) : 0,
        weeksMetTarget: weeks.filter(w => mine.filter(r => r.weekStart === w && slots[r.slotId].type !== 'all').length >= MIN_PER_WEEK).length,
        weeks: weeks.length, rating: s.rating || '', comment: s.comment || '',
      };
    });
  }

  const actions = {
    login(db, p) {
      const key = nameKey(p.name);
      const m = db.members.find(x => nameKey(x.name) === key);
      if (!key || !m || nameKey(p.password) !== key) throw new Error('Wrong name or password');
      return { token: 'mock:' + m.email, user: { email: m.email, name: m.name, team: m.team, role: m.role } };
    },
    getWeek: (db, p, u) => weekData(db, p.weekStart, u),
    register(db, p, u) {
      const w = mondayOf(p.weekStart);
      if (w > addDays(mondayOf(vnNow().slice(0, 10)), 7 * AHEAD)) throw new Error('Registration for this week is not open yet');
      const slot = slotAt(db, w, p.slotId);
      if (!slot) throw new Error('You cannot sign up for this session');
      assertOpen(w, slot);
      if (isPriv(p.slotId) || db.registrations.some(r => r.weekStart === w && isPriv(r.slotId) && baseId(r.slotId) === slot.slotId && r.email === u.email && openSt(r))) throw new Error('You have a private session (or a request for one) at this time – cancel that first');
      const regs = active(db, w, slot.slotId);
      if (regs.some(r => r.email === u.email)) throw new Error('You have already signed up for this session');
      if (db.registrations.some(r => r.weekStart === w && r.slotId === slot.slotId && r.status === 'requested' && r.email === u.email)) throw new Error('You have already asked to join this session');
      const lim = (db.limits || []).find(l => l.weekStart === w && l.slotId === slot.slotId && l.limit > 0);
      if (regs.length && db.registrations.some(r => r.weekStart === w && r.slotId === slot.slotId && r.status === 'declined' && r.email === u.email)) throw new Error('Your request for this session was declined – please pick another session');
      const ask = (db.modes || []).includes(w + '|' + slot.slotId);
      if ((lim && regs.length >= Math.min(lim.limit, slot.capacity)) || (ask && regs.length && regs.length < slot.capacity)) {
        db.registrations.push({ id: uid(), weekStart: w, slotId: slot.slotId, email: u.email, name: u.name, topic: String(p.topic || '').trim().slice(0, 200), status: 'requested', createdAt: vnNow() });
        return { week: weekData(db, w, u), warnings: [], message: 'Request sent – ' + hostOf(db, w, slot.slotId).name + ' or an admin will accept or decline it' };
      }
      if (regs.length >= slot.capacity) throw new Error('This session is full');
      db.registrations.push({ id: uid(), weekStart: w, slotId: slot.slotId, email: u.email, name: u.name, topic: String(p.topic || '').trim().slice(0, 200), status: 'pending', createdAt: vnNow() });
      return { week: weekData(db, w, u), warnings: [], message: 'Signed up ✓' };
    },
    updateTopic(db, p, u) {
      const r = db.registrations.find(x => x.id === p.id);
      if (!r || (r.email !== u.email && u.role !== 'admin')) throw new Error('Not allowed');
      if (r.status === 'approved' && u.role !== 'admin') throw new Error('This sign-up is approved and locked – ask an admin to change it');
      if (u.role !== 'admin' && r.weekStart <= mondayOf(vnNow().slice(0, 10))) throw new Error('This week has started – the schedule is locked');
      r.topic = String(p.topic || '').trim().slice(0, 200);
      return { week: weekData(db, r.weekStart, u), warnings: [], message: 'Topic updated' };
    },
    cancel(db, p, u) {
      const r = db.registrations.find(x => x.id === p.id);
      if (!r || (r.email !== u.email && u.role !== 'admin')) throw new Error('Not allowed');
      if (r.status === 'approved' && u.role !== 'admin') throw new Error('This sign-up is approved and locked – ask an admin to change it');
      if (u.role !== 'admin' && r.weekStart <= mondayOf(vnNow().slice(0, 10))) throw new Error('This week has started – the schedule is locked');
      if (u.role !== 'admin') assertOpen(r.weekStart, slotAt(db, r.weekStart, r.slotId));
      r.status = 'cancelled';
      return { week: weekData(db, r.weekStart, u), warnings: [], message: 'Sign-up cancelled' };
    },
    // giống setLimit / answerRequest trong Code.gs (demo: không kiểm tra quyền chi tiết)
    setLimit(db, p, u) {
      const w = mondayOf(p.weekStart);
      db.limits = (db.limits || []).filter(l => !(l.weekStart === w && l.slotId === p.slotId));
      const n = Math.floor(Number(p.limit) || 0);
      if (n > 0) db.limits.push({ weekStart: w, slotId: p.slotId, limit: n, setBy: u.email, setByName: u.name });
      return { week: weekData(db, w, u), warnings: [], message: n ? 'Limit set to ' + n : 'Limit removed' };
    },
    setMode(db, p, u) {
      const w = mondayOf(p.weekStart), k = w + '|' + p.slotId;
      if (!manages(db, w, p.slotId, u)) throw new Error('Only the host (the first member who signed up) or an admin can change this');
      db.modes = (db.modes || []).filter(x => x !== k).concat(p.ask ? [k] : []);
      return { week: weekData(db, w, u), warnings: [], message: p.ask ? 'New people now have to ask to join' : 'Everyone can join now' };
    },
    inviteFriend(db, p, u) {
      const w = mondayOf(p.weekStart), slot = slotAt(db, w, p.slotId), m = db.members.find(x => nameKey(x.name) === nameKey(p.name));
      if (!slot || !m) throw new Error('Member not found');
      assertOpen(w, slot);
      if (!manages(db, w, p.slotId, u)) throw new Error('Only the host (the first member who signed up) or an admin can invite');
      const regs = active(db, w, p.slotId), sent = (db.invites = db.invites || []).filter(x => x.weekStart === w && x.slotId === p.slotId);
      if (regs.some(r => r.email === m.email)) throw new Error(m.name + ' is already in this session');
      if (regs.length >= slot.capacity) throw new Error('This session is full');
      if (sent.some(x => x.email === m.email)) throw new Error(m.name + ' was already invited to this session');
      if (sent.length >= MAX_INVITES) throw new Error('You can invite up to ' + MAX_INVITES + ' people to a session');
      db.invites.push({ id: uid(), weekStart: w, slotId: p.slotId, email: m.email, name: m.name, by: u.name, status: 'invited' });
      return { week: weekData(db, w, u), warnings: [], message: 'Invitation sent to ' + m.name + ' · demo: no Teams message' };
    },
    answerInvite(db, p, u) {
      const x = (db.invites || []).find(i => i.id === p.id && i.email === u.email && i.status === 'invited');
      if (!x) throw new Error('Invitation not found');
      const w = x.weekStart, slot = slotAt(db, w, x.slotId);
      assertOpen(w, slot);
      if (!p.accept) { x.status = 'declined'; return { week: weekData(db, w, u), warnings: [], message: 'Invitation declined' }; }
      if (busy(db, w, baseId(x.slotId), u.email)) throw new Error('You have another session at this time – cancel that first');
      if (active(db, w, x.slotId).length >= (isRoom(x.slotId) ? ROOM_MAX : slot.capacity)) throw new Error('This session is full');
      db.registrations = db.registrations.filter(r => !(r.weekStart === w && r.slotId === x.slotId && r.email === u.email));
      db.registrations.push({ id: uid(), weekStart: w, slotId: x.slotId, email: u.email, name: u.name, topic: String(p.topic || '').trim().slice(0, 200), status: 'pending', createdAt: vnNow() });
      x.status = 'joined';
      return { week: weekData(db, w, u), warnings: [], message: 'Signed up ✓' };
    },
    answerRequest(db, p, u) {
      const r = db.registrations.find(x => x.id === p.id && x.status === 'requested');
      if (!r) throw new Error('Request not found');
      r.status = p.accept ? 'pending' : 'declined';
      return { week: weekData(db, r.weekStart, u), warnings: [], message: p.accept ? r.name + ' can join ✓' : 'Request declined' };
    },
    createRoom(db, p, u) {
      const w = mondayOf(p.weekStart), slot = slotAt(db, w, p.slotId), to = db.members.filter(m => (p.names || []).includes(m.name) && m.email !== u.email);
      if (!slot || isPriv(p.slotId) || !canRoom(db, w, slot, u)) throw new Error('You cannot create a private room here');
      if (!to.length || to.length > ROOM_MAX - 1) throw new Error('Choose 1 to ' + (ROOM_MAX - 1) + ' people');
      const no = to.filter(m => busy(db, w, p.slotId, m.email)).map(m => m.name);
      if (no.length) throw new Error(no.join(', ') + ' not free at this time – please choose somebody else');
      const n = 1 + Math.max(0, ...db.registrations.filter(r => r.weekStart === w && isRoom(r.slotId) && baseId(r.slotId) === p.slotId).map(r => Number(r.slotId.match(/\d+$/)[0]))), id = p.slotId + '-R' + n;
      db.registrations.push({ id: uid(), weekStart: w, slotId: id, email: u.email, name: u.name, topic: String(p.topic || '').trim().slice(0, 200), status: 'pending', createdAt: vnNow(), creator: true });
      db.invites = (db.invites || []).concat(to.map(m => ({ id: uid(), weekStart: w, slotId: id, email: m.email, name: m.name, by: u.name, status: 'invited' })));
      return { week: weekData(db, w, u), warnings: [], message: 'Private room created – ' + to.length + ' invitation(s) sent · demo: no Teams message' };
    },
    askPrivate(db, p, u) {
      const w = mondayOf(p.weekStart), slot = slotAt(db, w, p.slotId);
      if (!slot || isPriv(p.slotId) || !canAsk(db, w, slot, u)) throw new Error('You cannot ask for a private session here');
      db.registrations.push({ id: uid(), weekStart: w, slotId: p.slotId + '-P', email: u.email, name: u.name, topic: String(p.topic || '').trim().slice(0, 200), status: 'requested', createdAt: vnNow() });
      return { week: weekData(db, w, u), warnings: [], message: 'Request sent – the tutor will accept or decline it · demo: no Teams message' };
    },
    answerPrivate(db, p, u) {
      const r = db.registrations.find(x => x.id === p.id && x.status === 'requested' && isPriv(x.slotId));
      if (!r) throw new Error('Request not found');
      r.status = p.accept ? 'pending' : 'declined';
      return { week: weekData(db, r.weekStart, u), warnings: [], message: p.accept ? 'Private session with ' + r.name + ' ✓' : 'Request declined' };
    },
    approve(db, p, u) { return setStatus(db, p, u, 'approved'); },
    reject(db, p, u) { return setStatus(db, p, u, 'rejected'); },
    addToSession(db, p, u) {
      const w = mondayOf(p.weekStart), slot = slotAt(db, w, p.slotId);
      if (!slot) throw new Error('Session not found');
      if (slotDate(w, slot.day) + 'T' + slot.start <= vnNow()) throw new Error('This session has already started or ended');
      const m = db.members.find(x => x.email === p.email);
      if (!m) throw new Error('Member not found');
      const regs = active(db, w, slot.slotId);
      if (regs.some(r => r.email === m.email)) throw new Error(m.name + ' is already in this session');
      db.registrations.push({ id: uid(), weekStart: w, slotId: slot.slotId, email: m.email, name: m.name, topic: '', status: 'approved', createdAt: vnNow() });
      return { week: weekData(db, w, u), warnings: [], message: 'Added ' + m.name + (regs.length + 1 > slot.capacity ? ' (over capacity)' : '') + ' · demo: no Teams invite' };
    },
    importAttendance(db, p, u) {
      const w = mondayOf(p.weekStart), s = slotAt(db, w, p.slotId);
      let n = 0;
      (p.records || []).forEach(r => { if (upsertAtt(db, w, s, r.email, r.minutes, 'csv')) n++; });
      return { week: weekData(db, w, u), warnings: [], message: 'Imported ' + n + ' members from the file' };
    },
    setAttendance(db, p, u) {
      const w = mondayOf(p.weekStart);
      upsertAtt(db, w, slotAt(db, w, p.slotId), p.email, null, 'manual', !!p.present);
      return { week: weekData(db, w, u), warnings: [] };
    },
    moveSlot(db, p, u) {
      const w = mondayOf(p.weekStart);
      const base = db.slots.find(s => s.slotId === p.slotId);
      if (!base) throw new Error('Session not found');
      const cur = effSlot(db, base, w);
      if (cur.off) throw new Error('This session is removed in this week – restore it first');
      if (slotDate(w, cur.day) + 'T' + cur.start <= vnNow()) throw new Error('This session has already started – its time can no longer be changed');
      const sameWeek = o => o.slotId === base.slotId && o.scope === 'week' && o.weekStart === w;
      if (p.reset) {
        db.overrides = db.overrides.filter(o => !sameWeek(o));
      } else {
        const day = String(p.day || '').toUpperCase(), start = p.start, end = p.end, scope = p.scope === 'from' ? 'from' : 'week';
        if (!DAYS.includes(day)) throw new Error('Invalid day');
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(end)) throw new Error('Invalid time (use HH:mm)');
        if (end <= start) throw new Error('The end time must be after the start time');
        if (slotDate(w, day) + 'T' + start <= vnNow()) throw new Error('The new time is already in the past');
        if (day === cur.day && start === cur.start && end === cur.end) throw new Error('The time did not change');
        db.overrides = db.overrides.filter(o => !(scope === 'from' ? (o.slotId === base.slotId && o.weekStart >= w) : sameWeek(o)));
        const usual = effSlot(db, base, w);
        if (scope === 'from' || usual.day !== day || usual.start !== start || usual.end !== end) {
          db.overrides.push({ weekStart: w, slotId: base.slotId, scope, day, start, end, updatedBy: u.email });
        }
      }
      const next = effSlot(db, base, w);
      return { week: weekData(db, w, u), warnings: [], message: 'Moved ' + base.label + ' to ' + next.day + ' ' + next.start + '–' + next.end };
    },
    removeSlot(db, p, u) {
      const w = mondayOf(p.weekStart);
      const base = db.slots.find(s => s.slotId === p.slotId);
      if (!base) throw new Error('Session not found');
      const cur = effSlot(db, base, w), id = base.slotId, scope = p.scope === 'from' ? 'from' : 'week';
      const sameWeek = o => o.slotId === id && o.scope === 'week' && o.weekStart === w;
      const times = { day: cur.day, start: cur.start, end: cur.end };
      let message;
      if (p.restore) {
        if (!cur.off) throw new Error('This session is not removed');
        const wk = db.overrides.filter(sameWeek).pop();
        const from = db.overrides.filter(o => o.slotId === id && o.scope === 'from' && o.weekStart <= w).sort((x, y) => (x.weekStart < y.weekStart ? 1 : -1))[0];
        if (wk && wk.off) db.overrides = db.overrides.filter(o => !sameWeek(o));
        else if (scope === 'from' && from && from.weekStart === w) db.overrides = db.overrides.filter(o => !(o.slotId === id && o.scope === 'from' && o.weekStart === w));
        else {
          db.overrides = db.overrides.filter(o => !(scope === 'from' ? o.slotId === id && o.weekStart >= w : sameWeek(o)));
          db.overrides.push(Object.assign({ weekStart: w, slotId: id, scope, off: false, updatedBy: u.email }, times));
        }
        message = 'Restored ' + base.label + (scope === 'from' && !(wk && wk.off) ? ' from this week on' : ' for this week');
      } else {
        if (cur.off) throw new Error('This session is already removed in this week');
        if (slotDate(w, cur.day) + 'T' + cur.start <= vnNow()) throw new Error('This session has already started – it can no longer be removed');
        db.overrides = db.overrides.filter(o => !(scope === 'from' ? o.slotId === id && o.weekStart >= w : sameWeek(o)));
        db.overrides.push(Object.assign({ weekStart: w, slotId: id, scope, off: true, updatedBy: u.email }, times));
        let n = 0;
        db.registrations.forEach(r => { if (r.slotId === id && (scope === 'from' ? r.weekStart >= w : r.weekStart === w) && (r.status === 'pending' || r.status === 'approved')) { r.status = 'cancelled'; n++; } });
        message = 'Removed ' + base.label + (scope === 'from' ? ' from this week on' : ' for this week') + (n ? ' – cancelled ' + n + ' sign-up(s)' : '');
      }
      return { week: weekData(db, w, u), warnings: [], message };
    },
    sendMeetings(db, p, u) {
      const w = mondayOf(p.weekStart);
      db.meetings = db.meetings || [];
      let n = 0;
      weekData(db, w, u).slots.forEach(s => {
        if (p.slotIds && !p.slotIds.includes(s.slotId)) return;
        if (slotDate(w, s.day) + 'T' + s.start <= vnNow()) return;
        let before = false;
        db.meetings.filter(m => m.weekStart === w && m.slotId === s.slotId).forEach(m => { before = m.status === 'reset' ? false : m.status === 'failed' ? before : true; });
        if (before && !p.force) return;
        const regs = active(db, w, s.slotId);
        if (!regs.length) return;
        const emails = regs.map(r => r.email);
        db.meetings.push({ weekStart: w, slotId: s.slotId, start: s.start, end: s.end, attendees: emails.join(';'), sentAt: vnNow().replace('T', ' ').slice(0, 16), sentBy: u.name, status: before ? 'resent' : 'sent', note: '' }); n++;
      });
      return { week: weekData(db, w, u), warnings: [], message: 'Demo: would send ' + n + ' meeting invite(s) to Teams' };
    },
    resetMeetings(db, p, u) {
      const w = mondayOf(p.weekStart);
      db.meetings = db.meetings || [];
      const state = {};
      db.meetings.filter(m => m.weekStart === w).forEach(m => { if (m.status === 'reset') delete state[m.slotId]; else if (m.status !== 'failed') state[m.slotId] = m; });
      const ids = Object.keys(state).filter(id => !p.slotIds || p.slotIds.includes(id));
      ids.forEach(id => db.meetings.push({ weekStart: w, slotId: id, start: state[id].start, end: state[id].end, attendees: '', sentAt: vnNow().replace('T', ' ').slice(0, 16), sentBy: u.name, status: 'reset', note: 'Marked as not sent' }));
      return { week: weekData(db, w, u), warnings: [], message: ids.length + ' session(s) marked as not sent – you can send them again' };
    },
    myFeedback(db, p, u) {
      const items = (db.feedback || []).filter(f => f.email === lc(u.email) && f.status === 'published').map(f => {
        const s = db.slots.find(x => x.slotId === f.slotId) || {};
        return Object.assign({}, f, { label: s.label || f.slotId, day: s.day, start: s.start, date: s.day ? slotDate(f.weekStart, s.day) : f.weekStart });
      }).sort((a, b) => (b.weekStart + b.date).localeCompare(a.weekStart + a.date));
      const me = db.members.find(m => m.email === lc(u.email)) || {};
      return { items, reports: me.reports !== 'no' };
    },
    setMyReports(db, p, u) {
      const me = db.members.find(m => m.email === lc(u.email));
      if (me) me.reports = p.on ? 'yes' : 'no';
      return { reports: !!p.on, message: p.on ? 'You will get your session feedback in Teams' : 'Session feedback will no longer be sent to you in Teams – you can still read it here' };
    },
    processReport(db, p, u) {
      const joined = (db.attendance || []).filter(x => x.weekStart === mondayOf(p.weekStart) && x.slotId === p.slotId && x.present);
      if (p.start) return { status: 'writing', note: '', open: true };
      const items = joined.map(x => ({ slotId: p.slotId, email: x.email, summary: 'Demo note.', good: ['You asked good questions.'], improve: [], tips: ['Try "How about you?"'] }));
      const r = actions.saveFeedback(db, { weekStart: p.weekStart, slotId: p.slotId, items }, u);
      return { status: 'done', note: 'Saved as drafts – check and send them in Admin', open: false, week: r.week };
    },
    saveFeedback(db, p, u) {
      db.feedback = db.feedback || [];
      let added = 0, updated = 0, week = p.weekStart ? mondayOf(p.weekStart) : '';
      const skipped = [];
      const arr = v => Array.isArray(v) ? v : String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
      (p.items || []).forEach(it => {
        let ex = it.id ? db.feedback.find(f => f.id === it.id) : null;
        const k = lc(it.email || it.name);
        const m = ex ? db.members.find(x => x.email === ex.email) : (db.members.find(x => lc(x.email) === k) || db.members.find(x => nameKey(x.name) === nameKey(it.email || it.name)));
        const slotId = ex ? ex.slotId : String(it.slotId || '');
        if (!m || !slotId) { skipped.push(it.name || it.email || '?'); return; }
        const wk = ex ? ex.weekStart : mondayOf(it.weekStart || p.weekStart);
        week = week || wk;
        ex = ex || db.feedback.find(f => f.weekStart === wk && f.slotId === slotId && f.email === lc(m.email));
        const patch = {};
        ['good', 'improve', 'tips'].forEach(x => { if (it[x] !== undefined) patch[x] = arr(it[x]); });
        if (it.summary !== undefined) patch.summary = String(it.summary || '');
        ['minutes', 'turns'].forEach(x => { if (it[x] !== undefined && it[x] !== '') patch[x] = Number(it[x]) || 0; });
        if (ex) { Object.assign(ex, patch); updated++; }
        else { db.feedback.push(Object.assign({ id: uid(), weekStart: wk, slotId, email: lc(m.email), name: m.name, minutes: '', turns: '', summary: '', good: [], improve: [], tips: [], status: 'draft' }, patch)); added++; }
      });
      return { week: weekData(db, week || p.weekStart, u), skipped, message: 'Saved feedback: ' + added + ' new, ' + updated + ' updated' + (skipped.length ? ' – not matched to a member: ' + skipped.join(', ') : '') };
    },
    publishFeedback(db, p, u) {
      const on = p.publish !== false;
      const list = (db.feedback || []).filter(f => (p.ids || []).includes(f.id));
      list.forEach(f => { f.status = on ? 'published' : 'draft'; });
      return { week: weekData(db, p.weekStart, u), message: (on ? 'Published ' : 'Moved back to draft: ') + list.length + ' feedback(s)' };
    },
    deleteFeedback(db, p, u) {
      db.feedback = (db.feedback || []).filter(f => !(p.ids || []).includes(f.id));
      return { week: weekData(db, p.weekStart, u), message: 'Deleted ' + (p.ids || []).length + ' feedback(s)' };
    },
    testTeams: () => ({ message: 'Demo: would send a test message to Teams' }),
    weekReport: (db, p, u) => weekReport(db, mondayOf(p.weekStart), u),
    sendWeekReport: (db, p, u) => Object.assign(weekReport(db, mondayOf(p.weekStart), u), { message: 'Demo: would send the week report (' + mondayOf(p.weekStart) + ') to Teams' }),
    sendReview(db, p, u) {
      const r = actions.saveReview(db, p, u);
      return Object.assign(r, { message: 'Demo: would send the ' + p.month + ' review to Teams' });
    },
    monthlyReport: (db, p) => ({ month: p.month, rows: review(db, p.month) }),
    saveReview(db, p, u) {
      (p.rows || []).forEach(e => {
        const ex = db.reviews.find(r => r.month === p.month && r.email === e.email);
        if (ex) Object.assign(ex, { rating: e.rating, comment: e.comment, reviewedBy: u.email });
        else db.reviews.push({ month: p.month, email: e.email, rating: e.rating, comment: e.comment, reviewedBy: u.email });
      });
      return { month: p.month, rows: review(db, p.month), message: 'Saved review for ' + p.month };
    },
  };

  function setStatus(db, p, u, status) {
    const ids = p.ids || [];
    db.registrations.forEach(r => {
      if (!ids.includes(r.id) || r.status === 'cancelled') return;
      r.status = status;
    });
    return { week: weekData(db, p.weekStart, u), warnings: [], message: (status === 'approved' ? 'Approved ' : 'Rejected ') + ids.length + ' sign-up(s)' };
  }

  const ADMIN = ['answerPrivate', 'approve', 'reject', 'importAttendance', 'setAttendance', 'monthlyReport', 'saveReview', 'moveSlot', 'removeSlot', 'sendReview', 'sendWeekReport', 'weekReport', 'testTeams', 'sendMeetings', 'resetMeetings', 'saveFeedback', 'publishFeedback', 'deleteFeedback', 'addToSession', 'processReport'];

  async function call(action, payload, token) {
    await new Promise(r => setTimeout(r, 150));
    const db = load();
    const fn = actions[action];
    if (!fn) throw new Error('Unknown action ' + action);
    let user = null;
    if (action !== 'login') {
      user = userFrom(db, token);
      if (ADMIN.includes(action) && user.role !== 'admin') throw new Error('Only admins can do this');
    }
    const out = fn(db, payload, user);
    save(db);
    return JSON.parse(JSON.stringify(out));
  }

  return { call, reset: () => localStorage.removeItem(KEY) };
})();
