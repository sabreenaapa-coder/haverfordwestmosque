// Pembrokeshire school holidays — date ranges that tint the timetable rows.
//
// Auto-derived from the Pembrokeshire COLLEGE academic calendar
//   https://www.pembrokeshire.ac.uk/the-college/calendar/
// by scripts/fetch-school-holidays.mjs (the county council's school-term page has no
// machine-readable feed and blocks automated fetches). The scheduled "refresh-data"
// workflow re-runs the scraper monthly and opens a PR for review before publishing.
//
// ⚠ COLLEGE vs SCHOOL: half-terms / Christmas / Easter track the county school calendar
// closely, but the COLLEGE summer term ends in LATE JUNE while schools run to mid/late
// July — so the "Summer holidays" range starts earlier than a school's would. If you want
// the true school summer, extend its `to` date (verify on the council page) and the next
// scraper PR will respect it where it can.
//
// Each entry is an INCLUSIVE closed range of non-school days; `from`/`to` are ISO dates.
export const SCHOOL_HOLIDAYS = [
  { name: "May half term", from: "2026-05-23", to: "2026-05-31" },
  { name: "Summer holidays", from: "2026-06-27", to: "2026-08-31" },
  { name: "October half term", from: "2026-10-24", to: "2026-11-01" },
  { name: "Christmas holidays", from: "2026-12-18", to: "2027-01-03" },
  { name: "February half term", from: "2027-02-06", to: "2027-02-14" },
  { name: "Easter holidays", from: "2027-03-20", to: "2027-04-04" },
  { name: "May half term", from: "2027-05-29", to: "2027-06-06" },
];
