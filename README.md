# English Club – Weekly Calendar

Web tĩnh (chạy trên **GitHub Pages**) để nhóm dev Việt Nam chọn buổi English mỗi tuần.
Dữ liệu lưu trong **Google Sheet** qua **Google Apps Script**.

> Đã có thông báo lên Teams channel khi đăng ký / huỷ / duyệt (xem mục 1). Tự gửi lời mời họp và tự điểm danh qua Teams **chưa làm**.

| Tính năng | Ở đâu |
|---|---|
| Thành viên đăng nhập bằng **tên** (mật khẩu cũng là tên), chọn **≥ 2 buổi small group/tuần** | Tab Calendar, khung "My week" báo đạt/chưa đạt |
| Mỗi khung giờ hiện **số người đã đăng ký** và đổi màu: xanh nhạt (trống) → xanh (ít) → vàng (gần đầy) → đỏ (đầy) | Lịch tuần |
| Khi đăng ký: thêm **chủ đề muốn thảo luận** (tuỳ chọn, có gợi ý), sửa/huỷ được | Bấm vào khung giờ |
| **Giới hạn số người do thành viên đặt**: người đăng ký đầu tiên của buổi (trong tuần đó) thấy ô **Seat limit** và đặt được số người tối đa (≤ sức chứa). Đủ giới hạn thì người sau bấm **🙋 Ask to join** (trạng thái ⏳ Requested, chưa chiếm chỗ, chưa nhận lời mời); host hoặc admin bấm **Accept** / **Decline**. Không đặt giới hạn thì đầy như cũ. Lưu ở sheet `SessionLimits` (tạo khi có người đặt lần đầu) | Bấm vào khung giờ |
| **Host của buổi** = người đăng ký sớm nhất còn trong buổi (host huỷ thì người kế tiếp). Host (và admin) chọn **🟢 Open** (ai cũng vào được, mặc định) hoặc **✋ Ask first** (phải xin, host **Accept** / **Decline**; người bị từ chối không xin lại buổi đó được trừ khi được rủ, và chỉ người đó, host, admin thấy). Host không xoá được người đã vào. Lưu ở cột `mode` của `SessionLimits` | Bấm vào khung giờ |
| **Rủ bạn**: host chọn tên → **Send invitation** → bạn đó nhận tin nhắn Teams (flow *Send message*, đi từ tài khoản của người tạo flow, có ghi ai rủ, link lấy từ `SITE_URL` trong Config; muốn tin rủ đi từ Flow bot còn góp ý vẫn đi từ tài khoản của mình: *Save As* flow *Send message*, đổi **Post as** = Flow bot, **Post in** = Chat with Flow bot, dán URL của bản mới vào `INVITE_FLOW_URL`) và thấy lời rủ trên web: **Join** (vào luôn nếu còn chỗ, không tính Seat limit) / **No, thanks**. Tối đa 5 người mỗi buổi, mỗi người 1 lần. Lưu ở sheet `SessionInvites` | Bấm vào khung giờ, hoặc thanh 📩 trên lịch |
| **Buổi riêng với tutor (private)**: bật bằng `PRIVATE_SESSIONS` = `yes`, chỉ thành viên có tên trong `PRIVATE_USERS` (cách nhau bằng dấu phẩy) thấy nút **🔒 Ask the tutor for a private session** ở buổi chưa diễn ra (đã có người đăng ký hay chưa đều được). Tutor là người ghi ở `PRIVATE_TUTOR` (tên trong Members hoặc email Teams, đổi được lúc nào cũng được; trống = người có role `tutor`; chỉ 1 người): nhận tin Teams (đi qua `INVITE_FLOW_URL`, trống thì `MESSAGE_FLOW_URL`); tutor (kể cả khi là thành viên thường) hoặc admin bấm **Accept** / **Decline** trên web. Accept: có thêm buổi 🔒 Private **chạy song song** với buổi public cùng giờ, có cuộc họp Teams riêng cho người đó và tutor, người khác không thấy. Decline: người xin được báo để chọn buổi khác. Xin trước ít nhất 1 ngày (24 tiếng); tutor không trả lời trước giờ học 2 tiếng thì tự từ chối; không giới hạn số buổi mỗi tuần, tính vào mục tiêu 2 buổi. Lưu ở `Registrations` với slotId `<buổi>-P` | Bấm vào khung giờ, thanh 🔒 trên lịch |
| **Phòng riêng (private room)**: bật bằng `PRIVATE_ROOMS` = `yes`; `PRIVATE_ROOM_USERS` = ai được tạo (trống = mọi thành viên), `PRIVATE_ROOM_MAX` = số người tối đa (mặc định 4). Bấm vào khung giờ → **🔒 Create a private room**, chọn nhiều người → họ nhận tin Teams và lời mời trên web (**Join** / **No, thanks**), không cần duyệt. Phòng **chạy song song** với buổi public, chỉ người trong phòng, người được mời và admin thấy. Cuộc họp Teams được tạo khi có người thứ 2; còn 30 phút mà phòng chỉ có 1 người thì tự huỷ. Tạo trước ít nhất 1 tiếng, không giới hạn số phòng mỗi tuần, tính vào mục tiêu 2 buổi. Lưu ở `Registrations` với slotId `<buổi>-R<số>`, lời mời ở `SessionInvites` | Bấm vào khung giờ |
| Đăng ký có hiệu lực ngay, **không cần duyệt**. Admin **Approve & lock** (từng người, cả buổi, hoặc tất cả) để chốt lịch trước khi tuần bắt đầu – đã khoá thì thành viên không tự huỷ / sửa chủ đề được nữa. Tuần đang diễn ra **không tự khoá**: thành viên vẫn đăng ký, huỷ hay sửa chủ đề được cho tới khi buổi đó kết thúc | Tab Admin, hoặc ngay trong popup khung giờ |
| Danh sách thành viên **chưa đủ 2 buổi** trong tuần | Tab Admin |
| **Điểm danh**: tick tay, **Get from Teams** (tự lấy ai đã vào họp), hoặc nhập file CSV (vd. Attendance report tải từ Teams) | Tab Admin → Điểm danh |
| **Đánh giá cuối tháng**: số buổi đăng ký / được duyệt / có mặt, % chuyên cần, số tuần đạt ≥ 2 buổi, điểm 1–5 + nhận xét của admin → lưu vào sheet `MonthlyReview`, xuất CSV | Tab Admin → Đánh giá cuối tháng |

```
index.html            ← trang chính
assets/config.js      ← dán URL Apps Script vào đây
assets/app.js         ← UI
assets/mock.js        ← backend giả cho DEMO MODE
assets/style.css
apps-script/Code.gs   ← backend (dán vào Apps Script)
apps-script/appsscript.json
```

---

## 0. Xem thử ngay (Demo mode)

Khi `API_URL` trong `assets/config.js` còn trống, trang chạy với dữ liệu giả lưu trong trình duyệt.

```bash
python3 -m http.server 8765
```

Mở http://localhost:8765 – đăng nhập tên `Admin` (admin) hoặc `Nguyễn Văn An` – mật khẩu giống tên.
Reset dữ liệu demo: mở DevTools console → `MockApi.reset(); location.reload()`.

---

## 1. Google Sheet + Apps Script

1. Tạo Google Sheet mới bằng tài khoản Google công ty (ví dụ “English Club DB”).
2. **Extensions → Apps Script**. Xoá code mẫu, dán toàn bộ `apps-script/Code.gs`.
3. Bật **Project Settings → Show "appsscript.json"**, rồi dán nội dung `apps-script/appsscript.json` (để timezone là `Asia/Ho_Chi_Minh`).
4. Chọn hàm `setup` → **Run** → cấp quyền. Script sẽ tạo các sheet:

   | Sheet | Nội dung |
   |---|---|
   | `Config` | `MIN_PER_WEEK` (2), `AUTO_LOCK_SEND` (yes), `ATTEND_MIN_MINUTES` (20), `REG_OPEN_WEEKS_AHEAD` (1) |
   | `Slots` | 10 buổi small group + 1 buổi All Members như lịch gốc. Sửa giờ / sức chứa (`capacity`) / tắt buổi (`active`) trực tiếp ở đây |
   | `Members` | `email, name, team, role (admin/member/tutor), active, teams, dob` – cột `teams` là Teams ID (vd. `hieu.nguyen`, tự thêm `@` + `TEAMS_EMAIL_DOMAIN`) hoặc email Teams đầy đủ, dùng để mời họp; để trống thì dùng `email`; `dob` (tuỳ chọn) là ngày sinh `yyyy-MM-dd`, lịch hiện 🎂 ở ngày đó, không có tên; để trống = không hiện – **thêm 14 thành viên vào đây**. Cột `name` dùng để đăng nhập (mật khẩu = tên), nên tên không được trùng. Sửa tên admin cho đúng người |
   | `Registrations` | Mỗi lượt đăng ký: tuần, buổi, chủ đề, trạng thái `pending` (đã đăng ký, chưa khoá) / `approved` (đã khoá) / `requested` (xin vào buổi đã đủ giới hạn) / `rejected` / `cancelled` |
   | `Holidays` | Ngày lễ: `date` (`2027-01-01` hoặc `01/01/2027`), `name`. Sửa tay trực tiếp; lịch tô nền đỏ nhạt và hiện tên ngày lễ. Mỗi năm thêm lịch nghỉ mới vào đây |
   | `Visits` | Lượt dùng web, mỗi hàng một lượt: ai, ngày, giờ vào, giờ ra, số phút (chỉ tính khi trang đang mở và có thao tác trong 5 phút gần nhất; nghỉ 30 phút = lượt mới). Không hiển thị trên web |
   | `Attendance` | Điểm danh: số phút, có mặt, nguồn (`csv/manual/teams`) |
   | `MonthlyReview` | Báo cáo + điểm/nhận xét cuối tháng |

5. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone** (trang GitHub Pages gọi trực tiếp; mọi thao tác vẫn cần token đăng nhập)
6. Copy URL `https://script.google.com/macros/s/.../exec` → dán vào `assets/config.js`:

   ```js
   API_URL: "https://script.google.com/macros/s/XXXX/exec",
   ```

7. (Tuỳ chọn) chạy hàm `setupTriggers` để 06:00 ngày 1 hằng tháng tự chốt số liệu tháng trước vào `MonthlyReview`.

> Mỗi lần sửa `Code.gs`, phải **Deploy → Manage deployments → Edit → New version** thì URL `/exec` mới chạy code mới.

### Thông báo lên Teams channel (tuỳ chọn)

1. Trong Teams, mở channel muốn nhận thông báo → **⋯ → Workflows** → chọn mẫu **"Post to a channel when a webhook request is received"** → chọn team/channel → **Add workflow**. Copy URL webhook được tạo ra.
   - **Muốn gửi vào group chat thay vì channel:** mở chính group chat đó → **⋯ (More options)** ở góc trên → **Workflows** → gõ tìm `webhook` → chọn mẫu **"Send webhook alerts to a chat"** (tên cũ: *Post to a chat when a webhook request is received*). Nếu không thấy: thanh bên trái → **Apps** → tìm **Workflows** → **Create** → tìm `webhook`; hoặc vào make.powerautomate.com → **Templates** → tìm `webhook chat`. Nếu vẫn không có, có thể IT đã chặn app Workflows. Payload giống hệt nên không cần sửa code.
2. Dán URL vào sheet `Config` → key `TEAMS_WEBHOOK_URL` (nếu chưa có key này, chạy lại `setup` để thêm).
3. Trong Apps Script, chạy hàm `testTeams` 1 lần → cấp quyền *"Connect to an external service"* → channel sẽ nhận 1 tin test.
4. **Deploy → Manage deployments → Edit → New version** để web app dùng code mới.

Sự kiện được gửi (sửa ở `Config` → `TEAMS_NOTIFY`, cách nhau bằng dấu phẩy):

| Key | Khi nào |
|---|---|
| `register` | Có người đăng ký buổi (kèm chủ đề, trạng thái, số chỗ, báo FULL khi đầy) |
| `cancel` | Có người huỷ (hoặc admin huỷ hộ), kèm số chỗ còn trống |
| `approve` / `reject` | Admin duyệt / từ chối, kèm danh sách người |
| `move` | Tutor/admin đổi ngày/giờ một buổi (giờ cũ → giờ mới, ai đã đăng ký). Sheet cũ: thêm `,move` vào `TEAMS_NOTIFY` |

Để trống `TEAMS_WEBHOOK_URL` thì tắt hoàn toàn. Nếu Teams lỗi, đăng ký vẫn thành công (lỗi chỉ ghi vào log của Apps Script).

---

### Đổi giờ buổi học (tutor / admin)

- Ở tab **Calendar**, tutor/admin **kéo một buổi** sang ngày/giờ khác (bước 15 phút), hoặc **kéo mép dưới** để đổi giờ kết thúc. Thả ra sẽ hỏi:
  - **Only this week**: chỉ đổi tuần đang xem, các tuần sau vẫn theo giờ thường lệ. Buổi bị đổi có dấu 🕒, và trong buổi có nút **Back to usual time** để quay lại giờ cũ.
  - **This & following weeks**: đổi từ tuần đang xem trở đi.
- Trên điện thoại (không có lưới lịch): mở buổi → **🕒 Change day & time**.
- Các tuần đã qua **không bao giờ bị đổi**, nên báo cáo tháng vẫn đúng. Người đã đăng ký vẫn giữ chỗ. Không đổi được buổi đã bắt đầu, hoặc đổi sang giờ đã qua.
- Dữ liệu lưu ở sheet `SlotOverrides` (tự tạo). Sheet `Slots` vẫn là giờ gốc. Xoá một dòng trong `SlotOverrides` là bỏ thay đổi đó.

---

### Tạo lịch Teams cho người đã đăng ký (tutor / admin)

Mở một buổi trên lịch:
- **📅 Create Teams meeting**: mở cửa sổ tạo cuộc họp mới trong Teams, đã điền sẵn tiêu đề, giờ (GMT+7), danh sách người đã đăng ký và chủ đề của họ. Tutor kiểm tra lại rồi bấm **Send**.
- **📋 Copy emails**: copy email những người đã đăng ký (cách nhau bằng `; `) để dán vào ô *Required* trong Outlook.

Hoặc làm cho cả tuần ở tab **Admin → 📅 Teams meetings**: bảng mọi buổi trong tuần đang xem, mỗi buổi có **📅 Create meeting** / **📋 Emails**; **📅 Open all** mở form cuộc họp cho mọi buổi (mỗi buổi 1 tab – cần cho phép pop-up); **🧪 Test** mở form không mời ai để thử; **📋 All emails this week** copy email mọi người đã đăng ký trong tuần.

Buổi All Members mời tất cả thành viên. Email lấy từ cột `Members.teams`. Sheet cũ: chạy lại `setup` để thêm cột `teams` và key `TEAMS_EMAIL_DOMAIN`.

---

## 2. Nhập điểm danh từ file CSV

Trong Teams: mở meeting đã kết thúc → **Attendance** → **Download** (.csv). Ở tab Admin → Điểm danh → chọn buổi → **Nhập file CSV**.
App tìm email + thời lượng trong file (hỗ trợ UTF-16 của Teams); ≥ `ATTEND_MIN_MINUTES` phút = có mặt. Không có thời lượng thì tính là có mặt.

---

## 3. Đưa lên GitHub Pages

```bash
git init && git add . && git commit -m "English Club calendar"
git branch -M main
git remote add origin https://github.com/<org>/<repo>.git
git push -u origin main
```

GitHub repo → **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**.
Trang sẽ có ở `https://<org>.github.io/<repo>/`.

> Nên để repo **private** (GitHub Enterprise/Team cho phép Pages từ repo private) hoặc ít nhất không commit dữ liệu thật – dữ liệu thật chỉ nằm trong Google Sheet.

---

## 4. Vận hành hằng tuần

1. **Thứ 6 – Chủ nhật**: trang tự mở lịch **tuần sau**; thành viên chọn ≥ 2 buổi + chủ đề.
2. **Trước khi tuần bắt đầu** (cuối tuần trước): admin vào tab Admin → xem *Not locked yet* và *Fewer than 2 sessions* → **Approve & lock all** để chốt lịch. Sau khi khoá, thành viên không tự đổi được nữa. Gửi link họp cho các buổi như hiện tại (thủ công).
3. Sau mỗi buổi: admin tick điểm danh hoặc nhập file CSV.
4. **Cuối tháng**: tab Admin → Đánh giá cuối tháng → **Tạo báo cáo** → chấm điểm + nhận xét → **Lưu đánh giá** / **Xuất CSV**.

Đăng ký không tự khoá, tuần cũng không tự khoá: mỗi buổi mở đăng ký / huỷ tới giờ kết thúc của buổi đó. Muốn chốt thì admin bấm Approve & lock. `AUTO_LOCK_SEND = yes` chỉ còn tự gửi lời mời lúc 00:05 thứ Hai.

## Bảo mật – lưu ý

- Đăng nhập bằng tên (mật khẩu = tên, không phân biệt hoa/thường, có dấu/không dấu); token ký HMAC, hạn 30 ngày. Ai biết tên người khác cũng đăng nhập thay được – chấp nhận cho nhóm nội bộ; sau này có thể đổi sang đăng nhập Microsoft.
- Chỉ `role = admin` hoặc `tutor` mới gọi được các thao tác duyệt / điểm danh / đánh giá. `tutor` có quyền admin nhưng không tính là thành viên (không vào sĩ số, danh sách, đánh giá tháng).

### Bỏ bớt buổi (tutor / admin)

Mở 1 buổi trên lịch → **🗑 Remove this session** → chọn **Only this week** hoặc **This & following weeks**. Các đăng ký của buổi đó trong những tuần bị bỏ sẽ tự huỷ; các tuần đã qua không đổi. Buổi đã bỏ hiện ở tab **Admin → Removed sessions this week**, bấm **Restore** để mở lại. Dữ liệu lưu ở sheet `SlotOverrides` (cột `off = TRUE`).

### Gửi Monthly review lên Teams

Tab **Admin → Monthly review** → **Generate report** → chấm điểm → **📤 Send to Teams**. Điểm đang sửa được lưu trước, rồi bảng tổng kết (xếp theo số buổi có mặt, % chuyên cần, số tuần đủ buổi, điểm) được gửi lên channel. Tick **Include comments** nếu muốn gửi kèm nhận xét. Cần có `TEAMS_WEBHOOK_URL` trong sheet `Config` (xem mục "Thông báo lên Teams channel").

### Gửi báo cáo tuần lên Teams

Tab **Admin → Weekly report** → chọn 1 ngày trong tuần → **Generate report** → xem bảng (xếp hạng, số buổi, có mặt / vắng / chưa điểm danh / sắp tới, đủ số buổi tối thiểu chưa) → **Export CSV** hoặc **📤 Send to Teams**.

### Tự gửi lời mời họp Teams (Power Automate)

1. Trên make.powerautomate.com: **My flows** → flow webhook đang dùng → **⋯ → Save As** (vd. *English Club – Create meetings*) → **Edit** → giữ trigger, xoá các bước khác → thêm **Create a Teams meeting**:
   Subject `triggerBody()?['subject']`, Body `triggerBody()?['content']`, Start `triggerBody()?['start']`, End `triggerBody()?['end']` (dùng **fx**), Time zone UTC+07 (Bangkok/Hanoi, hoặc *SE Asia Standard Time*), Calendar id `Calendar`, Advanced → Required attendees `triggerBody()?['attendees']` → **Save** → copy URL của trigger.
2. Sheet `Config`: dán URL vào `MEETING_FLOW_URL`. Nếu flow dùng múi giờ UTC thì đặt `MEETING_TIMES = utc`.
3. Tab **Admin → 📅 Teams meetings**: **🤖 Send all invitations this week (N)** (mọi buổi trong tuần có người đăng ký, chưa kết thúc, chưa gửi) hoặc **🤖 Send invite** từng buổi. Gửi lời mời không khoá đăng ký nào (kể cả tự gửi lúc 00:05 thứ Hai và tự gửi trước giờ học `SEND_BEFORE`): thành viên vẫn đăng ký / huỷ được tới khi buổi kết thúc, lời mời tự cập nhật (`SYNC_ON_SIGNUP = yes`). Trong tuần hiện tại, buổi chưa gửi lời mời mà có người đăng ký (hoặc tutor thêm / duyệt) thì lời mời được gửi ngay cho buổi đó. Người cuối cùng huỷ thì lời mời chỉ còn email `AUTO_REPORT_OWNER` (để trống = không gỡ được, tự huỷ cuộc họp trong lịch); cuộc họp vẫn giữ, ai đăng ký sau thì được thêm vào (cùng link). Mỗi lần gửi (kể cả gửi lại / lỗi) là 1 dòng trong sheet `Meetings`: gửi lúc nào, ai gửi, gửi cho những email nào, kết quả. Xem trên web ở **📜 Send history** (tab Admin và trong cửa sổ từng buổi). Buổi đã gửi thì không gửi lại, trừ khi bấm **Send again**. Muốn gửi lại từ đầu (vd. sau khi sửa flow): bấm **↺ Reset** ở buổi đó hoặc **↺ Reset week** – chỉ đánh dấu "chưa gửi", không xoá lịch sử và không huỷ gì trong Teams.
4. Tự gửi lúc 00:05 thứ Hai: chạy hàm `setupMeetingTrigger` 1 lần trong Apps Script và đặt `AUTO_SEND_MEETINGS = true` (hoặc gọi API `setupAutoMeetings` bằng tài khoản Tutor – làm cả hai việc). **Đang bật từ 15/12/2026.** Buổi nào đã gửi rồi thì không gửi lại.
5. Link **🎥 Join** trên web: trong flow, sau bước *Create a Teams meeting* (bên trong For each) thêm **Google Sheets → Insert row** vào sheet này, tab `Meetings`: `weekStart` = `items('For_each')?['weekStart']`, `slotId` = `items('For_each')?['slotId']`, `status` = `link`, `note` = `body('Create_a_Teams_meeting')?['onlineMeeting']?['joinUrl']`. Web hiện nút **🎥 Join Teams meeting** cho mọi người trong cửa sổ buổi học (và 🎥 trên lịch).

### Tutor thêm người vào buổi đã khoá

Mở 1 buổi chưa diễn ra trên lịch (tutor/admin) → ô **➕ Add a member…** → chọn người → **Add & lock**. Làm được cả khi buổi đã khoá; đăng ký được khoá luôn, vượt số chỗ vẫn thêm được (có báo). Muốn bỏ 1 người khỏi buổi đã khoá: nút **Reject** cạnh tên. Nếu lời mời Teams của buổi đã gửi và buổi chưa kết thúc thì lời mời được cập nhật luôn (flow Update meeting): người bị reject bị gỡ khỏi cuộc họp.

- Buổi **chưa gửi** lời mời: người mới được mời trong lần gửi tiếp theo (00:05 thứ Hai hoặc bấm 🤖 Send).
- Buổi **đã gửi** lời mời: backend gọi flow *English Club – Update meeting* để thêm người đó vào **cuộc họp có sẵn** (cùng link; Outlook gửi lời mời cho người mới và bản "updated" cho người cũ). Mỗi lần cập nhật là 1 dòng `updated` / `update failed` trong sheet `Meetings`.

**Flow *English Club – Update meeting*** (Power Automate, tài khoản đã tạo các cuộc họp): trigger *When a Teams webhook request is received* → **Office 365 Outlook – Get events (V4)**: Calendar `Calendar`, Filter Query (fx) `concat('subject eq ''', replace(triggerBody()?['oldSubject'], '''', ''''''), '''')`, Order By `createdDateTime desc`, Top Count `1` → **Update event (V4)**: Calendar `Calendar`, Id (fx) `first(body('Get_events_(V4)')?['value'])?['id']`, Subject `triggerBody()?['subject']`, Start `@{triggerBody()?['start']}`, End `@{triggerBody()?['end']}`, Time zone `(UTC+07:00) Bangkok, Hanoi, Jakarta`, Required attendees (⚙ → Use dynamic content) `@{triggerBody()?['attendees']}`. Không điền Body để giữ link Teams. Bật flow, copy URL của trigger vào `UPDATE_MEETING_FLOW_URL` trong sheet `Config`. App gửi: `weekStart, slotId, subject, oldSubject, start, end, attendees, content`.

### Điểm danh tự động từ Teams (nút **Get from Teams**)

Sau buổi họp, app hỏi Teams xem ai đã vào cuộc gọi rồi điểm danh giúp, không cần tải file CSV. Admin và tutor đều dùng được.

**Thiết lập một lần (Power Automate):** đăng nhập bằng **chính tài khoản đã tạo các cuộc họp**, tức tài khoản chạy flow *English Club – Create meetings*. Flow chỉ đọc được chat của những cuộc họp mà tài khoản đó tham gia.

1. make.powerautomate.com → **My flows** → flow webhook đang dùng → **⋯ → Save As**, đặt tên *English Club – Get attendance* → **Edit**. Giữ trigger, xoá các bước khác. App gửi sang flow: `weekStart`, `slotId`, `chatId`, `requestedAt`.
2. Thêm **Microsoft Teams → Send a Microsoft Graph HTTP request**, đổi tên bước thành `Get members`:
   URI `https://graph.microsoft.com/v1.0/me/chats/@{triggerBody()?['chatId']}?$expand=members`, Method `GET` (danh sách thành viên nằm ở `members`).
3. Thêm thêm một bước **Send a Microsoft Graph HTTP request** nữa, đổi tên thành `Get messages`:
   URI `https://graph.microsoft.com/v1.0/me/chats/@{triggerBody()?['chatId']}/messages?$top=50`, Method `GET`.
4. Thêm **Data Operation → Select**: From `body('Get_messages')?['value']`. Bấm biểu tượng chuyển sang chế độ text (bên phải ô Map), nhập `item()?['eventDetail']`.
5. Thêm **Google Drive → Create file**, dùng **cùng tài khoản Google sở hữu Apps Script**. Không dùng *Google Sheets → Insert row*: connector Sheets hay bị Google chặn (lỗi 429 *Too many requests sent to the Google Sheets API*).
   - Folder path: một thư mục bất kỳ trong Drive, vd. `/English Club attendance` (tạo thư mục trước).
   - File name (**fx**): `concat('english-club-attendance_', triggerBody()?['weekStart'], '_', triggerBody()?['slotId'], '_', replace(replace(triggerBody()?['requestedAt'], ':', ''), ' ', '_'), '.json')`
   - File content (**fx**): `concat('{"members":', string(coalesce(body('Get_members')?['members'], body('Get_members')?['value'], createArray())), ',"events":', string(coalesce(body('Select'), createArray())), '}')`
     Ô soạn biểu thức có thể báo *"This expression has a problem"* vì dấu `{ }` trong chuỗi. Cứ bấm **Add** (có khi phải bấm 2 lần), rồi mở **Code view** kiểm tra `body` đã có biểu thức.

   App tự tìm file theo tên, chép kết quả vào tab `TeamsAttendance` rồi bỏ file vào thùng rác. Tên file phải giữ đúng như trên.
6. **Save** → copy URL của trigger → sheet `Config`, dán vào `ATTEND_FLOW_URL`.
7. Một lần duy nhất: mở Apps Script editor (Sheet → **Extensions → Apps Script**), chọn hàm `authorizeDrive` → **Run** → cho phép quyền Google Drive. Nếu bỏ bước này, nút *Get from Teams* sẽ báo lỗi thiếu quyền.

**Dùng:** tab **Admin → Attendance** → chọn buổi **đã kết thúc** và **đã có link Teams** → **Get from Teams**. Chờ tối đa khoảng 2 phút, app hiện danh sách người đã vào cuộc gọi. Lúc này chưa lưu gì. Kiểm tra rồi bấm **Apply**: người đã vào được tính có mặt, người đã đăng ký mà không vào bị tính vắng (nguồn `teams` trong sheet `Attendance`). Vẫn tick tay sửa được.

- Teams không cho biết số phút nên không áp dụng `ATTEND_MIN_MINUTES`. Cần tính theo số phút thì dùng file CSV như ở trên.
- Báo *"Teams did not answer in time"*: mở flow trong Power Automate → **Run history** để xem bước nào lỗi.
- Báo *"Teams has no finished call"*: cuộc gọi chưa kết thúc, hoặc sau buổi có hơn 50 tin nhắn trong chat của cuộc họp (flow chỉ đọc 50 tin mới nhất). Trường hợp này dùng file CSV.
- Người không có trong sheet `Members` (khách, email lạ) được liệt kê riêng và bỏ qua.

### Số thứ tự buổi học

Các buổi tên "Session N" hiện tên theo thứ-giờ bắt đầu của tuần đó (`weekLabels_` / `dayHourLabel_` trong `Code.gs`): Thứ 2 lúc 18:00 là "MON-18", Thứ 7 lúc 07:00 là "SAT-7", Chủ nhật lúc 08:00 là "SUN-8"; số ghi trong sheet `Slots` không quan trọng. Các tuần trước 21/12/2026 vẫn giữ tên cũ "Session 1, 2, 3…" (buổi đã gửi lời mời Teams giữ số trong lời mời). Buổi "Self weekly review" rơi vào Chủ nhật cuối cùng của tháng tự đổi tên thành "Self monthly review". Tên khác ("All Members") giữ nguyên.

### Lịch chuẩn (45 phút/buổi)

Từ tuần 21/12/2026: mỗi buổi 45 phút, bắt đầu đúng giờ chẵn (`SCHEDULE` trong `Code.gs`). Thứ 2–6: 08:00, 18:00, 19:00, 20:00, 21:00, 22:00 (6 buổi/ngày); Thứ 7 và Chủ nhật: 07:00, 08:00 … 22:00 (16 buổi/ngày, buổi cuối 22:00–22:45). Lần deploy đầu tiên tự chuyển sheet `Slots` sang lịch này (`migrateSchedule_`): buổi "Session N" cũ có `toWeek`, buổi mới có `fromWeek`, nên các tuần trước vẫn giữ lịch cũ. Buổi mới trùng giờ một buổi có tên riêng (review, All Members) thì không tạo. Lần chuyển thứ 2 (`v45h`) dừng các buổi 45 phút lệch giờ (vd 18:45) và thêm buổi đúng giờ còn thiếu. Kết quả chuyển đổi hiện ở `schedule` khi mở URL Web app.

### Session report tự động (nút **⚙️ Check & create report** và `AUTO_REPORTS`)

Code: `apps-script/AutoReports.gs`. Luồng: flow "English Club – Get transcript" đọc transcript của lần ghi hình và lưu tạm 1 file vào thư mục Google Drive `English Club transcripts` → backend gọi tác vụ cloud của Claude ("English Club report", chạy bằng gói Claude, không cần API key hay bật máy) → Claude lấy transcript qua action `autoJob`, nộp report qua `autoResult` bằng khoá dùng riêng cho buổi đó → backend bỏ các câu trích không đúng lời người nói, lưu report, xoá file tạm.

- Admin → 📝 Session report → chọn buổi đã kết thúc và chưa có report → **⚙️ Check & create report**. Có thể đóng trang, việc vẫn chạy tiếp.
- `AUTO_REPORTS` trong `Config`: `false` = chỉ chạy khi bấm nút (lưu nháp), `draft` = tự chạy sau mỗi buổi và lưu nháp, `true` = tự chạy, publish và gửi Teams khoảng 15 phút sau khi cuộc họp kết thúc (bấm nút thì gửi ngay khi xong). Đổi bằng API `setupAutoReports {mode}` để trigger 5 phút được tạo luôn.
- Giờ gửi: không sớm hơn 15 phút sau giờ kết thúc theo lịch. Họp lố giờ thì backend chờ tới khi Teams báo cuộc gọi đã kết thúc. Teams xử lý transcript chậm, hoặc transcript mới có một phần, thì hỏi lại mỗi 5 phút và gửi ngay khi đủ.
- **Không ai tham gia:** hết giờ 2 tiếng (`NO_SHOW_MIN`) mà vẫn không có transcript, và Teams / điểm danh không thấy học viên nào vào họp → người đã đăng ký được đánh dấu **vắng** (nguồn `auto`, điểm danh đã có thì giữ nguyên), report của buổi ghi "Absent – nobody joined this session", trạng thái `absent`. Không gửi gì cho thành viên, chỉ báo `AUTO_REPORT_OWNER`. Có người vào họp mà quên ghi hình, hoặc flow transcript bị lỗi, thì không đánh vắng cả buổi. Bấm **⚙️ Check & create report** để kiểm tra lại. Buổi không ai đăng ký thì bỏ qua.
- Cần trong `Config`: `TRANSCRIPT_FLOW_URL`, `CLAUDE_TASK_URL`, `CLAUDE_TASK_TOKEN`, `ATTEND_FLOW_URL`, `MESSAGE_FLOW_URL`. `AUTO_REPORT_OWNER` (tuỳ chọn) = email nhận tin báo xong / lỗi.
- Flow "English Club – Get transcript" (webhook Teams): SharePoint *Send an HTTP request* lấy danh sách file trong `Aufnahmen` → *Filter array* theo `recordingKey` (tên cuộc họp + ngày) → với mỗi bản ghi: lấy id transcript, lấy nội dung JSON, *Google Drive Create file* vào `English Club transcripts`. Lịch sử chạy của flow giữ nội dung khoảng 28 ngày.
- Môi trường cloud của tác vụ Claude phải cho phép `script.google.com` và `script.googleusercontent.com`.
- Thử kết nối mà không lưu/gửi gì: API `checkAutoReports {weekStart, slotId}` (tài khoản Tutor), vài chục giây sau gọi lại với `since` = `requestedAt` nhận được.
- Trạng thái từng buổi nằm trong sheet `AutoReports`. Buổi đã có report hoặc góp ý thì không bị ghi đè và không gửi.

### Góp ý học tập sau buổi họp (📝 Feedback)
Mục đích: mỗi người biết mình **làm tốt gì**, **cần khắc phục gì** và **nên thử gì buổi sau**. Không chấm điểm, không xếp hạng. Tutor duyệt và công bố.
1. Trong buổi họp: **More (⋯) → Record and transcribe → Start transcription**.
2. Sau buổi: mở cuộc họp trong lịch Teams → **Recap → Transcript → Download** (.vtt/.docx) và **Attendance → Download** (.csv). Bỏ 2 file vào thư mục `transcripts/` (đã nằm trong `.gitignore`, không bao giờ được đẩy lên GitHub).
3. Nhờ Claude Code: *"đánh giá buổi Session 8 tuần 14/12"*. Claude dùng skill `english-feedback` để tạo góp ý cho từng người và lưu thành **bản nháp**: gọi thẳng API, hoặc tạo file `.json` để bạn tự import.
4. Vào **Admin → 📝 Learning feedback**: chọn buổi, sửa nếu cần, rồi bấm **✓ Publish** (hoặc **Publish all drafts**). Muốn import tay thì dùng 📥 Import file (.json) hoặc dán JSON.
5. Thành viên xem góp ý của chính mình ở tab **📝 My feedback** và trong cửa sổ của buổi học đó. Mỗi người chỉ thấy phần đã công bố của mình.

Dữ liệu nằm ở sheet `Feedback` (tự tạo khi lưu lần đầu).
