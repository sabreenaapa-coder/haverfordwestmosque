// Export all begin + Jamat times to a CSV for a date range (default 2026–2027).
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { DateTime } from "luxon";
import { buildDay } from "../src/lib/prayerEngine.js";
import { toHijri } from "../src/lib/hijri.js";

const __dir = dirname(fileURLToPath(import.meta.url));
const startYear = Number(process.argv[2]) || 2026;
const endYear = Number(process.argv[3]) || startYear + 1;

const cols = [
  "Date", "Weekday",
  "Hijri Day", "Hijri Month", "Hijri Year",
  "Fajr Begins", "Fajr Jamat",
  "Sunrise",
  "Dhuhr Begins", "Dhuhr Jamat",
  "Asr Begins", "Asr Jamat",
  "Maghrib (Begins & Jamat)",
  "Isha Begins", "Isha Jamat", "Isha 2nd Jamat",
  "Notes",
];

const esc = (v) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const rows = [cols.join(",")];
let count = 0;
for (let y = startYear; y <= endYear; y++) {
  for (let m = 1; m <= 12; m++) {
    const dim = DateTime.fromObject({ year: y, month: m, day: 1 }).daysInMonth;
    for (let d = 1; d <= dim; d++) {
      const r = buildDay(y, m, d);
      const h = toHijri(y, m, d);
      const notes = [];
      if (r.persistentTwilight) notes.push("Persistent twilight — 2 Isha Jamats");
      if (h.day >= 13 && h.day <= 15) notes.push("White Day (Ayyam al-Beed)");
      if (h.month === 9 && [20, 22, 24, 26, 28].includes(h.day)) notes.push("Laylat al-Qadr night");
      if (h.month === 1 && h.day === 1) notes.push("Islamic New Year");
      if (r.weekday === "Fri") notes.push("Jumu'ah (Khutbah 1:25 PM)");
      const ishaJamat = r.persistentTwilight ? "After Adhan" : (r.ishaJamat || "");
      rows.push([
        r.gregDate, r.weekday,
        h.day, h.monthName, h.year,
        r.fajr, r.fajrJamat,
        r.sunrise,
        r.dhuhr, r.dhuhrJamat,
        r.asr, r.asrJamat,
        r.maghrib,
        r.isha, ishaJamat, r.ishaSecondJamat || "",
        notes.join("; "),
      ].map(esc).join(","));
      count++;
    }
  }
}

const out = join(__dir, "..", "samples", `Haverfordwest-Prayer-Times-${startYear}-${endYear}.csv`);
writeFileSync(out, rows.join("\n") + "\n");
console.log(`Wrote ${count} days -> ${out}`);
