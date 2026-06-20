// Islamic (Hijri) date conversion using the built-in Umm al-Qura calendar.
// A configurable day offset accounts for local moon-sighting differences.

// Mosque's preferred English spellings, by Umm al-Qura month number (1-12).
const HIJRI_MONTHS = {
  1: "Muharram", 2: "Safar", 3: "Rabi Ul Awal", 4: "Rabi Al-Akhar",
  5: "Jumada Al-Awwal", 6: "Jumada Al-Akhirah", 7: "Rajab", 8: "Shaban",
  9: "Ramadan", 10: "Shawwal", 11: "Dhul Qadah", 12: "Dhul Hijjah",
};

const partsFmt = new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", {
  day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC",
});

/** Convert a Gregorian Y/M/D to {day, month (1-12), monthName, year}. */
export function toHijri(year, month, day, offsetDays = 0) {
  const ms = Date.UTC(year, month - 1, day, 12) + offsetDays * 86400000;
  const parts = partsFmt.formatToParts(new Date(ms));
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const m = Number(get("month"));
  return {
    day: Number(get("day")),
    month: m,
    monthName: HIJRI_MONTHS[m] || get("month"),
    year: Number(get("year")),
  };
}

/** Dominant Hijri month label for a Gregorian month, e.g. "Dhul Qadah 1446 AH". */
export function hijriMonthLabel(year, month, daysInMonth, offsetDays = 0) {
  const counts = {};
  for (let d = 1; d <= daysInMonth; d++) {
    const h = toHijri(year, month, d, offsetDays);
    const key = `${h.monthName}|${h.year}`;
    counts[key] = (counts[key] || 0) + 1;
  }
  // The two straddling months — show both if it spans two (as the posters do).
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const labels = sorted.map(([k]) => k.split("|"));
  if (labels.length === 1) return `${labels[0][0]} ${labels[0][1]} AH`;
  // Order by appearance (first day's month first)
  const first = toHijri(year, month, 1, offsetDays);
  const ordered = labels.sort((a) => (a[0] === first.monthName ? -1 : 1));
  const year1 = ordered[0][1], year2 = ordered[1][1];
  const yearPart = year1 === year2 ? `${year1}` : `${year1} – ${year2}`;
  return `${ordered[0][0]} / ${ordered[1][0]} ${yearPart} AH`;
}
