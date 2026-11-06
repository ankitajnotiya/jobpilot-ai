# JobPilot AI - Auto Apply Setup (single user, Naukri phase 1)

## What is new in this zip
- backend/config.php: ONE place for the daily limit (hard max 20), retries, IST time zone.
- backend/api_job_queue.php: GET claims one job safely; POST adds jobs collected from Naukri (duplicates skipped).
- backend/api_job_queue_complete.php: applied/failed reporting, retry rules, 429 when the limit is reached.
- extension/config.js: limit, delays, work hours, selectors. Tune everything here.
- extension/background.js: auto-apply loop (alarms, random delay, work hours, captcha/login stop, pause after 3 failures).
- extension/content.js: collect jobs, multi-step apply, strict success check.
- extension/sidepanel.*: Start/Pause, Profile & Answers, "Add jobs from this Naukri search page".
- The daily count now counts only real applications (status applied, IST day). Synced "saved" jobs no longer eat the limit.

## One-time setup
1. Backend: `cd backend`, `composer install` (vendor is already included), copy `.env.example` to `.env` and set DB values.
2. Database: if job_queue already exists run `mysql -u root -p jobpilot < backend/database/job_queue_update.sql` once.
   Fresh database: `mysql -u root -p jobpilot < backend/database/job_queue_table.sql`.
3. Start the API on your own PC only: `composer serve` (listens on 127.0.0.1:8000).
4. Get your token: POST http://localhost:8000/api/login with {"email","password"}, copy the `token` from the reply.
   Example: `curl -X POST http://localhost:8000/api/login -H "Content-Type: application/json" -d '{"email":"you@mail.com","password":"..."}'`
5. Extension: Chrome -> chrome://extensions -> Developer mode -> Load unpacked -> select the `extension` folder.
6. Log in to Naukri in the same Chrome. Open the side panel, paste the token, save.
7. Fill "Profile & Answers" (name, email, phone, and lines like `notice period = 30 days`, `expected ctc = 8`).

## Daily use
1. Open a Naukri search page, click "Add jobs from this Naukri search page".
2. Click "Start / Resume". It applies one job at a time with 10-30 s gaps, 9:00-21:00 IST, max 20 per portal (up to 80 total) a day.
3. If a question has no saved answer the job is skipped as `needs_review: <question>` (check job_queue.fail_reason), add that answer and re-queue.

## First days
- For a lower test cap, set DAILY_LIMIT in extension/config.js and MAX_DAILY_APPLICATIONS in backend/.env.
- Watch the first 3-5 applications. Naukri changes its page often; if "apply_button_not_found" or "not_confirmed" appears, tune SELECTORS in extension/config.js.

## Safety rules built in
- Hard cap 20 successful applications per portal and 80 per day (backend and extension enforce it).
- One job at a time, random delay, work hours only, your own logged-in browser, no passwords stored.
- Captcha or login page: everything stops until you press Resume.
- 3 real failures in a row: pause.
- Success is recorded only when Naukri really confirms it.
- Backend stays on 127.0.0.1. Never expose port 8000 to the internet.

## Not changed (on purpose)
Frontend, other portals (LinkedIn, Indeed, Glassdoor, Internshala only scrape/sync, no auto-apply yet).
