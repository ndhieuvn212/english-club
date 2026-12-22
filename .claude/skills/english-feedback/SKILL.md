---
name: english-feedback
description: Turn a Teams English Club meeting transcript (.vtt/.docx) and attendance report (.csv) into a session summary plus per-member learning feedback (what they did well, what to work on, what to try next) and load it into the English Club site as drafts. Also writes the Sunday week-in-review note for each member. Use when the user gives a transcript or says "đánh giá buổi …", "feedback for Session X", "góp ý buổi học", "tổng kết tuần", "weekly progress for week …".
---

# English Club – learning feedback from a transcript

The goal is **learning feedback** for each member, not an assessment. Give no scores, ratings or rankings, and don't compare people with each other. The tutor reviews, edits and publishes everything. Members only see their own published notes, on the site under **📝 My feedback**.

## Inputs
- Transcript: by default, fetch it yourself from the organizer's OneDrive **Aufnahmen** (Recordings) folder, see below. A Teams `.vtt` or `.docx` the user downloads (Recap → Transcript → Download) also works.
- Optional attendance: a Teams `.csv` (Attendance → Download).
- Which session and week. Ask if it's unclear. `slotId` comes from the site (S2, S11, …, ALL). The week is the Monday `YYYY-MM-DD`.

Keep the files in `transcripts/`. That folder is git-ignored and must never be committed or pushed.

### Fetching the transcript from OneDrive (Aufnahmen)
Teams saves each recorded meeting in the organizer's OneDrive folder `Documents/Aufnahmen` (German for Recordings) as `English Club – <session name> (Day DDMM)-<date>UTC-Meeting Recording.mp4`, where the session name is `Session N` before 21/12/2026 and the weekday-hour name (`MON-18`, `SAT-7`, `SUN-8`; the first ones were `2-18`, `CN-8`) from then on. The transcript is attached to the recording, not a separate file. A session that was recorded in two parts has two files.
1. Open the folder in the built-in browser (the user is signed in there):
   `https://cbxgroup-my.sharepoint.com/my?id=%2Fpersonal%2Fhieu%5Fnguyen%5Fcisbox%5Fcom%2FDocuments%2FAufnahmen`
2. In that tab, run JavaScript (same-origin, uses the user's session):
   - list: `fetch('/personal/hieu_nguyen_cisbox_com/_api/v2.1/drive/root:/Aufnahmen:/children?select=id,name,lastModifiedDateTime',{headers:{Accept:'application/json'}})`
   - transcripts of one recording: `…/_api/v2.1/drive/items/<id>/media/transcripts` → `value[0].temporaryDownloadUrl`.
3. Download with `curl` from `temporaryDownloadUrl + '&format=json'` (the URL carries a short-lived `tempauth`; never write it to a file or message) into `transcripts/<weekStart>-<slotId>.json` (`-a`, `-b` for parts). JSON keeps the speaker names; plain VTT from this URL has none.
4. Convert: `python3 -I .claude/skills/english-feedback/json_to_vtt.py transcripts/<…>-a.json [<…>-b.json] > transcripts/<weekStart>-<slotId>.vtt`, then continue with step 1 below.
Match the meeting title to the `slotId` with the `Meetings` sheet (columns weekStart, slotId, title). The transcript only exists if transcription was on in the meeting.

## Steps
1. Parse the files:
   `python3 -I .claude/skills/english-feedback/transcript_stats.py transcripts/<file>.vtt [transcripts/<attendance>.csv]`
   The output gives, for each speaker, their turns, words, seconds spoken and every line, plus each person's minutes from the attendance file.
2. Match speakers to members using the Teams display name, or the email from the attendance file. The backend also matches by login email, Teams email, or name with or without accents. Skip the tutor/host if they are not a member, and skip "Unknown".
3. Write a short **session summary** for the tutor (`report`):
   - `summary`: 2–3 sentences: what the group talked about and what went well.
   - `support`: 2–4 points the group needs help with (shared grammar or vocabulary patterns, people who hardly spoke, topics that were too hard). This is for the tutor only; name no one in a negative way.
4. For each member who spoke, write:
   - `summary`: one warm sentence about their session.
   - `good`: every concrete thing they did well (no limit, no repeats), quoting their own words where possible (a good phrase, a clear explanation, a good question).
   - `improve`: every clear mistake (no limit; list a repeated kind of mistake once, most useful first), shown as `"what they said" → "better version"`, with a 3–6 word reason. Focus on grammar, word choice and fluency patterns that come up again and again. Teams transcription errors are not the speaker's mistakes: if a line looks garbled, skip it.
   - `tips`: 1–2 useful phrases or a small practice idea for next time.
   - `minutes` (from attendance) and `turns` (from the parser).

   Write in simple, friendly English at B1 level. Keep each point to one line. Members who barely spoke still get feedback, gently: what they did and an easy way to join in more.
5. Save the result to `transcripts/out/<weekStart>-<slotId>.json` in this format:
   ```json
   {"weekStart":"2026-12-14","slotId":"S8",
    "report":{"summary":"…","support":["…"]},
    "items":[
     {"email":"an.nguyen@example.com","name":"Nguyễn Văn An","minutes":48,"turns":12,
      "summary":"…","good":["…"],"improve":["\"I very like it\" → \"I really like it\" (very + like doesn't work)"],"tips":["…"]}]}
   ```
6. Show the user a short preview (the summary, then one line per member) and ask: save them as drafts on the site?
   - If yes, call the API as Tutor: `login` with name `Tutor` and the admin password (ask the user for it each session; never write it to a file, a commit or a message), then `saveFeedback` with `{weekStart, slotId, report, items}`. The API URL is in `assets/config.js`; POST JSON `{action, payload, token}` with `Content-Type: text/plain`. Report the result message. If a name could not be matched to a member, say which one.
   - Or the user imports the `.json` themselves: Admin → 📝 Session report → 📥 Import file.
7. Remind the user that the feedback is still a **draft**. They check and edit it in Admin → 📝 Session report, then click **Publish** or **📨 Send in Teams** (sending also publishes). Never publish or send it yourself.

## Weekly progress (Sunday)
Use when the user asks for the week in review ("tổng kết tuần", "weekly progress for week 14/12").
1. Call `progressData` as Tutor with `{weekStart, weeks: 4}`. For each member you get, newest week first: the sessions they signed up for and joined, the feedback notes of each week, and last week's week-in-review note (`note`).
2. For each member who joined at least one session this week, write:
   - `summary`: 1–2 friendly sentences about their week.
   - `improved`: 1–3 things that got better compared with earlier weeks. Use only evidence from the notes: a point from last week's `focus` or `improve` that no longer shows up, or shows up less, in this week's notes. If there is no evidence, say what they practised instead; never invent progress.
   - `focus`: 1–2 things to focus on next week, taken from this week's `improve` points.
   Members who joined nothing this week get no note unless the user asks for one.
3. Save to `transcripts/out/<weekStart>-weekly.json` as `{"weekStart":"…","items":[{"email","name","summary","improved":[…],"focus":[…]}]}`, show a short preview, and on the user's yes call `saveProgress` with `{weekStart, items}`. Notes are saved as drafts (or the user imports the file: Admin → 📊 Weekly progress → 📥 Import file).
4. The tutor checks them in Admin → 📊 Weekly progress and sends each note with **📨 Send in Teams**. Never send them yourself.

## Don't
- Don't put transcripts or feedback into git, Teams channels or any service other than the club's own API.
- Don't invent quotes: every quote must come from the transcript.
- Don't comment on personality, performance at work or anything outside English practice.
- Don't give scores, ratings or rankings, and don't compare members with each other, in feedback, session summaries or weekly notes.
