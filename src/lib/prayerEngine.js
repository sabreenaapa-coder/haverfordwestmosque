// Prayer-time engine for Haverfordwest Mosque.
// Begin times use `adhan` with the convention reverse-engineered from the mosque's
// own archive timetables (see CALIBRATION.md): Fajr/Isha 15°, Asr Standard.
// Jamat (congregation) times are a configurable, data-derived rules layer.
//
// Pure ESM JS (JSDoc-typed) so it runs unchanged in Node verification scripts
// and in the Vite/React app.
import * as adhan from "adhan";
import { DateTime } from "luxon";
import { BANK_HOLIDAYS } from "../data/bankHolidays.js";
import { SCHOOL_HOLIDAYS } from "../data/schoolHolidays.js";
import { toHijri } from "./hijri.js";

export const LOCATION = {
  name: "Haverfordwest",
  region: "Pembrokeshire",
  latitude: 51.8014,
  longitude: -4.9709,
  timezone: "Europe/London",
};

/** Default, data-calibrated configuration. Everything here is editable per year. */
export const DEFAULT_CONFIG = {
  location: LOCATION,
  calculation: {
    fajrAngle: 15,
    ishaAngle: 15,
    madhab: "shafi", // "shafi" (Standard) | "hanafi"
  },
  // Summer Isha is a mosque administrative decision (persistent twilight), not an
  // angle. Within these windows Isha = Maghrib + maghribOffset (the rest of the year
  // Isha is the 15° angle). `twoJamats` marks the persistent-twilight period where a
  // second Isha jamat is held one hour after Maghrib. Seeded from the 2025/26 archive;
  // fully editable, and any day can be overridden.
  summerIsha: {
    fajrEarliestFloor: "02:45", // never earlier than this in deep summer
    windows: [
      { from: "04-01", to: "04-30", maghribOffset: 60 },
      { from: "05-01", to: "05-22", maghribOffset: 75 },
      { from: "05-23", to: "07-24", maghribOffset: 30, twoJamats: true },
      { from: "07-25", to: "09-30", maghribOffset: 60 },
    ],
  },
  // ---- Isha Jamat model (EXPERIMENTAL, branch: unified-isha-formula) ----------
  // "resolver" = historic attractor + stability resolver (the validated default).
  // "unified"  = the Unified Formula:
  //      Final = max(ceilGrid(Begins), min(Attractor, ceilGrid(Begins + MaxDelay)))
  //   where MaxDelay is a burden ceiling that shrinks as Isha Begins gets later, so
  //   late-spring/summer naturally collapse to "After Adhaan" (Final == ceilGrid(Begins)).
  ishaModel: "resolver",
  ishaBurden: {
    // Absolute backstop on Isha-Jamat delay after Begins. A TIGHT cap (e.g. 75) would
    // bind in autumn (begins+cap moves daily -> churn) and fight the held attractor, so
    // this is set as a never-bind safety net; the real ≤23:00 limit is R4, and the
    // spring/summer "After Adhaan" comes from the attractor + the begins-overtake collapse.
    hardCapMin: 180,
    // Allowed delay (minutes) as a function of Isha BEGINS time. First matching row wins.
    steps: [
      { upto: "18:30", maxDelay: 60 },
      { upto: "19:30", maxDelay: 50 },
      { upto: "20:00", maxDelay: 45 },
      { upto: "20:30", maxDelay: 35 },
      { upto: "21:00", maxDelay: 25 },
      { upto: "21:30", maxDelay: 15 },
      { upto: "99:99", maxDelay: 0 },   // very late Begins -> After Adhaan
    ],
  },
  // During Ramadan only, Fajr Jamat = Fajr Begins + this many minutes (time to reach
  // the mosque after suhoor). Outside Ramadan, the held seasonal jamat.fajr is used.
  ramadanFajrOffsetMin: 20,
  // Jamat (congregation) rules — mosque policy, seeded from the archive timetables.
  // Each prayer has one rule. Kinds:
  //   {kind:"monthly", byMonth:{1:"06:40", ...}}  fixed clock time per Gregorian month
  //   {kind:"offset",  base:"maghrib", minutes:0}  begin time + offset (e.g. Maghrib at adhan)
  // Fajr/Asr/Isha Jamat are set seasonally by the mosque (not derived from the begin
  // time); Dhuhr is a near-fixed clock time; Maghrib is prayed at the adhan.
  jamat: {
    // Outside Ramadan, Fajr Jamat is a held seasonal clock time (archive-derived).
    // DURING RAMADAN it becomes an exact Begins + `ramadanFajrOffsetMin` (20) so people have
    // time to reach the mosque after suhoor — applied per Ramadan day in buildDay.
    fajr: { kind: "monthly", byMonth: { 1: "06:40", 2: "06:30", 3: "06:15", 4: "05:40", 5: "04:50", 6: "04:30", 7: "04:50", 8: "05:30", 9: "06:15", 10: "06:35", 11: "06:30", 12: "06:40" } },
    // R10 — Dhuhr fixed at 13:30 all year (policy). Routed through the safety resolver
    // so R1/R2 still win on the rare deep-winter day when Asr begins early (Safety > Policy).
    dhuhr: { kind: "monthly", byMonth: { 1: "13:30", 2: "13:30", 3: "13:30", 4: "13:30", 5: "13:30", 6: "13:30", 7: "13:30", 8: "13:30", 9: "13:30", 10: "13:30", 11: "13:30", 12: "13:30" } },
    asr: { kind: "monthly", byMonth: { 1: "14:45", 2: "16:00", 3: "18:00", 4: "18:40", 5: "18:45", 6: "18:45", 7: "18:45", 8: "18:45", 9: "18:15", 10: "17:05", 11: "15:15", 12: "14:45" } },
    maghrib: { kind: "offset", base: "maghrib", minutes: 0 },
    // Numeric = a held clock time; "After Adhaan" = pray at the adhan (a real historical
    // policy value, confirmed by T0 for the late-spring/summer months). See T0-ISHA-VALIDATION.md.
    isha: { kind: "monthly", byMonth: { 1: "18:45", 2: "20:00", 3: "21:15", 4: "After Adhaan", 5: "22:30", 6: "After Adhaan", 7: "After Adhaan", 8: "After Adhaan", 9: "21:00", 10: "20:30", 11: "18:45", 12: "18:45" } },
  },
  // Per-day manual overrides keyed by ISO date -> { fajr:"HH:MM", fajrJamat:"HH:MM", ... }
  overrides: {},
  branding: {
    name: "Haverfordwest Mosque",
    addressLine: "1 Cherry Grove, Haverfordwest, Pembrokeshire, SA61 2NZ",
    phones: ["07595998350", "01437 765791"],
    email: "info@haverfordwestmosque.org.uk",
    website: "www.haverfordwestmosque.org.uk",
    jummahLabel: "Jummah Khutbah",
    // Jummah khutbah START is policy 13:30, UNLESS that would leave < jummahDurationMin
    // before ‘Asr begins (khutbah + prayer ≈ 35 min must finish before ‘Asr) — then it
    // steps earlier on the 5-minute grid (see computeJummah). One value per poster/month.
    jummahDefault: "13:30",
    jummahDurationMin: 35,
  },
  // Day flags are mapped to visual cues (a coloured dot + optional row tint + a legend
  // entry) — the code letters are NEVER printed literally. `"` is handled separately as
  // a ditto/continuation in the grid. Add/rename freely; assign codes to dates below.
  // BH (Bank Holiday) and SH (School Holiday) are applied automatically in buildDay from
  // the data modules (England & Wales bank holidays + Pembrokeshire school holidays);
  // H/M remain available for ad-hoc manual flags via `dayFlags`.
  flagDefs: {
    BH: { label: "Bank Holiday", color: "#e0902f", tintRow: true },
    SH: { label: "School Holiday", color: "#3a8fb0", tintRow: false },
    H: { label: "Holiday", color: "#e0902f", tintRow: true },
    M: { label: "Sunnah fast", color: "#3f9d57", tintRow: false },
  },
  // Per-day MANUAL flags: { "2026-06-10": ["M"], ... }. Bank/school holidays are added
  // automatically (see above), so this is only for one-off local additions.
  dayFlags: {},
  // Notable Islamic dates, keyed "hijriMonth-hijriDay". Any that fall in the displayed
  // Gregorian month are shown in the sub-header band above the grid.
  notableDates: {
    "1-1": "Islamic New Year",
    "1-10": "Day of Ashura",
    "3-12": "Mawlid an-Nabi ﷺ",
    "7-27": "Isra & Mi‘raj",
    "8-15": "Laylat al-Bara’ah",
    "9-1": "1st of Ramadan",
    "10-1": "Eid al-Fitr",
    "12-9": "Day of ‘Arafah",
    "12-10": "Eid al-Adha",
  },
  // Monthly Reflection — short, verified (sahih) hadith, one per Gregorian month + Ramadan.
  // Sourced from sunnah.com references; keep quotes ≤ ~12 words.
  reflections: {
    1: { q: "Cleanliness is half of faith.", src: "Sahih Muslim 223" },
    2: { q: "Truthfulness leads to righteousness.", src: "Sahih al-Bukhari 6094" },
    3: { q: "Smiling at your brother is charity.", src: "Jami‘ at-Tirmidhi 1956" },
    4: { q: "Make things easy and do not make them difficult.", src: "Sahih al-Bukhari 6125" },
    5: { q: "A good word is charity.", src: "Sahih al-Bukhari 2989" },
    6: { q: "Allah is gentle and loves gentleness.", src: "Sahih al-Bukhari 6927" },
    7: { q: "The best of you are those with the best manners.", src: "Sahih al-Bukhari 6029" },
    8: { q: "The strong believer is better and more beloved to Allah.", src: "Sahih Muslim 2664" },
    9: { q: "The merciful are shown mercy by the Most Merciful.", src: "Sunan Abi Dawud 4941" },
    10: { q: "The most beloved deeds to Allah are those done consistently.", src: "Sahih al-Bukhari 6464" },
    11: { q: "He who does not thank people does not thank Allah.", src: "Sunan Abi Dawud 4811" },
    12: { q: "Modesty is part of faith.", src: "Sahih al-Bukhari 24" },
    ramadan: { q: "Fasting is a shield.", src: "Sahih al-Bukhari 1894" },
  },
};

const MADHAB = (m) => (m === "hanafi" ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi);

const pad = (n) => String(n).padStart(2, "0");
const toMin = (s) => { if (!s) return null; const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const fromMin = (m) => `${pad(Math.floor(((m % 1440) + 1440) % 1440 / 60))}:${pad((((m % 60) + 60) % 60))}`;
// Minutes-since-midnight -> "1:30 PM" (poster style, no leading zero on the hour).
const to12h = (m) => { const mm = ((m % 1440) + 1440) % 1440, h = Math.floor(mm / 60); return `${((h + 11) % 12) + 1}:${pad(mm % 60)} ${h < 12 ? "AM" : "PM"}`; };

/** Format an adhan JS Date into "HH:MM" in the configured timezone. */
function fmt(date, tz) {
  if (!date || isNaN(date)) return null;
  const dt = DateTime.fromJSDate(date, { zone: tz });
  return `${pad(dt.hour)}:${pad(dt.minute)}`;
}

/** Solar declination (deg) for a date — used to detect persistent twilight. */
function solarDeclination(year, month, day) {
  const d = DateTime.utc(year, month, day, 12);
  const N = d.ordinal; // day of year
  // Cooper's approximation (±0.3° — ample for boundary detection)
  return 23.44 * Math.sin((2 * Math.PI / 365) * (N - 81));
}

/** Lowest solar depression (deg, positive = below horizon) reached that night. */
function maxNightDepression(year, month, day, lat) {
  const dec = solarDeclination(year, month, day);
  return 90 - Math.abs(lat + dec); // depression at lower culmination
}

/**
 * Begin times for one day. Returns { fajr, sunrise, dhuhr, asr, maghrib, isha,
 * ishaPersistentTwilight }.
 */
export function computeBeginTimes(year, month, day, config = DEFAULT_CONFIG) {
  const { latitude, longitude, timezone } = config.location;
  const coords = new adhan.Coordinates(latitude, longitude);
  const params = new adhan.CalculationParameters(
    "Custom", config.calculation.fajrAngle, config.calculation.ishaAngle
  );
  params.madhab = MADHAB(config.calculation.madhab);
  params.highLatitudeRule = adhan.HighLatitudeRule.TwilightAngle;

  const noonUTC = new Date(Date.UTC(year, month - 1, day, 12));
  const pt = new adhan.PrayerTimes(coords, noonUTC, params);

  const out = {
    fajr: fmt(pt.fajr, timezone),
    sunrise: fmt(pt.sunrise, timezone),
    dhuhr: fmt(pt.dhuhr, timezone),
    asr: fmt(pt.asr, timezone),
    maghrib: fmt(pt.maghrib, timezone),
    isha: fmt(pt.isha, timezone),
    ishaPersistentTwilight: false,
  };

  // Summer Isha: within a configured window use Maghrib + offset (mosque policy).
  const si = config.summerIsha;
  const win = (si?.windows || []).find((w) => inMD(month, day, w.from, w.to));
  if (win) {
    out.isha = fromMin(toMin(out.maghrib) + win.maghribOffset);
    out.ishaPersistentTwilight = !!win.twoJamats;
  }
  // Floor Fajr in deep summer when the angle is unreachable.
  const depth = maxNightDepression(year, month, day, latitude);
  if (depth < config.calculation.fajrAngle && si?.fajrEarliestFloor) {
    const floor = toMin(si.fajrEarliestFloor);
    if (toMin(out.fajr) < floor) out.fajr = si.fajrEarliestFloor;
  }
  return out;
}

/** Apply one Jamat rule against computed begin times for a given month. */
function applyJamatRule(rule, begins, month) {
  if (!rule) return null;
  let m;
  switch (rule.kind) {
    case "fixed":
      return rule.time;
    case "monthly":
      return rule.byMonth?.[month] ?? null;
    case "offset":
      m = toMin(begins[rule.base]) + (rule.minutes || 0);
      break;
    case "roundUp": {
      const base = toMin(begins[rule.base]);
      if (base == null) return null;
      const step = rule.stepMin || 15;
      m = Math.ceil((base + (rule.addMin || 0)) / step) * step;
      break;
    }
    default:
      return null;
  }
  if (rule.notBefore != null && m < toMin(rule.notBefore)) m = toMin(rule.notBefore);
  if (rule.notAfter != null && m > toMin(rule.notAfter)) m = toMin(rule.notAfter);
  return fromMin(m);
}

// ---- Monthly Jamat resolver -------------------------------------------------
// The historic monthly attractor is adjusted to a SINGLE value that is safe for
// the whole month, so the daily begin-time clamp never has to fire (which would
// break the 5-minute grid and the no-oscillation/smoothing rule):
//   • never earlier than the latest "begins" that month (rounded up to the grid)
//   • Fajr also finishes before the earliest sunrise that month
//   • snapped to a 5-minute grid; kept as close to the attractor as the window allows
const ceilGrid = (m) => Math.ceil(m / 5) * 5;
const floorGrid = (m) => Math.floor(m / 5) * 5;
const roundGrid = (m) => Math.round(m / 5) * 5;

// ---- Unified Isha Formula (EXPERIMENTAL) -----------------------------------
/** Burden ceiling (max allowed delay, minutes) for a given Isha-Begins time. */
function ishaMaxDelay(beginMin, config) {
  const b = config.ishaBurden || {};
  for (const s of b.steps || []) if (beginMin <= toMin(s.upto)) return s.maxDelay;
  return 0;
}
/**
 * Unified Formula: Final = max(ceilGrid(Begins), min(Attractor, ceilGrid(Begins+MaxDelay))).
 * Returns { min, after } where `after` means the result collapsed to the begin time
 * (i.e. "After Adhaan" — pray right at the adhan).
 */
function computeIshaUnified(beginMin, attractorMin, config) {
  const cap = config.ishaBurden?.hardCapMin ?? 75;
  const maxd = Math.min(ishaMaxDelay(beginMin, config), cap);
  const target = ceilGrid(beginMin + maxd);
  const floor = ceilGrid(beginMin);
  const cand = attractorMin != null ? Math.min(attractorMin, target) : target;
  let final = Math.max(floor, cand);
  if (final > ISHA_MAX) final = ISHA_MAX;            // R4 — never later than 23:00
  return { min: final, after: final <= floor };
}
const NEXT_GAP = 25;          // min minutes between a Jamat and the NEXT prayer's begin
const ISHA_MAX = 23 * 60;     // Isha Jamat never later than 23:00
// The "next event" that bounds each Jamat from above (Fajr ends at sunrise).
const NEXT_EVENT = { fajr: "sunrise", dhuhr: "asr", asr: "maghrib", maghrib: "isha" };
const _jamatCache = new Map();

/**
 * Resolve a monthly attractor into a daily value that obeys, for every day:
 *   lo = ceilGrid(this prayer's begin)            (never before begin)
 *   hi = floorGrid(next prayer's begin − 25)       (never within 25 min of the next prayer)
 *        (Fajr's "next" is sunrise; Isha additionally capped at 23:00)
 * The attractor is held constant while it stays inside [lo,hi]; only when a day's
 * window excludes it does the value STEP to the closest valid 5-min value and hold
 * again. Stable months => one value; fast-changing months / DST => a few controlled,
 * monotonic, on-grid steps — exactly how the mosque adjusts by hand.
 */
function segmentMonth(year, month, prayer, config) {
  const rule = config.jamat?.[prayer];
  if (!rule || rule.kind !== "monthly") return null;
  const attractor = toMin(rule.byMonth?.[month]);
  if (attractor == null) return null;
  const days = DateTime.fromObject({ year, month, day: 1 }).daysInMonth;
  const lo = new Array(days), hi = new Array(days);
  for (let i = 0; i < days; i++) {
    const b = computeBeginTimes(year, month, i + 1, config);
    const begin = toMin(b[prayer]);
    lo[i] = begin != null ? ceilGrid(begin) : 0;
    let H = 24 * 60;
    const ne = NEXT_EVENT[prayer];
    if (ne) { const nb = toMin(b[ne]); if (nb != null) H = Math.min(H, floorGrid(nb - NEXT_GAP)); }
    if (prayer === "isha") H = Math.min(H, ISHA_MAX);
    hi[i] = H;
  }
  const clampVal = (a, l, h) => (l > h ? l : Math.min(Math.max(a, l), h)); // begin-safety wins impossible windows
  const out = new Array(days);
  // Hold the historic time while it stays inside the day's window (leeway — ignore
  // small daily drift). When a change is genuinely FORCED, step ONCE to a value that
  // is safe for the entire remainder of the month, so we never make a run of small
  // 5-min nuisance steps. Result: at most two values per month in normal conditions.
  let cur = clampVal(attractor, lo[0], hi[0]);
  for (let i = 0; i < days; i++) {
    if (cur < lo[i] || cur > hi[i]) {
      let Lo = -Infinity, Hi = Infinity;
      for (let k = i; k < days; k++) { Lo = Math.max(Lo, lo[k]); Hi = Math.min(Hi, hi[k]); }
      if (Lo <= Hi) {
        cur = clampVal(attractor, Lo, Hi);            // one value safe for the whole rest of month
      } else {
        // Remainder can't share one value (rare) — take the longest safe run from here.
        let rl = lo[i], rh = hi[i], j = i;
        while (j + 1 < days) { const nl = Math.max(rl, lo[j + 1]), nh = Math.min(rh, hi[j + 1]); if (nl <= nh) { rl = nl; rh = nh; j++; } else break; }
        cur = clampVal(attractor, rl, rh);
      }
    }
    out[i] = cur;
  }
  return out;
}

function resolveJamatForDay(year, month, day, prayer, config) {
  const rule = config.jamat?.[prayer];
  if (!rule || rule.kind !== "monthly") return null;
  const key = `${year}-${month}-${prayer}-${rule.byMonth?.[month]}`;
  let seg = _jamatCache.get(key);
  if (!seg) { seg = segmentMonth(year, month, prayer, config); _jamatCache.set(key, seg); }
  return seg ? fromMin(seg[day - 1]) : null;
}

/** Is month/day within an "MM-DD".."MM-DD" window (inclusive, year-wrap aware)? */
function inMD(month, day, from, to) {
  const md = `${pad(month)}-${pad(day)}`;
  return from <= to ? md >= from && md <= to : md >= from || md <= to;
}

/**
 * Hard rule: a Jamat (congregation) time can NEVER be before the prayer's begin
 * time. If a rule/override would place it earlier, it is pulled forward to the begin
 * time (equal is allowed — e.g. Maghrib is prayed at the adhan).
 */
export function clampJamatToBegin(jamat, begin) {
  if (!jamat || !begin) return jamat;
  return toMin(jamat) < toMin(begin) ? begin : jamat;
}

/** Jamat times for a day given begin times. */
export function computeJamats(year, month, day, begins, config = DEFAULT_CONFIG) {
  const jamats = {};
  for (const p of ["fajr", "dhuhr", "asr", "maghrib"]) {
    const rule = config.jamat[p];
    const v = rule?.kind === "monthly"
      ? resolveJamatForDay(year, month, day, p, config) // daily-safe attractor (begin & next-prayer bounded)
      : applyJamatRule(rule, begins, month);
    jamats[p] = clampJamatToBegin(v, begins[p]);       // final safety net (now rarely needed)
  }
  // ---- Isha -----------------------------------------------------------------
  if (config.ishaModel === "unified" && !begins.ishaPersistentTwilight) {
    // Unified Formula: attractor clamped by a begins-dependent burden ceiling.
    const A = toMin(config.jamat.isha?.byMonth?.[month]);
    const r = computeIshaUnified(toMin(begins.isha), A, config);
    jamats.isha = clampJamatToBegin(fromMin(r.min), begins.isha);
    jamats.ishaAfterAdhan = r.after;
  } else {
    // Resolver model (default). Historic attractor, held for stability, bounded by safety.
    const att = config.jamat.isha?.byMonth?.[month];
    const beginsMin = toMin(begins.isha);
    const floor = ceilGrid(beginsMin);
    if (begins.ishaPersistentTwilight || (att != null && !/^\d/.test(String(att)))) {
      // Persistent twilight, or a literal "After Adhaan" policy month (Apr/Jun/Jul/Aug):
      // pray at the adhan — one stable value all month, no daily churn.
      jamats.isha = clampJamatToBegin(fromMin(floor), begins.isha);
      jamats.ishaAfterAdhan = true;
    } else {
      let vmin = toMin(resolveJamatForDay(year, month, day, "isha", config)); // held, R1–R4 safe
      // Burden safety-net cap: a Jamat is never absurdly long after Isha begins.
      const cap = config.ishaBurden?.hardCapMin;
      if (cap != null && vmin > beginsMin + cap) vmin = ceilGrid(beginsMin + cap);
      // "After Adhaan" only when Begins has genuinely OVERTAKEN the held attractor (e.g. late
      // May), i.e. the grid-ceiling of Begins is past the configured time. A Jamat that merely
      // lands in the same 5-min cell as Begins stays its numeric value (no spurious flip).
      const attractorMin = toMin(att);
      jamats.ishaAfterAdhan = attractorMin != null && floor > attractorMin;
      jamats.isha = clampJamatToBegin(fromMin(vmin), begins.isha);
    }
  }
  // Second Isha jamat during persistent twilight (one hour after Maghrib, on the grid).
  if (begins.ishaPersistentTwilight) {
    jamats.ishaSecond = fromMin(roundGrid(toMin(begins.maghrib) + 60));
  }
  return jamats;
}

// ---- UK clock changes (BST/GMT) --------------------------------------------
// UK Summer Time begins the LAST Sunday of March (clocks forward 1h) and ends the
// LAST Sunday of October (clocks back 1h). These are shown on the poster like the
// Hijri-month markers so families aren't caught out the morning prayer shifts.
function lastSundayOf(year, month) {
  const dim = DateTime.fromObject({ year, month, day: 1 }).daysInMonth;
  const wd = DateTime.fromObject({ year, month, day: dim }).weekday; // Mon=1..Sun=7
  return dim - (wd % 7); // subtract days back to the last Sunday (Sun => 0)
}
/** UK clock-change events that fall in a Gregorian month -> [{ day, kind, label }]. */
export function dstChangesInMonth(year, month) {
  if (month === 3) return [{ day: lastSundayOf(year, 3), kind: "forward", label: "Clocks go forward 1 hour" }];
  if (month === 10) return [{ day: lastSundayOf(year, 10), kind: "back", label: "Clocks go back 1 hour" }];
  return [];
}

// ---- Jummah khutbah time ----------------------------------------------------
/**
 * Resolve the Jummah khutbah START time for a poster (one value per month).
 * Policy is `branding.jummahDefault` (13:30) UNLESS that leaves less than
 * `branding.jummahDurationMin` (≈35 min — khutbah + prayer) before ‘Asr BEGINS on
 * any Friday that month, in which case it steps EARLIER on the 5-minute grid so the
 * Jummah finishes before ‘Asr enters (same safety-before-policy idea as the Jamat
 * resolver). Never before Dhuhr (zawal) begins. Returns null if the month has no
 * Friday (impossible for a real month, but keeps callers safe).
 */
export function computeJummah(year, month, config = DEFAULT_CONFIG) {
  const b = config.branding || {};
  const defStart = toMin(b.jummahDefault || "13:30");
  const dur = b.jummahDurationMin ?? 35;
  const days = DateTime.fromObject({ year, month, day: 1 }).daysInMonth;
  let earliestAsr = Infinity, earliestDhuhr = Infinity, fridays = 0;
  for (let d = 1; d <= days; d++) {
    if (DateTime.fromObject({ year, month, day: d }).weekday !== 5) continue; // Friday
    fridays++;
    const bt = computeBeginTimes(year, month, d, config);
    earliestAsr = Math.min(earliestAsr, toMin(bt.asr));
    earliestDhuhr = Math.min(earliestDhuhr, toMin(bt.dhuhr));
  }
  if (!fridays) return null;
  const latestSafe = floorGrid(earliestAsr - dur);   // start+dur ≤ ‘Asr begin (≥ dur gap)
  let start = Math.min(defStart, latestSafe);
  const dhuhrFloor = ceilGrid(earliestDhuhr);          // never before zawal
  if (start < dhuhrFloor) start = dhuhrFloor;
  return {
    time: fromMin(start),
    display: to12h(start),
    adjusted: start < defStart,                        // earlier than policy this month
    gapToAsr: earliestAsr - start,                     // minutes before the earliest Friday ‘Asr
    earliestAsr: fromMin(earliestAsr),
  };
}

// ---- Civic-date helpers (bank + school holidays) ----------------------------
/** Auto flags (BH/SH) for an ISO date, merged with any manual dayFlags. */
function civicFlags(iso) {
  const out = [];
  if (BANK_HOLIDAYS[iso]) out.push("BH");
  if (SCHOOL_HOLIDAYS.some((r) => iso >= r.from && iso <= r.to)) out.push("SH");
  return out;
}

const GREG_NAMES = ["January","February","March","April","May","June","July",
  "August","September","October","November","December"];
const DOW = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

// R9 — validate a manual Jamat override against the hard rules. Returns the accepted
// (grid-snapped) value, or null to reject (caller keeps the generated safe value).
const JAMAT_BEGIN = { fajrJamat: "fajr", asrJamat: "asr", ishaJamat: "isha", maghribJamat: "maghrib" };
const JAMAT_NEXT = { fajrJamat: "sunrise", asrJamat: "maghrib", ishaJamat: null, maghribJamat: "isha" };
function validateJamatOverride(jk, proposed, rec) {
  const g = roundGrid(toMin(proposed));               // R5 — snap to grid
  let lo, hi;
  if (jk === "maghribJamat") {                          // R6 — Maghrib prayed at adhan
    lo = toMin(rec.maghrib); hi = toMin(rec.maghrib) + 5;
  } else {
    lo = ceilGrid(toMin(rec[JAMAT_BEGIN[jk]]));         // R1 — not before begin
    const nk = JAMAT_NEXT[jk];
    hi = nk ? floorGrid(toMin(rec[nk]) - NEXT_GAP) : ISHA_MAX; // R2/R3
    if (jk === "ishaJamat") hi = Math.min(hi, ISHA_MAX);       // R4
  }
  if (g < lo || g > hi) {
    console.warn(`[override] ${rec.gregDate} ${jk}=${proposed} outside safe window [${fromMin(lo)}, ${fromMin(hi)}] — reverting to generated value (R9).`);
    return null;
  }
  return fromMin(g);
}

/** Full record for one day (begins + jamats + overrides applied). */
export function buildDay(year, month, day, config = DEFAULT_CONFIG) {
  const begins = computeBeginTimes(year, month, day, config);
  const jamats = computeJamats(year, month, day, begins, config);
  const iso = `${year}-${pad(month)}-${pad(day)}`;
  const dt = DateTime.fromObject({ year, month, day }, { zone: config.location.timezone });
  const rec = {
    gregDate: iso,
    gregMonth: GREG_NAMES[month - 1],
    gregYear: year,
    day,
    weekday: DOW[dt.weekday % 7],
    fajr: begins.fajr, fajrJamat: jamats.fajr,
    sunrise: begins.sunrise,
    dhuhr: begins.dhuhr, dhuhrJamat: jamats.dhuhr,
    asr: begins.asr, asrJamat: jamats.asr,
    maghrib: begins.maghrib, maghribJamat: jamats.maghrib,
    isha: begins.isha, ishaJamat: jamats.isha,
    ishaSecondJamat: jamats.ishaSecond || null,
    ishaAfterAdhan: !!jamats.ishaAfterAdhan,
    persistentTwilight: begins.ishaPersistentTwilight,
  };
  // Manual flags + automatic civic flags (bank / school holidays), de-duplicated.
  rec.flags = Array.from(new Set([...(config.dayFlags?.[iso] ?? []), ...civicFlags(iso)]));
  rec.bankHoliday = BANK_HOLIDAYS[iso] || null;
  const ov = config.overrides?.[iso];
  if (ov) {
    // Begin-time corrections are admin fixes to the calculated astronomy — applied directly.
    for (const f of ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"]) if (ov[f]) rec[f] = ov[f];
    // R10 — Dhuhr Jamat is fixed policy; overrides are blocked.
    if (ov.dhuhrJamat != null)
      console.warn(`[override] ${iso} Dhuhr Jamat is fixed at 13:30 policy (R10) — override ignored.`);
    // R9 — every other Jamat override must pass the hard rules or it is rejected.
    for (const jk of ["fajrJamat", "asrJamat", "ishaJamat", "maghribJamat"]) {
      if (ov[jk] == null) continue;
      const v = validateJamatOverride(jk, ov[jk], rec);
      if (v) rec[jk] = v; // else keep the generated safe value already in rec
    }
  }
  // Ramadan only: Fajr Jamat = Fajr Begins + ramadanFajrOffsetMin (exact, tracks Begins).
  rec.isRamadan = toHijri(year, month, day, config.hijriOffsetDays ?? 0).month === 9;
  if (rec.isRamadan && config.ramadanFajrOffsetMin != null) {
    rec.fajrJamat = fromMin(toMin(rec.fajr) + config.ramadanFajrOffsetMin);
  }
  // Final safety net (R1) — also covers any begin-time override.
  rec.fajrJamat = clampJamatToBegin(rec.fajrJamat, rec.fajr);
  rec.dhuhrJamat = clampJamatToBegin(rec.dhuhrJamat, rec.dhuhr);
  rec.asrJamat = clampJamatToBegin(rec.asrJamat, rec.asr);
  rec.maghribJamat = clampJamatToBegin(rec.maghribJamat, rec.maghrib);
  rec.ishaJamat = clampJamatToBegin(rec.ishaJamat, rec.isha);
  return rec;
}

export function buildMonth(year, month, config = DEFAULT_CONFIG) {
  const days = DateTime.fromObject({ year, month, day: 1 }).daysInMonth;
  const out = [];
  for (let d = 1; d <= days; d++) out.push(buildDay(year, month, d, config));
  return out;
}

export function buildYear(year, config = DEFAULT_CONFIG) {
  const out = [];
  for (let m = 1; m <= 12; m++) out.push(...buildMonth(year, m, config));
  return out;
}
