# Setup máy mới (ở nhà)

Site là file tĩnh (không cần build), backend nằm trên Google Apps Script + Google Sheet và được deploy bằng `clasp`. Làm xong các bước dưới đây, máy mới làm được mọi việc như máy công ty: sửa site, deploy backend, làm feedback từ transcript.

## 1. Cài đặt (1 lần)

```bash
xcode-select --install
```

```bash
brew install gh node
```

```bash
npm install -g @google/clasp
```

Python 3 có sẵn trên macOS (`python3 --version`), chỉ dùng thư viện chuẩn, không cần `pip install`.

Claude Desktop: đăng nhập bằng **tài khoản Claude Team của công ty**. Connector (Meetings, GitHub, …) đi theo tài khoản nên tự có.

## 2. Lấy code

```bash
gh auth login
```

```bash
git clone https://github.com/ndhieuvn212/english-club.git ~/"DEV VN English"
```

Skill `english-feedback` và `CLAUDE.md` có trong repo, Claude Code tự đọc khi mở thư mục này.

## 3. Những thứ KHÔNG có trong git (mỗi máy làm 1 lần)

**a. Transcripts (OneDrive công ty).** Đăng nhập OneDrive bằng tài khoản cisbox, đợi thư mục `VN Team English/transcripts` đồng bộ xong, rồi:

```bash
cd ~/"DEV VN English" && ln -sn "$HOME/Library/CloudStorage/OneDrive-cisbox/VN Team English/transcripts" transcripts
```

Báo `File exists` nghĩa là symlink đã có, không sao. Kiểm tra: `ls transcripts/` phải thấy file.

**b. `.claude/launch.json`** (để Claude mở preview site):

```bash
printf '{"version":"0.0.1","configurations":[{"name":"english-club","runtimeExecutable":"python3","runtimeArgs":["-m","http.server","8765"],"port":8765}]}\n' > ~/"DEV VN English"/.claude/launch.json
```

**c. clasp (deploy backend).**
1. Đăng nhập bằng tài khoản Google **sở hữu Sheet**:
   ```bash
   clasp login
   ```
2. Tạo `.clasp.json` (đã git-ignore). Script ID lấy ở Sheet → Extensions → Apps Script → ⚙️ Project Settings → **Script ID**:
   ```bash
   cd ~/"DEV VN English" && printf '{ "scriptId": "%s", "rootDir": "apps-script" }\n' "DÁN_SCRIPT_ID_VÀO_ĐÂY" > .clasp.json
   ```
3. Kiểm tra (phải liệt kê `Code.gs`, `AutoReports.gs`, `appsscript.json`):
   ```bash
   cd ~/"DEV VN English" && clasp status
   ```

Apps Script API đã bật cho tài khoản này rồi (https://script.google.com/home/usersettings), không cần bật lại.

**d. Browser trong Claude Desktop.** Lần đầu Claude lấy transcript từ OneDrive (thư mục *Aufnahmen*), nó sẽ mở `cbxgroup-my.sharepoint.com` trong browser pane. Đăng nhập Microsoft công ty ở đó một lần là xong.

**Không cần mang theo:**
- `ADMIN_PASSWORD` và URL flow Power Automate chỉ nằm trong sheet `Config`. Claude sẽ hỏi khi cần.
- Memory của Claude Code là theo từng máy, nhưng cách làm đã nằm trong `CLAUDE.md` và skill `english-feedback` (kể cả việc tự lấy transcript từ OneDrive).

## 4. Chạy thử

```bash
cd ~/"DEV VN English" && python3 -m http.server 8765
```

Mở http://localhost:8765. `assets/config.js` trỏ vào **API thật**, cẩn thận khi bấm. Hoặc nói với Claude *"mở preview site"*.

## 5. Deploy backend

Sửa file trong `apps-script/`, rồi:

```bash
cd ~/"DEV VN English" && ./deploy-backend.sh "mô tả thay đổi"
```

URL web app giữ nguyên. Hoặc chỉ cần bảo Claude "deploy backend".

## 6. Checklist

- [ ] `git pull` chạy được, `git status` sạch
- [ ] `ls transcripts/` thấy file trong OneDrive
- [ ] `clasp status` liệt kê 3 file trong `apps-script/`
- [ ] http://localhost:8765 mở được và đăng nhập được
- [ ] Claude Code mở đúng thư mục, thấy skill `english-feedback`

## Khi đổi máy

- Trước khi rời máy: commit và `git push`.
- Ngồi vào máy kia: `git pull` trước tiên.
- Backend chỉ đổi khi deploy. Pull code về không làm thay đổi bản đang chạy.
