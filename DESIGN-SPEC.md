# Haverfordwest Mosque Timetable — Design Specification

## 1. Seasonal Mapping & Theme Engine
An automated contextual engine selects the background canvas from the Gregorian
month, with a manual override dropdown. Source: `seasonOf()` in
`src/components/PrayerTable.tsx`; palettes in `src/styles.css` (`.poster.theme-*`).

| Season | Gregorian active range | Override |
| --- | --- | --- |
| ❄️ Winter | December, January, February | Manual dropdown |
| 🌸 Spring | March, April, May | Manual dropdown |
| ☀️ Summer | June, July, August | Manual dropdown |
| 🍂 Autumn | September, October, November | Manual dropdown |
| 🌙 Ramadan | Variable ~30 fasting days | **Auto-enforced** (overrides season; Ramadan view) |

## 2. Seasonal photo backgrounds & accent
Each seasonal theme sets a **sharp, full-resolution seasonal photograph** as the full-bleed
poster background (in `public/img/bg/`, from the mosque's own library) — matching the manual
archive posters, the photo is **never blurred**: it stays crisp and true to its natural colour.
A **light near-neutral veil + strong edge vignette** (not blur, not a heavy colour-grade) darkens
the margins so the cream table dominates and draws the eye, exactly as the archives did. A season
**accent** colour frames the table card.

Ramadan is the exception: instead of a photo it uses a **vibrant gold ornate Islamic pattern**
(`ramadan-pattern.svg`, a tiling vector girih lattice — infinite resolution, never pixelated or
zoomed) on a deep warm ground, echoing the brass-and-gold archive Ramadan poster. Only a light
veil is applied so the gold stays bright and **gold (never red)**.

**Every month has its own distinct photograph** (`m01.jpg … m12.jpg`, set per-month inline in
`PrayerTable.tsx`); the season only sets the veil tint + accent. All photos are from the mosque's
own library, chosen for content fit and resolution, and de-watermarked where needed.

| Month | Background photo (`public/img/bg/`) | Season accent |
| --- | --- | --- |
| January | `m01.jpg` — snow-dusted mountains, pink dawn | ❄️ `#9fb8d8` silver-blue |
| February | `m02.jpg` — snowy forest path | ❄️ `#9fb8d8` silver-blue |
| March | `m03.jpg` — bluebell woodland | 🌸 `#7fc59b` green |
| April | `m04.jpg` — wild-garlic woodland | 🌸 `#7fc59b` green |
| May | `m05.jpg` — Pembrokeshire rocky coastline | 🌸 `#7fc59b` green |
| June | `m06.jpg` — dramatic sea cliffs | ☀️ `#79c0cf` sea teal |
| July | `m07.jpg` — sunflowers under the Milky Way | ☀️ `#79c0cf` sea teal |
| August | `m08.jpg` — summer coast | ☀️ `#79c0cf` sea teal |
| September | `m09.jpg` — sea stack at sunset (portrait) | 🍂 `#e0a85e` warm amber |
| October | `m10.jpg` — red-leaved autumn woodland | 🍂 `#e0a85e` warm amber |
| November | `m11.jpg` — golden autumn tree (portrait) | 🍂 `#e0a85e` warm amber |
| December | `m12.jpg` — snow-covered crags | ❄️ `#9fb8d8` silver-blue |
| 🌙 Ramadan | `ramadan.jpg` — golden door of the Ka'bah (kiswah calligraphy) | `#e7c66b` gold |

The cream data card (`--panel`), gold brand tokens, dark header banner, and the donation/reflection
banners remain opaque so the prayer times stay maximally legible over any photo.

## 3. Structural Design Invariance
**Changes per theme — the surrounding canvas only:** the background gradient and the
two radial glows, visible behind the header banner, sidebar margins, layout borders,
and the outer padding around the central timetable card.

**Fixed in every theme (brand identity):**
- **Gold accents** — `--gold #C79A3A`, `--gold-light #E7C66B` — month badge, banner
  borders, mosque marks, Islamic title, URL bar.
- **High-contrast data card** — `--panel rgba(248,245,236,.96)` cream/ivory, `--ink
  #20242C` text, `--line #D8CFB4` grid — maximum legibility regardless of canvas.
- **Semantic row highlights** (season-independent): Ayyam al-Beed = gold tint + moon-phase
  icon; Islamic New Year = green tint; Holiday = orange/amber tint; Friday = gold marker.

**Ramadan interface mode (additional overrides):**
1. **Column emphasis** — Suhoor·Fajr and Iftar·Maghrib columns get gold callouts.
2. **Date optimisation** — Gregorian date gains a month abbreviation (spans two months).
3. **Hijri column** — becomes an explicit Ramadan-Day counter (1–30).

## Design principle
The central timetable grid stays cream/ivory in all seasons; only the canvas behind it
re-tints — so seasonal colour never degrades the legibility of the prayer times.
