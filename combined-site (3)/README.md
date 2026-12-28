# Building Monitoring Dashboard

One Netlify site with several pages, sharing one GitHub repository:

- `index.html` : Overview of everything that needs attention (condensation risk, AC out of service, fans in alarm or on watch)
- `condensation.html` : Air Conditioning Monitor (temperature, RH, dew point, wet bulb, AC status and tag)
- `hvac.html` : Fan Monitor (fresh air, exhaust, supply, jet fan, pressurization, smoke extraction). Grouped by fan type with search and filters.
- `pumps.html` : Pump Monitor (fire, domestic water, sewage and sump, pool and water features). Fire pumps get a weekly test-run check, sump pumps log the sump level.
- `elevators.html` : Elevator Monitor (6 passenger and 1 service elevator): service status, mode, machine room temperature.
- `plan.html`, `plan.js` : Asset plan page. Connects your asset rolling plan (upload CSV, Excel or JSON, or fetch from a web address), matches rows to equipment by tag, shows overdue and due items on the Overview and on each equipment card.
- `equipment.js` : the equipment list (177 fans, 56 pumps, 7 elevators) taken from your Equipment List spreadsheet, sheet "Equipment Details"
- `equip-rules.js`, `equip-monitor.js` : status rules and the shared page engine for pumps and elevators
- `report.js` : the Summary report, Email report and PDF report with analysis on the Overview page (shift, technician, findings, sign-off, print)

The team PIN and the technician roster are shared by all pages: add a technician once and they appear in every monitor.

## Setup (new site)
1. Create a GitHub repository and upload this folder's files, keeping the folder structure.
2. Create a branch named `data` (or reuse your existing data branch).
3. Create a fine-grained token: Repository access = **Only select repositories** (choose this repo), Permissions > Repository > **Contents: Read and write**.
4. In Netlify: Add new site > Import from GitHub > pick the repo (publish directory `public`, functions `netlify/functions`, already set in netlify.toml).
5. Site configuration > Environment variables: `GITHUB_TOKEN`, `GITHUB_REPO` (owner/repo), `GITHUB_BRANCH` (exact data branch name), `TEAM_PIN`.
6. Deploy > Clear cache and deploy site.

## Upgrading your existing condensation site
Your readings stay where they are (`data/db.json`). Replace these in GitHub on the deployed branch:
`public/index.html`, `public/condensation.html`, `public/hvac.html`, `public/pumps.html`, `public/elevators.html`, `public/equipment.js`, `public/equip-rules.js`, `public/equip-monitor.js`, `public/plan.html`, `public/plan.js`, `netlify/functions/equipment.json`, `public/demo.js`, `public/report.js`, `netlify/functions/api.js`.
Fan data is created automatically as `data/hvac.json`. Pump and elevator readings are created as `data/pumps.json` and `data/elevators.json` on the first reading. Keep `GITHUB_BRANCH` unchanged.

## Loading the equipment list
- Pumps and elevators: nothing to do. The units come from `equipment.js`, and the server stores only the readings.
- Fans: open the Fan monitor once and choose **Load equipment list**. It adds every fan from the spreadsheet to your saved fan data. It skips tags that already exist, so it is safe to press twice. Your current fan units and readings stay as they are.
- To change the equipment list later, edit the spreadsheet and ask for a refreshed `equipment.js`.

## Email report and PDF report with AI analysis
The Overview menu bar has two buttons on the far right:
- **Email report** : opens the Summary report and the email (To plus additional addresses, remembered). Uses the saved addresses straight away, otherwise it asks for one.
- **PDF report (AI analysis)** : writes an analysis, then opens the print window. Choose **Save as PDF**.
The analysis is written by an AI service through your Netlify function. Pick one provider and add its variables in Netlify, then redeploy:

- **Groq (fast, free tier):** `GROQ_API_KEY` (key from console.groq.com). Default model `llama-3.3-70b-versatile`.
- **Anthropic (Claude):** `ANTHROPIC_API_KEY`. Default model `claude-sonnet-5-5`.
- **Any OpenAI-compatible service:** `AI_PROVIDER=openai`, `AI_API_KEY`, and optionally `AI_BASE_URL` (default `https://api.openai.com/v1`).
- Optional: `AI_PROVIDER` (`groq`, `anthropic` or `openai`) to force a provider, and `ANALYSIS_MODEL` to choose a model.

The report text (readings, tags, findings) is sent to the provider you choose when you press the button. Without a key, or in demo mode, the report gets an automatic analysis written from the report rules, and it says so in the report.

## Connecting the asset rolling plan
Open **Asset plan** and upload the plan (CSV, Excel or JSON). Columns are matched for you (Tag, Description, Planned work, Year, Due date, Cost, Status). If your plan has one column per year (2026, 2027, ...), tick "Years are columns". Rows match equipment when the plan tag equals the equipment tag. Download the **asset register** from the same page and use its `tag` column in your plan to make the match.

To let the plan app talk to this site directly, set these in Netlify and redeploy:
- `ASSET_API_KEY` : a long random key. The plan app sends it in the header `x-api-key`.
- `PLAN_ORIGIN` : the plan app's web address, for example `https://arassetrollingplan.netlify.app`, so its pages may call this API from a browser.
Then the plan app can read the register (`GET /.netlify/functions/api?kind=assets`, add `&format=csv` for CSV) and push the plan (`POST` with `{"kind":"plan","action":"setPlan","rows":[{"tag","action","year","due","cost","status"}]}`). The key only opens the register and the plan, never the readings. The plan is saved as `data/plan.json`.
Upgrade note: also upload `netlify/functions/equipment.json` (the server needs it for the register).

## Adding equipment
Pumps and Elevators have an **Add equipment** card (type, tag, area, brand, rating). Added units are saved with the readings (`extra` in `data/pumps.json` and `data/elevators.json`) and appear in the Overview and reports. Only added units can be deleted. For fans, use **Add fan unit** on the Fan monitor.

## Things to check in the spreadsheet
- Eight fan tags (KEF-W-LZ-01/02, TEF-E-HZ-01A/02A/01B/02B, KEF-S-HZ-01B/02B) appear twice in the list, and one jacuzzi pump name appears twice. The second one is shown as, for example, `KEF-W-LZ-01 [#66]` with a "Check" note. Check the nameplates.
- Pump item 41 is listed as SP-7-2, the same tag as item 42. It is shown as SP-7-1 with a "Check" note.
- Pool and jacuzzi pumps have no tag in the list, so their description is used as the tag.
- Jet fans, smoke extraction fans, pressurization fans and some small exhaust fans have no tag in the list. Tags were generated (JF-B3-01, SEF-1, SPF-1, RXF-01 and so on). Rename them if you use other tags.

## Notes
- With no server (for example opening the files directly), pages run in demo mode with sample data stored only in that browser.
- Overview refreshes every minute. "No recent reading" means nothing logged in 24 hours.
- Pump motor temperature limits are 70 °C (watch) and 85 °C (alarm). Elevator machine room limits are 35 °C and 40 °C. They are set at the top of `equip-rules.js`.
- Alarm limits for fans (CO 25/50 ppm, temperature 35/40 °C by default) are set on the Fan monitor page.

## Automatic email (PDF report by Gmail)

The server can email the Summary report as a PDF on a schedule, with nobody at the dashboard. You set it up once in Netlify, then choose the times in the dashboard.

1. **Make a Google App password** for the Gmail account that will send the mail. In your Google account turn on 2-step verification, then open Security, App passwords, create one (name it "Building monitor") and copy the 16 letters.
2. **In Netlify** (Site configuration, Environment variables) add:
   - `GMAIL_USER` = the Gmail address that sends the report
   - `GMAIL_APP_PASSWORD` = the 16-letter App password
   - Optional: `MAIL_FROM_NAME` (the sender name) and `REPORT_TZ` (default `Asia/Manila`)
3. **Redeploy** the site. Netlify installs the packages listed in `package.json` (in the top folder of the repo) by itself, so upload that file too.
4. **In the dashboard** open Overview, press Email report, enter the To and Additional emails, tick **Send automatically**, type the times (for example `06:00, 14:00, 22:00`) and press **Save automatic email**. Press **Send test now** to try it; the "Last run" line shows the result.

How it works: a Netlify scheduled function wakes every 15 minutes, and when a time you set has just passed it sends the report once. The settings are kept in `data/mail.json` on your data branch. The PDF is made on the server from your saved data, so it looks the same as the on-screen report. The shift is named from the time of day (06:00 to 14:00 First, 14:00 to 22:00 Second, otherwise Third) and "Prepared by" says "Automatic report".

## Starting data (data/db.json)

`data/db.json` holds the 53 locations and the latest reading of each, taken from the Condensation Monitor report printed on 27 Dec 2026 (each reading keeps its technician, shift, AC tag and AC status). Use it only when the Air Conditioning Monitor has no data. It does not contain older readings, because the report only shows the latest reading per location.

1. In GitHub open the branch the site reads from (the same name as `GITHUB_BRANCH`, for example `data-from-main`).
2. Add file, Upload files, and drop in the `data` folder (or just `db.json` inside a folder named `data`). Commit.
3. Reload the site. If you already have readings in `data/db.json` on that branch, do not upload this file over it, because it replaces the whole file.
