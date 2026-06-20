# Calculation convention — reverse-engineered from the archive timetables

Source of truth: `data/ground-truth-clean.json` (364 days, May 2025 → Apr 2026,
extracted from the `whole year` sheet of *Prayer Times Haverfordwest 2025.xlsx*).

Location: **Haverfordwest, Pembrokeshire** — lat `51.8014`, lng `-4.9709`, tz `Europe/London`.

## Begin times (astronomically calculated)
| Prayer | Method | Fit vs archive (median abs error) |
|---|---|---|
| Fajr | sun **15°** below horizon | 1 min (winter) |
| Sunrise | standard | 1 min |
| Dhuhr | solar noon (+ transit) | 1 min |
| Asr | **Standard / Shafi** (shadow = 1×) | 1 min |
| Maghrib | sunset | 1 min |
| Isha | sun **15°** below horizon | 1 min (winter) |

Engine: [`adhan`](https://www.npmjs.com/package/adhan) with custom params
`fajrAngle=15, ishaAngle=15, madhab=Shafi, highLatitudeRule=TwilightAngle`.

## High-latitude summer (persistent twilight)
From ~late May to ~mid-July the sun never reaches 15° below the horizon, so there is
no true Isha (and Fajr compresses). The mosque handles this manually — the May poster
note: *"Pembrokeshire entered Persistent Twilight… no set time for Isha… two Jamats for
Isha, one straight after Maghrib and one an hour later."*

Fallback rule (configurable, applied only when the angle is unreachable):
- **Isha begin** = Maghrib + `ISHA_TWILIGHT_OFFSET` minutes (seeded ~75 min), capped at a
  latest clock time.
- **Fajr begin** = clamped to an earliest clock time.
These are editable per-year and any single day can be overridden.

## Jamat (congregation) times — mosque policy, rule-based
Derived from the `jamat times` sheet and the winter blocks:
- **Dhuhr**: fixed clock time per season (13:30 summer, 13:20 winter).
- **Asr**: fixed clock time, stepped seasonally.
- **Maghrib**: at Maghrib begin (+ small offset).
- **Isha**: fixed per period; in persistent-twilight summer, a second Jamat at Maghrib+1h.
- **Fajr**: tracks Fajr/Sunrise, stepped seasonally.

Implemented as a configurable rules engine (fixed-time-by-date-range, begin+offset, or
round-begin-up-to-nearest-N) with per-day manual override.
