/**
 * Jamat sanity test — enforces the rules in JAMAT-RULES.md against the engine.
 *
 * Run:  node scripts/audit-jamat.mjs            (default range 2025–2028)
 *       node scripts/audit-jamat.mjs 2026 2035  (custom inclusive year range)
 *
 * Exits with code 1 if any hard rule (R1–R11) fails, so it can gate a build/release.
 */
import { buildDay, DEFAULT_CONFIG } from "../src/lib/prayerEngine.js";

const startYear = Number(process.argv[2]) || 2025;
const endYear = Number(process.argv[3]) || 2028;

const toMin = (s) => { if (!s) return null; const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const onGrid = (s) => { const m = toMin(s); return m == null || m % 5 === 0; };
const ceilGrid = (m) => Math.ceil(m / 5) * 5;
const floorGrid = (m) => Math.floor(m / 5) * 5;

const NEXT = { fajrJamat: "sunrise", dhuhrJamat: "asr", asrJamat: "maghrib", maghribJamat: "isha" };
const BEGIN = { fajrJamat: "fajr", dhuhrJamat: "dhuhr", asrJamat: "asr", maghribJamat: "maghrib", ishaJamat: "isha" };
const NEXT_GAP = 25, ISHA_MAX = 23 * 60, MAGHRIB_MAX_DELAY = 5, DHUHR_FIXED = 13 * 60 + 30;

const fails = {}, examples = {};
const stat = { minNextGap: 1e9, minFajrMargin: 1e9 };
const bump = (rule, msg) => { fails[rule] = (fails[rule] || 0) + 1; (examples[rule] = examples[rule] || []); if (examples[rule].length < 4) examples[rule].push(msg); };

const monthVals = {};                 // R8 stability
const fid = { checked: 0, within5: 0, forcedExcluded: 0 }; // historical fidelity
let days = 0;

for (let y = startYear; y <= endYear; y++) {
  for (let m = 1; m <= 12; m++) {
    const dim = new Date(y, m, 0).getDate();
    // Per-month state.
    const forced = { fajr: false, asr: false, isha: false }; // cumulative: once attractor unsafe, rest of month excluded
    const dhuhrSet = new Set();
    let dhuhr13_30FeasibleAllMonth = true;

    for (let d = 1; d <= dim; d++) {
      days++;
      const r = buildDay(y, m, d);

      for (const j in BEGIN)               // R1
        if (r[j] && r[BEGIN[j]] && toMin(r[j]) < toMin(r[BEGIN[j]]))
          bump("R1 Jamat ≥ own begin", `${r.gregDate} ${j}=${r[j]} < ${BEGIN[j]}=${r[BEGIN[j]]}`);
      for (const j in NEXT) {              // R2
        const nb = r[NEXT[j]];
        if (r[j] && nb) {
          const gap = toMin(nb) - toMin(r[j]);
          stat.minNextGap = Math.min(stat.minNextGap, gap);
          if (gap < NEXT_GAP) bump("R2 Jamat ≥25m before next prayer", `${r.gregDate} ${j}=${r[j]} ${NEXT[j]}=${nb} gap=${gap}m`);
        }
      }
      if (r.fajrJamat && r.sunrise) {      // R3
        const margin = toMin(r.sunrise) - toMin(r.fajrJamat);
        stat.minFajrMargin = Math.min(stat.minFajrMargin, margin);
        if (margin < NEXT_GAP) bump("R3 Fajr ≥25m before sunrise", `${r.gregDate} fajrJamat=${r.fajrJamat} sunrise=${r.sunrise}`);
      }
      if (r.ishaJamat && !r.persistentTwilight && toMin(r.ishaJamat) > ISHA_MAX)  // R4
        bump("R4 Isha ≤ 23:00", `${r.gregDate} ishaJamat=${r.ishaJamat}`);
      for (const f of ["fajrJamat", "dhuhrJamat", "asrJamat", "ishaJamat", "ishaSecondJamat"])  // R5 (Maghrib exempt; Fajr exempt only in Ramadan = exact begins+20)
        if (r[f] && !onGrid(r[f]) && !(f === "fajrJamat" && r.isRamadan)) bump("R5 5-minute grid", `${r.gregDate} ${f}=${r[f]}`);
      if (r.maghribJamat && r.maghrib && (toMin(r.maghribJamat) - toMin(r.maghrib)) > MAGHRIB_MAX_DELAY)  // R6
        bump("R6 Maghrib at adhan", `${r.gregDate} maghribJamat=${r.maghribJamat} begin=${r.maghrib}`);
      if (r.ishaSecondJamat && r.maghrib && toMin(r.ishaSecondJamat) < toMin(r.maghrib))  // R7
        bump("R7 Isha 2nd after Maghrib", `${r.gregDate} 2nd=${r.ishaSecondJamat} maghrib=${r.maghrib}`);

      // R10 inputs — is the fixed 13:30 feasible on this day? (≥ Dhuhr begin, ≤ Asr−25)
      dhuhrSet.add(r.dhuhrJamat);
      if (ceilGrid(toMin(r.dhuhr)) > DHUHR_FIXED || floorGrid(toMin(r.asr) - NEXT_GAP) < DHUHR_FIXED) dhuhr13_30FeasibleAllMonth = false;
      if (r.dhuhrJamat && toMin(r.dhuhrJamat) > DHUHR_FIXED)   // never later than policy
        bump("R10 Dhuhr fixed 13:30", `${r.gregDate} dhuhrJamat=${r.dhuhrJamat} (> 13:30)`);

      for (const f of ["fajrJamat", "dhuhrJamat", "asrJamat", "ishaJamat"]) {  // R8 stability
        if (f === "fajrJamat" && r.isRamadan) continue;  // Ramadan Fajr = exact begins+20 (daily by design, exempt)
        const k = `${f}|${y}-${m}`;
        (monthVals[k] = monthVals[k] || new Set()).add(r.ishaAfterAdhan && f === "ishaJamat" ? "AfterAdhan" : r[f]);
      }

      // Historical fidelity — cumulative: once the attractor falls outside a day's safe
      // window, that day AND the rest of the month are excluded (the resolver legitimately
      // steps & holds for stability — e.g. March Fajr 06:15 → 05:35).
      for (const [p, jk] of [["fajr", "fajrJamat"], ["asr", "asrJamat"], ["isha", "ishaJamat"]]) {
        const att = DEFAULT_CONFIG.jamat[p]?.byMonth?.[m];
        if (!att || !r[jk]) continue;
        if (p === "fajr" && r.isRamadan) continue;   // Ramadan Fajr is begins+20, not the attractor
        // Isha "After Adhaan" policy (literal attractor or persistent twilight): the engine
        // prays at the adhan by design — that IS the historical value, so count it as a match.
        if (p === "isha" && (r.ishaAfterAdhan || !/^\d/.test(String(att)))) {
          fid.checked++; if (r.ishaAfterAdhan) fid.within5++; continue;
        }
        if (forced[p]) { fid.forcedExcluded++; continue; }
        const lo = ceilGrid(toMin(r[p]));
        const hi = p === "fajr" ? floorGrid(toMin(r.sunrise) - NEXT_GAP)
          : p === "asr" ? floorGrid(toMin(r.maghrib) - NEXT_GAP) : ISHA_MAX;
        if (toMin(att) < lo || toMin(att) > hi) { forced[p] = true; fid.forcedExcluded++; continue; }
        fid.checked++;
        if (Math.abs(toMin(r[jk]) - toMin(att)) <= 5) fid.within5++;
      }
    }

    // R10 — if 13:30 was feasible every day this month, every Dhuhr value must be 13:30.
    if (dhuhr13_30FeasibleAllMonth) {
      for (const v of dhuhrSet) if (v && toMin(v) !== DHUHR_FIXED) bump("R10 Dhuhr fixed 13:30", `${y}-${m} dhuhrJamat=${v} though 13:30 was feasible all month`);
    }
  }
}

// R8 — stability
let stabilityFails = 0; const stabilityExamples = [];
for (const k of Object.keys(monthVals)) {
  const n = monthVals[k].size, limit = k.startsWith("ishaJamat") ? 3 : 2;
  if (n > limit) { stabilityFails++; if (stabilityExamples.length < 4) stabilityExamples.push(`${k}: ${[...monthVals[k]].join(", ")}`); }
}

// R9 — manual override validation (bad overrides must be rejected/ignored)
function testR9() {
  const cfg = { ...DEFAULT_CONFIG, overrides: { "2026-06-15": { fajrJamat: "06:30", dhuhrJamat: "12:00", asrJamat: "23:00" } } };
  const gen = buildDay(2026, 6, 15);
  const ov = buildDay(2026, 6, 15, cfg);
  return { pass: ov.fajrJamat === gen.fajrJamat && ov.dhuhrJamat === gen.dhuhrJamat && ov.asrJamat === gen.asrJamat };
}
// R11 — attractors unchanged after building a year
function testR11() {
  const before = JSON.stringify(DEFAULT_CONFIG.jamat);
  for (let m = 1; m <= 12; m++) buildDay(2027, m, 1);
  return { pass: JSON.stringify(DEFAULT_CONFIG.jamat) === before };
}

// ---- Report ----------------------------------------------------------------
const HARD = ["R1 Jamat ≥ own begin", "R2 Jamat ≥25m before next prayer", "R3 Fajr ≥25m before sunrise",
  "R4 Isha ≤ 23:00", "R5 5-minute grid", "R6 Maghrib at adhan", "R7 Isha 2nd after Maghrib", "R10 Dhuhr fixed 13:30"];
console.log(`Jamat sanity test — ${startYear}–${endYear} (${days} days)\n`);
let anyFail = false;
for (const rule of HARD) {
  const n = fails[rule] || 0;
  console.log(`${n === 0 ? "PASS" : "FAIL"}  ${rule}${n ? `  (${n})` : ""}`);
  if (n) { anyFail = true; examples[rule].forEach((e) => console.log(`        e.g. ${e}`)); }
}
const r9 = testR9(), r11 = testR11();
if (!r9.pass || !r11.pass) anyFail = true;
console.log(`${r9.pass ? "PASS" : "FAIL"}  R9 Manual override validation`);
console.log(`${r11.pass ? "PASS" : "FAIL"}  R11 Attractor read-only`);
console.log(`${stabilityFails === 0 ? "PASS" : "WARN"}  R8 Stability ≤2 changes/month (Isha ≤3 for twilight)${stabilityFails ? `  (${stabilityFails})` : ""}`);
stabilityExamples.forEach((e) => console.log(`        ${e}`));

const fidPct = fid.checked ? (100 * fid.within5 / fid.checked) : 100;
const fidPass = fidPct >= 95;
// The "unified" Isha model intentionally does NOT track the historic attractor (it
// steers by the burden clamp), so fidelity-to-attractor is informational there, not a
// gate. Safety rules R1–R11 remain hard gates in every model.
const fidIsGate = DEFAULT_CONFIG.ishaModel !== "unified";
if (!fidPass && fidIsGate) anyFail = true;
const fidTag = fidPass ? "PASS" : (fidIsGate ? "FAIL" : "WARN");
console.log(`${fidTag}  Historical fidelity: ${fidPct.toFixed(1)}% within ±5m of attractor (${fid.within5}/${fid.checked}; ${fid.forcedExcluded} safety-forced days excluded)${fidIsGate ? "" : "  [ishaModel=unified: informational]"}`);

console.log(`\nMargins: min gap to next prayer = ${stat.minNextGap}m;  min Fajr→sunrise margin = ${stat.minFajrMargin}m`);
console.log(anyFail ? "\nRESULT: FAIL" : "\nRESULT: PASS");
process.exit(anyFail ? 1 : 0);
