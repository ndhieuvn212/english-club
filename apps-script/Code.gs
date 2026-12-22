/**
 * English Club – Google Apps Script backend
 * -------------------------------------------------------------
 * Gắn script này vào 1 Google Sheet (Extensions → Apps Script),
 * chạy hàm setup() 1 lần, rồi Deploy → Web app (Execute as: Me,
 * Who has access: Anyone). Dán URL /exec vào assets/config.js.
 *
 * Thông báo Microsoft Teams: dán URL webhook (Teams Workflows) vào
 * Config → TEAMS_WEBHOOK_URL, rồi chạy testTeams() 1 lần để cấp quyền.
 */

const TZ = 'Asia/Ho_Chi_Minh';
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const SHEETS = {
  Config: ['key', 'value', 'note'],
  Slots: ['slotId', 'label', 'day', 'start', 'end', 'type', 'capacity', 'active', 'fromWeek', 'toWeek'],
  Members: ['email', 'name', 'team', 'role', 'active', 'teams', 'dob', 'reports'],
  Registrations: ['id', 'weekStart', 'slotId', 'email', 'name', 'topic', 'status', 'createdAt', 'updatedAt', 'approvedBy', 'approvedAt'],
  Attendance: ['weekStart', 'slotId', 'date', 'email', 'name', 'minutes', 'present', 'source', 'updatedAt'],
  SlotOverrides: ['weekStart', 'slotId', 'scope', 'day', 'start', 'end', 'updatedBy', 'updatedAt', 'off'],
  Meetings: ['weekStart', 'slotId', 'subject', 'start', 'end', 'attendees', 'sentAt', 'sentBy', 'status', 'note'],
  MeetingLinks: ['weekStart', 'slotId', 'joinUrl', 'subject', 'createdAt'],
  TeamsAttendance: ['weekStart', 'slotId', 'members', 'events', 'fetchedAt'],
  Feedback: ['id', 'weekStart', 'slotId', 'email', 'name', 'minutes', 'turns', 'summary', 'good', 'improve', 'tips', 'status', 'createdBy', 'createdAt', 'updatedAt', 'publishedAt', 'sentAt'],
  AutoReports: ['weekStart', 'slotId', 'status', 'tries', 'requestedAt', 'attRequestedAt', 'startedAt', 'jobKey', 'manual', 'note', 'updatedAt'],
  SessionReports: ['weekStart', 'slotId', 'summary', 'support', 'updatedBy', 'updatedAt'],
  WeeklyProgress: ['id', 'weekStart', 'email', 'name', 'summary', 'improved', 'focus', 'status', 'createdBy', 'createdAt', 'updatedAt', 'sentAt'],
  Holidays: ['date', 'name'],
  SessionLimits: ['weekStart', 'slotId', 'limit', 'setBy', 'setByName', 'updatedAt', 'mode'],
  SessionInvites: ['id', 'weekStart', 'slotId', 'email', 'name', 'invitedBy', 'invitedByName', 'status', 'message', 'createdAt', 'updatedAt'],
  Visits: ['id', 'date', 'email', 'name', 'start', 'end', 'minutes'],
  MonthlyReview: ['month', 'email', 'name', 'team', 'registered', 'approved', 'attended', 'attendanceRate', 'weeksMetTarget', 'weeks', 'rating', 'comment', 'reviewedBy', 'updatedAt'],
};

const DEFAULT_CONFIG = [
  ['MIN_PER_WEEK', '2', 'Số buổi small group tối thiểu mỗi thành viên cần chọn mỗi tuần'],
  ['MAX_PER_SESSION', '4', 'Số người tối đa trong mỗi buổi small group thường (Session 1, 2, …). Để trống = dùng cột capacity của sheet Slots. Buổi có tên riêng (Self weekly review, All Members) luôn dùng capacity của Slots'],
  ['ATTEND_MIN_MINUTES', '20', 'Số phút tối thiểu (từ file CSV điểm danh) để tính là có mặt'],
  ['REG_OPEN_WEEKS_AHEAD', '1', 'Được đăng ký trước tối đa bao nhiêu tuần'],
  ['TEAMS_WEBHOOK_URL', '', 'URL webhook của Teams Workflows ("Post to a channel when a webhook request is received"). Để trống = không gửi'],
  ['TEAMS_EMAIL_DOMAIN', 'cisbox.com', 'Đuôi email gắn vào Teams ID ở cột Members.teams (vd. hieu.nguyen → hieu.nguyen@cisbox.com)'],
  ['TEAMS_NOTIFY', 'register,cancel,approve,reject,move', 'Các sự kiện gửi lên Teams channel, cách nhau bằng dấu phẩy'],
  ['MEETING_FLOW_URL', '', 'URL của flow Power Automate "English Club – Create meetings" (tự tạo cuộc họp Teams cho từng buổi). Để trống = tắt'],
  ['MEETING_TIMES', 'local', 'Giờ gửi sang flow: local = giờ VN (flow chọn múi giờ UTC+07 / SE Asia); utc = giờ UTC (flow chọn múi giờ UTC)'],
  ['ADMIN_PASSWORD', '', 'Mật khẩu riêng cho tài khoản admin/tutor (thành viên vẫn đăng nhập bằng tên). Để trống = admin đăng nhập bằng tên như mọi người'],
  ['ATTEND_FLOW_URL', '', 'URL của flow Power Automate "English Club – Get attendance" (đọc danh sách người đã vào họp từ Teams). Để trống = tắt nút "Get from Teams"'],
  ['MESSAGE_FLOW_URL', '', 'URL của flow Power Automate "English Club – Send message" (gửi góp ý vào chat Teams của từng người). Để trống = tắt nút gửi Teams'],
  ['UPDATE_MEETING_FLOW_URL', '', 'URL của flow Power Automate "English Club – Update meeting" (cập nhật người dự trong cuộc họp Teams đã gửi: tutor thêm người / Reject, và đăng ký / huỷ khi SYNC_ON_SIGNUP = yes). Để trống = tắt'],
  ['AUTO_REPORTS', 'false', 'Tự động sau buổi học (điểm danh, session report, góp ý): false = tắt, draft = chỉ lưu nháp, true = công bố và gửi Teams cho từng người sau 1 tiếng'],
  ['TRANSCRIPT_FLOW_URL', '', 'URL của flow Power Automate "English Club – Get transcript" (đọc transcript từ OneDrive). Cần cho AUTO_REPORTS'],
  ['CLAUDE_TASK_URL', '', 'Fire URL của tác vụ cloud "English Club report" (claude.ai/code/routines → Edit → Trigger → API). Cần cho AUTO_REPORTS và nút Process'],
  ['CLAUDE_TASK_TOKEN', '', 'Token của trigger API đó (chỉ hiện 1 lần khi tạo)'],
  ['AUTO_REPORT_OWNER', '', 'Email Teams của người nhận tin báo khi report tự động đã gửi hoặc bị lỗi. Để trống = không báo'],
  ['SEND_BEFORE', 'no', 'yes = buổi nào chưa gửi lời mời Teams thì tự gửi trước giờ học SEND_BEFORE_HOURS tiếng, chỉ cho người đã đăng ký (không ai đăng ký thì thôi); không khoá sign-up. Kiểm tra mỗi 15 phút'],
  ['SEND_BEFORE_HOURS', '1', 'Gửi lời mời trước giờ học bao nhiêu tiếng khi SEND_BEFORE = yes (vd. 1, 2, 0.5)'],
  ['TEAMS_CHANNEL_URL', '', 'Link Teams channel của club (Teams → channel → … → Get link to channel). Có link thì trang web hiện "📢 Club updates" cho mọi người sau khi đăng nhập. Để trống = ẩn'],
  ['INVITE_FLOW_URL', '', 'Tuỳ chọn: URL flow Power Automate riêng cho tin rủ bạn (vd. gửi bằng Flow bot). Để trống = dùng MESSAGE_FLOW_URL'],
  ['PRIVATE_SESSIONS', 'no', 'yes = thành viên trong PRIVATE_USERS xin được buổi riêng với tutor (chạy song song với buổi public), no = tắt. Buổi đã được tutor nhận thì vẫn giữ khi tắt'],
  ['PRIVATE_TUTOR', '', 'Tutor của buổi riêng: tên (đúng như cột name của sheet Members) hoặc email Teams. Người này nhận yêu cầu, bấm Accept / Decline và được mời họp; đổi lúc nào cũng được. Chỉ 1 người. Để trống = người có role tutor trong Members'],
  ['PRIVATE_USERS', '', 'Tên các thành viên được xin buổi riêng với tutor, đúng như cột name của sheet Members, cách nhau bằng dấu phẩy'],
  ['PRIVATE_ROOMS', 'no', 'yes = thành viên tự tạo phòng riêng (chạy song song với buổi public) và chọn người vào, no = tắt. Phòng đã tạo thì vẫn giữ khi tắt'],
  ['PRIVATE_ROOM_USERS', '', 'Tên các thành viên được tạo phòng riêng, cách nhau bằng dấu phẩy. Để trống = mọi thành viên'],
  ['PRIVATE_ROOM_MAX', '4', 'Số người tối đa trong 1 phòng riêng, tính cả người tạo'],
  ['SITE_URL', 'https://ndhieuvn212.github.io/english-club/', 'Địa chỉ trang web, dùng làm link trong tin nhắn rủ bạn vào buổi'],
  ['SYNC_ON_SIGNUP', 'no', 'yes = khi thành viên tự đăng ký / huỷ một buổi đã gửi lời mời Teams thì cập nhật lời mời ngay (flow Update meeting); buổi của tuần hiện tại chưa gửi lời mời thì gửi ngay cho người vừa đăng ký. no = không cập nhật. Tutor thêm người vào buổi / Reject thì luôn cập nhật'],
  ['AUTO_LOCK_SEND', 'yes', 'yes = 00:05 thứ Hai tự gửi lời mời Teams cho người đã đăng ký (buổi không ai đăng ký thì không gửi). no = admin gửi (🤖 Send) bằng tay. Tuần đang diễn ra không bị khoá: thành viên đăng ký / huỷ được tới khi buổi kết thúc; admin khoá tay bằng Approve & lock'],
];

/**
 * Lịch chuẩn (từ 21/12/2026): mỗi buổi 45 phút, bắt đầu đúng giờ chẵn (:00), buổi sau bắt đầu ở giờ chẵn kế tiếp.
 * Thứ 2–6: 08:00, 18:00, 19:00, 20:00, 21:00, 22:00; Thứ 7, Chủ nhật: 07:00, 08:00 … 22:00 (buổi cuối 22:00–22:45).
 */
const SESSION_MIN = 45;
const SCHEDULE = {
  MON: [['08:00', '09:00'], ['18:00', '22:45']], TUE: [['08:00', '09:00'], ['18:00', '22:45']],
  WED: [['08:00', '09:00'], ['18:00', '22:45']], THU: [['08:00', '09:00'], ['18:00', '22:45']],
  FRI: [['08:00', '09:00'], ['18:00', '22:45']], SAT: [['07:00', '22:45']], SUN: [['07:00', '22:45']],
};

function scheduleSlots_() {
  const toMin = t => { const p = t.split(':').map(Number); return p[0] * 60 + p[1]; };
  const hm = m => ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2);
  const out = [];
  DAYS.forEach(day => (SCHEDULE[day] || []).forEach(w => {
    for (let m = toMin(w[0]); m + SESSION_MIN <= toMin(w[1]); m += 60) {
      out.push({ slotId: day + hm(m).replace(':', ''), label: 'Session ' + (out.length + 1), day, start: hm(m), end: hm(m + SESSION_MIN), type: 'small', capacity: 4, active: 'TRUE' });
    }
  }));
  return out;
}

const DEFAULT_SLOTS = scheduleSlots_().map(o => SHEETS.Slots.map(h => (o[h] === undefined ? '' : o[h])))
  .concat([['ALL', 'All Members', 'SUN', '10:00', '11:00', 'all', 99, 'TRUE', '', '']]);

// Mỗi sheet đọc 1 lần cho cả yêu cầu. Chỉ gồm hành động chỉ đọc, hoặc chỉ ghi bằng append_/update_/deleteRows_ bên trong withLock_.
const READ_ACTIONS = ['getWeek', 'login', 'myFeedback', 'progressData', 'register', 'updateTopic', 'cancel', 'approve', 'reject', 'setLimit', 'answerRequest', 'setMode', 'inviteFriend', 'answerInvite', 'askPrivate', 'answerPrivate', 'createRoom'];
const KEY_ACTIONS = ['login', 'autoJob', 'autoResult']; // không cần token: login tự kiểm tra mật khẩu, auto* tự kiểm tra jobKey
const ADMIN_ACTIONS = ['approve', 'reject', 'importAttendance', 'setAttendance', 'monthlyReport', 'saveReview', 'moveSlot', 'removeSlot', 'sendReview', 'sendWeekReport', 'weekReport', 'testTeams', 'sendMeetings', 'resetMeetings', 'saveFeedback', 'publishFeedback', 'deleteFeedback', 'saveReport', 'sendFeedback', 'progressData', 'saveProgress', 'publishProgress', 'sendProgress', 'deleteProgress', 'fetchTeamsAttendance', 'teamsAttendancePreview', 'applyTeamsAttendance', 'addToSession', 'setupAutoMeetings', 'setupAutoReports', 'processReport', 'checkAutoReports', 'saveDobs', 'addHolidays'];

/* =============================================================
 * Setup & triggers (chạy tay trong editor)
 * ============================================================= */

function setup() {
  Object.keys(SHEETS).forEach(ensureSheet_);
  // Sheet cũ: thêm các cột mới (vd. Members.teams) vào cuối hàng tiêu đề
  Object.keys(SHEETS).forEach(ensureHeaders_);
  const haveKeys = rows_('Config').map(r => r.key);
  DEFAULT_CONFIG.forEach(r => { if (haveKeys.indexOf(r[0]) < 0) sheet_('Config').appendRow(r); });
  if (sheet_('Slots').getLastRow() < 2) DEFAULT_SLOTS.forEach(r => sheet_('Slots').appendRow(r));
  if (sheet_('Members').getLastRow() < 2) {
    const me = Session.getActiveUser().getEmail() || 'admin@example.com';
    sheet_('Members').appendRow([me, 'Admin', 'Dev VN', 'admin', 'TRUE']);
  }
  secret_();
  Logger.log('Setup xong. Hãy thêm thành viên vào sheet Members (đăng nhập bằng cột name).');
}

/** Gửi thử 1 tin lên Teams channel (chạy tay 1 lần để cấp quyền gọi URL bên ngoài). */
function testTeams() {
  if (!cfg_().TEAMS_WEBHOOK_URL) throw new Error('Chưa có TEAMS_WEBHOOK_URL trong sheet Config');
  const ok = notifyTeams_('test', '✅ English Club – test message', [['Sent at', stamp_()]], true);
  Logger.log(ok ? 'Đã gửi. Kiểm tra Teams channel.' : 'Gửi lỗi – xem log ở trên.');
}

/** Tạo trigger: chốt báo cáo tháng trước vào 06:00 ngày 1 hằng tháng. */
function setupTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('monthlyReviewJob').timeBased().onMonthDay(1).atHour(6).inTimezone(TZ).create();
}

/** Tạo trigger 00:05 thứ Hai: tự gửi lời mời họp cho tuần mới (chỉ chạy khi AUTO_SEND_MEETINGS = true). */
function setupMeetingTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendMeetingsJob').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendMeetingsJob').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(0).nearMinute(5).inTimezone(TZ).create();
  ensureConfigKeys_();
  Logger.log('Đã tạo trigger. Đặt AUTO_SEND_MEETINGS = true trong sheet Config để bật.');
}

/**
 * Mỗi 15 phút: khi Config.SEND_BEFORE = yes, buổi nào bắt đầu trong SEND_BEFORE_HOURS tiếng tới mà chưa gửi lời mời
 * thì gửi lời mời cho người đã đăng ký (không khoá sign-up). Buổi đã gửi / không ai đăng ký thì bỏ qua.
 */
function sendBeforeJob() {
  try { privExpire_(); } catch (e) { console.warn('privExpire_: ' + e); }
  const cfg = cfg_();
  if (!yes_(cfg.SEND_BEFORE)) return;
  const hours = Number(String(cfg.SEND_BEFORE_HOURS || '1').replace(',', '.'));
  if (!(hours > 0)) return;
  const now = nowVN_();
  const until = Utilities.formatDate(new Date(Date.now() + hours * 3600000), TZ, "yyyy-MM-dd'T'HH:mm");
  const sys = { name: 'Auto (before session)', email: 'system', role: 'admin' };
  const cur = mondayOf_(todayVN_());
  [cur, addDays_(cur, 7)].forEach(week => {
    if (week > until.slice(0, 10)) return;
    const d = weekData_(week, sys);
    const sent = sentMap_(week, {});
    const due = d.slots.filter(s => {
      const at = slotDate_(week, s.day) + 'T' + hhmm_(s.start);
      return at > now && at <= until && !sent[s.slotId] && activeRegs_(week, s.slotId).length;
    }).map(s => s.slotId);
    if (!due.length) return;
    try { Logger.log(sendMeetings_(week, due, false, sys).message); } catch (e) { console.warn('sendBeforeJob: ' + e); }
  });
}

function yes_(v) {
  return ['yes', 'y', 'true', '1', 'on', 'có', 'co'].indexOf(lc_(v)) >= 0;
}

function sendMeetingsJob() {
  if (!autoLockSend_()) return;
  const res = sendMeetings_(mondayOf_(todayVN_()), null, false, { name: 'Auto (Monday)', email: 'system', role: 'admin' });
  Logger.log(res.message);
}

/** Thêm các cột còn thiếu (theo SHEETS) vào cuối hàng tiêu đề của 1 sheet. */
function ensureHeaders_(name) {
  const sh = sheet_(name);
  const names = SHEETS[name];
  const head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
  // Hàng tiêu đề lệch (vd. cột mới nằm sau vài ô trống): nếu phần đầu khớp SHEETS và phần còn lại chỉ là ô trống / tên cột mới
  // thì ghi lại đúng thứ tự SHEETS – dữ liệu luôn được ghi theo thứ tự này.
  let k = 0;
  while (k < head.length && k < names.length && head[k] === names[k]) k++;
  if (k > 0 && k < Math.max(head.length, names.length) && head.slice(k).every(h => h === '' || names.indexOf(h) >= k)) {
    sh.getRange(1, 1, 1, names.length).setValues([names]).setFontWeight('bold');
    if (head.length > names.length) sh.getRange(1, names.length + 1, 1, head.length - names.length).clearContent();
    return;
  }
  while (head.length && head[head.length - 1] === '') head.pop();
  names.filter(h => head.indexOf(h) < 0).forEach(h => {
    const c = head.length + 1;
    head.push(h);
    sh.getRange(1, c).setValue(h).setFontWeight('bold');
  });
}

/** Thêm các key còn thiếu (theo DEFAULT_CONFIG) vào sheet Config, giữ nguyên giá trị đang có. */
function ensureConfigKeys_() {
  const have = rows_('Config').map(r => r.key);
  DEFAULT_CONFIG.forEach(r => { if (have.indexOf(r[0]) < 0) sheet_('Config').appendRow(r); });
}

function monthlyReviewJob() {
  const today = todayVN_();
  const prev = addDays_(today.slice(0, 8) + '01', -1).slice(0, 7);
  withLock_(() => saveReviewRows_(prev, [], 'system'));
}

/* =============================================================
 * HTTP entry points
 * ============================================================= */

function doGet() {
  autoConfigKeys_();
  migrateSchedule_();
  return json_({ ok: true, data: { service: 'english-club', time: nowVN_(), schedule: PropertiesService.getScriptProperties().getProperty('SCHEDULE_LOG') || '' } });
}

/**
 * Thêm các key mới của DEFAULT_CONFIG vào sheet Config (chỉ thêm, không sửa giá trị có sẵn),
 * 1 lần cho mỗi bộ key mới – sau khi deploy không cần chạy setup bằng tay.
 */
function autoConfigKeys_() {
  try {
    const sig = DEFAULT_CONFIG.map(r => r[0]).join(',');
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('CONFIG_KEYS') === sig) return;
    withLock_(() => {
      if (props.getProperty('CONFIG_KEYS') === sig) return;
      ensureConfigKeys_();
      const jobs = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
      if (jobs.indexOf('sendMeetingsJob') < 0) setupMeetingTrigger();
      if (jobs.indexOf('sendBeforeJob') < 0) ScriptApp.newTrigger('sendBeforeJob').timeBased().everyMinutes(15).create();
      props.setProperty('CONFIG_KEYS', sig);
    });
  } catch (err) {
    console.warn('autoConfigKeys_: ' + err);
  }
}

/**
 * Đổi sang lịch 45 phút (SCHEDULE) 1 lần, chạy tự động ở request đầu tiên sau khi deploy:
 * - đổi tên "Weekly review" → "Self weekly review", "Monthly review" → "Self monthly review";
 * - các buổi "Session N" cũ dừng từ tuần SCHEDULE_FROM (buổi nào tuần đó đã có người đăng ký hoặc đã gửi lời mời thì vẫn giữ tuần đó, dừng từ tuần sau);
 * - thêm các buổi 45 phút mới từ tuần SCHEDULE_FROM (tuần sau nếu trùng giờ 1 buổi cũ còn giữ); bỏ buổi trùng giờ buổi có tên riêng (review, All Members).
 * Lần 2 (v45h): buổi 45 phút lệch giờ (vd 18:45) của lần 1 dừng lại (tuần đầu đã có người đăng ký/đã gửi lời mời thì giữ tuần đó), thêm buổi đúng giờ chẵn còn thiếu.
 * Lần 3 (v45h2): buổi "Session N" cũ còn giữ tuần SCHEDULE_FROM cũng rút còn 45 phút (cả dời giờ áp dụng tuần đó).
 * Lần 4 (v45h3): buổi Self weekly/monthly review cũng 45 phút.
 * Lần 5 (v45h4): thêm buổi 22:00–22:45 mỗi ngày.
 * Các tuần trước giữ nguyên lịch cũ (cột fromWeek / toWeek của sheet Slots).
 */
const SCHEDULE_FROM = '2026-12-21';
const SCHEDULE_VERSION = 'v45h4-' + SCHEDULE_FROM;

function migrateSchedule_() {
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('SCHEDULE_VERSION') === SCHEDULE_VERSION) return;
    withLock_(() => {
      if (props.getProperty('SCHEDULE_VERSION') === SCHEDULE_VERSION) return;
      ensureHeaders_('Slots');
      const sh = sheet_('Slots'), head = SHEETS.Slots;
      const col = h => head.indexOf(h) + 1;
      const W = SCHEDULE_FROM, prev = addDays_(W, -7), next = addDays_(W, 7);
      const ovs = overrides_(), sent = sentMap_(W, {});
      const toMin = t => { const p = hhmm_(t).split(':').map(Number); return p[0] * 60 + p[1]; };
      const hm = m => ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2);
      const overlaps = (a, b) => a.day === b.day && toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);
      const regular = s => s.type !== 'all' && /^(session \d*)?$/i.test(String(s.label || '').trim());
      const log = { renamed: 0, stopped: 0, keptThisWeek: [], added: 0, skipped: [], shortened: 0 };
      const named = [], kept = [];
      const wanted = scheduleSlots_().map(n => n.slotId);
      const short = t => hm(toMin(t) + SESSION_MIN);
      const setEnd = (shName, r, t) => sheet_(shName).getRange(r._row, sheet_(shName).getRange(1, 1, 1, sheet_(shName).getLastColumn()).getValues()[0].indexOf('end') + 1).setNumberFormat('@').setValue(t);
      rows_('Slots').filter(isActive_).forEach(b => {
        const label = String(b.label || '').trim();
        if (/^weekly review$/i.test(label)) { sh.getRange(b._row, col('label')).setValue('Self Weekly Review'); log.renamed++; }
        if (/^monthly review$/i.test(label)) { sh.getRange(b._row, col('label')).setValue('Self Monthly Review'); log.renamed++; }
        if (b.toWeek && String(b.toWeek) < W) return;
        const cur = effSlot_(b, W, ovs);
        if (/^(self )?(weekly|monthly) review$/i.test(label)) { // buổi review cũng 45 phút (từ tuần W)
          log.review = log.review || [];
          if (b.start && hhmm_(b.end) !== short(b.start)) { setEnd('Slots', b, short(b.start)); log.reviewShortened = (log.reviewShortened || 0) + 1; }
          ovs.filter(o => String(o.slotId) === String(b.slotId) && o.start && (o.weekStart >= W || o.scope === 'from'))
            .forEach(o => { if (hhmm_(o.end) !== short(o.start)) { setEnd('SlotOverrides', o, short(o.start)); log.reviewShortened = (log.reviewShortened || 0) + 1; } });
          if (cur.start) cur.end = short(cur.start);
          log.review.push(label + ' ' + cur.day + ' ' + cur.start + '–' + cur.end);
        }
        if (!regular(b)) { if (!cur.off) named.push(cur); return; }
        const grid = /^[A-Z]{3}\d{4}$/.test(String(b.slotId)) && String(b.fromWeek) >= W;
        if (grid && wanted.indexOf(String(b.slotId)) >= 0) return; // vẫn có trong lịch mới
        if (grid) { // buổi 45 phút lệch giờ của lần chuyển trước: bỏ; đã có người đăng ký tuần đầu thì giữ tuần đó
          const first = String(b.fromWeek), busyG = !cur.off && (activeRegs_(first, b.slotId).length > 0 || sentMap_(first, {})[String(b.slotId)]);
          sh.getRange(b._row, col('toWeek')).setValue(busyG ? first : addDays_(first, -7));
          if (busyG && first === W) { kept.push(cur); log.keptThisWeek.push(cur.day + ' ' + cur.start); }
          log.stopped++; return;
        }
        if (String(b.toWeek) === W) { // buổi cũ đã giữ tuần này ở lần chuyển trước: rút còn 45 phút
          if (b.start && hhmm_(b.end) !== short(b.start)) { setEnd('Slots', b, short(b.start)); log.shortened++; }
          ovs.filter(o => String(o.slotId) === String(b.slotId) && o.start && (o.weekStart === W || (o.scope === 'from' && o.weekStart <= W)))
            .forEach(o => { if (hhmm_(o.end) !== short(o.start)) { setEnd('SlotOverrides', o, short(o.start)); log.shortened++; } });
          if (cur.start) cur.end = short(cur.start);
          log.keptThisWeek.push(cur.day + ' ' + cur.start);
          kept.push(cur); return;
        }
        const busy = !cur.off && (activeRegs_(W, b.slotId).length > 0 || sent[String(b.slotId)]);
        if (busy) { kept.push(cur); log.keptThisWeek.push(cur.day + ' ' + cur.start); }
        sh.getRange(b._row, col('toWeek')).setValue(busy ? W : prev);
        log.stopped++;
      });
      const have = rows_('Slots').map(s => String(s.slotId));
      scheduleSlots_().forEach(n => {
        if (have.indexOf(n.slotId) >= 0) return;
        if (named.some(x => overlaps(n, x))) { log.skipped.push(n.day + ' ' + n.start); return; }
        n.fromWeek = kept.some(x => overlaps(n, x)) ? next : W;
        append_('Slots', n);
        log.added++;
      });
      props.setProperty('SCHEDULE_LOG', JSON.stringify(log));
      props.setProperty('SCHEDULE_VERSION', SCHEDULE_VERSION);
    });
  } catch (err) {
    console.warn('migrateSchedule_: ' + err);
  }
}

/** Buổi có trong lịch của tuần này không (cột active + fromWeek/toWeek của sheet Slots). */
function inWeek_(week) {
  return s => isActive_(s) && (!s.fromWeek || String(s.fromWeek) <= week) && (!s.toWeek || String(s.toWeek) >= week);
}

function doPost(e) {
  let out;
  const t0 = Date.now();
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    autoConfigKeys_();
    migrateSchedule_();
    const fn = ACTIONS[req.action];
    if (!fn) throw new Error('Unknown action: ' + req.action);
    const run = () => {
      let user = null;
      if (KEY_ACTIONS.indexOf(req.action) < 0) {
        user = verifyToken_(req.token);
        if (ADMIN_ACTIONS.indexOf(req.action) >= 0 && user.role !== 'admin') throw new Error('Only admins can do this');
      }
      return fn(req.payload || {}, user);
    };
    out = { ok: true, data: READ_ACTIONS.indexOf(req.action) >= 0 ? readOnce_(run) : run() };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  out.ms = Date.now() - t0;
  return json_(out);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* =============================================================
 * Actions
 * ============================================================= */

const ACTIONS = {
  // Đăng nhập: tên đăng nhập = tên trong sheet Members, mật khẩu cũng là tên đó.
  // So khớp không phân biệt hoa/thường, có dấu/không dấu.
  // Admin/tutor: nếu Config có ADMIN_PASSWORD thì phải nhập đúng mật khẩu đó (phân biệt hoa/thường).
  login(p) {
    const key = nameKey_(p.name);
    const found = rows_('Members').filter(m => m.name && isActive_(m) && nameKey_(m.name) === key);
    const isAdm = found.length === 1 && (lc_(found[0].role) === 'admin' || lc_(found[0].role) === 'tutor');
    const adminPw = isAdm ? String(cfg_().ADMIN_PASSWORD || '').trim() : '';
    if (isAdm && !adminPw) ensureConfigKeys_();
    const pwOk = adminPw ? String(p.password || '') === adminPw : nameKey_(p.password) === key;
    if (!key || found.length !== 1 || !pwOk) {
      Utilities.sleep(800);
      throw new Error(found.length > 1 ? 'Several members share this name – ask an admin to fix the names in the Members sheet' : 'Wrong name or password');
    }
    const m = found[0];
    const user = publicUser_(m);
    return { token: makeToken_(m.email), user: user, week: p.weekStart ? weekData_(p.weekStart, user) : null };
  },

  getWeek(p, user) {
    return weekData_(p.weekStart, user);
  },

  register(p, user) {
    let note = null;
    const res = withLock_(() => {
      const week = validWeek_(p.weekStart);
      const slot = publicSlot_(week, p.slotId);
      if (!slot || !isActive_(slot) || slot.off) throw new Error('Session not found');
      assertOpen_(week, slot);
      timeClash_(week, slot.slotId, user.email, 'You have');
      const regs = activeRegs_(week, slot.slotId);
      if (regs.some(r => lc_(r.email) === lc_(user.email))) throw new Error('You have already signed up for this session');
      if (requests_(week, slot.slotId).some(r => lc_(r.email) === lc_(user.email))) throw new Error('You have already asked to join this session');
      const cap = slotCap_(slot), lim = sessionLimit_(week, slot.slotId), ask = askFirst_(week, slot.slotId);
      // Đã bị host từ chối: không xin / đăng ký lại buổi này được, trừ khi được rủ (answerInvite) hoặc buổi không còn ai
      if (regs.length && declined_(week, slot.slotId, user.email).length) throw new Error('Your request for this session was declined – please pick another session');
      // Người đăng ký đầu tiên đặt giới hạn: đủ giới hạn thì người sau gửi yêu cầu (requested), người đặt giới hạn / admin chấp nhận
      // Chế độ Ask first: có người trong buổi rồi thì ai muốn vào cũng phải xin
      if ((lim && regs.length >= Math.min(lim.limit, cap)) || (ask && regs.length && regs.length < cap)) {
        append_('Registrations', {
          id: newId_(), weekStart: week, slotId: slot.slotId, email: lc_(user.email), name: user.name,
          topic: cleanTopic_(p.topic), status: 'requested', createdAt: stamp_(), updatedAt: stamp_(), approvedBy: '', approvedAt: '',
        });
        const host = host_(week, slot.slotId);
        note = [[['Member', user.name], ['Session', slotText_(week, slot)], lim ? ['Limit', lim.limit + ' (set by ' + lim.setByName + ')'] : ['Host', host ? host.name : '–'], ['Seats', regs.length + '/' + cap]], 'request'];
        return { week: weekData_(week, user), warnings: [], message: 'Request sent – ' + (host ? host.name + ' or an admin' : 'an admin') + ' will accept or decline it' };
      }
      if (regs.length >= cap) throw new Error('This session is full');
      const auto = false; // đăng ký không bao giờ tự khoá; khoá tuần: AUTO_LOCK_SEND, khoá tay: Approve & lock
      append_('Registrations', {
        id: newId_(),
        weekStart: week, slotId: slot.slotId, email: lc_(user.email), name: user.name,
        topic: cleanTopic_(p.topic), status: auto ? 'approved' : 'pending',
        createdAt: stamp_(), updatedAt: stamp_(),
        approvedBy: auto ? 'auto' : '', approvedAt: auto ? stamp_() : '',
      });
      const taken = regs.length + 1;
      note = [[
        ['Member', user.name],
        ['Session', slotText_(week, slot)],
        ['Topic', cleanTopic_(p.topic) || '–'],
        ['Status', auto ? 'Locked (auto)' : 'Signed up (not locked yet)'],
        ['Seats', taken + '/' + cap + (taken >= cap ? ' – FULL' : '')],
      ]];
      return { week: weekData_(week, user), warnings: [], message: auto ? 'Signed up and locked' : 'Signed up ✓', _w: week, _s: String(slot.slotId) };
    });
    resync_(res, user);
    if (note) notifyTeams_('register', note[1] === 'request' ? '🙋 Request to join' : '📝 New sign-up', note[0]);
    return res;
  },

  // Người đăng ký đầu tiên của buổi (hoặc người đã đặt, hoặc admin) đặt / bỏ giới hạn số người của buổi trong tuần đó. 0 = bỏ.
  setLimit(p, user) {
    return withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      const slot = publicSlot_(week, p.slotId);
      if (!slot || !isActive_(slot) || slot.off) throw new Error('Session not found');
      assertOpen_(week, slot);
      if (!canManageLimit_(week, slot.slotId, user)) throw new Error('Only the first member who signed up (or an admin) can set the limit');
      const cap = slotCap_(slot), n = Math.floor(Number(p.limit) || 0);
      if (n < 0 || n > cap) throw new Error('The limit must be between 1 and ' + cap);
      const row = rows_('SessionLimits').filter(x => x.weekStart === week && String(x.slotId) === String(slot.slotId)).pop();
      const patch = { limit: n || '', setBy: lc_(user.email), setByName: user.name, updatedAt: stamp_() };
      if (row) update_('SessionLimits', row, patch);
      else if (n) append_('SessionLimits', Object.assign({ weekStart: week, slotId: String(slot.slotId) }, patch));
      HAS_ = {};
      return { week: weekData_(week, user), warnings: [], message: n ? 'Limit set to ' + n : 'Limit removed' };
    });
  },

  // Host (người đăng ký sớm nhất còn trong buổi) hoặc admin chọn: Open = ai cũng vào được, Ask first = phải xin.
  setMode(p, user) {
    return withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      const slot = publicSlot_(week, p.slotId);
      if (!slot || !isActive_(slot) || slot.off || slot.type === 'all') throw new Error('Session not found');
      assertOpen_(week, slot);
      if (!canManageLimit_(week, slot.slotId, user)) throw new Error('Only the host (the first member who signed up) or an admin can change this');
      ensureHeaders_('SessionLimits'); // sheet cũ chưa có cột mode
      const row = rows_('SessionLimits').filter(x => x.weekStart === week && String(x.slotId) === String(slot.slotId)).pop();
      const patch = { mode: p.ask ? 'ask' : '', updatedAt: stamp_() };
      if (row) update_('SessionLimits', row, patch);
      else append_('SessionLimits', Object.assign({ weekStart: week, slotId: String(slot.slotId) }, patch));
      HAS_ = {};
      return { week: weekData_(week, user), warnings: [], message: p.ask ? 'New people now have to ask to join' : 'Everyone can join now' };
    });
  },

  // Host / admin rủ 1 thành viên vào buổi: lời rủ hiện trên web + tin nhắn Teams (flow Send message). Mỗi người 1 lần, tối đa MAX_INVITES mỗi buổi.
  inviteFriend(p, user) {
    let to = null, info = null, inv = null;
    const res = withLock_(() => {
      const week = validWeek_(p.weekStart);
      const slot = isRoom_(p.slotId) ? slotAt_(week, p.slotId) : publicSlot_(week, p.slotId);
      if (!slot || !isActive_(slot) || slot.off || slot.type === 'all' || (isRoom_(p.slotId) && !activeRegs_(week, p.slotId).length)) throw new Error('Session not found');
      assertOpen_(week, slot);
      const id = String(slot.slotId);
      if (!canManageLimit_(week, id, user)) throw new Error('Only the host (the first member who signed up) or an admin can invite');
      const found = activeMembers_().filter(m => nameKey_(m.name) === nameKey_(p.name));
      if (!nameKey_(p.name) || found.length !== 1) throw new Error('Member not found');
      const m = found[0], email = lc_(m.email);
      if (email === lc_(user.email)) throw new Error('You cannot invite yourself');
      const regs = activeRegs_(week, id);
      if (regs.some(r => lc_(r.email) === email)) throw new Error(m.name + ' is already in this session');
      if (requests_(week, id).some(r => lc_(r.email) === email)) throw new Error(m.name + ' has already asked to join – accept the request instead');
      if (regs.length >= slotCap_(slot)) throw new Error('This session is full');
      const sent = invites_(week).filter(x => String(x.slotId) === id);
      if (sent.some(x => lc_(x.email) === email)) throw new Error(m.name + ' was already invited to this session');
      if (slot.room && busyAt_(week, id, email)) throw new Error(m.name + ' is not free at this time');
      const most = MAX_INVITES + (slot.room ? slot.capacity : 0);
      if (sent.length >= most) throw new Error('You can invite up to ' + most + ' people to a session');
      inv = { id: newId_(), weekStart: week, slotId: id, email: email, name: m.name, invitedBy: lc_(user.email), invitedByName: user.name, status: 'invited', createdAt: stamp_(), updatedAt: stamp_() };
      append_('SessionInvites', inv);
      HAS_ = {};
      to = m;
      const mine = regs.find(r => lc_(r.email) === lc_(user.email));
      info = { label: slot.label, day: DAYS_LONG_[slot.day], date: slotDate_(week, slot.day), start: slot.start, end: slot.end, taken: regs.length, cap: slotCap_(slot), topic: mine ? mine.topic : '', room: !!slot.room };
      return { week: null, warnings: [], message: '' };
    });
    // Gửi tin ngoài lock; lỗi thì lời rủ vẫn hiện trên web
    const err = sendInvite_(inv, to, user, info);
    if (err) res.warnings.push('The Teams message was not sent (' + err + ') – please tell ' + to.name + ' yourself');
    res.message = err ? to.name + ' sees the invitation on this site' : 'Invitation sent to ' + to.name;
    res.week = weekData_(inv.weekStart, user);
    return res;
  },

  // Người được rủ trả lời. Join = vào luôn (không cần duyệt, không tính giới hạn của host), miễn buổi còn chỗ.
  answerInvite(p, user) {
    let note = null;
    const res = withLock_(() => {
      const inv = hasSheet_('SessionInvites') && rows_('SessionInvites').find(x => x.id === p.id);
      if (!inv || lc_(inv.email) !== lc_(user.email) || inv.status !== 'invited') throw new Error('Invitation not found');
      const week = inv.weekStart, slot = slotAt_(week, inv.slotId);
      if (!slot || !isActive_(slot) || slot.off) throw new Error('Session not found');
      assertOpen_(week, slot);
      const done = status => update_('SessionInvites', inv, { status: status, updatedAt: stamp_() });
      if (p.accept && slot.room && !activeRegs_(week, slot.slotId).length) throw new Error('This private room was cancelled');
      if (!p.accept) { done('declined'); return { week: weekData_(week, user), warnings: [], message: 'Invitation declined' }; }
      timeClash_(week, slot.slotId, user.email, 'You have');
      const regs = activeRegs_(week, slot.slotId), cap = slotCap_(slot), me = lc_(user.email);
      if (regs.some(r => lc_(r.email) === me)) { done('joined'); return { week: weekData_(week, user), warnings: [], message: 'You are already in this session' }; }
      if (regs.length >= cap) throw new Error('This session is full');
      declined_(week, slot.slotId, me).forEach(r => update_('Registrations', r, { status: 'cancelled', updatedAt: stamp_() })); // được rủ → bỏ lần từ chối trước
      const asked = requests_(week, slot.slotId).find(r => lc_(r.email) === me);
      if (asked) update_('Registrations', asked, { status: 'pending', updatedAt: stamp_() });
      else append_('Registrations', {
        id: newId_(), weekStart: week, slotId: slot.slotId, email: me, name: user.name,
        topic: cleanTopic_(p.topic), status: 'pending', createdAt: stamp_(), updatedAt: stamp_(), approvedBy: '', approvedAt: '',
      });
      done('joined');
      if (!slot.room) note = [['Member', user.name], ['Session', slotText_(week, slot)], ['Invited by', inv.invitedByName], ['Seats', (regs.length + 1) + '/' + cap]];
      return { week: weekData_(week, user), warnings: [], message: 'Signed up ✓', _w: week, _s: String(slot.slotId) };
    });
    resync_(res, user);
    if (note) notifyTeams_('register', '📝 New sign-up', note);
    return res;
  },

  // Chấp nhận / từ chối yêu cầu tham gia (status requested): host hoặc admin.
  answerRequest(p, user) {
    const res = withLock_(() => {
      const r = regById_(p.id);
      if (!r || r.status !== 'requested' || isPriv_(r.slotId)) throw new Error('Request not found');
      if (!canManageLimit_(r.weekStart, r.slotId, user)) throw new Error('Only the host (or an admin) can answer requests');
      const slot = slotAt_(r.weekStart, r.slotId);
      assertOpen_(r.weekStart, slot);
      if (!p.accept) {
        update_('Registrations', r, { status: 'declined', updatedAt: stamp_() }); // chỉ người đó, host và admin thấy
        return { week: weekData_(r.weekStart, user), warnings: [], message: 'Request declined' };
      }
      if (activeRegs_(r.weekStart, r.slotId).length >= slotCap_(slot)) throw new Error('This session is full');
      update_('Registrations', r, { status: 'pending', updatedAt: stamp_() });
      return { week: weekData_(r.weekStart, user), warnings: [], message: r.name + ' can join ✓', _w: r.weekStart, _s: String(r.slotId) };
    });
    resync_(res, user);
    return res;
  },

  updateTopic(p, user) {
    return withLock_(() => {
      const r = regById_(p.id);
      assertOwner_(r, user);
      update_('Registrations', r, { topic: cleanTopic_(p.topic), updatedAt: stamp_() });
      return { week: weekData_(p.weekStart || r.weekStart, user), warnings: [], message: 'Topic updated' };
    });
  },

  cancel(p, user) {
    let note = null, priv = null;
    const res = withLock_(() => {
      const r = regById_(p.id);
      assertOwner_(r, user);
      const slot = slotAt_(r.weekStart, r.slotId);
      if (user.role !== 'admin') assertOpen_(r.weekStart, slot);
      if (r.status === 'cancelled') throw new Error('This sign-up is already cancelled');
      update_('Registrations', r, { status: 'cancelled', updatedAt: stamp_() });
      const facts = [['Member', r.name], ['Session', slot ? slotText_(r.weekStart, slot) : r.slotId]];
      if (lc_(r.email) !== lc_(user.email)) facts.push(['Cancelled by', user.name]);
      if (slot) facts.push(['Seats left', String(Math.max(0, slotCap_(slot) - activeRegs_(r.weekStart, slot.slotId).length))]);
      if (isPriv_(r.slotId)) { // buổi private: không báo lên channel
        if (r.status !== 'requested') priv = r;
        return { week: weekData_(p.weekStart || r.weekStart, user), warnings: [], message: r.status === 'requested' ? 'Request cancelled' : isRoom_(r.slotId) ? 'You left the private room' : 'Private session cancelled' };
      }
      note = facts;
      if (r.status === 'requested') return { week: weekData_(p.weekStart || r.weekStart, user), warnings: [], message: 'Request cancelled' };
      return { week: weekData_(p.weekStart || r.weekStart, user), warnings: [], message: 'Sign-up cancelled', _w: r.weekStart, _s: String(r.slotId) };
    });
    if (priv) {
      privEnded_(priv, user, '', res);
      res.week = weekData_(p.weekStart || priv.weekStart, user);
    }
    resync_(res, user);
    if (note) notifyTeams_('cancel', '❌ Sign-up cancelled', note);
    return res;
  },

  // Thành viên trong Config.PRIVATE_USERS xin buổi riêng với tutor, cùng giờ với 1 buổi public chưa có ai. Lưu thành 1 đăng ký có slotId = <buổi>-P, status requested.
  askPrivate(p, user) {
    let reg = null, slot = null;
    const res = withLock_(() => {
      const week = validWeek_(p.weekStart);
      slot = publicSlot_(week, p.slotId);
      const no = privBlock_(week, slot, user);
      if (no) throw new Error(no);
      if (!tutors_().length) throw new Error('No tutor is set up yet – ask an admin to fill in PRIVATE_TUTOR in the Config sheet');
      reg = { id: newId_(), weekStart: week, slotId: privId_(slot.slotId), email: lc_(user.email), name: user.name,
        topic: cleanTopic_(p.topic), status: 'requested', createdAt: stamp_(), updatedAt: stamp_(), approvedBy: '', approvedAt: '' };
      append_('Registrations', reg);
      return { week: weekData_(week, user), warnings: [], message: 'Request sent – the tutor will accept or decline it' };
    });
    const link = siteLink_(reg.weekStart, slot.slotId);
    const err = privTell_(tutors_(), 'English Club – ' + user.name + ' asks for a private session',
      '<p>🔒 <b>' + esc_(user.name) + '</b> asks for a private session with you:</p>' + privWhen_(reg.weekStart, slot, reg.topic) +
      '<p>' + (link ? '👉 <a href="' + esc_(link) + '"><b>Open English Club</b></a>' : '👉 Open the English Club page') + ' and choose <b>Accept</b> or <b>Decline</b>. Without an answer ' + PRIV_.ANSWER_HOURS + ' hours before the start, the request is declined automatically.</p>');
    if (err) res.warnings.push('The tutor did not get a Teams message (' + err + ') – your request is still shown to the tutor on this site');
    return res;
  },

  // Thành viên tạo phòng riêng cùng giờ với 1 buổi public và chọn người vào. Phòng = đăng ký có slotId <buổi>-R<số>; lời mời nằm ở SessionInvites như rủ bạn.
  // Cuộc họp Teams chỉ được tạo khi có ít nhất 2 người trong phòng.
  createRoom(p, user) {
    const sends = [];
    let week = '';
    const res = withLock_(() => {
      week = validWeek_(p.weekStart);
      const base = publicSlot_(week, p.slotId), no = roomBlock_(week, base, user);
      if (no) throw new Error(no);
      const max = roomMax_(), all = activeMembers_(), to = [];
      (Array.isArray(p.names) ? p.names : []).forEach(n => {
        const m = all.filter(x => nameKey_(x.name) === nameKey_(n));
        if (m.length !== 1) throw new Error('Member not found: ' + String(n).slice(0, 60));
        if (lc_(m[0].email) !== lc_(user.email) && to.indexOf(m[0]) < 0) to.push(m[0]);
      });
      if (!to.length) throw new Error('Choose at least one person');
      if (to.length > max - 1) throw new Error('You can choose up to ' + (max - 1) + ' people');
      const busy = to.filter(m => busyAt_(week, '', m.email, base.slotId)).map(m => m.name);
      if (busy.length) throw new Error(busy.join(', ') + (busy.length > 1 ? ' are' : ' is') + ' not free at this time – please choose somebody else');
      const n = 1 + rows_('Registrations').filter(r => r.weekStart === week && isRoom_(r.slotId) && baseId_(r.slotId) === String(base.slotId))
        .reduce((x, r) => Math.max(x, Number(String(r.slotId).match(/-R(\d+)$/)[1])), 0);
      const id = base.slotId + '-R' + n, topic = cleanTopic_(p.topic), slot = slotAt_(week, id);
      append_('Registrations', { id: newId_(), weekStart: week, slotId: id, email: lc_(user.email), name: user.name,
        topic: topic, status: 'pending', createdAt: stamp_(), updatedAt: stamp_(), approvedBy: '', approvedAt: '' });
      to.forEach(m => {
        const inv = { id: newId_(), weekStart: week, slotId: id, email: lc_(m.email), name: m.name, invitedBy: lc_(user.email), invitedByName: user.name, status: 'invited', createdAt: stamp_(), updatedAt: stamp_() };
        append_('SessionInvites', inv);
        sends.push([inv, m, { label: slot.label, day: DAYS_LONG_[slot.day], date: slotDate_(week, slot.day), start: slot.start, end: slot.end, taken: 1, cap: max, topic: topic, room: true }]);
      });
      HAS_ = {};
      return { week: null, warnings: [], message: 'Private room created – ' + to.length + ' invitation(s) sent' };
    });
    const failed = sends.filter(x => sendInvite_(x[0], x[1], user, x[2])).map(x => x[1].name);
    if (failed.length) res.warnings.push('No Teams message to ' + failed.join(', ') + ' – they see the invitation on this site, but please tell them yourself');
    res.week = weekData_(week, user);
    return res;
  },

  // Tutor / admin trả lời. Accept = có buổi private chạy song song, cuộc họp Teams riêng. Decline = như cũ, người xin chọn buổi khác.
  answerPrivate(p, user) {
    if (user.role !== 'admin' && !isTutor_(user.email)) throw new Error('Only the tutor or an admin can do this');
    let reg = null, slot = null;
    const res = withLock_(() => {
      const r = regById_(p.id);
      if (!r || r.status !== 'requested' || !isOne_(r.slotId)) throw new Error('Request not found');
      slot = slotAt_(r.weekStart, r.slotId);
      if (!slot || !isActive_(slot) || slot.off) throw new Error('Session not found');
      if (p.accept && privStartsIn_(r.weekStart, slot) <= 0) throw new Error('This session has already started');
      update_('Registrations', r, p.accept ? { status: 'pending', updatedAt: stamp_() } : { status: 'declined', updatedAt: stamp_() });
      reg = r;
      return { week: null, warnings: [], message: p.accept ? 'Private session with ' + r.name + ' ✓' : 'Request declined' };
    });
    if (p.accept) {
      let sync = '';
      try {
        privFreshMeeting_(reg, user);
        sync = syncOrSend_(reg.weekStart, String(reg.slotId), user);
      } catch (e) { sync = 'sending the Teams invite failed (' + String(e.message || e).slice(0, 100) + ')'; }
      if (sync) res.message += ' · ' + sync;
    }
    const err = privTellAnswer_(reg, slot, !!p.accept);
    if (err) res.warnings.push(reg.name + ' did not get a Teams message (' + err + ') – please tell them yourself');
    res.week = weekData_(p.weekStart || reg.weekStart, user);
    return res;
  },

  approve(p, user) {
    return setStatus_(p, user, 'approved');
  },

  reject(p, user) {
    return setStatus_(p, user, 'rejected');
  },

  // Tutor thêm 1 thành viên vào 1 buổi (kể cả khi tuần đã khoá, miễn buổi chưa diễn ra). Đăng ký được khoá luôn;
  // nếu lời mời của buổi đã gửi thì cập nhật cuộc họp Teams để người đó nhận lời mời.
  addToSession(p, user) {
    let note = null;
    const res = withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      const slot = publicSlot_(week, p.slotId);
      if (!slot || !isActive_(slot) || slot.off) throw new Error('Session not found');
      if (slotEnded_(week, slot)) throw new Error('This session has already ended');
      const m = member_(p.email);
      if (!m || !isActive_(m)) throw new Error('Member not found');
      timeClash_(week, slot.slotId, m.email, m.name + ' has');
      const regs = activeRegs_(week, slot.slotId);
      if (regs.some(r => lc_(r.email) === lc_(m.email))) throw new Error(m.name + ' is already in this session');
      append_('Registrations', {
        id: newId_(), weekStart: week, slotId: slot.slotId, email: lc_(m.email), name: m.name,
        topic: cleanTopic_(p.topic), status: 'approved', createdAt: stamp_(), updatedAt: stamp_(),
        approvedBy: user.email, approvedAt: stamp_(),
      });
      const cap = slotCap_(slot), full = regs.length + 1 > cap;
      note = [['Member', m.name], ['Session', slotText_(week, slot)], ['Added by', user.name], ['Seats', (regs.length + 1) + '/' + cap]];
      return { week: null, warnings: [], message: 'Added ' + m.name + (full ? ' (over capacity)' : ''), _w: week, _s: String(slot.slotId) };
    });
    let sync = '';
    try { sync = syncOrSend_(res._w, res._s, user); } catch (e) { sync = 'sending the Teams invite failed (' + String(e.message || e).slice(0, 100) + ')'; }
    if (sync) res.message += ' · ' + sync;
    res.week = weekData_(res._w, user);
    delete res._w; delete res._s;
    if (note) notifyTeams_('register', '➕ Added to a session', note);
    return res;
  },

  // Bật tự gửi lời mời 00:05 thứ Hai (ngay sau khi tuần khoá lúc 00:00): tạo trigger + AUTO_SEND_MEETINGS = true.
  setupAutoMeetings(p, user) {
    {
      setupMeetingTrigger();
      const sh = sheet_('Config');
      const vals = sh.getDataRange().getValues();
      const i = vals.findIndex(r => String(r[0]) === 'AUTO_LOCK_SEND');
      if (i < 0) throw new Error('AUTO_LOCK_SEND not found in Config');
      sh.getRange(i + 1, 2).setValue(p.off ? 'no' : 'yes');
      const n = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendMeetingsJob').length;
      return { message: 'Auto-send ' + (p.off ? 'off' : 'on') + ' · Monday 00:05 trigger(s): ' + n };
    }
  },

  autoJob(p) { return autoJob_(p); },
  autoResult(p) { return autoResult_(p); },
  // Nút "Process" trong Session report: lấy transcript, nhờ Claude viết report.
  processReport(p, user) { const r = processReport_(p); return Object.assign(r, r.open ? {} : { week: weekData_(p.weekStart, user) }); },

  checkAutoReports(p) { return checkAutoReports_(p); },

  /**
   * Ghi lượt dùng web vào sheet Visits: 1 hàng = 1 lượt vào. Web gửi tổng số giây của lượt đó vài phút 1 lần nên gửi lại không bị cộng trùng.
   * Người dùng lấy từ token; chỉ lưu trong sheet, không trả về cho web.
   */
  trackVisit(p, user) {
    const id = String(p.id || ''), sec = Math.round(Number(p.seconds));
    if (!/^v[a-z0-9]{8,20}$/.test(id) || !(sec >= 0 && sec <= 86400)) throw new Error('Invalid visit');
    const minutes = Math.round(sec / 6) / 10, time = d => Utilities.formatDate(d, TZ, 'HH:mm:ss'), now = new Date();
    return withLock_(() => {
      const ex = rows_('Visits').find(v => v.id === id);
      if (ex) {
        if (lc_(ex.email) !== user.email) throw new Error('Invalid visit');
        if (minutes > Number(ex.minutes)) update_('Visits', ex, { end: time(now), minutes: minutes });
      } else {
        const from = new Date(now.getTime() - sec * 1000);
        sheet_('Visits').getRange('G:G').setNumberFormat('0.0'); // số phút là số để cộng được trong Sheets
        append_('Visits', { id: id, date: Utilities.formatDate(from, TZ, 'yyyy-MM-dd'), email: user.email, name: user.name, start: time(from), end: time(now), minutes: minutes });
      }
      return { ok: true };
    });
  },

  /** Thêm ngày lễ vào sheet Holidays: {items: [{date: 'yyyy-MM-dd', name}]}. Ngày đã có trong sheet thì giữ nguyên (có thể đã sửa tay). */
  addHolidays(p) {
    return withLock_(() => {
      const have = rows_('Holidays').map(h => isoDate_(h.date));
      const add = (p.items || []).filter(h => /^\d{4}-\d\d-\d\d$/.test(String(h.date)) && h.name && have.indexOf(h.date) < 0);
      add.forEach(h => append_('Holidays', { date: h.date, name: safeCell_(h.name) }));
      SpreadsheetApp.flush();
      return { added: add.length, all: rows_('Holidays').map(h => ({ date: isoDate_(h.date), name: h.name })) };
    });
  },

  /** Ghi ngày sinh vào cột Members.dob: {items: [{email, name, dob: 'yyyy-MM-dd'}]}. Web chỉ biết ngày nào có sinh nhật (birthdays_). */
  saveDobs(p) {
    return withLock_(() => {
      ensureHeaders_('Members');
      const sh = sheet_('Members'), col = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].indexOf('dob') + 1, cfg = cfg_();
      sh.getRange(1, col, sh.getMaxRows(), 1).setNumberFormat('@'); // giữ dạng chữ, không đổi thành ngày
      const members = rows_('Members'), saved = [], unknown = [];
      (p.items || []).forEach(it => {
        const m = findMember_(members, it.email, cfg) || findMember_(members, it.name, cfg);
        if (!m || !/^(19|20)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(it.dob))) { unknown.push(it.name || it.email); return; }
        update_('Members', m, { dob: it.dob });
        saved.push(m.name);
      });
      SpreadsheetApp.flush();
      const now = rows_('Members');
      return { saved: saved, unknown: unknown, without: now.filter(m => isActive_(m) && !m.dob).map(m => m.name),
        wrong: (p.items || []).filter(it => { const m = findMember_(now, it.email, cfg) || findMember_(now, it.name, cfg); return m && String(m.dob) !== it.dob; }).map(it => it.name) };
    });
  },

  // Bật/tắt tự động sau buổi học. mode: 'false' | 'draft' | 'true'. Trả về các ô Config còn thiếu.
  setupAutoReports(p, user) {
    const mode = lc_(p.mode);
    if (['false', 'draft', 'true'].indexOf(mode) < 0) throw new Error('mode must be false, draft or true');
    ensureConfigKeys_();
    sheet_('AutoReports');
    const cfg = cfg_();
    const missing = autoMissing_(cfg);
    if (mode !== 'false' && missing.length) throw new Error('Fill these in the Config sheet first: ' + missing.join(', '));
    const sh = sheet_('Config');
    const i = sh.getDataRange().getValues().findIndex(r => String(r[0]) === 'AUTO_REPORTS');
    sh.getRange(i + 1, 2).setValue(mode);
    autoFolder_(); // flow Get transcript cần thư mục này có sẵn
    if (mode !== 'false') setupAutoReportsTrigger_();
    return { mode: mode, missing: missing, message: 'Automatic reports: ' + mode };
  },

  importAttendance(p, user) {
    return withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      const slot = slotAt_(week, p.slotId);
      if (!slot) throw new Error('Session not found');
      let n = 0;
      (p.records || []).forEach(rec => {
        if (upsertAttendance_(week, slot, rec.email, rec.minutes, 'csv', null)) n++;
      });
      return { week: weekData_(week, user), warnings: [], message: 'Imported ' + n + ' members from the file' };
    });
  },

  // Nút "Get from Teams": gửi chatId của cuộc họp sang flow; flow đọc thành viên + sự kiện cuộc gọi rồi ghi 1 file .json lên Google Drive (xem importAttendanceFile_).
  fetchTeamsAttendance(p, user) {
    const url = String(cfg_().ATTEND_FLOW_URL || '').trim();
    // Cột dạng văn bản: nếu không, Sheets đổi fetchedAt "yyyy-MM-dd HH:mm:ss" thành ngày (mất giờ) và kết quả không bao giờ "mới".
    sheet_('TeamsAttendance').getRange('A:E').setNumberFormat('@');
    if (!url) { ensureConfigKeys_(); throw new Error('Getting attendance from Teams is not set up yet – paste the flow URL as ATTEND_FLOW_URL in the Config sheet'); }
    const test = p.test === true;
    const week = test ? 'test' : validWeek_(p.weekStart, true);
    const joinUrl = test ? String(p.joinUrl || '') : meetingLinks_(week)[p.slotId];
    const chatId = chatIdFromJoinUrl_(joinUrl);
    if (!chatId) throw new Error('This session has no Teams meeting link yet');
    const req = stamp_(); // flow ghi lại giá trị này vào cột fetchedAt → biết kết quả nào là của lần bấm này
    const resp = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ weekStart: week, slotId: String(p.slotId), chatId: chatId, requestedAt: req }) });
    if (resp.getResponseCode() >= 300) throw new Error('The flow did not accept the request (HTTP ' + resp.getResponseCode() + ') – check ATTEND_FLOW_URL');
    return { requestedAt: req };
  },

  // Đọc kết quả mới nhất flow đã ghi (không ghi gì vào Attendance).
  // Flow ghi kết quả thành 1 file .json trên Google Drive; nếu có thì chép vào sheet TeamsAttendance rồi bỏ file vào thùng rác.
  teamsAttendancePreview(p) {
    const week = String(p.weekStart || ''), slot = String(p.slotId || '');
    if (p.since) withLock_(() => importAttendanceFile_(week, slot, String(p.since)));
    return teamsAttendance_(week, slot, p.since);
  },

  // Đánh dấu có mặt / vắng theo kết quả Teams: ai đã vào cuộc gọi = có mặt (không có số phút).
  applyTeamsAttendance(p, user) {
    return withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      const slot = slotAt_(week, p.slotId);
      if (!slot) throw new Error('Session not found');
      const r = teamsAttendance_(week, slot.slotId, null);
      if (!r.found) throw new Error('No result from Teams yet – click "Get from Teams" first');
      if (!r.calls) throw new Error('Teams has no finished call for this meeting yet');
      const d = weekData_(week, Object.assign({}, user, { role: 'admin' }));
      const expected = d.registrations.filter(x => x.slotId === String(slot.slotId) && (x.status === 'approved' || x.status === 'pending')).map(x => x.email);
      const present = r.present.map(x => x.email);
      let yes = 0, no = 0;
      present.forEach(e => { if (upsertAttendance_(week, slot, e, null, 'teams', true)) yes++; });
      expected.filter(e => present.indexOf(e) < 0).forEach(e => { if (upsertAttendance_(week, slot, e, null, 'teams', false)) no++; });
      return { week: weekData_(week, user), warnings: r.unknown.length ? ['Not in the member list: ' + r.unknown.join(', ')] : [],
        message: 'Attendance from Teams: ' + yes + ' present, ' + no + ' absent' };
    });
  },

  setAttendance(p, user) {
    return withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      const slot = slotAt_(week, p.slotId);
      upsertAttendance_(week, slot, p.email, null, 'manual', !!p.present);
      return { week: weekData_(week, user), warnings: [] };
    });
  },

  // Tutor/admin đổi ngày/giờ 1 buổi. scope 'week' = chỉ tuần này, 'from' = tuần này và các tuần sau.
  // reset = bỏ thay đổi "chỉ tuần này", quay về giờ thường lệ.
  moveSlot(p, user) {
    let note = null;
    const res = withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      const base = labelled_(week, slotById_(p.slotId));
      if (!base || !isActive_(base)) throw new Error('Session not found');
      const id = String(base.slotId);
      const cur = effSlot_(base, week, overrides_());
      if (cur.off) throw new Error('This session is removed in this week – restore it first');
      if (slotDate_(week, cur.day) + 'T' + cur.start <= nowVN_()) throw new Error('This session has already started – its time can no longer be changed');
      const sameWeekOv = o => String(o.slotId) === id && o.scope === 'week' && o.weekStart === week;
      let scope = p.scope === 'from' ? 'from' : 'week';
      if (p.reset) {
        scope = 'reset';
        deleteRows_('SlotOverrides', sameWeekOv);
      } else {
        const day = String(p.day || '').toUpperCase(), start = hhmm_(p.start), end = hhmm_(p.end);
        if (DAYS.indexOf(day) < 0) throw new Error('Invalid day');
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(end)) throw new Error('Invalid time (use HH:mm)');
        if (end <= start) throw new Error('The end time must be after the start time');
        if (slotDate_(week, day) + 'T' + start <= nowVN_()) throw new Error('The new time is already in the past');
        if (day === cur.day && start === cur.start && end === cur.end) throw new Error('The time did not change');
        if (scope === 'from') {
          deleteRows_('SlotOverrides', o => String(o.slotId) === id && o.weekStart >= week);
        } else {
          deleteRows_('SlotOverrides', sameWeekOv);
        }
        const usual = effSlot_(base, week, overrides_());
        // "Chỉ tuần này" mà trùng giờ thường lệ thì không cần lưu gì thêm
        if (scope === 'from' || usual.day !== day || usual.start !== start || usual.end !== end) {
          append_('SlotOverrides', { weekStart: week, slotId: id, scope, day, start, end, updatedBy: lc_(user.email), updatedAt: stamp_() });
        }
      }
      const next = effSlot_(base, week, overrides_());
      const people = activeRegs_(week, id).map(r => r.name);
      note = [
        ['Session', base.label],
        ['Was', slotText_(week, cur).replace(base.label + ' · ', '')],
        ['Now', slotText_(week, next).replace(base.label + ' · ', '')],
        ['Applies to', scope === 'from' ? 'This week and all following weeks' : scope === 'reset' ? 'This week (back to the usual time)' : 'This week only'],
        ['Changed by', user.name],
      ];
      note.push(['Signed up', people.length ? people.join(', ') : '–']);
      const priv = rows_('Registrations').filter(r => r.weekStart === week && isPriv_(r.slotId) && baseId_(r.slotId) === id && (r.status === 'pending' || r.status === 'approved')).map(r => r.name);
      return { week: weekData_(week, user), warnings: priv.length ? ['Private sessions at this time moved too – please tell ' + priv.join(', ') + ' and check the Teams meeting'] : [], message: 'Moved ' + base.label + ' to ' + next.day + ' ' + next.start + '–' + next.end };
    });
    if (note) notifyTeams_('move', '🕒 Session time changed', note);
    return res;
  },

  // Tutor/admin bỏ 1 buổi: scope 'week' = chỉ tuần này, 'from' = tuần này và các tuần sau.
  // Đăng ký của buổi đó trong các tuần bị bỏ sẽ bị huỷ. restore = mở lại buổi đã bỏ.
  removeSlot(p, user) {
    let note = null;
    const privs = [];
    const res = withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      const base = labelled_(week, slotById_(p.slotId));
      if (!base || !isActive_(base)) throw new Error('Session not found');
      const id = String(base.slotId);
      const ovs = overrides_();
      const cur = effSlot_(base, week, ovs);
      const scope = p.scope === 'from' ? 'from' : 'week';
      const sameWeekOv = o => String(o.slotId) === id && o.scope === 'week' && o.weekStart === week;
      let message, cancelled = [];
      if (p.restore) {
        if (!cur.off) throw new Error('This session is not removed');
        const wk = ovs.filter(sameWeekOv).pop();
        const from = ovs.filter(o => String(o.slotId) === id && o.scope === 'from' && o.weekStart <= week).sort((x, y) => (x.weekStart < y.weekStart ? 1 : -1))[0];
        const times = { day: cur.day, start: cur.start, end: cur.end };
        if (wk && bool_(wk.off)) {
          deleteRows_('SlotOverrides', sameWeekOv);
        } else if (scope === 'from' && from && from.weekStart === week) {
          deleteRows_('SlotOverrides', o => String(o.slotId) === id && o.scope === 'from' && o.weekStart === week);
        } else {
          deleteRows_('SlotOverrides', o => scope === 'from' ? String(o.slotId) === id && o.weekStart >= week : sameWeekOv(o));
          append_('SlotOverrides', Object.assign({ weekStart: week, slotId: id, scope, off: '', updatedBy: lc_(user.email), updatedAt: stamp_() }, times));
        }
        message = 'Restored ' + base.label + (scope === 'from' && !(wk && bool_(wk.off)) ? ' from this week on' : ' for this week');
      } else {
        if (cur.off) throw new Error('This session is already removed in this week');
        if (slotDate_(week, cur.day) + 'T' + cur.start <= nowVN_()) throw new Error('This session has already started – it can no longer be removed');
        deleteRows_('SlotOverrides', o => scope === 'from' ? String(o.slotId) === id && o.weekStart >= week : sameWeekOv(o));
        append_('SlotOverrides', { weekStart: week, slotId: id, scope, day: cur.day, start: cur.start, end: cur.end, off: 'TRUE', updatedBy: lc_(user.email), updatedAt: stamp_() });
        rows_('Registrations').filter(r => String(r.slotId) === id && (scope === 'from' ? r.weekStart >= week : r.weekStart === week) && (r.status === 'pending' || r.status === 'approved'))
          .forEach(r => { update_('Registrations', r, { status: 'cancelled', updatedAt: stamp_() }); cancelled.push(r.name); });
        rows_('Registrations').filter(r => isPriv_(r.slotId) && baseId_(r.slotId) === id && (scope === 'from' ? r.weekStart >= week : r.weekStart === week) && ['pending', 'approved', 'requested'].indexOf(r.status) >= 0)
          .forEach(r => { update_('Registrations', r, { status: 'cancelled', updatedAt: stamp_() }); privs.push(r); });
        message = 'Removed ' + base.label + (scope === 'from' ? ' from this week on' : ' for this week') + (cancelled.length ? ' – cancelled ' + cancelled.length + ' sign-up(s)' : '');
        note = [
          ['Session', slotText_(week, cur)],
          ['Applies to', scope === 'from' ? 'This week and all following weeks' : 'This week only'],
          ['Changed by', user.name],
        ];
        note.push(['Cancelled sign-ups', cancelled.length ? cancelled.join(', ') : '–']);
      }
      return { week: weekData_(week, user), warnings: [], message };
    });
    privs.forEach(r => privEnded_(r, user, 'This session was removed from the calendar.', res));
    if (note) notifyTeams_('move', '🗑 Session removed', note);
    return res;
  },

  monthlyReport(p) {
    return { month: p.month, rows: buildReview_(p.month) };
  },

  saveReview(p, user) {
    return withLock_(() => {
      saveReviewRows_(p.month, p.rows || [], user.email);
      return { month: p.month, rows: buildReview_(p.month), message: 'Saved review for ' + p.month };
    });
  },

  // Lưu điểm/nhận xét đang sửa rồi gửi bảng tổng kết tháng lên Teams channel.
  sendReview(p, user) {
    if (!String(cfg_().TEAMS_WEBHOOK_URL || '').trim()) throw new Error('Teams is not set up yet – add the webhook URL as TEAMS_WEBHOOK_URL in the Config sheet');
    const rows = withLock_(() => {
      if (p.rows) saveReviewRows_(p.month, p.rows, user.email);
      return buildReview_(p.month);
    });
    postTeamsCard_(reviewCard_(p.month, rows, !!p.comments, user));
    return { month: p.month, rows, message: 'Sent the ' + p.month + ' review to Teams ✓' };
  },

  // Gửi báo cáo của 1 tuần (ai đăng ký mấy buổi, có mặt / vắng) lên Teams channel.
  // Gửi lời mời họp Teams cho các buổi của tuần (qua flow Power Automate). slotIds = chỉ các buổi này; force = gửi lại cả buổi đã gửi.
  sendMeetings(p, user) {
    const week = validWeek_(p.weekStart, true);
    return Object.assign(sendMeetings_(week, p.slotIds || null, !!p.force, user), { week: weekData_(week, user) });
  },

  // Đánh dấu buổi là "chưa gửi" để gửi lại được (thêm 1 dòng 'reset' vào lịch sử, không xoá gì). Không có slotIds = cả tuần.
  resetMeetings(p, user) {
    const week = validWeek_(p.weekStart, true);
    ensureHeaders_('Meetings');
    const sent = {};
    sentMap_(week, sent);
    const ids = Object.keys(sent).filter(id => !p.slotIds || p.slotIds.indexOf(id) >= 0);
    withLock_(() => {
      ensureHeaders_('Meetings');
      ids.forEach(id => append_('Meetings', { weekStart: week, slotId: id, subject: sent[id].subject, start: sent[id].start, end: sent[id].end, attendees: '', sentAt: "'" + stamp_().slice(0, 16), sentBy: user.name, status: 'reset', note: 'Marked as not sent' }));
    });
    return { week: weekData_(week, user), message: ids.length ? ids.length + ' session(s) marked as not sent – you can send them again' : 'Nothing to reset' };
  },

  // Nút "🔔 Test Teams": gửi 1 tin ngắn để kiểm tra kết nối.
  // Góp ý học tập sau mỗi buổi. Thành viên chỉ thấy góp ý ĐÃ CÔNG BỐ của chính mình.
  myFeedback(p, user) {
    const email = user.role === 'admin' && p.email ? lc_(p.email) : lc_(user.email);
    const items = rows_('Feedback')
      .filter(f => lc_(f.email) === email && lc_(f.status) === 'published')
      .map(f => fbOut_(f, slotLabel_(f)))
      .sort((a, b) => String(b.weekStart + b.date).localeCompare(String(a.weekStart + a.date)));
    const weekly = SpreadsheetApp.getActive().getSheetByName('WeeklyProgress') ? rows_('WeeklyProgress')
      .filter(x => lc_(x.email) === email && lc_(x.status) === 'published').map(progressOut_)
      .sort((a, b) => String(b.weekStart).localeCompare(String(a.weekStart))) : [];
    const me = member_(email);
    return { items, weekly, reports: me ? wantsReports_(me) : true };
  },

  // Thành viên tự bật/tắt nhận góp ý sau buổi học qua Teams (cột Members.reports: yes / no).
  setMyReports(p, user) {
    return withLock_(() => {
      ensureHeaders_('Members');
      const m = member_(user.email);
      if (!m) throw new Error('Member not found');
      const on = p.on === true || p.on === 'true';
      update_('Members', m, { reports: on ? 'yes' : 'no' });
      return { reports: on, message: on ? 'You will get your session feedback in Teams' : 'Session feedback will no longer be sent to you in Teams – you can still read it here' };
    });
  },

  // items: [{ id?, weekStart, slotId, email | name, minutes, turns, summary, good, improve, tips }]
  // good/improve/tips: mảng câu hoặc chuỗi nhiều dòng. Trùng (tuần, buổi, người) thì cập nhật, mới thì lưu nháp.
  saveFeedback(p, user) {
    return withLock_(() => {
      sheet_('Feedback');
      const all = rows_('Feedback');
      const members = rows_('Members');
      const cfg = cfg_();
      let added = 0, updated = 0;
      const skipped = [];
      let week = p.weekStart ? mondayOf_(p.weekStart) : '';
      (p.items || []).forEach(it => {
        const ex0 = it.id ? all.find(f => f.id === it.id) : null;
        const wk = ex0 ? ex0.weekStart : mondayOf_(it.weekStart || p.weekStart || todayVN_());
        const slotId = String(ex0 ? ex0.slotId : (it.slotId || p.slotId || ''));
        const m = ex0 ? member_(ex0.email) : findMember_(members, it.email || it.name, cfg);
        if (!m || !slotId) { skipped.push(it.name || it.email || '?'); return; }
        week = week || wk;
        const obj = { updatedAt: stamp_() };
        ['summary', 'good', 'improve', 'tips'].forEach(k => { if (it[k] !== undefined) obj[k] = safeCell_(Array.isArray(it[k]) ? it[k].join('\n') : String(it[k] || '')); });
        ['minutes', 'turns'].forEach(k => { if (it[k] !== undefined && it[k] !== '') obj[k] = Number(it[k]) || 0; });
        const ex = ex0 || all.find(f => f.weekStart === wk && String(f.slotId) === slotId && lc_(f.email) === lc_(m.email));
        if (ex) { update_('Feedback', ex, obj); updated++; }
        else {
          append_('Feedback', Object.assign({ id: newId_(), weekStart: wk, slotId, email: lc_(m.email), name: m.name, status: 'draft', createdBy: user.name, createdAt: stamp_() }, obj));
          added++;
        }
      });
      const rep = p.report || null;
      if (rep && (p.slotId || (p.items && p.items[0] && p.items[0].slotId))) upsertReport_(week || mondayOf_(p.weekStart), String(p.slotId || p.items[0].slotId), rep, user);
      const msg = 'Saved feedback: ' + added + ' new, ' + updated + ' updated' + (rep ? ' + session summary' : '') + (skipped.length ? ' – not matched to a member: ' + skipped.join(', ') : '');
      return { week: weekData_(week || p.weekStart, user), message: msg, skipped };
    });
  },

  publishFeedback(p, user) {
    return withLock_(() => {
      const ids = p.ids || [];
      const on = p.publish !== false;
      let n = 0;
      rows_('Feedback').filter(f => ids.indexOf(f.id) >= 0).forEach(f => {
        update_('Feedback', f, { status: on ? 'published' : 'draft', publishedAt: on ? stamp_() : '', updatedAt: stamp_() });
        n++;
      });
      return { week: weekData_(p.weekStart, user), message: (on ? 'Published ' : 'Moved back to draft: ') + n + ' feedback(s)' };
    });
  },

  deleteFeedback(p, user) {
    return withLock_(() => {
      const ids = p.ids || [];
      deleteRows_('Feedback', f => ids.indexOf(f.id) >= 0);
      return { week: weekData_(p.weekStart, user), message: 'Deleted ' + ids.length + ' feedback(s)' };
    });
  },

  // Tóm tắt buổi học: nhóm làm tốt gì, cần hỗ trợ gì (Claude viết từ transcript, tutor sửa).
  saveReport(p, user) {
    return withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      upsertReport_(week, String(p.slotId || ''), { summary: p.summary, support: p.support }, user);
      return { week: weekData_(week, user), message: 'Session summary saved' };
    });
  },

  // Gửi góp ý vào chat Teams của từng người (flow "English Club – Send message"). Gửi = công bố luôn.
  sendFeedback(p, user) {
    return withLock_(() => {
      ensureHeaders_('Feedback');
      const ids = p.ids || [];
      const cfg = cfg_();
      const members = rows_('Members');
      let sent = 0;
      const failed = [], off = [];
      rows_('Feedback').filter(f => ids.indexOf(f.id) >= 0).forEach(f => {
        const m = members.find(x => lc_(x.email) === lc_(f.email));
        if (m && !wantsReports_(m)) { // thành viên đã tắt nhận qua Teams: chỉ công bố trên site
          if (lc_(f.status) !== 'published') update_('Feedback', f, { status: 'published', publishedAt: f.publishedAt || stamp_(), updatedAt: stamp_() });
          off.push(f.name);
          return;
        }
        const fb = fbOut_(f, slotLabel_(f));
        const when = (fb.day ? fb.day + ' ' : '') + String(fb.date || f.weekStart).slice(8, 10) + '/' + String(fb.date || f.weekStart).slice(5, 7);
        const html = '<p>Hi ' + esc_(firstName_(f.name)) + ' 👋 here is your feedback from <b>' + esc_(fb.label) + '</b> (' + esc_(when) + ').</p>' +
          (fb.summary ? '<p>' + esc_(fb.summary) + '</p>' : '') +
          htmlList_('✅ What you did well', fb.good) + htmlList_('🔧 What to work on', fb.improve) + htmlList_('💡 Try next time', fb.tips) +
          '<p>You can find all your notes on the English Club site under 📝 My feedback.</p>';
        try {
          sendTeamsMessage_(m ? inviteEmail_(m, cfg) : f.email, 'English Club feedback – ' + fb.label, html, cfg);
          update_('Feedback', f, { status: 'published', publishedAt: f.publishedAt || stamp_(), sentAt: stamp_(), updatedAt: stamp_() });
          sent++;
        } catch (e) { failed.push(f.name + ' (' + e.message + ')'); }
      });
      if (!sent && failed.length) throw new Error('Nothing was sent: ' + failed.join('; '));
      return { week: weekData_(p.weekStart, user), off, message: 'Sent in Teams: ' + sent + (off.length ? ' – not sent (turned off, published on the site only): ' + off.join(', ') : '') + (failed.length ? ' – failed: ' + failed.join('; ') : '') };
    });
  },

  // Dữ liệu tổng kết tuần cho từng người: buổi tham gia, góp ý tuần này và các tuần trước, tổng kết tuần trước.
  progressData(p, user) {
    const week = validWeek_(p.weekStart, true);
    const weeks = Math.max(1, Math.min(8, Number(p.weeks) || 4));
    return progressData_(week, weeks);
  },

  // items: [{ email | name, summary, improved, focus }] cho 1 tuần. Trùng (tuần, người) thì cập nhật, mới thì lưu nháp.
  saveProgress(p, user) {
    return withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      sheet_('WeeklyProgress');
      const all = rows_('WeeklyProgress');
      const members = rows_('Members');
      const cfg = cfg_();
      let added = 0, updated = 0;
      const skipped = [];
      (p.items || []).forEach(it => {
        const ex0 = it.id ? all.find(x => x.id === it.id) : null;
        const m = ex0 ? member_(ex0.email) : findMember_(members, it.email || it.name, cfg);
        if (!m) { skipped.push(it.name || it.email || '?'); return; }
        const obj = { updatedAt: stamp_() };
        ['summary', 'improved', 'focus'].forEach(k => { if (it[k] !== undefined) obj[k] = safeCell_(Array.isArray(it[k]) ? it[k].join('\n') : String(it[k] || '')); });
        const ex = ex0 || all.find(x => x.weekStart === week && lc_(x.email) === lc_(m.email));
        if (ex) { update_('WeeklyProgress', ex, obj); updated++; }
        else { append_('WeeklyProgress', Object.assign({ id: newId_(), weekStart: week, email: lc_(m.email), name: m.name, status: 'draft', createdBy: user.name, createdAt: stamp_() }, obj)); added++; }
      });
      return { progress: progressData_(week, 4), message: 'Saved weekly notes: ' + added + ' new, ' + updated + ' updated' + (skipped.length ? ' – not matched to a member: ' + skipped.join(', ') : ''), skipped };
    });
  },

  publishProgress(p, user) {
    return withLock_(() => {
      const on = p.publish !== false;
      const ids = p.ids || [];
      rows_('WeeklyProgress').filter(x => ids.indexOf(x.id) >= 0).forEach(x => update_('WeeklyProgress', x, { status: on ? 'published' : 'draft', updatedAt: stamp_() }));
      return { progress: progressData_(validWeek_(p.weekStart, true), 4), message: (on ? 'Published ' : 'Moved back to draft: ') + ids.length + ' weekly note(s)' };
    });
  },

  sendProgress(p, user) {
    return withLock_(() => {
      const week = validWeek_(p.weekStart, true);
      const ids = p.ids || [];
      const cfg = cfg_();
      const members = rows_('Members');
      let sent = 0;
      const failed = [];
      rows_('WeeklyProgress').filter(x => ids.indexOf(x.id) >= 0).forEach(x => {
        const m = members.find(y => lc_(y.email) === lc_(x.email));
        const o = progressOut_(x);
        const html = '<p>Hi ' + esc_(firstName_(x.name)) + ' 👋 here is your English Club week in review (' + esc_(x.weekStart.slice(8, 10) + '/' + x.weekStart.slice(5, 7)) + ').</p>' +
          (o.summary ? '<p>' + esc_(o.summary) + '</p>' : '') +
          htmlList_('📈 What got better', o.improved) + htmlList_('🎯 Focus for next week', o.focus) +
          '<p>Keep going – see you in the next session!</p>';
        try {
          sendTeamsMessage_(m ? inviteEmail_(m, cfg) : x.email, 'English Club – your week in review', html, cfg);
          update_('WeeklyProgress', x, { status: 'published', sentAt: stamp_(), updatedAt: stamp_() });
          sent++;
        } catch (e) { failed.push(x.name + ' (' + e.message + ')'); }
      });
      if (!sent && failed.length) throw new Error('Nothing was sent: ' + failed.join('; '));
      return { progress: progressData_(week, 4), message: 'Sent in Teams: ' + sent + (failed.length ? ' – failed: ' + failed.join('; ') : '') };
    });
  },

  deleteProgress(p, user) {
    return withLock_(() => {
      const ids = p.ids || [];
      deleteRows_('WeeklyProgress', x => ids.indexOf(x.id) >= 0);
      return { progress: progressData_(validWeek_(p.weekStart, true), 4), message: 'Deleted ' + ids.length + ' weekly note(s)' };
    });
  },

  testTeams(p, user) {
    postTeamsCard_({
      $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', type: 'AdaptiveCard', version: '1.4',
      body: [
        { type: 'TextBlock', text: '🔔 English Club – test message', weight: 'Bolder', size: 'Medium', wrap: true },
        { type: 'TextBlock', text: 'The Teams connection works. Sent by ' + user.name + ' at ' + nowVN_().replace('T', ' ') + ' (GMT+7).', isSubtle: true, wrap: true },
      ],
    });
    return { message: 'Test message sent to Teams ✓' };
  },

  weekReport(p, user) {
    const week = validWeek_(p.weekStart, true);
    return { weekStart: week, min: Number(cfg_().MIN_PER_WEEK || 2), rows: weekRows_(week, user) };
  },

  sendWeekReport(p, user) {
    const week = validWeek_(p.weekStart, true);
    postTeamsCard_(weekCard_(week, user));
    return { weekStart: week, min: Number(cfg_().MIN_PER_WEEK || 2), rows: weekRows_(week, user), message: 'Sent the week report (' + week + ') to Teams ✓' };
  },
};

function postTeamsCard_(card) {
  const url = String(cfg_().TEAMS_WEBHOOK_URL || '').trim();
  if (!url) throw new Error('Teams is not set up yet – add the webhook URL as TEAMS_WEBHOOK_URL in the Config sheet');
  const resp = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ type: 'message', attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', contentUrl: null, content: card }] }),
  });
  if (resp.getResponseCode() >= 300) throw new Error('Teams did not accept the message (HTTP ' + resp.getResponseCode() + ') – check TEAMS_WEBHOOK_URL');
}

/** Gửi từng buổi (có người tham dự, chưa diễn ra, chưa gửi) sang flow tạo cuộc họp Teams. */
/** Nội dung gửi sang flow cho 1 buổi: tiêu đề, giờ, danh sách email mời. null = chưa có ai. onlyEmails: dùng danh sách này thay cho người đã đăng ký. */
function meetingBody_(week, s, d, cfg, onlyEmails) {
  const utc = lc_(cfg.MEETING_TIMES) === 'utc';
  const name = String(cfg.CLUB_NAME || 'English Club');
  const memberBy = {};
  rows_('Members').forEach(m => { memberBy[lc_(m.email)] = m; });
  const invite = email => (memberBy[email] ? inviteEmail_(memberBy[email], cfg) : email);
  const stamp = (date, hm) => {
    let day = date, t = hm;
    if (hm === '24:00') { day = addDays_(date, 1); t = '00:00'; }
    if (!utc) return day + 'T' + t + ':00';
    const z = new Date(day + 'T' + t + ':00+07:00');
    return Utilities.formatDate(z, 'UTC', "yyyy-MM-dd'T'HH:mm:ss");
  };
  const date = slotDate_(week, s.day);
  const regs = d.registrations.filter(r => r.slotId === s.slotId && (r.status === 'pending' || r.status === 'approved'));
  const emails = onlyEmails || regs.map(r => invite(r.email)); // chỉ người đã đăng ký – kể cả buổi All Members
  if (s.private && !s.room && !onlyEmails && emails.length) tutors_().forEach(t => emails.push(inviteEmail_(t, cfg))); // buổi riêng: người đó + tutor
  const attendees = emails.filter((e, i) => e && emails.indexOf(e) === i);
  if (!attendees.length) return null;
  const topics = regs.map(r => '<li>' + esc_(r.name) + (r.topic ? ': ' + esc_(r.topic) : '') + '</li>').join('');
  return {
    weekStart: week, slotId: s.slotId,
    subject: name + ' – ' + s.label + (s.private && !s.room && s.who ? ' - ' + plain_(s.who) : '') + ' (' + DAYS_LONG_[s.day] + ' ' + date.slice(8, 10) + '/' + date.slice(5, 7) + ')',
    start: stamp(date, s.start), end: stamp(date, s.end), attendees: attendees.join(';'),
    content: '<p><b>' + esc_(name + ' – ' + s.label) + '</b><br>' + DAYS_LONG_[s.day] + ' ' + date + ' · ' + s.start + '–' + s.end + ' (GMT+7)</p>' + (topics ? '<p>Topics:</p><ul>' + topics + '</ul>' : ''),
  };
}

/**
 * Sau khi tutor thêm người vào 1 buổi mà lời mời đã gửi: gửi danh sách người dự mới sang flow
 * "English Club – Update meeting" để cập nhật cuộc họp Teams đã có (cùng link; người mới nhận lời mời).
 * Không ném lỗi: trả về 1 câu để ghép vào thông báo. Buổi chưa gửi lời mời / đã qua thì bỏ qua.
 */
/**
 * Sau khi thành viên tự đăng ký / huỷ: nếu lời mời Teams của buổi đó đã gửi thì cập nhật danh sách người dự
 * (người mới nhận lời mời, người huỷ bị gỡ). Buổi chưa gửi lời mời thì bỏ qua – lúc gửi sẽ lấy đúng người đã đăng ký.
 */
function resync_(res, user) {
  const week = res._w, slotId = res._s;
  delete res._w; delete res._s;
  if (!week || !slotId || !(isPriv_(slotId) || yes_(cfg_().SYNC_ON_SIGNUP))) return;
  let sync = '';
  try { sync = syncOrSend_(week, slotId, user); } catch (e) { sync = ''; console.warn('resync_: ' + e); }
  if (/^Teams invite (updated|sent)/.test(sync)) {
    res.message += ' · ' + sync;
    res.week = weekData_(week, user);
  } else if (sync && user.role === 'admin') res.message += ' · ' + sync;
}

/**
 * Đã gửi lời mời → cập nhật người dự. Chưa gửi, đang là tuần hiện tại, buổi chưa kết thúc và có người đăng ký
 * → gửi lời mời cho buổi đó ngay (không khoá gì). Tuần sau thì chờ gửi như bình thường.
 */
function syncOrSend_(week, slotId, user) {
  slotId = String(slotId);
  if (sentMap_(week, {})[slotId]) return syncMeeting_(week, slotId, user);
  if (week !== mondayOf_(todayVN_()) || !activeRegs_(week, slotId).length) return '';
  if (!String(cfg_().MEETING_FLOW_URL || '').trim()) return '';
  const r = sendMeetings_(week, [slotId], false, { name: user.name, email: user.email, role: 'admin' });
  return /^Sent 1 /.test(r.message) ? 'Teams invite sent' : '';
}

function syncMeeting_(week, slotId, user) {
  const sent = sentMap_(week, {});
  if (!sent[slotId]) return '';
  const d = weekData_(week, Object.assign({}, user, { role: 'admin' }));
  const s = d.slots.find(x => x.slotId === slotId) || (isPriv_(slotId) ? slotAt_(week, slotId) : null); // buổi private vừa huỷ không còn trong lịch
  if (!s || slotDate_(week, s.day) + 'T' + s.end <= nowVN_()) return ''; // tới khi buổi kết thúc
  const cfg = cfg_();
  const url = String(cfg.UPDATE_MEETING_FLOW_URL || '').trim();
  if (!url) { ensureConfigKeys_(); return 'the Teams invite was NOT updated (UPDATE_MEETING_FLOW_URL is empty in Config)'; }
  let body = meetingBody_(week, s, d, cfg);
  const lastLeft = !body;
  if (lastLeft) { // không còn ai: chỉ để lại email người tổ chức → người cuối bị gỡ, cuộc họp (và link) giữ cho người đăng ký sau
    const owner = String(cfg.AUTO_REPORT_OWNER || '').trim();
    body = owner ? meetingBody_(week, s, d, cfg, [owner]) : null;
  }
  if (!body) return 'nobody is left in this session – cancel the Teams meeting in your calendar if needed';
  body.oldSubject = sent[slotId].subject || body.subject;
  if (lastLeft && isPriv_(slotId)) body.subject = body.oldSubject;
  let code = 0, note = '';
  try {
    const resp = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
    code = resp.getResponseCode();
    if (code >= 300) note = 'HTTP ' + code + ': ' + String(resp.getContentText()).slice(0, 200);
  } catch (e) { note = String(e.message || e).slice(0, 200); }
  const good = code && code < 300;
  withLock_(() => append_('Meetings', {
    weekStart: week, slotId: slotId, subject: body.subject, start: s.start, end: s.end, attendees: body.attendees,
    sentAt: "'" + stamp_().slice(0, 16), sentBy: user.name, status: good ? 'updated' : 'update failed', note: [lastLeft ? 'last member left' : '', note].filter(Boolean).join(' · '),
  }));
  return good ? (lastLeft ? 'Teams invite updated (last member removed)' : 'Teams invite updated') : 'updating the Teams invite failed (' + (note || 'error') + ')';
}

function sendMeetings_(week, slotIds, force, user) {
  const cfg = cfg_();
  const url = String(cfg.MEETING_FLOW_URL || '').trim();
  if (!url) {
    ensureConfigKeys_();
    throw new Error('Automatic invites are not set up yet – paste the flow URL as MEETING_FLOW_URL in the Config sheet');
  }
  ensureHeaders_('Meetings');
  sheet_('MeetingLinks'); // flow ghi link Join vào đây (Google Sheets → Insert row)
  const d = weekData_(week, Object.assign({}, user, { role: 'admin' }));
  const sent = {};
  sentMap_(week, sent);
  const list = d.slots.slice().sort((a, b) => (DAYS.indexOf(a.day) - DAYS.indexOf(b.day)) || (a.start < b.start ? -1 : 1))
    .filter(s => !slotIds || slotIds.indexOf(s.slotId) >= 0);
  let ok = 0, skipped = 0, empty = 0;
  const fails = [];
  list.forEach(s => {
    const date = slotDate_(week, s.day);
    if (date + 'T' + s.end <= nowVN_()) { skipped++; return; } // buổi đã kết thúc
    if (sent[s.slotId] && !force) { skipped++; return; }
    const body = s.room && activeRegs_(week, s.slotId).length < 2 ? null : meetingBody_(week, s, d, cfg); // phòng riêng: chờ có người Join
    if (!body) { empty++; return; }
    let code = 0, note = '';
    try {
      const resp = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify(Object.assign({ meetings: [body] }, body)), muteHttpExceptions: true });
      code = resp.getResponseCode();
      if (code >= 300) note = 'HTTP ' + code + ': ' + String(resp.getContentText()).slice(0, 200);
    } catch (e) { note = String(e.message || e).slice(0, 200); }
    const good = code && code < 300;
    // Lịch sử: mỗi lần gửi (kể cả gửi lại / lỗi) là 1 dòng mới trong sheet Meetings
    withLock_(() => append_('Meetings', {
      weekStart: week, slotId: s.slotId, subject: body.subject, start: s.start, end: s.end, attendees: body.attendees,
      sentAt: "'" + stamp_().slice(0, 16), sentBy: user.name, status: good ? (sent[s.slotId] ? 'resent' : 'sent') : 'failed', note: note,
    }));
    if (!good) { fails.push(s.label + ' (' + (code ? 'HTTP ' + code : 'error') + ')'); return; }
    ok++;
  });
  if (fails.length && !ok) throw new Error('The flow did not accept the invites: ' + fails.join(', ') + ' – check MEETING_FLOW_URL and the flow');
  const parts = ['Sent ' + ok + ' meeting invite(s) to Teams'];
  if (skipped) parts.push(skipped + ' already sent or past');
  if (empty) parts.push(empty + ' with nobody signed up');
  if (fails.length) parts.push('failed: ' + fails.join(', '));
  return { message: parts.join(' · ') };
}

/** Link Join Teams mới nhất của từng buổi trong tuần (flow ghi vào sheet MeetingLinks). */
function meetingLinks_(week) {
  const out = {};
  const take = (wk, slotId, url) => {
    url = String(url || '').trim();
    if (String(wk).slice(0, 10) === week && slotId && /^https:\/\/teams\.(microsoft|live)\.com\//.test(url)) out[String(slotId).trim()] = url;
  };
  // Flow ghi 1 dòng vào sheet Meetings: status = link, note = link Join
  rows_('Meetings').forEach(r => { if (lc_(r.status) === 'link') take(r.weekStart, r.slotId, r.note); });
  if (SpreadsheetApp.getActive().getSheetByName('MeetingLinks')) rows_('MeetingLinks').forEach(r => take(r.weekStart, r.slotId, r.joinUrl));
  return out;
}

/** "19:meeting_…@thread.v2" (= id chat của cuộc họp) lấy từ link Join. */
function chatIdFromJoinUrl_(url) {
  let u = String(url || '');
  try { u = decodeURIComponent(u); } catch (e) { /* giữ nguyên */ }
  const m = u.match(/19:meeting_[A-Za-z0-9_-]+@thread\.v2/);
  return m ? m[0] : '';
}

/**
 * Tên file flow "English Club – Get attendance" tạo trên Google Drive cho 1 lần bấm "Get from Teams".
 * Phải khớp với biểu thức File name trong flow (xem README).
 */
function attendanceFileName_(week, slotId, requestedAt) {
  return 'english-club-attendance_' + week + '_' + slotId + '_' + String(requestedAt).replace(/:/g, '').replace(/ /g, '_') + '.json';
}

/** Nếu flow đã ghi file kết quả lên Drive: chép vào sheet TeamsAttendance (chỉ giữ phần cần dùng) rồi bỏ file vào thùng rác. */
function importAttendanceFile_(week, slotId, requestedAt) {
  const files = DriveApp.getFilesByName(attendanceFileName_(week, slotId, requestedAt));
  if (!files.hasNext()) return false;
  const file = files.next();
  let d;
  try { d = JSON.parse(file.getBlob().getDataAsString()); } catch (e) {
    file.setTrashed(true); // file hỏng thì bỏ đi, lần bấm sau flow tạo file mới
    throw new Error('The attendance file from Teams is not valid JSON (' + file.getName() + ') – check the File content expression of the flow');
  }
  const members = (Array.isArray(d.members) ? d.members : []).map(m => ({ userId: m && m.userId, email: m && m.email, displayName: m && m.displayName }));
  // Chỉ cần sự kiện "call ended" (có danh sách người đã vào) và id của "call started"; bỏ phần còn lại để không vượt giới hạn 50.000 ký tự/ô.
  const isType = (ev, t) => ev && String(ev['@odata.type'] || '').indexOf(t) >= 0, all = Array.isArray(d.events) ? d.events : [];
  const events = all.filter(ev => isType(ev, 'callEndedEventMessageDetail'))
    .concat(all.filter(ev => isType(ev, 'callStartedEventMessageDetail')).map(ev => ({ '@odata.type': ev['@odata.type'], callId: ev.callId })));
  const sh = sheet_('TeamsAttendance');
  sh.getRange('A:E').setNumberFormat('@');
  append_('TeamsAttendance', { weekStart: week, slotId: slotId, members: JSON.stringify(members), events: JSON.stringify(events), fetchedAt: "'" + requestedAt }); // dấu ' để Sheets giữ dạng chữ, không đổi thành ngày giờ
  file.setTrashed(true);
  return true;
}

/** Chạy 1 lần trong Apps Script editor để cấp quyền Google Drive cho script (cần cho "Get from Teams"). */
function authorizeDrive() {
  DriveApp.getRootFolder();
  Logger.log('Google Drive access OK');
}

/**
 * Kết quả mới nhất trong sheet TeamsAttendance cho 1 buổi.
 * members = JSON thành viên chat (userId, email); events = JSON eventDetail của các tin nhắn trong chat.
 * Người có mặt = người có trong callParticipants của sự kiện "call ended".
 */
function teamsAttendance_(week, slotId, since) {
  const rows = SpreadsheetApp.getActive().getSheetByName('TeamsAttendance')
    ? rows_('TeamsAttendance').filter(r => String(r.weekStart) === week && String(r.slotId) === slotId) : [];
  const row = rows[rows.length - 1];
  if (!row || (since && String(row.fetchedAt) < String(since))) return { found: false };
  const parse = v => { try { const x = JSON.parse(String(v || '[]')); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
  const idToEmail = {};
  parse(row.members).forEach(m => { if (m && m.userId) idToEmail[m.userId] = lc_(m.email || ''); });
  const ids = {}, started = {}, ended = {};
  let calls = 0, seconds = 0;
  parse(row.events).forEach(ev => {
    const type = String((ev && ev['@odata.type']) || '');
    if (type.indexOf('callStartedEventMessageDetail') >= 0 && ev.callId) started[ev.callId] = true;
    if (type.indexOf('callEndedEventMessageDetail') < 0) return;
    calls++;
    ended[ev.callId] = true;
    seconds += isoSeconds_(ev.callDuration);
    (ev.callParticipants || []).forEach(cp => { const u = cp && cp.participant && cp.participant.user; if (u && u.id) ids[u.id] = true; });
  });
  const cfg = cfg_();
  const coach = isOne_(slotId) ? tutors_().map(t => lc_(t.email)).concat(tutors_().map(t => inviteEmail_(t, cfg))) : []; // buổi riêng: tutor không tính là học viên
  const byEmail = {};
  rows_('Members').forEach(m => { byEmail[lc_(m.email)] = m; byEmail[inviteEmail_(m, cfg)] = m; });
  const present = [], unknown = [];
  Object.keys(ids).forEach(id => {
    const e = idToEmail[id];
    if (e && coach.indexOf(e) >= 0) return;
    const m = e && byEmail[e];
    if (m) { if (!present.some(x => x.email === lc_(m.email))) present.push({ email: lc_(m.email), name: m.name }); }
    else unknown.push(e || id);
  });
  return { found: true, fetchedAt: row.fetchedAt, calls: calls, present: present, unknown: unknown,
    started: Object.keys(started).length, running: Object.keys(started).some(id => !ended[id]), seconds: seconds };
}

/** "PT1H2M3.5S" -> giây. */
function isoSeconds_(s) {
  const m = String(s || '').match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/);
  return m ? (Number(m[1]) || 0) * 86400 + (Number(m[2]) || 0) * 3600 + (Number(m[3]) || 0) * 60 + (Number(m[4]) || 0) : 0;
}

/** Buổi nào đang ở trạng thái "đã gửi" (lần gửi thành công gần nhất, chưa bị reset). */
function sentMap_(week, out) {
  rows_('Meetings').filter(m => m.weekStart === week).forEach(m => {
    const st = lc_(m.status || 'sent'), id = String(m.slotId);
    if (st === 'reset') delete out[id];
    else if (st === 'sent' || st === 'resent' || st === 'updated') out[id] = m;
  });
  return out;
}

const DAYS_LONG_ = { MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday', FRI: 'Friday', SAT: 'Saturday', SUN: 'Sunday' };

/** Số liệu 1 tuần cho từng thành viên – cùng cách tính với bảng "Who's signed up" trên web. */
function weekRows_(week, user) {
  const d = weekData_(week, user);
  const now = nowVN_();
  const slot = {};
  d.slots.forEach(s => { slot[s.slotId] = s; });
  const checked = {};
  d.attendance.forEach(a => { checked[a.slotId] = true; });
  const state = r => {
    const s = slot[r.slotId];
    if (slotDate_(week, s.day) + 'T' + s.end > now) return 'upcoming';
    const a = d.attendance.find(t => t.slotId === r.slotId && t.email === r.email);
    if (a) return a.present ? 'attended' : 'absent';
    return checked[r.slotId] ? 'absent' : 'unchecked';
  };
  const blank = (email, name, team) => ({ email, name, team: team || '', n: 0, attended: 0, absent: 0, unchecked: 0, upcoming: 0 });
  const by = {};
  d.members.forEach(m => { by[m.email] = blank(m.email, m.name, m.team); });
  d.registrations.filter(r => (r.status === 'pending' || r.status === 'approved') && slot[r.slotId] && slot[r.slotId].type === 'small').forEach(r => {
    const o = by[r.email] = by[r.email] || blank(r.email, r.name);
    o.n++; o[state(r)]++;
  });
  // Ai tham gia nhiều nhất ở trên, rồi đăng ký nhiều, rồi ít vắng
  const rows = Object.keys(by).map(k => by[k]).sort((a, b) => b.attended - a.attended || b.n - a.n || a.absent - b.absent || String(a.name).localeCompare(String(b.name)));
  let rank = 0, prev = null;
  rows.forEach((r, i) => { const key = r.attended + '|' + r.n + '|' + r.absent; if (key !== prev) { rank = i + 1; prev = key; } r.rank = r.n ? rank : null; });
  return rows;
}

/** Ngày kiểu "Mon 07/12/2026" */
function dayLabel_(ymd) {
  const d = ymd.split('-');
  const day = DAYS[(new Date(Date.UTC(+d[0], +d[1] - 1, +d[2])).getUTCDay() + 6) % 7];
  return day.charAt(0) + day.slice(1).toLowerCase() + ' ' + d[2] + '/' + d[1] + '/' + d[0];
}

/**
 * Adaptive card dạng bảng (ColumnSet cho từng dòng – hiển thị ổn trên Teams desktop và mobile).
 * cols: [{ title, width, align }], rows: mảng các mảng chuỗi.
 */
function tableCard_(title, subtitle, cols, rows, footer) {
  const line = (cells, header) => ({
    type: 'ColumnSet', spacing: header ? 'Medium' : 'Small', separator: !header, style: header ? 'emphasis' : undefined,
    columns: cols.map((c, i) => ({
      type: 'Column', width: c.width, verticalContentAlignment: 'Center',
      items: [{ type: 'TextBlock', text: String(cells[i]), wrap: true, size: 'Small', weight: header ? 'Bolder' : 'Default', horizontalAlignment: c.align || 'Left' }],
    })),
  });
  return {
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', type: 'AdaptiveCard', version: '1.4', msteams: { width: 'Full' },
    body: [
      { type: 'TextBlock', text: title, weight: 'Bolder', size: 'Large', wrap: true },
      { type: 'TextBlock', text: subtitle, isSubtle: true, wrap: true, spacing: 'Small' },
      line(cols.map(c => c.title), true),
    ].concat(rows.map(r => line(r, false)), [{ type: 'TextBlock', text: footer, isSubtle: true, size: 'Small', wrap: true, spacing: 'Medium' }]),
  };
}

const MEDAL_ = ['🥇', '🥈', '🥉'];
const rankText_ = r => (r ? MEDAL_[r - 1] || String(r) : '–');

/** Thẻ báo cáo tuần. */
function weekCard_(week, user) {
  const min = Number(cfg_().MIN_PER_WEEK || 2);
  const rows = weekRows_(week, user);
  const sum = k => rows.reduce((t, r) => t + (r[k] || 0), 0);
  const below = rows.filter(r => r.n < min).length;
  return tableCard_(
    '📅 English Club – Weekly report: ' + dayLabel_(week) + ' → ' + dayLabel_(addDays_(week, 6)),
    rows.filter(r => r.n).length + '/' + rows.length + ' members signed up · ' + sum('n') + ' sign-ups · ' + sum('attended') + ' attended · ' + sum('absent') + ' absent · ' + below + ' below ' + min + ' sessions/week',
    [{ title: '#', width: 'auto', align: 'Center' }, { title: 'Member', width: 'stretch' }, { title: 'Signed up', width: '70px', align: 'Center' }, { title: 'Attended', width: '70px', align: 'Center' }, { title: 'Absent', width: '60px', align: 'Center' }],
    rows.map(r => [rankText_(r.rank), r.name + (r.n < min ? ' ⚠️' : ''), r.n, r.attended, r.absent]),
    '⚠️ = fewer than ' + min + ' sessions this week' + (sum('unchecked') ? ' · ' + sum('unchecked') + ' session(s) not checked yet' : '') + (sum('upcoming') ? ' · ' + sum('upcoming') + ' upcoming' : '') + ' · Sent by ' + user.name);
}

/** Thẻ tổng kết tháng – ai tham gia nhiều nhất ở trên. */
function reviewCard_(month, rows, withComments, user) {
  const list = rows.slice().sort((a, b) => b.attended - a.attended || b.registered - a.registered || b.attendanceRate - a.attendanceRate || String(a.name).localeCompare(String(b.name)));
  let rank = 0, prev = null;
  list.forEach((r, i) => { const key = r.attended + '|' + r.registered; if (key !== prev) { rank = i + 1; prev = key; } r.rank = r.registered ? rank : null; });
  const avg = list.length ? Math.round(list.reduce((t, r) => t + r.attendanceRate, 0) / list.length) : 0;
  const sum = k => list.reduce((t, r) => t + (r[k] || 0), 0);
  const absent = r => Math.max(0, (r.expected || 0) - r.attended);
  const m = month.split('-');
  const name = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+m[1] - 1] + ' ' + m[0];
  const cols = [{ title: '#', width: 'auto', align: 'Center' }, { title: 'Member', width: 'stretch' }, { title: 'Signed up', width: '70px', align: 'Center' }, { title: 'Attended', width: '70px', align: 'Center' }, { title: 'Absent', width: '60px', align: 'Center' }, { title: 'Rate', width: '55px', align: 'Center' }, { title: 'Score', width: '50px', align: 'Center' }];
  return tableCard_(
    '📊 English Club – Monthly review: ' + name,
    list.length + ' members · ' + sum('registered') + ' sign-ups · ' + sum('attended') + ' attended · average attendance ' + avg + '% · ' + list.filter(r => r.attendanceRate >= 90).length + ' reached the 90% target',
    cols,
    list.map(r => [rankText_(r.rank), r.name + (withComments && r.comment ? ' – ' + r.comment : ''), r.registered, r.attended, absent(r), r.attendanceRate + '%', r.rating ? r.rating + '/5' : '–']),
    'Absent = sessions that already took place (incl. All Members) without being marked present · Rate = attended ÷ sessions that took place · Sent by ' + user.name);
}

/* =============================================================
 * Week data
 * ============================================================= */

function weekData_(weekStart, user) { return readOnce_(() => weekDataNow_(weekStart, user)); }

/** Ngày lễ trong tuần (sheet Holidays, sửa tay được): [{day, name}]. Ngày nhận cả yyyy-MM-dd, dd/MM/yyyy và ô kiểu ngày của Sheets. */
function holidays_(week) {
  if (!READ_.Holidays && !SpreadsheetApp.getActive().getSheetByName('Holidays')) return [];
  const list = rows_('Holidays').map(h => ({ date: isoDate_(h.date), name: String(h.name || '').trim() || 'Holiday' }));
  return DAYS.map((day, i) => ({ day: day, name: list.filter(h => h.date === addDays_(week, i)).map(h => h.name).join(' · ') })).filter(h => h.name);
}

function isoDate_(v) {
  const s = String(v || '').trim(), m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : s.slice(0, 10);
}

/** Những ngày trong tuần có sinh nhật (cột Members.dob), vd. ['SUN']. Không trả về tên hay năm sinh. dob trống = không hiện. */
function birthdays_(week) {
  const mds = rows_('Members').filter(m => isActive_(m) && /^\d{4}-\d\d-\d\d$/.test(String(m.dob || ''))).map(m => m.dob.slice(5));
  return DAYS.filter((day, i) => {
    const date = addDays_(week, i), md = date.slice(5);
    const leapDay = md === '02-28' && addDays_(date, 1).slice(5) === '03-01'; // sinh 29/02, năm không nhuận: 28/02
    return mds.indexOf(md) >= 0 || (leapDay && mds.indexOf('02-29') >= 0);
  });
}

function weekDataNow_(weekStart, user) {
  const week = weekStart ? mondayOf_(weekStart) : mondayOf_(todayVN_());
  const isAdmin = user.role === 'admin';
  const cfg = cfg_();
  const ovs = overrides_();
  const labels = weekLabels_(week);
  const all = rows_('Slots').filter(inWeek_(week)).map(b => {
    const s = effSlot_(b, week, ovs);
    const out = {
      slotId: String(s.slotId), label: labels[String(s.slotId)] || s.label, day: s.day,
      start: s.start, end: s.end, type: s.type === 'all' ? 'all' : 'small',
      capacity: slotCap_(s, cfg), moved: s.moved || '',
    };
    if (s.usual) out.usual = s.usual;
    if (s.off) out.off = s.moved;
    return out;
  }).sort(byTime_);
  const teaches = isAdmin || isTutor_(user.email);
  // Buổi private: chỉ người đó và tutor / admin thấy. Phòng riêng: chỉ người trong phòng, người đang được mời và admin
  const inRoom = {};
  rows_('Registrations').filter(r => r.weekStart === week && isRoom_(r.slotId) && lc_(r.email) === lc_(user.email) && (r.status === 'pending' || r.status === 'approved')).forEach(r => { inRoom[r.slotId] = true; });
  invites_(week).filter(x => isRoom_(x.slotId) && lc_(x.email) === lc_(user.email) && x.status === 'invited').forEach(x => { inRoom[x.slotId] = true; });
  const mineOrAdmin = x => !isPriv_(x.slotId) || isAdmin || (isRoom_(x.slotId) ? !!inRoom[String(x.slotId)] : teaches || lc_(x.email) === lc_(user.email));
  const slots = all.filter(s => !s.off);
  privSlots_(week, slots, mineOrAdmin).forEach(s => slots.push(s));
  slots.sort(byTime_);
  const shown = {};
  slots.forEach(s => { shown[s.slotId] = true; });
  const removedSlots = isAdmin ? all.filter(s => s.off) : [];
  const managed = {};
  const manages = id => (managed[id] === undefined ? (managed[id] = canManageLimit_(week, id, user)) : managed[id]);
  const regs = rows_('Registrations')
    .filter(r => r.weekStart === week && r.status !== 'cancelled' && (!isPriv_(r.slotId) || (mineOrAdmin(r) && shown[String(r.slotId)] && (r.status === 'pending' || r.status === 'approved'))) && (r.status !== 'declined' || lc_(r.email) === lc_(user.email) || manages(String(r.slotId))))
    .map(r => ({ id: r.id, slotId: String(r.slotId), email: lc_(r.email), name: r.name, topic: r.topic, status: r.status, createdAt: r.createdAt }));
  const members = activeMembers_();
  const attendance = rows_('Attendance')
    .filter(a => a.weekStart === week && mineOrAdmin(a))
    .map(a => ({ slotId: String(a.slotId), email: lc_(a.email), name: a.name, minutes: a.minutes, present: bool_(a.present), source: a.source }));
  return {
    weekStart: week,
    now: nowVN_(),
    user: publicUser_(user),
    config: {
      MIN_PER_WEEK: Number(cfg.MIN_PER_WEEK || 2),
      TEAMS_CHANNEL_URL: /^https:\/\/teams\.(microsoft|cloud\.microsoft|live)\.com\//.test(String(cfg.TEAMS_CHANNEL_URL || '').trim()) ? String(cfg.TEAMS_CHANNEL_URL).trim() : '',
      REG_OPEN_WEEKS_AHEAD: Number(cfg.REG_OPEN_WEEKS_AHEAD || 1),
      AUTO_LOCK_SEND: autoLockSend_(cfg),
    },
    memberCount: members.length,
    birthdays: birthdays_(week),
    holidays: holidays_(week),
    members: isAdmin ? members.map(m => ({ email: lc_(m.email), name: m.name, team: m.team, invite: inviteEmail_(m, cfg), reports: wantsReports_(m) })) : [],
    slots, removedSlots, registrations: regs, attendance,
    limits: slots.map(s => { const l = sessionLimit_(week, s.slotId); return l ? { slotId: s.slotId, limit: l.limit, setBy: l.setBy, setByName: l.setByName } : null; }).filter(Boolean),
    askFirst: slots.filter(s => askFirst_(week, s.slotId)).map(s => s.slotId),
    names: members.map(m => m.name), // để host chọn người rủ: chỉ tên, không có email
    maxInvites: MAX_INVITES,
    invites: invites_(week).filter(x => lc_(x.email) === lc_(user.email) || manages(String(x.slotId)))
      .map(x => ({ id: x.id, slotId: String(x.slotId), name: x.name, by: x.invitedByName, status: x.status, mine: lc_(x.email) === lc_(user.email) })),
    meetingLinks: (links => { Object.keys(links).forEach(id => { if (isPriv_(id) && !shown[id]) delete links[id]; }); return links; })(meetingLinks_(week)),
    priv: privData_(week, all.filter(s => !s.off), user, cfg, teaches),
    feedback: feedbackFor_(week, user),
    reports: isAdmin ? reportsFor_(week) : [],
    auto: isAdmin ? { mode: lc_(cfg.AUTO_REPORTS) || 'false', rows: rows_('AutoReports').filter(r => r.weekStart === week).map(r => ({ slotId: String(r.slotId), status: lc_(r.status), note: String(r.note || '') })) } : null,
    meetings: isAdmin ? rows_('Meetings').filter(m => m.weekStart === week && lc_(m.status) !== 'link').map(m => ({ slotId: String(m.slotId), subject: m.subject, sentAt: m.sentAt, sentBy: m.sentBy, start: m.start, end: m.end, attendees: String(m.attendees || ''), status: lc_(m.status || 'sent'), note: m.note })) : [],
  };
}

function setStatus_(p, user, status) {
  const changed = [], resync = {}, privs = [];
  const res = withLock_(() => {
    const ids = p.ids || [];
    rows_('Registrations').forEach(r => {
      if (ids.indexOf(r.id) < 0 || r.status === 'cancelled' || r.status === status) return;
      const priv = isPriv_(r.slotId);
      if (priv && r.status !== 'pending' && r.status !== 'approved') return; // xin buổi private: chỉ trả lời bằng answerPrivate
      const patch = { status, updatedAt: stamp_() };
      if (status === 'approved') { patch.approvedBy = user.email; patch.approvedAt = stamp_(); }
      // Reject (hoặc duyệt lại 1 sign-up đã reject) đổi danh sách người dự → cập nhật lời mời Teams đã gửi
      if (status === 'rejected' || ['rejected', 'declined', 'requested'].indexOf(r.status) >= 0) resync[r.weekStart + '|' + r.slotId] = true;
      update_('Registrations', r, patch);
      if (priv) { if (status === 'rejected') { delete resync[r.weekStart + '|' + r.slotId]; privs.push(r); } return; } // không báo lên channel
      const slot = slotAt_(r.weekStart, r.slotId);
      changed.push([r.name, slot ? slotText_(r.weekStart, slot) : r.slotId]);
    });
    const verb = status === 'approved' ? 'Approved' : 'Rejected';
    return { week: weekData_(p.weekStart, user), warnings: [], message: verb + ' ' + ids.length + ' sign-up(s)' };
  });
  // Ngoài lock, như Add to session: luôn cập nhật (không phụ thuộc SYNC_ON_SIGNUP); buổi chưa gửi lời mời / đã bắt đầu thì bỏ qua
  const notes = [];
  Object.keys(resync).forEach(k => {
    const parts = k.split('|');
    let sync = '';
    try { sync = syncOrSend_(parts[0], parts[1], user); } catch (e) { sync = 'updating the Teams invite failed (' + String(e.message || e).slice(0, 100) + ')'; }
    if (sync && notes.indexOf(sync) < 0) notes.push(sync);
  });
  privs.forEach(r => privEnded_(r, user, '', res));
  if (privs.length) res.week = weekData_(p.weekStart, user);
  if (notes.length) { res.message += ' · ' + notes.join(' · '); res.week = weekData_(p.weekStart, user); }
  if (changed.length) {
    const approved = status === 'approved';
    notifyTeams_(approved ? 'approve' : 'reject',
      (approved ? '✅ ' : '🚫 ') + changed.length + ' sign-up(s) ' + (approved ? 'approved' : 'rejected') + ' by ' + user.name,
      changed);
  }
  return res;
}

/* =============================================================
 * Microsoft Teams notifications
 * ============================================================= */

/**
 * Gửi 1 Adaptive Card lên Teams channel qua webhook của Teams Workflows.
 * Không bao giờ ném lỗi: Teams lỗi thì thao tác chính vẫn thành công.
 */
function notifyTeams_(event, title, facts, force) {
  try {
    const cfg = cfg_();
    const url = String(cfg.TEAMS_WEBHOOK_URL || '').trim();
    if (!url) return false;
    const events = String(cfg.TEAMS_NOTIFY || '').split(',').map(lc_);
    if (!force && events.indexOf(lc_(event)) < 0) return false;
    const card = {
      $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
      type: 'AdaptiveCard',
      version: '1.4',
      body: [
        { type: 'TextBlock', text: title, weight: 'Bolder', size: 'Medium', wrap: true },
        { type: 'FactSet', facts: facts.map(f => ({ title: String(f[0]), value: String(f[1]) })) },
      ],
    };
    const resp = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        type: 'message',
        attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', contentUrl: null, content: card }],
      }),
      muteHttpExceptions: true,
    });
    const code = resp.getResponseCode();
    if (code >= 300) { console.warn('Teams webhook HTTP ' + code + ': ' + resp.getContentText().slice(0, 300)); return false; }
    return true;
  } catch (err) {
    console.warn('Teams webhook failed: ' + err);
    return false;
  }
}

/** "Session 3 · TUE 2026-12-15 20:00–21:00" */
function slotText_(week, slot) {
  const day = String(slot.day).toUpperCase();
  return slot.label + ' · ' + day + ' ' + slotDate_(week, day) + ' ' + hhmm_(slot.start) + '–' + hhmm_(slot.end);
}

/* =============================================================
 * Monthly review
 * ============================================================= */

function buildReview_(month) {
  if (!/^\d{4}-\d{2}$/.test(month || '')) throw new Error('Invalid month (yyyy-MM)');
  const min = Number(cfg_().MIN_PER_WEEK || 2);
  const slots = {};
  rows_('Slots').forEach(s => { slots[String(s.slotId)] = s; });
  rows_('Registrations').filter(r => isPriv_(r.slotId) && slots[baseId_(r.slotId)]).forEach(r => { slots[String(r.slotId)] = slots[baseId_(r.slotId)]; }); // buổi private / phòng riêng tính như buổi thường
  const ovs = overrides_();
  const at = (week, slotId) => effSlot_(slots[slotId], week, ovs);
  const inMonth = (week, slotId) => slots[slotId] && slotDate_(week, at(week, slotId).day).slice(0, 7) === month;
  const regs = rows_('Registrations').filter(r => r.status !== 'cancelled' && inMonth(r.weekStart, String(r.slotId)));
  const att = rows_('Attendance').filter(a => String(a.date).slice(0, 7) === month && bool_(a.present));
  const weeks = mondaysInMonth_(month).filter(w => w <= todayVN_());
  const saved = {};
  rows_('MonthlyReview').filter(r => r.month === month).forEach(r => { saved[lc_(r.email)] = r; });

  return activeMembers_().map(m => {
    const email = lc_(m.email);
    const mine = regs.filter(r => lc_(r.email) === email && ['rejected', 'requested', 'declined'].indexOf(r.status) < 0);
    const approved = mine.filter(r => r.status === 'approved');
    const attended = att.filter(a => lc_(a.email) === email).length;
    const weeksMet = weeks.filter(w => mine.filter(r => r.weekStart === w && slots[String(r.slotId)].type !== 'all').length >= min).length;
    const s = saved[email] || {};
    // Chỉ tính các buổi đã diễn ra để tỉ lệ chuyên cần không bị kéo xuống bởi buổi tương lai
    const done = mine.filter(r => { const sl = at(r.weekStart, String(r.slotId)); return slotDate_(r.weekStart, sl.day) + 'T' + sl.end <= nowVN_(); });
    const expected = done.length + countAllSessions_(month, slots, ovs);
    return {
      email, name: m.name, team: m.team,
      registered: mine.length, approved: approved.length, attended, expected,
      attendanceRate: expected ? Math.round(attended / expected * 100) : 0,
      weeksMetTarget: weeksMet, weeks: weeks.length,
      rating: s.rating || '', comment: s.comment || '',
    };
  });
}

function countAllSessions_(month, slots, ovs) {
  const all = Object.keys(slots).map(k => slots[k]).filter(s => s.type === 'all' && isActive_(s));
  let n = 0;
  mondaysInMonth_(month, true).forEach(w => all.filter(inWeek_(w)).forEach(b => {
    const e = effSlot_(b, w, ovs);
    const d = slotDate_(w, e.day);
    if (!e.off && d.slice(0, 7) === month && d <= todayVN_()) n++;
  }));
  return n;
}

function saveReviewRows_(month, edits, reviewer) {
  const byEmail = {};
  edits.forEach(e => { byEmail[lc_(e.email)] = e; });
  const existing = {};
  rows_('MonthlyReview').filter(r => r.month === month).forEach(r => { existing[lc_(r.email)] = r; });
  buildReview_(month).forEach(row => {
    const e = byEmail[row.email];
    const obj = Object.assign({}, row, {
      month,
      rating: e ? e.rating : row.rating,
      comment: e ? e.comment : row.comment,
      reviewedBy: e ? reviewer : ((existing[row.email] || {}).reviewedBy || ''),
      updatedAt: stamp_(),
    });
    if (existing[row.email]) update_('MonthlyReview', existing[row.email], obj);
    else append_('MonthlyReview', obj);
  });
}

function mondaysInMonth_(month, overlapping) {
  const first = month + '-01';
  let w = mondayOf_(first);
  const out = [];
  for (let i = 0; i < 6; i++, w = addDays_(w, 7)) {
    const inside = w.slice(0, 7) === month;
    const overlaps = addDays_(w, 6).slice(0, 7) >= month && w.slice(0, 7) <= month;
    if (inside || (overlapping && overlaps)) out.push(w);
  }
  return out;
}

/* =============================================================
 * Feedback
 * ============================================================= */

function feedbackFor_(week, user) {
  const sh = SpreadsheetApp.getActive().getSheetByName('Feedback');
  if (!sh) return [];
  const isAdmin = user.role === 'admin';
  return rows_('Feedback')
    .filter(f => f.weekStart === week && (isAdmin || (lc_(f.email) === lc_(user.email) && lc_(f.status) === 'published')))
    .map(f => fbOut_(f));
}

function fbOut_(f, extra) {
  const lines = v => String(v || '').split('\n').map(x => x.replace(/^'/, '').trim()).filter(Boolean);
  return Object.assign({
    id: f.id, weekStart: f.weekStart, slotId: String(f.slotId), email: lc_(f.email), name: f.name,
    minutes: f.minutes, turns: f.turns, summary: String(f.summary || '').replace(/^'/, ''),
    good: lines(f.good), improve: lines(f.improve), tips: lines(f.tips),
    status: lc_(f.status || 'draft'), publishedAt: f.publishedAt, sentAt: f.sentAt || '', updatedAt: f.updatedAt,
  }, extra || {});
}

function slotLabel_(f) {
  let s = null;
  try { s = slotById_(baseId_(f.slotId)) ? slotAt_(f.weekStart, f.slotId) : null; } catch (e) { s = null; }
  if (!s) return { label: String(f.slotId), date: f.weekStart };
  return { label: s.label, day: s.day, start: s.start, date: slotDate_(f.weekStart, String(s.day).toUpperCase()) };
}

/* ---------- session reports & weekly progress ---------- */

function upsertReport_(week, slotId, rep, user) {
  if (!slotId) throw new Error('Pick a session first');
  sheet_('SessionReports');
  const lines = v => safeCell_(Array.isArray(v) ? v.join('\n') : String(v || ''));
  const obj = { summary: lines(rep.summary), support: lines(rep.support), updatedBy: user.name, updatedAt: stamp_() };
  const ex = rows_('SessionReports').find(r => r.weekStart === week && String(r.slotId) === slotId);
  if (ex) update_('SessionReports', ex, obj);
  else append_('SessionReports', Object.assign({ weekStart: week, slotId }, obj));
}

function reportsFor_(week) {
  if (!SpreadsheetApp.getActive().getSheetByName('SessionReports')) return [];
  const lines = v => String(v || '').split('\n').map(x => x.replace(/^'/, '').trim()).filter(Boolean);
  return rows_('SessionReports').filter(r => r.weekStart === week)
    .map(r => ({ slotId: String(r.slotId), summary: String(r.summary || '').replace(/^'/, ''), support: lines(r.support), updatedBy: r.updatedBy, updatedAt: r.updatedAt }));
}

function progressOut_(x) {
  const lines = v => String(v || '').split('\n').map(y => y.replace(/^'/, '').trim()).filter(Boolean);
  return { id: x.id, weekStart: x.weekStart, email: lc_(x.email), name: x.name, summary: String(x.summary || '').replace(/^'/, ''),
    improved: lines(x.improved), focus: lines(x.focus), status: lc_(x.status || 'draft'), sentAt: x.sentAt || '', updatedAt: x.updatedAt };
}

/** Mỗi thành viên: buổi đăng ký / có mặt trong tuần, góp ý của tuần này và (weeks-1) tuần trước, ghi chú tổng kết các tuần. */
function progressData_(week, weeks) {
  const from = addDays_(week, -7 * (weeks - 1));
  const inRange = w => w >= from && w <= week;
  const members = activeMembers_();
  const regs = rows_('Registrations').filter(r => inRange(r.weekStart) && (r.status === 'approved' || r.status === 'pending'));
  const att = rows_('Attendance').filter(a => inRange(a.weekStart));
  const fbs = SpreadsheetApp.getActive().getSheetByName('Feedback') ? rows_('Feedback').filter(f => inRange(f.weekStart)) : [];
  const notes = SpreadsheetApp.getActive().getSheetByName('WeeklyProgress') ? rows_('WeeklyProgress').filter(x => inRange(x.weekStart)) : [];
  const labels = {};
  for (let w = week; w >= from; w = addDays_(w, -7)) labels[w] = weekLabels_(w);
  const people = members.map(m => {
    const e = lc_(m.email);
    const byWeek = [];
    for (let w = week; w >= from; w = addDays_(w, -7)) {
      byWeek.push({
        weekStart: w,
        signedUp: regs.filter(r => r.weekStart === w && lc_(r.email) === e).map(r => String(r.slotId)),
        present: att.filter(a => a.weekStart === w && lc_(a.email) === e && bool_(a.present)).map(a => String(a.slotId)),
        feedback: fbs.filter(f => f.weekStart === w && lc_(f.email) === e).map(f => fbOut_(f, { label: labels[w][String(f.slotId)] || (isPriv_(f.slotId) && labels[w][baseId_(f.slotId)] ? labels[w][baseId_(f.slotId)] + privTag_(f.slotId) : String(f.slotId)) })),
        note: (notes.filter(x => x.weekStart === w && lc_(x.email) === e).map(progressOut_)[0]) || null,
      });
    }
    return { email: e, name: m.name, team: m.team || '', weeks: byWeek };
  });
  return { weekStart: week, from, people };
}

/** Mẫu tin rủ bạn vào buổi học. Chỉ dùng các thẻ HTML mà tin nhắn Teams hiển thị được. */
function inviteHtml_(to, user, info, url) {
  const d = info.date.split('-');
  return '<h3>📩 You are invited to practise English!</h3>' +
    '<p>Hi ' + esc_(firstName_(to.name)) + ',</p>' +
    '<p><b>' + esc_(user.name) + '</b> would like you to join ' + (info.room ? 'a <b>private room</b> (only for invited people)' : 'this English Club session') + ':</p>' +
    '<blockquote>📅 <b>' + info.day + ' ' + d[2] + '/' + d[1] + '/' + d[0] + '</b><br>⏰ ' + info.start + '–' + info.end + ' (GMT+7) · session ' + esc_(info.label) +
    '<br>👥 ' + info.taken + '/' + info.cap + ' signed up' + (info.topic ? '<br>💬 Topic: ' + esc_(info.topic) : '') + '</blockquote>' +
    '<p>' + (url ? '👉 <a href="' + esc_(url) + '"><b>Open the session</b></a>' : '👉 Open the English Club page') + ' and choose <b>Join</b> or <b>No, thanks</b>.</p>' +
    '<p><i>Sent automatically by English Club for ' + esc_(user.name) + '. Please answer on the page, not in this chat.</i></p>';
}

function sendTeamsMessage_(to, subject, html, cfg, flowUrl) {
  const url = String(flowUrl || (cfg || cfg_()).MESSAGE_FLOW_URL || '').trim();
  if (!url) { ensureConfigKeys_(); throw new Error('Sending in Teams is not set up yet – paste the flow URL as MESSAGE_FLOW_URL in the Config sheet'); }
  if (!to) throw new Error('no email');
  const resp = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ to: to, subject: subject, html: html }) });
  if (resp.getResponseCode() >= 300) throw new Error('flow HTTP ' + resp.getResponseCode());
}

function htmlList_(title, arr) {
  return arr && arr.length ? '<p><b>' + esc_(title) + '</b></p><ul>' + arr.map(x => '<li>' + esc_(x) + '</li>').join('') + '</ul>' : '';
}

function firstName_(name) {
  const parts = String(name || '').trim().split(/\s+/);
  return parts[parts.length - 1] || 'there';
}

/** Tìm thành viên theo email đăng nhập, email Teams hoặc tên (có dấu / không dấu). */
function findMember_(members, key, cfg) {
  const k = lc_(key);
  if (!k) return null;
  return members.find(m => lc_(m.email) === k) ||
    members.find(m => inviteEmail_(m, cfg) === k) ||
    members.find(m => nameKey_(m.name) === nameKey_(key)) || null;
}

/** Ô bắt đầu bằng = + - @ bị Sheets hiểu là công thức → thêm dấu ' phía trước. */
function safeCell_(v) {
  v = String(v);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

/* =============================================================
 * Attendance
 * ============================================================= */

function upsertAttendance_(week, slot, email, minutes, source, presentOverride) {
  const m = member_(email);
  if (!m || !slot) return false;
  const threshold = Number(cfg_().ATTEND_MIN_MINUTES || 20);
  const hasMin = minutes !== null && minutes !== undefined && minutes !== '';
  const present = presentOverride !== null && presentOverride !== undefined ? presentOverride : (!hasMin || Number(minutes) >= threshold);
  const obj = {
    weekStart: week, slotId: slot.slotId, date: slotDate_(week, String(slot.day).toUpperCase()),
    email: lc_(m.email), name: m.name, minutes: hasMin ? Math.round(Number(minutes)) : '',
    present: present ? 'TRUE' : 'FALSE', source, updatedAt: stamp_(),
  };
  const ex = rows_('Attendance').find(a => a.weekStart === week && String(a.slotId) === String(slot.slotId) && lc_(a.email) === lc_(m.email));
  if (ex) {
    if (source === 'manual') delete obj.minutes;
    update_('Attendance', ex, obj);
  } else {
    append_('Attendance', obj);
  }
  return true;
}

/* =============================================================
 * Auth (tên + mật khẩu = tên → signed token)
 * ============================================================= */

function secret_() {
  const p = PropertiesService.getScriptProperties();
  let s = p.getProperty('TOKEN_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('TOKEN_SECRET', s); }
  return s;
}

function sign_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, secret_()));
}

function makeToken_(email) {
  const payload = lc_(email) + '|' + (Date.now() + 30 * 864e5);
  return Utilities.base64EncodeWebSafe(payload) + '.' + sign_(payload);
}

function verifyToken_(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) throw new Error('Invalid session');
  const payload = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString();
  if (sign_(payload) !== parts[1]) throw new Error('Invalid session');
  const [email, exp] = payload.split('|');
  if (Date.now() > Number(exp)) throw new Error('Session expired');
  const m = member_(email);
  if (!m || !isActive_(m)) throw new Error('Invalid session');
  return publicUser_(m);
}

function publicUser_(m) {
  return { email: lc_(m.email), name: m.name, team: m.team || '', role: (lc_(m.role) === 'admin' || lc_(m.role) === 'tutor') ? 'admin' : 'member' };
}

/* =============================================================
 * Validation helpers
 * ============================================================= */

function validWeek_(weekStart, allowAny) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart || '')) throw new Error('Invalid week');
  const week = mondayOf_(weekStart);
  if (allowAny) return week;
  const cur = mondayOf_(todayVN_());
  const maxWeek = addDays_(cur, 7 * Number(cfg_().REG_OPEN_WEEKS_AHEAD || 1));
  if (week > maxWeek) throw new Error('Registration for this week is not open yet');
  return week;
}

/** Config.AUTO_LOCK_SEND: yes (mặc định) = tự gửi lời mời lúc 00:05 thứ Hai; no = admin gửi bằng tay. (Không còn tự khoá tuần.) */
function autoLockSend_(cfg) {
  return ['no', 'n', 'false', '0', 'off', 'không', 'khong'].indexOf(lc_((cfg || cfg_()).AUTO_LOCK_SEND)) < 0;
}

/** Buổi đã kết thúc chưa (ngày + giờ kết thúc, giờ VN). */
function slotEnded_(week, slot) {
  return slotDate_(week, String(slot.day).toUpperCase()) + 'T' + hhmm_(slot.end) <= nowVN_();
}

/** Thành viên đăng ký / huỷ được tới khi buổi kết thúc – tuần đang diễn ra không bị khoá. Sign-up admin đã Approve & lock thì vẫn khoá riêng. */
function assertOpen_(week, slot) {
  if (!slot) throw new Error('Session not found');
  if (slotEnded_(week, slot)) throw new Error('This session has already ended');
}

function assertOwner_(r, user) {
  if (!r) throw new Error('Sign-up not found');
  if (isOne_(r.slotId) && isTutor_(user.email)) return; // tutor huỷ được buổi riêng của mình
  if (lc_(r.email) !== lc_(user.email) && user.role !== 'admin') throw new Error('Not allowed');
  if (r.status === 'approved' && user.role !== 'admin') throw new Error('This sign-up is approved and locked – ask an admin to change it');
}

function cleanTopic_(t) {
  return String(t || '').replace(/\s+/g, ' ').trim().slice(0, 200);
}

/* =============================================================
 * Sheet helpers
 * ============================================================= */

function ensureSheet_(name) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, SHEETS[name].length).setValues([SHEETS[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@');
  }
  return sh;
}

function sheet_(name) {
  return SpreadsheetApp.getActive().getSheetByName(name) || ensureSheet_(name);
}

/**
 * Trong fn mỗi sheet chỉ đọc 1 lần (đọc sheet là phần chậm nhất). append_/update_/deleteRows_ làm sheet đó được đọc lại;
 * withLock_ đọc lại tất cả sau khi giữ khoá. Không ghi sheet bằng cách khác bên trong fn.
 */
let READ_ = null;
function readOnce_(fn) {
  if (READ_) return fn();
  READ_ = {};
  preload_();
  try { return fn(); } finally { READ_ = null; }
}

/** Đọc mọi sheet của trang lịch trong 1 lượt gọi Sheets API (thay vì 2 lượt cho mỗi sheet). Lỗi thì rows_ tự đọc từng sheet như cũ. */
const PRELOAD = ['Members', 'Config', 'SlotOverrides', 'Slots', 'Registrations', 'Attendance', 'Meetings', 'MeetingLinks', 'Feedback', 'SessionReports', 'AutoReports', 'WeeklyProgress', 'Holidays'];
function preload_() {
  try {
    SpreadsheetApp.flush(); // Sheets API chỉ thấy những gì đã ghi xong
    const res = Sheets.Spreadsheets.Values.batchGet(SpreadsheetApp.getActive().getId(),
      { ranges: PRELOAD.map(n => "'" + n + "'"), valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'FORMATTED_STRING' });
    const plain = /^(\d{4}-\d\d-\d\d.*|\d\d:\d\d)?$/;
    (res.valueRanges || []).forEach((vr, i) => {
      const pad = v => (typeof v === 'string' ? v.replace(/^(\d{4}-\d\d-\d\d) (\d:\d\d)/, '$1 0$2') : v); // "2026-12-16 9:43:13"
      const rows = toRows_((vr.values || []).map(r => r.map(pad)));
      // Ô được Sheets lưu kiểu ngày/giờ có thể hiện khác định dạng của app: sheet đó đọc theo cách cũ
      const odd = rows.some(o => ['weekStart', 'date', 'start', 'end', 'fromWeek', 'toWeek'].some(k => o[k] !== undefined && !plain.test(String(o[k]))));
      if (!odd) READ_[PRELOAD[i]] = rows;
    });
  } catch (e) { console.warn('preload: ' + e); }
}

function rows_(name) {
  if (!READ_) return readRows_(name);
  return (READ_[name] || (READ_[name] = readRows_(name))).slice();
}

function readRows_(name) {
  return toRows_(sheet_(name).getDataRange().getValues());
}

function toRows_(values) {
  const head = values.shift() || [];
  const out = [];
  values.forEach((r, i) => {
    if (r.every(c => c === '')) return;
    const o = { _row: i + 2 };
    head.forEach((k, j) => { o[k] = norm_(r[j] === undefined ? '' : r[j]); });
    if (o.id !== undefined && o.id !== '') o.id = String(o.id); // an all-digit id is stored by Sheets as a number
    out.push(o);
  });
  return out;
}

/** 8-char id that Sheets keeps as text: never all digits or number-like (e.g. 12e45678). */
function newId_() {
  let id;
  do { id = Utilities.getUuid().slice(0, 8); } while (!isNaN(Number(id)));
  return id;
}

function norm_(v) {
  if (v instanceof Date) return v.getFullYear() < 1901 ? Utilities.formatDate(v, TZ, 'HH:mm') : Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return typeof v === 'string' ? v.trim() : v;
}

function append_(name, obj) {
  if (READ_) delete READ_[name];
  sheet_(name).appendRow(SHEETS[name].map(h => (obj[h] === undefined || obj[h] === null ? '' : obj[h])));
}

function update_(name, row, patch) {
  if (READ_) delete READ_[name];
  const sh = sheet_(name);
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  Object.keys(patch).forEach(k => {
    const c = head.indexOf(k);
    if (c >= 0) sh.getRange(row._row, c + 1).setValue(patch[k]);
  });
}

function deleteRows_(name, pred) {
  const sh = sheet_(name);
  rows_(name).filter(pred).map(r => r._row).sort((a, b) => b - a).forEach(n => sh.deleteRow(n));
  if (READ_) delete READ_[name];
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (READ_) { READ_ = {}; preload_(); } // người khác có thể vừa ghi trong lúc chờ khoá
    return fn();
  } finally { lock.releaseLock(); }
}

function cfg_() {
  const o = {};
  DEFAULT_CONFIG.forEach(r => { o[r[0]] = r[1]; });
  rows_('Config').forEach(r => { if (r.key) o[r.key] = String(r.value); });
  return o;
}

/** Cột Members.reports: trống / yes = gửi góp ý sau buổi qua Teams, no = không gửi (vẫn xem trên site). */
function wantsReports_(m) {
  return ['no', 'n', 'false', '0', 'off', 'không', 'khong'].indexOf(lc_(m.reports)) < 0;
}

function member_(email) {
  return rows_('Members').find(m => lc_(m.email) === lc_(email));
}

/** Email dùng để mời họp Teams: cột teams (Teams ID hoặc email), không có thì dùng cột email. */
function inviteEmail_(m, cfg) {
  const t = lc_(m.teams);
  if (!t) return lc_(m.email);
  if (t.indexOf('@') >= 0) return t;
  return t + '@' + String((cfg || cfg_()).TEAMS_EMAIL_DOMAIN || 'cisbox.com').replace(/^@/, '').trim();
}

function activeMembers_() {
  return rows_('Members').filter(m => m.email && isActive_(m) && lc_(m.role) !== 'tutor');
}

function slotById_(id) {
  return rows_('Slots').find(s => String(s.slotId) === String(id));
}

/**
 * Giờ thực tế của 1 buổi trong 1 tuần: giờ gốc trong sheet Slots, rồi áp thay đổi
 * "từ tuần X trở đi" gần nhất (scope 'from'), rồi thay đổi "chỉ tuần này" (scope 'week').
 * Các tuần trước đó giữ nguyên giờ cũ.
 */
function effSlot_(b, week, ovs) {
  if (!b) return b;
  const id = String(b.slotId);
  const out = Object.assign({}, b, { day: String(b.day).toUpperCase(), start: hhmm_(b.start), end: hhmm_(b.end), moved: '' });
  const mine = ovs.filter(o => String(o.slotId) === id && o.weekStart && o.weekStart <= week);
  const from = mine.filter(o => o.scope === 'from').sort((x, y) => (x.weekStart < y.weekStart ? 1 : -1))[0];
  const wk = mine.filter(o => o.scope === 'week' && o.weekStart === week).pop();
  const apply = o => { out.day = String(o.day).toUpperCase(); out.start = hhmm_(o.start); out.end = hhmm_(o.end); out.off = bool_(o.off); };
  if (from) {
    const was = out.day + out.start + out.end;
    apply(from);
    // only flag as moved when the time really changed (a 'from' row may just switch a session on/off)
    if (out.off || was !== out.day + out.start + out.end) out.moved = 'from';
  }
  if (wk) {
    out.usual = { day: out.day, start: out.start, end: out.end };
    apply(wk); out.moved = 'week';
  }
  return out;
}

function overrides_() {
  return rows_('SlotOverrides');
}

/**
 * Số người tối đa của 1 buổi. Buổi small group thường ("Session N") dùng Config.MAX_PER_SESSION;
 * buổi có tên riêng (Self weekly/monthly review, All Members) và khi MAX_PER_SESSION trống thì dùng cột capacity của Slots.
 */
function slotCap_(s, cfg) {
  const own = Number(s.capacity) || 4;
  const regular = s.type !== 'all' && /^(session \d*)?$/i.test(String(s.label || '').trim());
  const max = Number((cfg || cfg_()).MAX_PER_SESSION);
  return regular && max > 0 ? max : own;
}

function slotAt_(week, id) {
  if (isPriv_(id)) { const b = slotAt_(week, baseId_(id)); return b ? privSlot_(b, isRoom_(id) ? host_(week, id) : null, String(id)) : b; }
  return readOnce_(() => effSlot_(labelled_(week, slotById_(id)), week, overrides_()));
}

/**
 * Tên buổi "Session N" trong 1 tuần. Từ tuần SCHEDULE_FROM: thứ-giờ bắt đầu ("2-18", "CN-8", dayHourLabel_).
 * Các tuần trước: "Session 1, 2, 3…" theo ngày giờ thực tế của tuần đó (bỏ qua buổi đã gỡ).
 * Buổi đã gửi lời mời Teams giữ số trong lời mời; các buổi khác lấy số còn trống. Tên khác ("All Members"…) giữ nguyên.
 */
function weekLabels_(week) {
  return readOnce_(() => {
    const ovs = overrides_(), sent = sentMap_(week, {}), out = {}, used = {};
    const slots = rows_('Slots').filter(inWeek_(week)).map(b => effSlot_(b, week, ovs)).sort(byTime_);
    // Tên buổi review luôn viết hoa đúng, dù sheet Slots ghi "Self weekly review"
    slots.forEach(s => {
      const rv = String(s.label).trim().match(/^(?:self )?(weekly|monthly) review$/i);
      out[String(s.slotId)] = rv ? (lc_(rv[1]) === 'monthly' ? 'Self Monthly Review' : 'Self Weekly Review') : s.label;
    });
    // "Self Weekly Review" vào Chủ nhật cuối cùng của tháng là "Self Monthly Review" (đã gửi lời mời thì giữ tên trong lời mời)
    slots.filter(s => /^(self )?weekly review$/i.test(String(s.label).trim()) && s.day === 'SUN').forEach(s => {
      const date = slotDate_(week, 'SUN'), m = sent[String(s.slotId)];
      if (date.slice(0, 7) !== addDays_(date, 7).slice(0, 7) && !(m && /weekly review/i.test(String(m.subject)))) out[String(s.slotId)] = 'Self Monthly Review';
    });
    const numbered = slots.filter(s => s.type !== 'all' && /^Session \d+$/.test(String(s.label).trim()));
    if (week >= SCHEDULE_FROM) { // từ lịch 45 phút: tên = thứ-giờ bắt đầu, vd "2-18", "7-7", "CN-8"
      numbered.forEach(s => { out[String(s.slotId)] = dayHourLabel_(s.day, s.start); });
      return out;
    }
    numbered.forEach(s => {
      const m = sent[String(s.slotId)] && String(sent[String(s.slotId)].subject).match(/ – (Session \d+) \(/);
      out[String(s.slotId)] = m ? m[1] : '';
      if (m) used[m[1]] = true;
    });
    let n = 0;
    numbered.filter(s => !out[String(s.slotId)]).forEach(s => {
      if (s.off) { out[String(s.slotId)] = 'Session'; return; }
      do { n++; } while (used['Session ' + n]);
      out[String(s.slotId)] = 'Session ' + n;
    });
    return out;
  });
}

/** Tên buổi theo thứ-giờ: MON 18:00 → "2-18", SAT 07:00 → "7-7", SUN 08:00 → "CN-8", giờ lẻ thì "2-8:30". */
function dayHourLabel_(day, start) {
  const d = { MON: '2', TUE: '3', WED: '4', THU: '5', FRI: '6', SAT: '7', SUN: 'CN' }[String(day).toUpperCase()] || String(day);
  const p = hhmm_(start).split(':');
  return d + '-' + Number(p[0]) + (p[1] && p[1] !== '00' ? ':' + p[1] : '');
}

function labelled_(week, b) {
  return b ? Object.assign({}, b, { label: weekLabels_(week)[String(b.slotId)] || b.label }) : b;
}

function byTime_(a, b) {
  return DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || (a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
}

function regById_(id) {
  return rows_('Registrations').find(r => r.id === id);
}

/* ---------- buổi riêng với tutor (private) ----------
 * Đăng ký có slotId = <slotId buổi public>-P: requested = đang chờ tutor, pending/approved = có buổi private, declined = tutor từ chối / hết hạn.
 * Buổi private không có trong sheet Slots: nó lấy ngày giờ của buổi public và chỉ hiện với người đó và tutor / admin. */
const PRIV_ = { ASK_HOURS: 3, ANSWER_HOURS: 2, PER_WEEK: 1 }; // xin trước ít nhất 3 tiếng; tutor không trả lời trước giờ học 2 tiếng thì tự từ chối

function isPriv_(id) { return /-(P|R\d+)$/.test(String(id)); } // buổi riêng với tutor hoặc phòng riêng
function isOne_(id) { return /-P$/.test(String(id)); }           // buổi riêng với tutor
function isRoom_(id) { return /-R\d+$/.test(String(id)); }       // phòng riêng do thành viên tạo
function privTag_(id) { return isRoom_(id) ? ' Room ' + String(id).match(/\d+$/)[0] : ' Private'; }
function privId_(id) { return String(id) + '-P'; }
function baseId_(id) { return String(id).replace(/-(P|R\d+)$/, ''); }
function plain_(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D'); }

/** Tutor của buổi riêng theo Config.PRIVATE_TUTOR (tên hoặc email); trống = người có role tutor trong Members. */
function tutors_() {
  const members = rows_('Members').filter(m => m.email && isActive_(m)), cfg = cfg_();
  const keys = String(cfg.PRIVATE_TUTOR || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
  if (!keys.length) return members.filter(m => lc_(m.role) === 'tutor').slice(0, 1);
  return keys.map(k => members.find(m => nameKey_(m.name) === nameKey_(k) || lc_(m.email) === lc_(k) || inviteEmail_(m, cfg) === lc_(k)) || (k.indexOf('@') > 0 ? { email: k, name: k } : null)).filter(Boolean).slice(0, 1); // chỉ 1 tutor
}
function isTutor_(email) { return tutors_().some(t => lc_(t.email) === lc_(email)); }

function publicSlot_(week, id) {
  if (isPriv_(id)) throw new Error('This is a private session');
  return slotAt_(week, id);
}

function privSlot_(base, reg, id) {
  id = id || privId_(base.slotId);
  return Object.assign({}, base, { slotId: id, label: base.label + privTag_(id), capacity: isRoom_(id) ? roomMax_() : 1, private: true, room: isRoom_(id), who: reg ? reg.name : '' });
}

/** Các buổi private của tuần (đã được tutor nhận), từ danh sách buổi public đã tính ngày giờ. */
function privSlots_(week, slots, filter) {
  const seen = {};
  return rows_('Registrations').filter(r => r.weekStart === week && isPriv_(r.slotId) && (r.status === 'pending' || r.status === 'approved') && (!filter || filter(r)))
    .filter(r => (seen[r.slotId] ? false : (seen[r.slotId] = true)))
    .map(r => { const b = slots.find(s => String(s.slotId) === baseId_(r.slotId)); return b ? privSlot_(b, host_(week, r.slotId), String(r.slotId)) : null; }).filter(Boolean);
}

function privAllowed_(user, cfg) {
  if (!yes_(cfg.PRIVATE_SESSIONS)) return false;
  return String(cfg.PRIVATE_USERS || '').split(/[,;\n]/).map(nameKey_).filter(Boolean).some(k => k === nameKey_(user.name) || k === lc_(user.email));
}

/** Còn bao nhiêu tiếng nữa buổi bắt đầu (âm = đã bắt đầu). */
function privStartsIn_(week, slot) {
  const ms = s => new Date(s + ':00+07:00').getTime();
  return (ms(slotDate_(week, String(slot.day).toUpperCase()) + 'T' + hhmm_(slot.start)) - ms(nowVN_())) / 3600000;
}

function privRegs_(week) {
  return rows_('Registrations').filter(r => r.weekStart === week && isOne_(r.slotId));
}

/** Vì sao người này không xin được buổi private ở buổi này; '' = xin được. */
function privBlock_(week, slot, user) {
  if (!privAllowed_(user, cfg_()) || isTutor_(user.email)) return 'Private sessions are not available for you';
  if (!slot || !isActive_(slot) || slot.off || slot.type === 'all' || /review/i.test(String(slot.label))) return 'You cannot ask for a private session here';
  if (privStartsIn_(week, slot) < PRIV_.ASK_HOURS) return 'Please ask at least ' + PRIV_.ASK_HOURS + ' hours before the session starts';
  if (activeRegs_(week, slot.slotId).length) return 'Somebody has already signed up for this session – please pick an empty one';
  const me = lc_(user.email), all = privRegs_(week), open = r => ['requested', 'pending', 'approved'].indexOf(r.status) >= 0;
  if (all.filter(r => lc_(r.email) === me && open(r)).length >= PRIV_.PER_WEEK) return 'You can have ' + PRIV_.PER_WEEK + ' private session per week';
  if (busyAt_(week, '', me, slot.slotId)) return 'You already have a session at this time';
  const here = all.filter(r => String(r.slotId) === privId_(slot.slotId));
  if (here.some(r => lc_(r.email) === me && r.status === 'declined') || here.some(open)) return 'The tutor is not available for a private session at this time – please pick another one';
  return '';
}

/** Người này đã có (hoặc đang xin) buổi khác cùng giờ: public, private hoặc phòng riêng. slotId = buổi đang xét (bỏ qua), base = buổi public cùng giờ. */
function busyAt_(week, slotId, email, base) {
  base = String(base || baseId_(slotId));
  return rows_('Registrations').some(r => r.weekStart === week && baseId_(r.slotId) === base && String(r.slotId) !== String(slotId) && lc_(r.email) === lc_(email) && ['requested', 'pending', 'approved'].indexOf(r.status) >= 0);
}

/** Không cho 1 người vào 2 buổi cùng giờ. */
function timeClash_(week, slotId, email, who) {
  if (busyAt_(week, slotId, email)) {
    throw new Error(who + ' another session (or a request for one) at this time – cancel that first');
  }
}

/** Phần private của weekData_: ask = buổi xin được, mine = đơn đang chờ / bị từ chối của mình, requests = đơn chờ trả lời (chỉ tutor và admin). */
function privData_(week, slots, user, cfg, teaches) {
  const all = privRegs_(week), me = lc_(user.email);
  const out = r => ({ id: r.id, slotId: baseId_(r.slotId), name: r.name, topic: r.topic, status: r.status });
  // Báo từ chối tự ẩn khi người đó đã đăng ký / xin buổi khác sau đó
  const later = r => rows_('Registrations').some(x => x.weekStart === week && lc_(x.email) === me && x.id !== r.id && x.status !== 'cancelled' && String(x.createdAt) >= String(r.updatedAt));
  let max = '';
  try { validWeek_(week); } catch (e) { max = 'closed'; }
  return {
    ask: max || !privAllowed_(user, cfg) ? [] : slots.filter(s => !privBlock_(week, s, user)).map(s => String(s.slotId)),
    mine: all.filter(r => lc_(r.email) === me && (r.status === 'requested' || (r.status === 'declined' && !later(r)))).map(out),
    tutor: isTutor_(user.email),
    rooms: max || !roomAllowed_(user, cfg) ? [] : slots.filter(s => !roomBlock_(week, s, user)).map(s => String(s.slotId)),
    roomMax: roomMax_(),
    requests: teaches ? all.filter(r => r.status === 'requested').map(out) : [],
  };
}

/* ----- phòng riêng do thành viên tạo ----- */
function roomMax_() { return Math.max(2, Math.floor(Number(cfg_().PRIVATE_ROOM_MAX)) || 4); }

function roomAllowed_(user, cfg) {
  if (!yes_(cfg.PRIVATE_ROOMS)) return false;
  const list = String(cfg.PRIVATE_ROOM_USERS || '').split(/[,;\n]/).map(nameKey_).filter(Boolean);
  return !list.length || list.some(k => k === nameKey_(user.name) || k === lc_(user.email));
}

/** Vì sao người này không tạo được phòng riêng cùng giờ với buổi này; '' = tạo được. */
function roomBlock_(week, slot, user) {
  if (!roomAllowed_(user, cfg_())) return 'Private rooms are not available for you';
  if (!slot || !isActive_(slot) || slot.off || slot.type === 'all' || /review/i.test(String(slot.label))) return 'You cannot create a private room here';
  if (privStartsIn_(week, slot) < PRIV_.ASK_HOURS) return 'Please create the room at least ' + PRIV_.ASK_HOURS + ' hours before the session starts';
  if (busyAt_(week, '', user.email, slot.slotId)) return 'You already have a session at this time';
  const first = {};
  rows_('Registrations').filter(r => r.weekStart === week && isRoom_(r.slotId)).forEach(r => { if (!first[r.slotId] || String(r.createdAt) < String(first[r.slotId].createdAt)) first[r.slotId] = r; });
  const mine = Object.keys(first).filter(id => lc_(first[id].email) === lc_(user.email) && activeRegs_(week, id).length);
  return mine.length >= PRIV_.PER_WEEK ? 'You can create ' + PRIV_.PER_WEEK + ' private room per week' : '';
}

/** Gửi tin Teams cho 1 lời mời đã lưu và ghi kết quả vào cột message. Không ném lỗi: trả về lỗi hoặc ''. Lỗi thì lời mời vẫn hiện trên web. */
function sendInvite_(inv, to, user, info) {
  let err = '';
  try {
    const cfg = cfg_();
    sendTeamsMessage_(inviteEmail_(to, cfg), 'English Club – ' + user.name + ' invites you to a ' + (info.room ? 'private room' : 'session'), inviteHtml_(to, user, info, siteLink_(inv.weekStart, inv.slotId)), cfg, cfg.INVITE_FLOW_URL);
  } catch (e) { err = String(e.message || e).slice(0, 100); }
  try {
    withLock_(() => { const row = invites_(inv.weekStart).find(x => x.id === inv.id); if (row) update_('SessionInvites', row, { message: err ? 'failed: ' + err : 'sent' }); });
  } catch (e) { console.warn('sendInvite_: ' + e); }
  return err;
}

function siteLink_(week, slotId) {
  const link = String(cfg_().SITE_URL || '').trim().replace(/#.*$/, '');
  return /^https:\/\//.test(link) ? link + '#' + week + '/' + encodeURIComponent(slotId) : '';
}

function privWhen_(week, slot, topic) {
  const d = slotDate_(week, slot.day).split('-');
  return '<blockquote>📅 <b>' + DAYS_LONG_[slot.day] + ' ' + d[2] + '/' + d[1] + '/' + d[0] + '</b><br>⏰ ' + slot.start + '–' + slot.end + ' (GMT+7)' + (topic ? '<br>💬 Topic: ' + esc_(topic) : '') + '</blockquote>';
}

/** Gửi 1 tin Teams riêng cho từng người. Không ném lỗi: trả về lỗi đầu tiên hoặc ''. */
function privTell_(people, subject, html) {
  const cfg = cfg_();
  let err = '';
  people.forEach(m => {
    try { sendTeamsMessage_(inviteEmail_(m, cfg), subject, html + '<p><i>Sent automatically by English Club.</i></p>', cfg, cfg.INVITE_FLOW_URL); } catch (e) { err = err || String(e.message || e).slice(0, 100); }
  });
  return err;
}

function privTellAnswer_(reg, slot, accepted, late) {
  const m = member_(reg.email), link = siteLink_(reg.weekStart, baseId_(reg.slotId));
  if (!m) return 'member not found';
  const site = link ? '<a href="' + esc_(link) + '">English Club</a>' : 'the English Club page';
  return privTell_([m], 'English Club – your private session', '<p>Hi ' + esc_(firstName_(reg.name)) + ',</p>' + (accepted
    ? '<p>✅ The tutor accepted your private session:</p>' + privWhen_(reg.weekStart, slot, reg.topic) + '<p>You get a separate Teams invitation, only for you and the tutor.</p>'
    : '<p>' + (late ? 'The tutor could not answer your request for a private session in time:' : 'The tutor can\'t do a private session at this time:') + '</p>' + privWhen_(reg.weekStart, slot, '') + '<p>Please choose another session on ' + site + ', or join the public one at the same time.</p>'));
}

/** Buổi private trước đó cùng giờ là của người khác: coi như chưa gửi, để người mới có cuộc họp (và link) riêng. */
function privFreshMeeting_(reg, user) {
  const id = String(reg.slotId), old = sentMap_(reg.weekStart, {})[id];
  if (!old || String(old.subject).indexOf(' - ' + plain_(reg.name) + ' (') >= 0) return;
  withLock_(() => append_('Meetings', { weekStart: reg.weekStart, slotId: id, subject: old.subject, start: old.start, end: old.end, attendees: '',
    sentAt: "'" + stamp_().slice(0, 16), sentBy: user.name, status: 'reset', note: 'Private session of another member' }));
}

/** Buổi private bị huỷ (bởi thành viên hoặc admin): gỡ người dự khỏi cuộc họp Teams, báo cho bên kia. reg = dòng trước khi huỷ. */
function privEnded_(reg, user, why, res) {
  const slot = slotAt_(reg.weekStart, reg.slotId);
  if (!slot || slotEnded_(reg.weekStart, slot)) return;
  if (reg.status !== 'requested') {
    let sync = '';
    try { sync = syncOrSend_(reg.weekStart, String(reg.slotId), user); } catch (e) { sync = 'updating the Teams invite failed (' + String(e.message || e).slice(0, 100) + ')'; }
    if (sync) res.message += ' · ' + sync;
  }
  const own = lc_(reg.email) === lc_(user.email), m = member_(reg.email);
  if (isRoom_(reg.slotId) && own) { // rời phòng: báo người còn lại
    const rest = activeRegs_(reg.weekStart, reg.slotId).map(r => member_(r.email)).filter(Boolean);
    const e = privTell_(rest, 'English Club – ' + reg.name + ' left the private room', '<p><b>' + esc_(reg.name) + '</b> left your private room:</p>' + privWhen_(reg.weekStart, slot, ''));
    if (e) res.warnings.push('The other people in the room did not get a Teams message (' + e + ')');
    return;
  }
  const err = privTell_(own ? tutors_() : m ? [m] : [], 'English Club – private session cancelled',
    '<p>❌ ' + (own ? '<b>' + esc_(reg.name) + '</b> cancelled the private session with you:' : 'Your ' + (isRoom_(reg.slotId) ? 'place in a private room' : 'private session') + ' was cancelled:') + '</p>' + privWhen_(reg.weekStart, slot, '') + (why ? '<p>' + esc_(why) + '</p>' : ''));
  if (err) res.warnings.push('The Teams message about the private session was not sent (' + err + ')');
}

/** Chạy trong sendBeforeJob (15 phút/lần): đơn chưa được trả lời trước giờ học ANSWER_HOURS tiếng thì tự từ chối và báo người xin. */
function privExpire_() {
  const cur = mondayOf_(todayVN_());
  [cur, addDays_(cur, 7)].forEach(week => {
    roomExpire_(week);
    if (!privRegs_(week).some(r => r.status === 'requested')) return;
    const late = withLock_(() => privRegs_(week).filter(r => r.status === 'requested').filter(r => {
      const slot = slotAt_(week, r.slotId);
      if (slot && privStartsIn_(week, slot) > PRIV_.ANSWER_HOURS) return false;
      update_('Registrations', r, { status: 'declined', updatedAt: stamp_() });
      return !!slot;
    }));
    late.forEach(r => privTellAnswer_(r, slotAt_(week, r.slotId), false, true));
  });
}

/** Phòng riêng chỉ có 1 người trước giờ học ANSWER_HOURS tiếng: huỷ phòng, gỡ lời mời Teams (nếu đã gửi) và báo người đó. */
function roomExpire_(week) {
  const alone = () => rows_('Registrations').filter(r => r.weekStart === week && isRoom_(r.slotId) && (r.status === 'pending' || r.status === 'approved') && activeRegs_(week, r.slotId).length === 1);
  if (!alone().length) return;
  const sys = { name: 'Auto (private room)', email: 'system', role: 'admin' };
  withLock_(() => alone().filter(r => {
    const slot = slotAt_(week, r.slotId), h = slot ? privStartsIn_(week, slot) : -1;
    if (!(h > 0 && h <= PRIV_.ANSWER_HOURS)) return false;
    update_('Registrations', r, { status: 'cancelled', updatedAt: stamp_() });
    return true;
  })).forEach(r => privEnded_(r, sys, 'Nobody else is in the room. You can still join a public session.', { message: '', warnings: [] }));
}

const MAX_INVITES = 5; // số người tối đa host rủ cho 1 buổi trong 1 tuần
let HAS_ = {}; // sheet (SessionLimits, SessionInvites) đã có chưa – kiểm tra 1 lần mỗi request
function hasSheet_(name) {
  if (HAS_[name] === undefined) HAS_[name] = !!SpreadsheetApp.getActive().getSheetByName(name);
  return HAS_[name];
}

function invites_(week) {
  return hasSheet_('SessionInvites') ? rows_('SessionInvites').filter(x => x.weekStart === week) : [];
}

/** Buổi đang ở chế độ Ask first (sheet SessionLimits, cột mode = ask). */
function askFirst_(week, slotId) {
  if (!hasSheet_('SessionLimits')) return false;
  const r = rows_('SessionLimits').filter(x => x.weekStart === week && String(x.slotId) === String(slotId)).pop();
  return !!r && lc_(r.mode) === 'ask';
}

function declined_(week, slotId, email) {
  return rows_('Registrations').filter(r => r.weekStart === week && String(r.slotId) === String(slotId) && r.status === 'declined' && lc_(r.email) === lc_(email));
}

/** Giới hạn số người do thành viên đặt cho 1 buổi trong 1 tuần (sheet SessionLimits), hoặc null. */
function sessionLimit_(week, slotId) {
  if (!hasSheet_('SessionLimits')) return null; // chưa ai đặt giới hạn
  const r = rows_('SessionLimits').filter(x => x.weekStart === week && String(x.slotId) === String(slotId)).pop();
  return r && Number(r.limit) > 0 ? { limit: Number(r.limit), setBy: lc_(r.setBy), setByName: String(r.setByName || r.setBy) } : null;
}

function requests_(week, slotId) {
  return rows_('Registrations').filter(r => r.weekStart === week && String(r.slotId) === String(slotId) && r.status === 'requested');
}

/** Host = người đăng ký sớm nhất còn trong buổi (host huỷ thì người kế tiếp), hoặc undefined. */
function host_(week, slotId) {
  return activeRegs_(week, slotId).sort((a, b) => (String(a.createdAt) < String(b.createdAt) ? -1 : 1))[0];
}

/** Ai được đặt giới hạn / chế độ, rủ người, trả lời yêu cầu: admin hoặc host. */
function canManageLimit_(week, slotId, user) {
  if (user.role === 'admin') return true;
  const host = host_(week, slotId);
  return !!host && lc_(host.email) === lc_(user.email);
}

function activeRegs_(week, slotId) {
  return rows_('Registrations').filter(r => r.weekStart === week && String(r.slotId) === String(slotId) && (r.status === 'pending' || r.status === 'approved'));
}

/* =============================================================
 * Small utils
 * ============================================================= */

function lc_(s) { return String(s || '').trim().toLowerCase(); }
function nameKey_(s) { return lc_(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' '); }
function bool_(v) { return v === true || String(v).toLowerCase() === 'true'; }
function isActive_(o) { return o.active === '' || o.active === undefined || bool_(o.active); }
function esc_(s) { return String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function stamp_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function nowVN_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm"); }
function todayVN_() { return nowVN_().slice(0, 10); }

function hhmm_(t) {
  const m = String(t || '').match(/(\d{1,2}):(\d{2})/);
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : String(t);
}

function addDays_(s, n) {
  const p = s.split('-').map(Number);
  return Utilities.formatDate(new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)), 'UTC', 'yyyy-MM-dd');
}

function mondayOf_(s) {
  const p = s.split('-').map(Number);
  const wd = (new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay() + 6) % 7;
  return addDays_(s, -wd);
}

function slotDate_(week, day) {
  return addDays_(week, DAYS.indexOf(day));
}
