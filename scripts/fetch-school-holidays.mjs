/**
 * Refresh Pembrokeshire term-holiday dates -> src/data/schoolHolidays.js
 *
 *   node scripts/fetch-school-holidays.mjs            # parse + rewrite the module
 *   node scripts/fetch-school-holidays.mjs --dry-run  # parse + print, write nothing
 *
 * Source: Pembrokeshire College academic calendar
 *   https://www.pembrokeshire.ac.uk/the-college/calendar/
 * (The county council's school-term page has no machine-readable feed and blocks
 * automated fetches; the college calendar is reachable and lists clean
 * "Students Finish / Students Start" boundaries.)
 *
 * NOTE — college vs school: Pembrokeshire College (16+ FE) half-terms, Christmas and
 * Easter closely track the county SCHOOL calendar, but the COLLEGE summer term ends in
 * LATE JUNE whereas schools run to mid/late July. Treat the summer range as the college's;
 * if you want the true school summer, extend `to` by ~3 weeks (verify on the council page).
 *
 * Holiday ranges are the gaps the COLLEGE is closed to students: each "…Finish" date's
 * NEXT day through the day BEFORE the following "…Start". Single INSET / results / bank
 * days are intentionally ignored (bank holidays already carry their own flag).
 *
 * Safety: if the fetch fails or fewer than 3 ranges parse, it EXITS NON-ZERO WITHOUT
 * touching schoolHolidays.js — a bad scrape must never blank live data. The scheduled
 * `refresh-data` workflow opens a PR with the diff for human review before publishing.
 */
import { writeFile, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const SRC = "https://www.pembrokeshire.ac.uk/the-college/calendar/";
const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, "../src/data/schoolHolidays.js");
const DRY = process.argv.includes("--dry-run");

const MONTHS = { jan:1, feb:2, mar:3, apr:4, may:5, jun:6, jul:7, aug:8, sep:9, sept:9, oct:10, nov:11, dec:12 };
const pad = (n) => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const addDays = (isoStr, n) => { const dt = new Date(isoStr + "T00:00:00Z"); dt.setUTCDate(dt.getUTCDate() + n); return dt.toISOString().slice(0, 10); };
const nameFor = (m) => ({ 10: "October half term", 12: "Christmas holidays", 2: "February half term",
  3: "Easter holidays", 4: "Easter holidays", 5: "May half term", 6: "Summer holidays", 7: "Summer holidays" }[m] || "School holiday");

async function fetchPage() {
  const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 25000);
    const res = await fetch(SRC, { headers: { "user-agent": ua, accept: "text/html" }, signal: ctrl.signal });
    clearTimeout(t);
    if (res.ok) return await res.text();
  } catch { /* fall through */ }
  return null;
}

/** Walk the page in order, tracking the current term's year, collecting finish/start events. */
function parseEvents(html) {
  const flat = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  // Tokenise on term headers AND date bullets, preserving order. The label is LAZY and
  // bounded by a lookahead to the next bullet / term header / end, so it never swallows
  // the following bullet's "weekday + date" (which would desync finish→start pairing).
  const WD = "(?:Mon|Tue|Tues|Wed|Weds|Thur|Thurs|Thu|Fri|Sat|Sun)[a-z]*";
  const tokenRx = new RegExp(
    `((?:Autumn|Spring|Summer)\\s+Term\\s+(\\d{4}))` +
    `|(${WD}\\s+(\\d{1,2})\\s+([A-Za-z]{3,4})\\.?\\s*[-–—]\\s*(.*?)(?=\\s+${WD}\\s+\\d|\\s+(?:Autumn|Spring|Summer)\\s+Term\\s+\\d{4}|$))`,
    "g");
  const events = [];
  let year = null, m;
  while ((m = tokenRx.exec(flat))) {
    if (m[1]) { year = Number(m[2]); continue; }
    if (!year) continue;
    const mon = MONTHS[m[5].toLowerCase()];
    if (!mon) continue;
    const label = m[6].trim();
    let type = null;
    if (/finish/i.test(label)) type = "finish";
    else if (/start|first day/i.test(label)) type = "start";
    else continue; // ignore inset / results / bank-holiday singles
    events.push({ date: iso(year, mon, Number(m[4])), type, label: label.replace(/\s+/g, " ") });
  }
  // Sort + de-dup by date+type (the page repeats some bullets).
  const seen = new Set();
  return events
    .filter((e) => (seen.has(e.date + e.type) ? false : seen.add(e.date + e.type)))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Pair each "finish" with the next "start" -> closed range [finish+1, start-1]. */
function rangesFromEvents(events) {
  const out = [];
  for (let i = 0; i < events.length; i++) {
    if (events[i].type !== "finish") continue;
    const next = events.find((e, j) => j > i && e.type === "start" && e.date > events[i].date);
    if (!next) continue;
    const from = addDays(events[i].date, 1), to = addDays(next.date, -1);
    if (from > to) continue;
    out.push({ name: nameFor(Number(from.slice(5, 7))), from, to });
  }
  const seen = new Set();
  return out.filter((r) => (seen.has(r.from) ? false : seen.add(r.from)));
}

const html = await fetchPage();
if (!html) { console.error("FETCH FAILED — college calendar unreachable. Leaving schoolHolidays.js untouched."); process.exit(2); }
const cutoff = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10); // drop ranges that ended > 60d ago
const ranges = rangesFromEvents(parseEvents(html)).filter((r) => r.to >= cutoff);
if (ranges.length < 3) { console.error(`Only ${ranges.length} range(s) parsed — layout likely changed. Leaving schoolHolidays.js untouched.`); process.exit(3); }

console.log(`Parsed ${ranges.length} school-holiday ranges:`);
for (const r of ranges) console.log(`  ${r.from} … ${r.to}  ${r.name}`);
if (DRY) { console.log("\n--dry-run: not writing."); process.exit(0); }

const header = (await readFile(OUT, "utf8")).split("export const SCHOOL_HOLIDAYS")[0];
const body = ranges.map((r) => `  { name: ${JSON.stringify(r.name)}, from: ${JSON.stringify(r.from)}, to: ${JSON.stringify(r.to)} },`).join("\n");
await writeFile(OUT, `${header}export const SCHOOL_HOLIDAYS = [\n${body}\n];\n`, "utf8");
console.log(`\nWrote ${ranges.length} ranges -> ${OUT}  (REVIEW: college dates; verify summer against the council school calendar).`);
