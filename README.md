# FRESHLOOP 🌿

**FRESHLOOP** is a smart food-management app that helps households — starting with students living alone or with roommates — reduce food waste. It tracks what is at home, follows expiry dates and reminds you before food goes bad.

This repository contains the **first version (MVP)**, built according to the project specification *“FRESHLOOP – אפיון מלא של האפליקציה”* (updated version following the lecturer's feedback, 1.11.2026, section 15).

Product requirements: **[PRD.md](PRD.md)** (Hebrew, 20.12.2026). How to work on the code (branches, tests, security review): **[CLAUDE.md](CLAUDE.md)**.

It is a mobile-first **Progressive Web App (PWA)**: it runs in any phone or desktop browser and can be installed to the phone's home screen. Interface languages: Hebrew (default, right-to-left) and English.

---

## MVP features (spec §15)

| # | Spec requirement | Where it lives |
|---|------------------|----------------|
| 1 | Registration & personal account (email + password) | `js/auth.js`, `js/views/auth.js` |
| 2 | Photograph / scan a supermarket receipt | `js/views/scan.js`, `js/ocr.js` (camera or gallery) |
| 3 | Recognise products and show them for user approval | `js/ocr.js` (Tesseract.js OCR, Hebrew + English) → `js/receipt-parser.js` → review screen. Items are added **only after the user confirms**. |
| 4 | Correct details & add products manually | Review screen (edit / remove / add rows) and the “Add” sheet |
| 5 | Enter expiry dates | On the review screen, when adding, or later from the item sheet |
| 6 | Inventory management & quantity updates | `js/inventory.js`, `js/views/inventory.js`, item sheet (`js/components.js`) |
| 7 | Mark products consumed or thrown away | Item sheet → *Consumed* / *Thrown away* / *Remove without saying* (reporting is optional, spec §6) |
| 8 | Expiry notifications | `js/notifications.js` — reminder **3 days before** a verified date asking how much is left; second notification **on the expiry day**, status becomes **“Needs check”**; items are **never deleted automatically** |
| 9 | Dashboard showing the inventory and items needing attention | `js/views/dashboard.js` |

Trust rules from the spec that are implemented:

- Dates entered by the user are shown as **“Verified date”**. The data model keeps a `dateSource` field so that later AI estimates (`estimated`) can never be shown as certain dates (spec §5).
- **“Use by”** vs **“Best before”** are distinguished, each with its own explanation. For “best before” the app explains it is about quality and that FRESHLOOP cannot confirm safety (spec §7).
- MVP reminders are based only on dates the user entered or confirmed (spec §7).
- Each user chooses whether to receive notifications (at sign-up and in Profile, spec §4).

### Not included (later stages, per spec §19)

AI recipe suggestions, the personal AI agent (text/voice), smart shopping list, shared household management, statistics & savings, Google / Apple / phone sign-in, AI shelf-life estimates, Arabic & Russian UI. The code is organised so these can be added later (for example, `i18n.js` takes new language blocks and `dateSource: 'estimated'` is reserved).

---

## AI assistant

An **AI assistant** screen (`#/assistant`, card on the home screen) answers questions about your own inventory — what to cook with what expires soon, what to use first, how to store food — using OpenAI from the backend (`POST /api/assistant`). Only product names, quantities and dates are sent; the API key stays on the server (`OPENAI_API_KEY`). Safety rules (use-by vs best-before), limits, rate limiting and the security review: [docs/assistant.md](docs/assistant.md) (Hebrew).

---

## Accessibility

The app follows Israeli Standard 5568 (WCAG AA): screen-reader names for every control, full keyboard use with a “Skip to main content” link and focus kept inside pop-up sheets, an **accessibility menu** (text size, high contrast, highlighted links, no animations) and an **accessibility statement** at `#/accessibility`. Every screen passes an axe-core audit with no violations. Details (in Hebrew): [docs/accessibility.md](docs/accessibility.md).

Before publishing to real users, fill in the accessibility coordinator's email or phone in `js/config/accessibility.js`.

---

## Run it locally

The repository has two parts: **`frontend/`** (the app) and **`backend/`** (the API, connected to a Neon Postgres database). See [docs/infrastructure.md](docs/infrastructure.md) (Hebrew) for the environments and deployment.

**Just the app** (works on its own, data stays in the browser). No installation or build step — Python 3 is pre-installed on macOS:

```bash
cd freshloop/frontend
python3 -m http.server 8000
```

Open **http://localhost:8000** in Chrome, Safari or Edge.

> Opening `index.html` directly (`file://`) will **not** work, because the app uses JavaScript modules. Always use a server.

**App + backend** (needs Node.js 20+ and a Neon connection string in `backend/.env`, see `backend/.env.example`):

```bash
cd freshloop/backend && npm install && node --env-file=.env src/server.js     # http://localhost:3000/api/health
cd freshloop/frontend && API_URL=http://localhost:3000 npm start              # http://localhost:8080
```

### Test it on your phone

Easiest: open the Railway link of the production frontend on your phone (see [docs/infrastructure.md](docs/infrastructure.md)). HTTPS is required for the camera page to work smoothly and for system notifications.

On the same Wi-Fi you can also open `http://<your-computer-IP>:8000`. Everything works except system notifications, which browsers only allow on HTTPS or localhost; in-app alerts still work.

To install it like an app: in Chrome (Android) use **⋮ → Add to Home screen**; in Safari (iPhone) use **Share → Add to Home Screen**. On iPhone, system notifications only work after it has been added to the Home Screen (iOS 16.4+).

---

## How to test

### Automated unit tests

With the server running, open **http://localhost:8000/tests/**. You should see **“71 passed, 0 failed”**. They cover:

- password hashing (SHA-256 test vectors)
- expiry status logic (fresh / expiring soon / needs check / no date)
- notification rules (3 days before, on the day, never twice, verified dates only)
- item validation
- receipt parsing for English and Hebrew receipts (prices, quantities, weights, totals, discounts, barcodes)
- that every Hebrew text has an English version
- colour contrast (WCAG AA): every text colour reaches 4.5:1 on its background and form borders reach 3:1. The colours are read from `css/styles.css`, so a colour that is too light fails the test. Details (in Hebrew): [docs/color-contrast.md](docs/color-contrast.md)
- accessibility menu settings (defaults, invalid stored values, the CSS class for each option)
- the server-status check (no backend, healthy, database problem, offline)

Server tests (Node.js 20+): `cd backend && npm test` (22 tests: health, missing tables, no database, no leaked error details, CORS, and the AI assistant: input limits, safety prompt, key never leaked, 403/413/415/429/502/503) and `cd frontend && npm test` (5 tests: runtime config, path safety, private files never served).

### Manual test script (≈5 minutes)

1. **Register** — open the app → *Sign up* → enter an email and an 8+ character password. You land on the dashboard.
2. **Scan a receipt** — tap the camera button → *Try a sample receipt*. The OCR engine reads a generated receipt (the first run downloads a few MB of language data, so it needs internet). You should see **8 items** and a total of ₪84.10.
   - Rename an item, delete one (🗑), add one with *Add product*.
   - Give one item a date **2 days from today**, one **today**, and leave some empty.
   - Tap *Add N to inventory*.
3. **Inventory** — items are sorted by urgency. Filter by *Expiring soon* / *Needs check* / *No date*; search by name.
4. **Notifications** — the bell shows a badge. In *Alerts* you see a reminder for the 2-day item and a “Needs check” notice for today's item.
5. **Update an item** — tap *Check product* → change *How much is left?* → *Save quantity*. Set it to 0 → you are asked whether it was consumed or thrown away.
6. **Finish an item** — *Consumed*, *Thrown away* or *Remove without saying*.
7. **Real receipt** — *Take a photo* (phone) or *Choose from gallery*. Flat receipt, good light. Fix anything the OCR got wrong before confirming.
8. **Settings** — in *Profile*, turn notifications off/on and switch between עברית / English. Log out and log back in: your data is still there.

---

## Publish to GitHub

1. Create an empty repository on GitHub named `freshloop` (no README, no .gitignore).
2. In a terminal inside this folder:

```bash
git init
git add .
git commit -m "FRESHLOOP MVP"
git branch -M main
git remote add origin https://github.com/<your-username>/freshloop.git
git push -u origin main
```

3. **Hosting:** the app and the API are deployed on **Railway**, with a production environment (from `main`) and a dev environment (from `dev`). Step-by-step setup (Hebrew): [docs/infrastructure.md](docs/infrastructure.md).

---

## Project structure

```
freshloop/
├── backend/                API server (Node + Neon Postgres), deployed on Railway
│   ├── src/app.js          Routes: GET /api/health (environment, commit, database check), POST /api/assistant, CORS
│   ├── src/assistant.js    AI assistant: input checks, prompt with the inventory and safety rules, OpenAI call, rate limit
│   ├── src/server.js       Starts the server, database connection pool
│   ├── test/               Server tests (node --test)
│   ├── railway.json        Railway build/start/health-check settings
│   └── .env.example        Variables the backend needs
├── db/schema.sql           Database tables (run once on each Neon branch)
├── docs/                   Feature documentation (Hebrew)
└── frontend/               The app, deployed on Railway
    ├── server.js           Static server + /config.js (which backend belongs to this environment)
    ├── railway.json        Railway build/start/health-check settings
    ├── index.html              App shell (top bar, main view, bottom navigation)
    ├── manifest.webmanifest    PWA manifest (install to home screen)
    ├── sw.js                   Service worker: offline cache + notification clicks
    ├── css/styles.css          All styles (mobile-first, RTL/LTR aware)
    ├── icons/icon.svg          App icon
    ├── js/
    │   ├── app.js              Router, navigation, periodic expiry checks
    │   ├── storage.js          Local database (localStorage), per user
    │   ├── auth.js             Register / login / logout, password hashing
    │   ├── sha256.js           SHA-256 implementation
    │   ├── inventory.js        Inventory CRUD, consumed/thrown history, receipts log
    │   ├── dates.js            Expiry status logic (3-day window, “Needs check”)
    │   ├── notifications.js    Expiry reminders (in-app + system notifications)
    │   ├── ocr.js              Receipt image → text (Tesseract.js), sample receipt
    │   ├── receipt-parser.js   Receipt text → items (name, quantity, price)
    │   ├── components.js       Item cards, badges, item & add sheets
    │   ├── ui.js               Toasts, bottom sheets (focus kept inside), helpers
    │   ├── icons.js            Inline SVG icons
    │   ├── i18n.js             Hebrew & English text
    │   ├── a11y.js             Accessibility menu, display settings, screen-reader announcements
    │   ├── server-status.js    Environment + backend/database status (Profile screen)
    │   ├── assistant.js        Sends a question + the inventory to the AI assistant
    │   ├── config/accessibility.js  Accessibility coordinator contact & statement date
    │   └── views/              Screens: auth, dashboard, inventory, scan, alerts, profile, accessibility statement, AI assistant
    └── tests/                  Browser unit tests (open /tests/) + server.test.js
```

**Tech:** HTML, CSS and plain JavaScript (ES modules) — no framework or build step. OCR: [Tesseract.js](https://github.com/naptha/tesseract.js) 5.1.1, loaded from a CDN when a scan starts. Font: Rubik (Google Fonts).

---

## Data & limitations (MVP)

- **Data is stored in the browser** (`localStorage`) on the device where it is used, separately for each account. There is no server yet, so data does not sync between devices, and clearing browser data deletes it. Passwords are stored as salted, iterated SHA-256 hashes, never as plain text. A real backend (for example Firebase or Supabase) is the natural next step before the pilot and before shared households.
- **Notifications** are checked when the app opens, every minute while it is open, and when it comes back to the foreground. Push notifications while the app is fully closed need a push server — planned together with the backend.
- **OCR** runs on the device. Accuracy depends on photo quality and receipt layout, which is why every item is reviewed before it is added.
- **Pilot metrics (spec §18):** each confirmed scan stores its review time and how many recognised items were kept, edited or removed. This supports measuring *“receipt confirmation time ≤ 2 minutes”* and *“≥ 85 % recognition accuracy before manual correction”*.
