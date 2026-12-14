# Setup máy mới (ở nhà)

Project này **không cần build, không cần npm**. Site là file tĩnh, backend nằm trên Google Apps Script + Google Sheet. Máy mới chỉ cần lấy code về, chạy được site ở localhost và dùng được Claude Code.

## 1. Cài đặt (1 lần)

| Cần | Kiểm tra | Ghi chú |
|---|---|---|
| Git | `git --version` | macOS: `xcode-select --install` |
| Python 3 | `python3 --version` | Chỉ dùng thư viện chuẩn, không cần `pip install` |
| GitHub CLI (tuỳ chọn) | `gh --version` | `brew install gh` – tiện cho đăng nhập GitHub |
| Claude Desktop | – | Đăng nhập bằng **tài khoản Claude Team của công ty** |

## 2. Lấy code

```bash
gh auth login
```

```bash
git clone https://github.com/ndhieuvn212/english-club.git ~/"DEV VN English"
```

Skill `english-feedback` và `CLAUDE.md` có sẵn trong repo, nên Claude Code tự đọc được khi mở thư mục này.

## 3. Những thứ KHÔNG có trong git (phải tự làm lại)

**a. `.claude/launch.json`** (để Claude mở preview site). Tạo file với nội dung:

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "english-club",
      "runtimeExecutable": "python3",
      "runtimeArgs": ["-m", "http.server", "8765"],
      "port": 8765
    }
  ]
}
```

**b. `transcripts`**: transcript và file điểm danh là dữ liệu riêng tư, không đi theo git. Chúng nằm trong OneDrive công ty (`VN Team English/transcripts`). Trong repo, `transcripts` là symlink trỏ sang đó. Đợi OneDrive đồng bộ xong rồi chạy (dùng `$HOME` nên máy nào cũng đúng):

```bash
cd ~/"DEV VN English" && ln -sn "$HOME/Library/CloudStorage/OneDrive-cisbox/VN Team English/transcripts" transcripts
```

Chỉ chạy 1 lần mỗi máy. Nếu báo `File exists` là symlink đã có rồi, không cần làm gì. Kiểm tra: `ls transcripts/` phải thấy file. Không bỏ transcript vào email hay cloud cá nhân.

**c. Mật khẩu & URL**: không lưu ở máy nào cả. `ADMIN_PASSWORD` và các URL flow Power Automate chỉ nằm trong sheet `Config`. Khi Claude cần đăng nhập Tutor, nó sẽ hỏi.

**d. Memory của Claude Code**: lưu theo từng máy (`~/.claude/projects/...`), không chuyển sang. Những gì quan trọng đã ghi trong `CLAUDE.md`.

## 4. Chạy thử

```bash
cd ~/"DEV VN English" && python3 -m http.server 8765
```

Mở http://localhost:8765.

- `assets/config.js` đang trỏ vào **API thật** → thấy dữ liệu thật, cẩn thận khi bấm.
- Muốn chơi với dữ liệu giả: tạm để `API_URL: ""` (demo mode, đăng nhập `Admin`), nhớ **không commit** thay đổi đó.

Hoặc trong Claude Code chỉ cần nói *"mở preview site"*.

## 5. Sửa backend từ máy nhà

Không cần cài gì thêm: sửa `apps-script/Code.gs` → copy vào Apps Script editor (Sheet → Extensions → Apps Script) → Save → **Deploy → Manage deployments → Edit → Version: New version → Deploy**. URL web app giữ nguyên.

Chỉ cần đăng nhập Google bằng tài khoản đang sở hữu Sheet.

<details>
<summary>Tuỳ chọn: deploy bằng clasp thay vì copy tay</summary>

1. Bật Apps Script API: https://script.google.com/home/usersettings
2. `npm install -g @google/clasp` rồi `clasp login`
3. Tạo `.clasp.json` (đã git-ignore) ở thư mục gốc: `{"scriptId":"<Script ID trong Project Settings>","rootDir":"apps-script"}`
4. `./deploy-backend.sh "mô tả thay đổi"`
</details>

## 6. Checklist nhanh

- [ ] `git pull` chạy được, `git status` sạch
- [ ] http://localhost:8765 mở được và đăng nhập được
- [ ] Claude Code mở đúng thư mục, thấy skill `english-feedback`
- [ ] `ls transcripts/` thấy file trong OneDrive
- [ ] Trước khi về máy công ty: commit/push những gì đã sửa, rồi `git pull` ở máy kia
