# English Club – notes for Claude

Static site (GitHub Pages) + Google Apps Script backend bound to a Google Sheet. Small internal group: keep solutions simple and don't depend on IT.

## Layout
- `index.html`, `assets/app.js`, `assets/style.css`: the site. When you change CSS or JS, bump `?v=` in `index.html` so browsers reload them.
- `assets/config.js`: API URL of the Apps Script web app (empty = demo mode with mock data).
- `apps-script/AutoReports.gs`: automatic session reports (Process button, `AUTO_REPORTS`), see README.
- `apps-script/Code.gs`: the backend. Data and settings live in the Sheet (`Config`, `Members`, `Slots`, `Registrations`, `Feedback`, `SessionReports`, `WeeklyProgress`, …).
- `.claude/skills/english-feedback/`: turns a Teams transcript into session summaries, per-member feedback and weekly notes.
- `SETUP.md`: setting the project up on a new machine.
- `transcripts/`: meeting transcripts, a symlink to the company OneDrive (`VN Team English/transcripts`). Private and git-ignored: never commit or upload them.

## Working rules
- Use the real API carefully: it holds real data. Test on your own drafts or dummy ids, then delete them again.
- Never send Teams messages or meeting invites (sendFeedback, sendProgress, sendMeetings, …) without the user's explicit OK for that send.
- Never write passwords, tokens or flow URLs into files, commits or messages. Flow URLs and `ADMIN_PASSWORD` live only in the Sheet's `Config`; the user pastes them there.
- Admin login is `Tutor` + `ADMIN_PASSWORD` from Config. Ask the user for it when needed. Members log in with their name.
- Feedback is learning feedback only: no scores, ratings, rankings or comparing people. The tutor reviews and sends everything, except session reports when the owner has set `AUTO_REPORTS` to `true`.
- Commit or push only when the user asks. The user writes in Vietnamese; answer in Vietnamese.

## Deploying the backend
Edit the files in `apps-script/`, then run `./deploy-backend.sh "message"` (clasp push + deploy). The web app URL stays the same.

## Power Automate flows (owner's account)
- "English Club – Create meetings" / "Update meeting" / "Get attendance" / "Get transcript" / "Send message": called by the backend through URLs in Config.
- "Send message" posts from the owner's Teams account in a 1:1 chat; a message to the owner themself goes to their own "chat with yourself".
