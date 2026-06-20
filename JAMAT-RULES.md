# Jamat (Congregation) Rules & Sanity Test — FROZEN SPECIFICATION

**Version:** FINAL (frozen) · **Status:** approved for implementation.

This is the authoritative specification for how **Jamat (iqamah / congregation) times** are
produced, and the automated **sanity test** that enforces it.

- Engine: [`src/lib/prayerEngine.js`](src/lib/prayerEngine.js)
- Sanity test (runnable): [`scripts/audit-jamat.mjs`](scripts/audit-jamat.mjs) — `npm run audit`
- Calculation of *begin* times: [`CALIBRATION.md`](CALIBRATION.md)
- Visual/layout spec: [`DESIGN-SPEC.md`](DESIGN-SPEC.md)

> **Last audit:** RESULT: PASS — R1–R11, 1,461 days (2025–2028). Historical fidelity 100%
> on non-safety-forced days. Min gap to next prayer = 25 min; min Fajr→sunrise margin = 25 min.

---

## 1. Philosophy

The engine does **not** ask *"what is the mathematically correct Jamat time?"* It asks
*"what Jamat time would Haverfordwest Mosque most likely choose on this day?"* Jamat times are
a **mosque-policy layer**; the dominant input is the **historic monthly attractor** taken from
the mosque's own past timetables (`config.jamat[prayer].byMonth`). Astronomical begin times are
**hard constraints (boundaries) only**.

**Order of precedence when rules conflict: Safety (§3) → Grid/Stability (§4) → Historic
Attractor / Fixed Policy. Safety always wins.**

---

## 2. The 11 Hard Rules

Failure of any hard rule in `npm run audit` causes a non-zero exit (build gate).

| # | Rule | Notes |
|---|------|-------|
| **R1** | A Jamat is **never scheduled before its own prayer's begin** time. | Prayer invalid before its window opens. |
| **R2** | A Jamat is **scheduled at least 25 minutes before the next prayer's begin**. | Policy safety buffer covering adhan (~3–5m) + iqamah delay (~5–10m) + prayer duration (~10m). Fajr's "next" is sunrise (→ R3). **For Isha the next prayer is the following day's Fajr (hours away), so R2 is non-binding for Isha — the controlling constraint is R4.** |
| **R3** | **Fajr Jamat scheduled ≥ 25 minutes before sunrise** (`Jamat ≤ sunrise − 25`). | Fajr-specific application of R2. |
| **R4** | **Isha Jamat ≤ 23:00** (outside persistent twilight). | No excessively late congregations. |
| **R5** | **5-minute grid** — every Jamat ends `:00…:55` (incl. the second Isha Jamat). | Never `06:43`, `22:18`. |
| **R6** | **Maghrib prayed at the adhan** (Jamat within 5 min of begin). | Established UK practice. |
| **R7** | **Second Isha Jamat** must: (a) be after Maghrib, (b) be on the grid, (c) satisfy R2/R4, (d) default to **Maghrib + 60 min** during persistent twilight. | Supersedes the former separate R10. |
| **R8** | **Stability** — ≤ 2 distinct values per month per prayer (Isha ≤ 3 across the twilight onset). | No daily oscillation (the "leeway" rule). |
| **R9** | **Manual-override validation** — any manually entered/imported Jamat must pass **all applicable rules (R1–R11)**, snapped to grid; if it fails, it is **rejected, reverted to the generated safe value, and a warning logged**. | Implemented in `validateJamatOverride` + `buildDay`. Dhuhr overrides are blocked entirely (R10). |
| **R10** | **Fixed Dhuhr Jamat = 13:30** all year (policy), **provided this does not violate R1/R2**. If a deep-winter day has Asr beginning early (or Dhuhr beginning late), Safety wins and Dhuhr steps to the nearest safe grid value, held for the month per R8. | Stability for working professionals/families. In practice 13:30 every day except a short late-Dec stretch (e.g. 13:25) when Asr begins ~13:52. |
| **R11** | **Historical-attractor protection** — `byMonth` values are **read-only at runtime**; changed only by committee-approved config edits, never by auto-recalculation/learning. | The whole "mosque drives the engine" principle depends on this. |

---

## 3. (Safety) — R1, R2, R3, R4, R6, R7, R10-safety. **4. (Grid/Stability) — R5, R8.**
(Numbering kept aligned with the table above; see precedence in §1.)

---

## 5. Engine architecture

### 5.1 The monthly "lock" resolver (`segmentMonth` / `resolveJamatForDay`)
Applies to **Fajr, Asr, Isha, and Dhuhr** (Dhuhr's attractor is the fixed 13:30 policy value):

1. **Safe window** per day: `lo = ceilToGrid(begin)` (R1); `hi = floorToGrid(nextBegin − 25)`
   (R2; Fajr → `sunrise − 25`, R3; Isha capped at 23:00, R4).
2. Start from the **historic monthly attractor**, clamped into day 1's window.
3. **Hold** that value while it stays inside each day's window (leeway — ignore small drift).
4. When a change is genuinely **forced**, **step once** to the value safe for the **entire
   remainder of the month**: `clamp(attractor, max remaining lo, min remaining hi)`.

**Net effect:** ≤ 2 values/month, on-grid, safe every day, close to the historic time.
Examples: **March Fajr** 06:15 → single step → 05:35; **October Asr** 17:05 → one step to
16:25 on the DST day.

### 5.2 Special modes
- **Persistent twilight (summer):** Isha first Jamat = **"After Adhan"**; second Jamat =
  `roundToGrid(Maghrib + 60)` (R5/R7).
- **Ramadan:** dedicated view; Suhoor (= Fajr) / Iftar (= Maghrib) emphasised; same Jamat rules.
- **Friday:** Dhuhr row keeps its 13:30 Jamat (for travellers / those praying at home); the
  **Jumu'ah khutbah** (1:30 PM, stepped earlier in deep winter — see §9) is shown
  separately in the footer.

### 5.3 Manual overrides (R9)
`buildDay` applies begin-time overrides directly (admin astronomy corrections), validates each
Jamat override via `validateJamatOverride` against R1–R6, rejects out-of-window values
(reverting to the generated value with a `console.warn`), and **blocks Dhuhr Jamat overrides**.

---

## 9. Policy-based rules (intentional human decisions — not astronomical derivations)

> Future developers: these are deliberate mosque policy, configured, not calculated.

- **Fajr Jamat:** a held seasonal clock time year-round (`jamat.fajr.byMonth`); **during Ramadan
  only** it becomes an exact **Begins + 20 minutes** (`config.ramadanFajrOffsetMin`) so people can
  reach the mosque after suhoor. The Ramadan Fajr is exact and tracks Begins daily, so it is
  **exempt from R5 (grid) and R8 (stability) on Ramadan days only**; R1 (≥ begin) and R3 (≥ 25 min
  before sunrise) still hold. Applied per Ramadan day in `buildDay`.
- **Dhuhr Jamat:** fixed **13:30** year-round (R10), with R1/R2 safety precedence.
- **Jumu'ah Khutbah:** **1:30 PM** policy start (footer), **stepped earlier on the 5-min
  grid when an early ‘Asr would otherwise leave < 35 min** for the khutbah + prayer
  (`branding.jummahDurationMin`). One value per poster/month; computed by `computeJummah`
  in `prayerEngine.js`. In practice 1:30 PM all year except late-Nov→Dec (e.g. 1:20/1:15 PM)
  when ‘Asr begins ~13:52. Safety-before-policy, mirroring R10/R2.
- **Isha 2nd Jamat:** **Maghrib + 60 min** (fixed offset, persistent twilight; R7).
- **Maghrib:** prayed at the adhan (R6).
- **Persistent-twilight handling** and **Ramadan** operational rules (§5.2).
- **Historic monthly attractors** (`byMonth`) — committee-curated, read-only (R11).

---

## 6. The sanity test

```bash
npm run audit                 # default 2025–2028
node scripts/audit-jamat.mjs 2026 2035   # custom inclusive range
```

Checks **R1–R11** for every day, plus the **historical-fidelity audit**: generated Jamat must be
within ±5 min of the month's attractor for ≥ 95% of days **excluding** days where R1–R3 force a
deviation (and the stable post-step tail of such months). Hard-rule failure ⇒ exit 1.

### Latest result (2025–2028, 1,461 days)
```
PASS  R1 Jamat ≥ own begin
PASS  R2 Jamat ≥25m before next prayer
PASS  R3 Fajr ≥25m before sunrise
PASS  R4 Isha ≤ 23:00
PASS  R5 5-minute grid
PASS  R6 Maghrib at adhan
PASS  R7 Isha 2nd after Maghrib
PASS  R10 Dhuhr fixed 13:30
PASS  R9 Manual override validation
PASS  R11 Attractor read-only
PASS  R8 Stability ≤2 changes/month (Isha ≤3 for twilight)
PASS  Historical fidelity: 100.0% within ±5m of attractor (safety-forced days excluded)
RESULT: PASS
```

---

## 7. Changing the rules safely
1. Edit the constant/logic in `prayerEngine.js` or the attractors in `DEFAULT_CONFIG.jamat`
   (committee-approved only — R11).
2. `npm run audit` must stay **RESULT: PASS**.
3. `npm run verify` — begin times still match the archive (median 1 min).
4. `npm run build` and `npm run export-csv`.

## 10. Isha model & the "After Adhaan" attractor

`DEFAULT_CONFIG.ishaModel` selects how the Isha Jamat is produced:

- **`"resolver"`** — historic attractor + stability resolver. **Active (the validated default,
  aligned with the T0 finding that the archive is discrete policy clusters).** ≤2 values/month,
  audit-clean (R8 PASS, fidelity 97%).
- **`"unified"`** — experimental Unified Formula
  (`max(ceilGrid(Begins), min(Attractor, ceilGrid(Begins+MaxDelay)))`). T0 showed it produces
  daily-changing times in transition months, so it is **off**. Code retained behind the flag for
  comparison; see [`T0-ISHA-VALIDATION.md`](T0-ISHA-VALIDATION.md) and branch `unified-isha-formula`.

**Resolver Isha attractors** (`jamat.isha.byMonth`) are calibrated to the archive (T0):

| Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 18:45 | 20:00 | 21:15 | **After Adhaan** | **22:30** | **After Adhaan** | **After Adhaan** | **After Adhaan** | 21:10 | **20:30** | 18:45 | 18:45 |

- A **numeric** value is a held clock time. **"After Adhaan"** is a literal policy value: pray at
  the adhan, one stable value all month (Apr/Jun/Jul/Aug — confirmed by T0; Jun/Jul also fall in the
  persistent-twilight window).
- **Begins-overtake collapse:** for a numeric month, when Isha *Begins* rises past the held time
  (grid-ceiling of Begins > attractor, e.g. **May 22:30 → After** from ~22 May; late Mar), the row
  shows "After Adhaan" — a single clean transition, no daily churn.
- **Safety net:** R1 (≥ Begins) and **R4 (≤ 23:00)** are the hard caps; `ishaBurden.hardCapMin`
  (180 min) is a never-bind absolute backstop. A tight delay cap is deliberately *not* used because
  it would bind in autumn (Begins+cap moves daily) and reintroduce churn.

**Switch models:** set `ishaModel` in [`src/lib/prayerEngine.js`](src/lib/prayerEngine.js), then
`npm run build`. Safety rules R1–R11 are hard gates in both models.

## 8. Rule change log
- v1 — historic attractors + clamp (R1).
- v2 — whole-month-safe resolver (grid, before sunrise).
- v3 — R2 (≥25 min before next prayer); Isha 2nd Jamat rounded.
- v4 — leeway/hysteresis: hold then single forced step (≤2 changes/month).
- v5 (**current, FROZEN**) — R1–R11 formalised: fixed Dhuhr 13:30 (R10), override validation
  (R9), attractor protection (R11), historical-fidelity audit, policy-rules section.
