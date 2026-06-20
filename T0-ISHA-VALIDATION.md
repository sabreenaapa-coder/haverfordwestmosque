# T0 — Historical Shape Validation (Isha Jamat)

**Date:** 2026-06-20 · **Status:** COMPLETE · **Verdict:** **DISCRETE POLICY CLUSTERS**
**Script:** [`scripts/t0-isha-shape.py`](scripts/t0-isha-shape.py) · **Chart:** [`samples/t0-isha-scatter.png`](samples/t0-isha-scatter.png)

T0 is a **pre-implementation data analysis**, not an engine audit. It answers one question
against the mosque's own archive before any engine change is made:

> Does the mosque set Isha Jamat by a **continuous burden curve** (delay shrinks smoothly as
> Isha *Begins* gets later) — or by **discrete policy clusters** (a fixed clock time, held for
> weeks, then a step)?

## Data

- Source: `Prayer Times Haverfordwest 2025.xlsx` — **35 monthly sheets, 2022–2026**.
- **638 day-rows** with Isha Begins + a resolved Isha Jamat (516 numeric, 122 "After Adhaan").
- Ditto marks (`""  ""`) resolved by carry-forward. Ramadan / summary / the 12h-mangled
  "whole year" sheets excluded. Two sheets stored evening times in 12-hour form without
  AM/PM (e.g. `10:30` = 22:30); these are de-mangled (any evening time < 12:00 → +12h).

## Result — the behaviour is DISCRETE, decisively

| Discriminator | Value | Reading |
|---|---|---|
| Distinct jamat values **all year** | **~24** numeric + "After Adhaan" (for 638 days) | tiny set → clusters |
| Distinct values **per month** (median) | **2** (winter months = **1**) | a held policy, not per-day tuning |
| Source **"ditto"** share (mosque wrote *"same as above"*) | **77% of days** | the value is explicitly *held* |
| **JAMAT ~ BEGINS** regression | slope +0.88, R² 0.95 | **not** a discriminator — just the seasonal staircase (winter early → autumn late); expected under *both* models |
| **DELAY ~ BEGINS** regression | slope −0.16, R² 0.48 | the *mechanical* by-product of holding a fixed clock while Begins drifts — **not** evidence of continuous steering |

The scatter ([`samples/t0-isha-scatter.png`](samples/t0-isha-scatter.png)) shows **flat horizontal
bands** (18:45, 19:30, 20:00, 20:30, 21:00–21:45, 22:30…) — a fixed jamat held while *Begins*
sweeps across whole hours — plus an **"After Adhaan" diagonal** (`jamat = begins`) once *Begins*
runs late. There is **no smooth downward burden curve**.

> **Note on R².** The proposed "Unified Formula" leaned on *JAMAT~BEGINS R²* as the test. That
> metric is high here (0.95) purely because of the seasonal staircase and would be high under
> *either* model — so it does **not** discriminate. The real discriminators are **value
> cardinality** (~24/year, ~2/month) and **hold length** (77% ditto). Both say: discrete.

## True historical attractor per calendar month (de-mangled)

| Month | Historical Isha Jamat | vs current engine attractor |
|---|---|---|
| Jan | **18:45** (single) | 18:45 ✓ |
| Feb | **20:00** (→18:50 late) | 20:00 ✓ |
| Mar | **After Adhaan** / 20:00–20:30 (Ramadan + DST transition) | 21:15 — review |
| Apr | **After Adhaan** (60/60 days) | **22:15 — WRONG (synthetic placeholder)** |
| May | **22:30 → 22:45 → 23:00**, then After Adhaan | **22:15 — review (too early/static)** |
| Jun | **After Adhaan** (persistent twilight) | 22:30 → twilight logic → After ✓ |
| Jul | **After Adhaan** | 22:30 → twilight logic → After ✓ |
| Aug | **After Adhaan** (persistent twilight) | 21:30 → twilight logic → After ✓ |
| Sep | **21:45 → 21:30 → 21:15 → 21:00** (steps down) | 21:00 ≈ ✓ |
| Oct | **20:30** (→19:30 after DST) | 20:00 — review (should be 20:30) |
| Nov | **18:45** (single) | 18:45 ✓ |
| Dec | **18:45** (single) | 18:45 ✓ |

## Decision-tree outcome (from the T0 brief)

> *"Distinct policy clusters → the mosque makes discrete policy decisions (Attractors), not
> continuous burden adjustments → use the clamp as a hard cap (safety net), let the Attractor +
> Stability resolver dominate the actual time."*

**Therefore:**

1. **Keep the current architecture** — Historical Attractor + Stability resolver + Safety rules.
   It is the empirically correct model. The existing engine already implements exactly this.
2. **Do NOT adopt the "Unified Formula" as the primary steering mechanism.** A burden clamp as
   the *driver* is not supported by the data.
3. **The burden clamp is a SAFETY NET only** — a hard cap (e.g. "never later than 23:00", which
   is the existing R4; optionally "delay never exceeds N min"). It must not override the attractor
   in the normal case.
4. **KEEP "After Adhaan" as a real attractor value.** It is the dominant historical choice for
   Apr/Jun/Jul/Aug — a genuine policy, not an artefact of a formula. The spec's instruction to
   delete it from the table is contradicted by the data.
5. **Replace the synthetic `22:15` placeholders** (Apr–Jun) with the true historical values:
   Apr = After Adhaan; May = 22:30 stepping to After Adhaan; Jun = After Adhaan (twilight).
   Minor: Oct attractor 20:00 → **20:30**; review Mar/Sep.

> Attractor edits are **R11 committee-policy** changes (read-only at runtime, committee-approved
> only). T0 *recommends* the values above; it does not apply them automatically.
