# Haverfordwest Mosque — Prayer Timetable

A free, **static HTML website** (no server required — hosts anywhere for free) that **automatically generates** the mosque's monthly and
full-year prayer timetables in the same style as the printed archive posters, ready to
**view online, share, download and print as A4 PDFs**.

- **Begin times** (Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha) are calculated
  astronomically for Haverfordwest using the convention reverse-engineered from the
  mosque's own past timetables (Fajr/Isha **15°**, Asr **Standard**). See
  [`CALIBRATION.md`](CALIBRATION.md).
- **Jamat (congregation) times** follow mosque rules (seasonal monthly schedules)
  derived from the archive, and any individual day can be **manually overridden**.
- **Summer persistent twilight** is handled automatically (Isha "After Adhan", second
  Jamat one hour after Maghrib), matching the posters.

## Run locally

```bash
npm install
npm run dev        # open http://localhost:5173
```

## Build a static site (free to host)

```bash
npm run build      # outputs ./dist  (plain static files, no server needed)
```

Host the built site anywhere free:
- **Netlify / Cloudflare Pages** — drag the **contents** of the `dist` folder
  (i.e. `index.html` plus the `assets/`, `img/` folders and `manifest.webmanifest`) into the
  deploy zone — **not** the `dist` folder itself, or the site serves at `/dist/` and assets
  break. (Or use "Deploy manually" and select the `dist` folder.) No git required.
- **GitHub Pages** — push this folder to a GitHub repo; the included
  [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds and publishes
  automatically on every push (enable Pages → "GitHub Actions" in repo settings).

## Using the site

- **Month / Full year** toggle, with month + year pickers (any year, past or future).
- **Download / Print PDF** uses the browser's print dialog → "Save as PDF". The poster
  is sized to exactly **A4 portrait** at full print resolution (vector text — sharp at
  any zoom). Full-year view prints one month per page.
- **Share** copies a link to the current month (e.g. `?year=2026&month=3`).
- **Click any day** to override its times for that date only.
- **⋯ menu**: set the Hijri moon-sighting offset (±days), and **export/import** your
  edits as a JSON file so they can be saved or shared between devices.

## Editing the rules

Everything is configured in [`src/lib/prayerEngine.js`](src/lib/prayerEngine.js) →
`DEFAULT_CONFIG`:

- `calculation` — Fajr/Isha angle, Asr method.
- `summerIsha.windows` — the persistent-twilight Maghrib-offset schedule.
- `jamat` — per-prayer monthly Jamat schedules.
- `branding` — mosque name, contact details, website, `jummahDefault` (1:30 PM policy)
  and `jummahDurationMin` (≈35 min khutbah+prayer, used to step Jummah earlier before an
  early ‘Asr — see JAMAT-RULES.md §9).
- `flagDefs` / `dayFlags` — day highlights. **Bank holidays** (England & Wales, from
  `src/data/bankHolidays.js`) and **Pembrokeshire school holidays**
  (`src/data/schoolHolidays.js`) are applied automatically; **UK clock-change days**
  (last Sun Mar/Oct) appear in the events band.

Day-level overrides made in the browser are stored locally; use **Export edits** to save
them and commit the JSON if you want them shared with everyone.

## Refreshing the holiday data

```bash
npm run fetch-holidays          # England & Wales bank holidays -> src/data/bankHolidays.js (official gov.uk feed)
npm run fetch-school-holidays   # Pembrokeshire term holidays -> src/data/schoolHolidays.js (scraped from the college calendar)
```

Bank holidays come from the authoritative `gov.uk/bank-holidays.json` feed (safe to run
unattended). School holidays are derived from the **Pembrokeshire College academic
calendar** (`pembrokeshire.ac.uk/the-college/calendar/`) — the county council's
school-term page has no machine-readable feed and blocks automated fetches. College
half-terms / Christmas / Easter track the school calendar closely; the **college summer
term ends in late June** while schools run later, so verify/extend the summer range.
The scheduled `refresh-data` workflow re-runs both monthly and opens a **pull request**
for review rather than publishing scraped dates blindly (and never blanks live data on a
failed scrape).

## Project layout

```
src/lib/prayerEngine.js   calculation + jamat engine (shared by app & scripts)
src/lib/hijri.js          Islamic date conversion (built-in Umm al-Qura calendar)
src/components/           PrayerTable (the A4 poster), DayEditor
src/App.tsx               navigation, views, PDF/print, sharing
scripts/                  extract.py / normalize.py / calibrate.mjs / verify.mjs
data/                     ground-truth extracted from the archive spreadsheet
```

## Verifying accuracy

```bash
npm run verify    # compares the engine against the archive (median error 1 min)
npm run audit     # Jamat sanity test — enforces all rules in JAMAT-RULES.md (exit 1 on failure)
npm run calibrate # re-derives the calculation convention from the data
npm run export-csv # writes a 2-year CSV of all begin + Jamat times to samples/
```

## Documentation
- [`JAMAT-RULES.md`](JAMAT-RULES.md) — the Jamat (congregation) rule set + the runnable sanity test.
- [`CALIBRATION.md`](CALIBRATION.md) — how the astronomical begin times were derived/validated.
- [`DESIGN-SPEC.md`](DESIGN-SPEC.md) — the visual system (seasonal themes, layout, Ramadan).
