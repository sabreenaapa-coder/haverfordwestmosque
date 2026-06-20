// Verify the engine reproduces the archive begin-times across the full year.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildDay } from "../src/lib/prayerEngine.js";

const __dir = dirname(fileURLToPath(import.meta.url));
const truth = JSON.parse(readFileSync(join(__dir, "..", "data", "ground-truth-clean.json"), "utf8"));

const toMin = (s) => { if (!s) return null; const [h, m] = s.split(":").map(Number); return h * 60 + m; };
const FIELDS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

const stats = Object.fromEntries(FIELDS.map((f) => [f, []]));
const worst = [];
for (const t of truth) {
  const [y, m, d] = t.gregDate.split("-").map(Number);
  const calc = buildDay(y, m, d);
  for (const f of FIELDS) {
    const tv = toMin(t[f]); if (tv == null) continue;
    const diff = Math.abs(toMin(calc[f]) - tv);
    stats[f].push(diff);
    if (f === "isha" && diff > 20) worst.push({ date: t.gregDate, truth: t[f], calc: calc[f], pt: calc.persistentTwilight });
  }
}
console.log("Engine vs archive begin-times (full year, 364 days):\n");
console.log("prayer    median  mean  p90   within2min");
for (const f of FIELDS) {
  const a = stats[f].sort((x, y) => x - y);
  const med = a[Math.floor(a.length / 2)];
  const mean = (a.reduce((s, x) => s + x, 0) / a.length).toFixed(1);
  const p90 = a[Math.floor(a.length * 0.9)];
  const w2 = ((a.filter((x) => x <= 2).length / a.length) * 100).toFixed(0);
  console.log(`${f.padEnd(9)} ${String(med).padStart(4)}m ${String(mean).padStart(6)}m ${String(p90).padStart(4)}m ${String(w2).padStart(8)}%`);
}
console.log(`\nIsha days off by >20min (persistent-twilight period — fallback rule): ${worst.length}`);
for (const w of worst.slice(0, 6)) console.log(`  ${w.date} truth=${w.truth} calc=${w.calc} pt=${w.pt}`);
