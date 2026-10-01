// Pembrokeshire school holidays — date ranges that tint the timetable rows.
//
// Auto-derived from the Pembrokeshire COLLEGE academic calendar
//   https://www.pembrokeshire.ac.uk/the-college/calendar/
// by scripts/fetch-school-holidays.mjs (the county council's school-term page has no
// machine-readable feed and blocks automated fetches). The scheduled "refresh-data"
// workflow re-runs the scraper monthly and opens a PR for review before publishing.
//
// ⚠ COLLEGE vs SCHOOL — dates verified against the county council's school-term page
//   https://www.pembrokeshire.gov.uk/pembrokeshire-schools/term-dates-and-school-holidays
// The scraper reads the Pembrokeshire COLLEGE calendar (the council page has no machine feed);
// the college summer term ends in LATE JUNE while schools run to mid/late July. Two ranges are
// therefore pinned to the verified SCHOOL dates and must be kept when reviewing the scraper PR:
//   • Summer:    2025/26 term ends Mon 20 Jul 2026 → school holiday begins Tue 21 Jul 2026.
//   • Christmas: 2026/27 term ends Fri 18 Dec 2026 → school holiday begins Sat 19 Dec 2026.
// (All other half-terms/Easter already match the school calendar exactly.)
//
// Each entry is an INCLUSIVE closed range of non-school days; `from`/`to` are ISO dates.
export const SCHOOL_HOLIDAYS = [
  { name: "October half term", from: "2026-10-24", to: "2026-11-01" },
  { name: "Christmas holidays", from: "2026-12-18", to: "2027-01-03" },
  { name: "February half term", from: "2027-02-06", to: "2027-02-14" },
  { name: "Easter holidays", from: "2027-03-20", to: "2027-04-04" },
  { name: "May half term", from: "2027-05-29", to: "2027-06-06" },
  { name: "Summer holidays", from: "2027-06-26", to: "2027-08-30" },
  { name: "October half term", from: "2027-10-24", to: "2027-10-31" },
  { name: "Christmas holidays", from: "2027-12-24", to: "2028-01-03" },
  { name: "February half term", from: "2028-02-19", to: "2028-02-27" },
  { name: "Easter holidays", from: "2028-04-08", to: "2028-04-23" },
  { name: "May half term", from: "2028-05-27", to: "2028-06-05" },
];
