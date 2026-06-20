import { useMemo, type CSSProperties } from "react";
import { DateTime } from "luxon";
import { buildMonth, buildDay, computeJummah, dstChangesInMonth } from "../lib/prayerEngine.js";
import { toHijri, hijriMonthLabel } from "../lib/hijri.js";
import type { TimetableConfig } from "../config/timetableConfig";

export type Theme = "auto" | "winter" | "spring" | "summer" | "autumn" | "ramadan";

type Props = {
  year: number;
  month: number; // 1-12
  config: TimetableConfig;
  highlightToday?: boolean;
  onEditDay?: (isoDate: string) => void;
  theme?: Theme;
  ramadan?: boolean; // dedicated Ramadan timetable (spans the ~30 fasting days)
};

const GREG = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

// Resolve public assets against the configured base path (works at any sub-path).
const asset = (p: string) => `${import.meta.env.BASE_URL}${p}`;

/** Meteorological season for a Gregorian month -> theme name. */
function seasonOf(month: number): Theme {
  if (month === 12 || month <= 2) return "winter";
  if (month <= 5) return "spring";
  if (month <= 8) return "summer";
  return "autumn";
}

/** Build the ~30 days of Ramadan for the Gregorian year (spans two months). */
function ramadanDays(year: number, config: TimetableConfig, offset: number) {
  let start: DateTime | null = null;
  for (let m = 1; m <= 12 && !start; m++) {
    const dim = DateTime.fromObject({ year, month: m }).daysInMonth!;
    for (let d = 1; d <= dim; d++) {
      const h = toHijri(year, m, d, offset);
      if (h.month === 9 && h.day === 1) { start = DateTime.fromObject({ year, month: m, day: d }); break; }
    }
  }
  if (!start) return [];
  const out: any[] = [];
  let dt = start;
  for (let i = 0; i < 30; i++) {
    const h = toHijri(dt.year, dt.month, dt.day, offset);
    if (h.month !== 9) break;
    out.push(buildDay(dt.year, dt.month, dt.day, config));
    dt = dt.plus({ days: 1 });
  }
  return out;
}

/** "05:51" -> "5:51" (poster style, no leading zero on the hour). */
function fmt(t?: string | null) {
  if (!t) return "—";
  const [h, m] = t.split(":");
  return `${Number(h)}:${m}`;
}

/** The value shown in the Isha-Jamat cell for a row. */
function ishaJamatText(r: any) {
  return (r.persistentTwilight || r.ishaAfterAdhan) ? "After Adhan" : fmt(r.ishaJamat);
}

/** Evolving moon-phase glyph for the White Days (Ayyam al-Beed): 13 waxing
 *  gibbous, 14 full, 15 waning gibbous. A gold lit disc over a navy unlit base
 *  keeps the phase legible even at small print size (no faint-crescent ambiguity). */
function MoonPhase({ day }: { day: number }) {
  const litCx = day <= 13 ? 14.6 : day >= 15 ? 9.4 : 12; // offset reveals the unlit crescent
  const gid = `mg${day}`;
  return (
    <svg className="moon" viewBox="0 0 24 24" width="15" height="15" aria-hidden>
      <defs>
        <clipPath id={`mc${day}`}><circle cx="12" cy="12" r="9" /></clipPath>
        <radialGradient id={gid} cx="40%" cy="32%" r="80%">
          <stop offset="0%" stopColor="#f3d89a" />
          <stop offset="100%" stopColor="#c79325" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#mc${day})`}>
        <rect x="0" y="0" width="24" height="24" fill="#1b2350" />
        <circle cx={litCx} cy="12" r="9" fill={`url(#${gid})`} />
      </g>
      <circle cx="12" cy="12" r="9" fill="none" stroke="#1b2350" strokeWidth="0.8" />
    </svg>
  );
}

/** Small gold mosque glyph used to frame the Jummah line in the footer. */
function MosqueMark() {
  return (
    <svg className="mosque-mark" viewBox="0 0 64 64" width="20" height="20" aria-hidden>
      <path fill="currentColor" d="M32 3c3.5 5 3.5 8.5 0 12-3.5-3.5-3.5-7 0-12zM31 16h2v6h-2zM12 58V36c0-7.5 9-11 20-11s20 3.5 20 11v22h-7V41a13 13 0 0 0-26 0v17H12zm-7 0V44c0-3 2.5-5 5-5v19H5zm49-19c2.5 0 5 2 5 5v14h-5V39z"/>
    </svg>
  );
}

export default function PrayerTable({ year, month, config, highlightToday, onEditDay, theme = "auto", ramadan = false }: Props) {
  const tz = config.location.timezone;
  const daysInMonth = DateTime.fromObject({ year, month }, { zone: tz }).daysInMonth!;
  const offset = config.hijriOffsetDays ?? 0;

  const rows = useMemo(
    () => (ramadan ? ramadanDays(year, config, offset) : buildMonth(year, month, config)),
    [year, month, config, ramadan, offset]
  );
  const effTheme: Theme = ramadan ? "ramadan" : theme === "auto" ? seasonOf(month) : theme;

  // Header titles differ for the Ramadan timetable (spans two Gregorian months).
  const first = rows[0], last = rows[rows.length - 1];
  const ramadanYearAH = ramadan && first
    ? (() => { const [y, m, d] = first.gregDate.split("-").map(Number); return toHijri(y, m, d, offset).year; })()
    : null;
  const gregName = ramadan
    ? (first && last && first.gregMonth !== last.gregMonth ? `${first.gregMonth.slice(0, 3)}–${last.gregMonth.slice(0, 3)}` : (first?.gregMonth ?? ""))
    : GREG[month - 1];
  const hijriLabel = useMemo(
    () => (ramadan ? `RAMADAN ${ramadanYearAH ?? ""} AH` : hijriMonthLabel(year, month, daysInMonth, offset)),
    [year, month, daysInMonth, offset, ramadan, ramadanYearAH]
  );

  const todayIso = highlightToday ? DateTime.now().setZone(tz).toISODate() : null;
  const b = config.branding;
  // Jummah khutbah: policy 13:30, pulled earlier if an early ‘Asr would otherwise
  // leave < ~35 min for the khutbah + prayer (one value for the whole poster).
  const jummah = useMemo(() => computeJummah(year, month, config), [year, month, config]);
  const anyTwilight = rows.some((r: any) => r.persistentTwilight);
  const flagDefs: Record<string, any> = config.flagDefs ?? {};
  // Flag codes actually used this month (for the footer legend).
  const monthFlags = Array.from(
    new Set(rows.flatMap((r: any) => r.flags ?? []))
  ).filter((c) => flagDefs[c]);

  // Notable Islamic dates that fall within this Gregorian month (for the sub-header band).
  const notable = useMemo(() => {
    const map = config.notableDates ?? {};
    const out: { label: string; gregDay: number; gregMon: string; weekday: string; kind?: "civic" }[] = [];
    for (const r of rows as any[]) {
      const [y, m, d] = r.gregDate.split("-").map(Number);
      const h = toHijri(y, m, d, offset);
      const key = `${h.month}-${h.day}`;
      const mon = GREG[m - 1].slice(0, 3);
      if (map[key]) {
        out.push({ label: map[key], gregDay: d, gregMon: mon, weekday: r.weekday });
      } else if (h.day === 1 && h.monthName) {
        // Hijri month transition — keeps the events strip meaningful every month.
        out.push({ label: `${h.monthName} begins`, gregDay: d, gregMon: mon, weekday: r.weekday });
      }
    }
    // UK clock changes (last Sun of Mar/Oct) — shown like the Hijri markers so the
    // overnight shift in Fajr/Isha isn't a surprise. Skipped in the Ramadan view.
    if (!ramadan) {
      for (const c of dstChangesInMonth(year, month)) {
        const wd = rows.find((r: any) => Number(r.gregDate.split("-")[2]) === c.day)?.weekday ?? "Sun";
        out.push({ label: c.label, gregDay: c.day, gregMon: GREG[month - 1].slice(0, 3), weekday: wd, kind: "civic" });
      }
    }
    return out;
  }, [rows, config, year, month, offset, ramadan]);

  // Dynamic legend: only show keys that actually occur this month.
  const hasNewYear = (rows as any[]).some((r) => {
    const [y, m, d] = r.gregDate.split("-").map(Number);
    const hh = toHijri(y, m, d, offset);
    return hh.month === 1 && hh.day === 1;
  });
  const hasQadr = (rows as any[]).some((r) => {
    const [y, m, d] = r.gregDate.split("-").map(Number);
    const hh = toHijri(y, m, d, offset);
    return hh.month === 9 && [20, 22, 24, 26, 28].includes(hh.day);
  });
  const reflection: { q: string; src: string } | undefined =
    (ramadan ? config.reflections?.ramadan : config.reflections?.[month]) as any;

  // Per-month background photo (each month gets its own image). Ramadan keeps the
  // gold pattern (set in CSS), so no photo is applied there.
  const posterStyle = ({
    "--bg-photo": ramadan
      ? `url("/img/bg/ramadan.jpg")`
      : `url("/img/bg/m${String(month).padStart(2, "0")}.jpg")`,
  } as CSSProperties);

  return (
    <div className={`poster theme-${effTheme}`} id="poster" style={posterStyle}>
     <div className="poster-inner">
      {ramadan && <div className="rmd-motif" aria-hidden><span className="rmd-crescent" /><span className="rmd-lantern" /></div>}
      {/* ---- Header (42mm) ---- */}
      <header className="poster-header">
        <div className="header-banner">
          <div className="brand">
            <img className="brand-logo" src={asset("img/logo.png")} alt={`${b.name} logo`} />
          </div>
          <div className="contact">
            <div>☎ {b.phones.join("  /  ")}</div>
            <div>✉ {b.email}</div>
            <div>📍 {b.addressLine}</div>
          </div>
          <div className="month-badge">
            <div className="m-name">{ramadan ? "Ramadan" : gregName}</div>
            <div className="m-year">{ramadan && first ? gregName + " " + first.gregYear : year}</div>
          </div>
        </div>
      </header>

      {/* ---- Islamic title banner (9mm) ---- */}
      <div className="islamic-band">{hijriLabel}</div>

      {/* ---- Special dates sub-header band (12mm) ---- */}
      <div className="special-band">
        {notable.length > 0 || hasQadr ? (
          <>
            {notable.map((n) => (
              <div className={`special-chip${n.kind === "civic" ? " civic-chip" : ""}`} key={n.label + n.gregDay}>
                {n.kind === "civic" && <span className="sc-clock" aria-hidden>🕑</span>}
                <span className="sc-day">{n.weekday} {n.gregDay} {n.gregMon}</span>
                <span className="sc-label">{n.label}</span>
              </div>
            ))}
            {hasQadr && (
              <div className="special-chip qadr-chip">
                <span className="sc-label">Seek Laylat al-Qadr — odd nights of the last ten</span>
              </div>
            )}
          </>
        ) : (
          <div className="special-empty">
            Daily five prayers in congregation · all welcome
          </div>
        )}
      </div>

      {/* ---- Main prayer timetable (full printable width, 155mm) ---- */}
      <div className="poster-body">
        <div className="table-wrap" style={{ ["--grid-rows" as any]: daysInMonth }}>
          <table className="prayer-table">
            <colgroup>
              <col className="c-date" /><col className="c-dow" /><col className="c-isl" />
              <col className="c-time" /><col className="c-time" /><col className="c-time" />
              <col className="c-time" /><col className="c-time" /><col className="c-time" />
              <col className="c-time" /><col className="c-time" /><col className="c-time" />
              <col className="c-time" />
            </colgroup>
            <thead>
              <tr>
                <th rowSpan={2}>Date</th>
                <th rowSpan={2}>Day</th>
                <th rowSpan={2} className="islamic-col">{ramadan ? <>Ramadan<br/>Day</> : <>Islamic<br/>Date</>}</th>
                <th colSpan={2} className={ramadan ? "rmd-col" : ""}>{ramadan ? "Suhoor · Fajr" : "Fajr"}</th>
                <th rowSpan={2}>Sunrise</th>
                <th colSpan={2}>Dhuhr</th>
                <th colSpan={2}>Asr</th>
                <th rowSpan={2} className={ramadan ? "rmd-col" : ""}>{ramadan ? "Iftar · Maghrib" : "Maghrib"}</th>
                <th colSpan={2}>Isha</th>
              </tr>
              <tr>
                <th className={ramadan ? "rmd-col" : ""}>Begins</th><th>Jamat</th>
                <th>Begins</th><th>Jamat</th>
                <th>Begins</th><th>Jamat</th>
                <th>Begins</th><th>Jamat</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r: any, i: number) => {
                const prev = i > 0 ? rows[i - 1] : null;
                const [ry, rm, rd] = r.gregDate.split("-").map(Number);
                const h = toHijri(ry, rm, rd, offset);
                const isFri = r.weekday === "Fri";
                const isWhiteDay = h.day >= 13 && h.day <= 15; // sunnah fast days
                const isNewYear = h.month === 1 && h.day === 1; // 1 Muharram
                // Laylat al-Qadr: the odd nights (21,23,25,27,29) begin the evening
                // BEFORE — i.e. on Ramadan day 20,22,24,26,28.
                const isQadr = h.month === 9 && [20, 22, 24, 26, 28].includes(h.day);
                const isToday = r.gregDate === todayIso;
                const dayFlags: string[] = (r.flags ?? []).filter((c: string) => flagDefs[c]);
                const tint = dayFlags.some((c) => flagDefs[c]?.tintRow);
                const isSchoolHol = dayFlags.includes("SH");
                const cls = [
                  isFri ? "fri" : "",
                  r.day % 2 === 0 ? "even" : "odd",
                  isToday ? "today" : "",
                  isSchoolHol ? "schoolhol" : "",
                  tint ? "tinted" : "",
                  isWhiteDay ? "whiteday" : "",
                  isNewYear ? "newyear" : "",
                  isQadr ? "qadr" : "",
                ].join(" ");
                // Jamat cell: when unchanged from the row above, show a faint
                // continuation connector instead of a literal mark, so the eye is
                // drawn only to the times that actually change.
                const jcell = (val: string, prevVal: string | null) => (
                  prev && val === prevVal
                    ? <span className="cont" aria-label="same as above" />
                    : <span>{val}</span>
                );
                return (
                  <tr key={r.gregDate} className={cls} onClick={() => onEditDay?.(r.gregDate)}>
                    <td className="date">{ramadan ? <>{rd}<span className="mon-abbr"> {GREG[rm - 1].slice(0, 3)}</span></> : r.day}</td>
                    <td className="dow">{r.weekday}</td>
                    <td className="islamic-col">
                      {isWhiteDay && <span className="isl-mark" aria-hidden><MoonPhase day={h.day} /></span>}
                      <span className="isl-n">{h.day}</span>
                      {dayFlags.length > 0 && (
                        <span className="isl-dots" aria-hidden>
                          {dayFlags.map((c) => (
                            <span key={c} className="dot flag" title={flagDefs[c].label}
                              style={{ background: flagDefs[c].color, boxShadow: `0 0 5px ${flagDefs[c].color}` }} />
                          ))}
                        </span>
                      )}
                    </td>
                    <td className={ramadan ? "rmd-col" : ""}>{fmt(r.fajr)}</td>
                    <td className="jamat">{jcell(fmt(r.fajrJamat), prev && fmt(prev.fajrJamat))}</td>
                    <td>{fmt(r.sunrise)}</td>
                    <td>{fmt(r.dhuhr)}</td>
                    <td className="jamat">{jcell(fmt(r.dhuhrJamat), prev && fmt(prev.dhuhrJamat))}</td>
                    <td>{fmt(r.asr)}</td>
                    <td className="jamat">{jcell(fmt(r.asrJamat), prev && fmt(prev.asrJamat))}</td>
                    <td className={ramadan ? "rmd-col" : ""}>{fmt(r.maghrib)}</td>
                    <td>{fmt(r.isha)}</td>
                    <td className={(r.persistentTwilight || r.ishaAfterAdhan) ? "jamat after-adhan" : "jamat"}>
                      {jcell(ishaJamatText(r), prev && ishaJamatText(prev))}
                    </td>
                  </tr>
                );
              })}
              {/* Fixed 31-row grid: pad with blank rows so every month — 28 to 31
                  days — produces an identical table rectangle. */}
              {Array.from({ length: Math.max(0, 31 - rows.length) }).map((_, i) => (
                <tr key={`blank-${i}`} className="blank">
                  {Array.from({ length: 13 }).map((__, j) => <td key={j} />)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ---- Community panel (24mm): Monthly Reflection (hadith) | Appeal ---- */}
      <div className="base-split">
        <div className={`banner reflection-banner${ramadan ? " ramadan-banner" : ""}`}>
          {ramadan && <div className="rmd-icon" aria-hidden>☾</div>}
          <div className="reflection">
            <blockquote className="r-quote">{reflection?.q ?? ""}</blockquote>
            <div className="r-attrib">Prophet Muhammad <span className="pbuh">ﷺ</span></div>
            <div className="r-src">{reflection?.src ?? ""}</div>
            <div className="r-youth">
              {ramadan
                ? "Suhoor ends at Fajr • Iftar at Maghrib • Taraweeh nightly after Isha"
                : "Youth Club • Tuesdays • 5:30–7:00 PM • Ages 6–16"}
            </div>
          </div>
        </div>
        <div className="banner donate-banner">
          <div className="donate-text">
            <div className="d-title">{ramadan ? "Zakat & Sadaqah" : "Support Our Masjid"}</div>
            <div className="d-rule" />
            <div className="d-line">{ramadan ? "Give in the most blessed month" : "Sadaqah Jariyah — continuing reward"}</div>
          </div>
          <div className="donate-qr">
            <img className="banner-qr" src={asset("img/qr.png")} alt="Donation QR code" />
            <div className="qr-cap">Scan&nbsp;to&nbsp;give</div>
          </div>
        </div>
      </div>

      {/* ---- Legend zone (8mm) — dynamic: only keys present this month ---- */}
      <div className="legend-zone">
        {ramadan ? (
          <div className="legend">
            <span><span className="dot fri-dot" /> Jumu‘ah</span>
            <span className="leg-moon"><MoonPhase day={14} /> White Days</span>
            <span><span className="dot rmd-swatch" /> Suhoor · Iftar</span>
            <span><span className="dot newyear-dot" /> Laylat al-Qadr</span>
          </div>
        ) : (
          <div className="legend">
            <span><span className="dot fri-dot" /> Friday</span>
            <span className="leg-moon"><MoonPhase day={14} /> White Days (Ayyam al-Beed)</span>
            {hasNewYear && <span><span className="dot newyear-dot" /> Islamic New Year</span>}
            {hasQadr && <span><span className="dot qadr-dot" /> Laylat al-Qadr nights</span>}
            {monthFlags.map((c) => (
              <span key={c}><span className="dot flag" style={{ background: flagDefs[c].color, boxShadow: `0 0 5px ${flagDefs[c].color}` }} /> {flagDefs[c].label}</span>
            ))}
            {anyTwilight && <span><span className="dot twilight" /> Persistent twilight</span>}
          </div>
        )}
      </div>

      {/* ---- Footer (12mm): twilight notice 70% | Jummah 30% ---- */}
      <footer className="poster-footer">
        <div className="twilight-note">
          {ramadan
            ? "Suhoor ends at the start of Fajr; Iftar is at Maghrib. Taraweeh in congregation nightly after Isha. Dates subject to local moon sighting."
            : anyTwilight
            ? "Persistent Twilight: there is no set time for Isha. Two Jamats are held — one straight after Maghrib and one an hour later."
            : "Begin times are calculated for Haverfordwest; Jamat (congregation) times are set by the masjid and subject to local moon sighting."}
        </div>
        <div className="jummah">
          <MosqueMark />
          <div className="jummah-text">
            <div className="j-label">{b.jummahLabel ?? "Jummah Khutbah"}</div>
            <div className="j-time">{jummah?.display ?? ""}</div>
            {jummah?.adjusted && <div className="j-sub">finishes before ‘Asr</div>}
          </div>
        </div>
      </footer>

      {/* ---- URL anchor strip (6mm) ---- */}
      <div className="web-banner">{b.website}</div>
     </div>
    </div>
  );
}
