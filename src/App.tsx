import { useEffect, useMemo, useState } from "react";
import { DateTime } from "luxon";
import PrayerTable from "./components/PrayerTable";
import type { Theme } from "./components/PrayerTable";
import DayEditor from "./components/DayEditor";
import { loadConfig, exportConfig, importConfig, resetConfig } from "./config/timetableConfig";

const GREG = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

type View = "month" | "year" | "ramadan";
const THEMES: Theme[] = ["auto", "winter", "spring", "summer", "autumn"];

function readUrl() {
  const p = new URLSearchParams(location.search);
  const now = DateTime.now();
  return {
    year: Number(p.get("year")) || now.year,
    month: Number(p.get("month")) || now.month,
    view: (p.get("view") as View) || "month",
    theme: (p.get("theme") as Theme) || "auto",
  };
}

export default function App() {
  const init = readUrl();
  const [year, setYear] = useState(init.year);
  const [month, setMonth] = useState(init.month);
  const [view, setView] = useState<View>(init.view);
  const [theme, setTheme] = useState<Theme>(init.theme);
  const [config, setConfig] = useState(loadConfig());
  const [editIso, setEditIso] = useState<string | null>(null);

  // keep the URL shareable
  useEffect(() => {
    const p = new URLSearchParams({ year: String(year), month: String(month), view, theme });
    history.replaceState(null, "", `?${p}`);
  }, [year, month, view, theme]);

  const reloadConfig = () => setConfig(loadConfig());

  // Fit the fixed A4 poster (210mm ≈ 794px) to narrow screens by scaling it down
  // uniformly — preserves the exact layout (no squished/overlapping columns on phones).
  const A4_W_PX = 793.7;
  const [fit, setFit] = useState(1);
  useEffect(() => {
    const calc = () => setFit(Math.min(1, (Math.min(window.innerWidth, 1100) - 16) / A4_W_PX));
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, []);

  const stepMonth = (delta: number) => {
    const d = DateTime.fromObject({ year, month }).plus({ months: delta });
    setYear(d.year); setMonth(d.month);
  };

  const yearOptions = useMemo(() => {
    const here = DateTime.now().year;
    const out: number[] = [];
    for (let y = here - 3; y <= here + 5; y++) out.push(y);
    return out;
  }, []);

  const doPrint = () => window.print();

  const doShare = async () => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: "Prayer Timetable", url });
      else { await navigator.clipboard.writeText(url); alert("Link copied to clipboard"); }
    } catch { /* user cancelled */ }
  };

  const doExport = () => {
    const blob = new Blob([exportConfig()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "timetable-edits.json";
    a.click();
  };

  const doImport = () => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "application/json";
    inp.onchange = async () => {
      const f = inp.files?.[0]; if (!f) return;
      try { importConfig(await f.text()); reloadConfig(); }
      catch { alert("Invalid file"); }
    };
    inp.click();
  };

  return (
    <div className="app">
      <div className="toolbar no-print">
        <div className="tb-left">
          <button onClick={() => stepMonth(-1)} aria-label="Previous month">‹</button>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {GREG.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <button onClick={() => stepMonth(1)} aria-label="Next month">›</button>
        </div>
        <div className="tb-mid">
          <div className="seg">
            <button className={view === "month" ? "on" : ""} onClick={() => setView("month")}>Month</button>
            <button className={view === "year" ? "on" : ""} onClick={() => setView("year")}>Full year</button>
            <button className={view === "ramadan" ? "on" : ""} onClick={() => setView("ramadan")}>Ramadan</button>
          </div>
        </div>
        <div className="tb-right">
          <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)} title="Colour scheme" disabled={view === "ramadan"}>
            {THEMES.map((t) => <option key={t} value={t}>{t === "auto" ? "Auto (season)" : t[0].toUpperCase() + t.slice(1)}</option>)}
          </select>
          <button onClick={doPrint} className="primary">⤓ Download / Print PDF</button>
          <button onClick={doShare}>Share</button>
          <details className="menu">
            <summary>⋯</summary>
            <div className="menu-pop">
              <label className="row">
                Hijri offset (days):
                <input type="number" min={-2} max={2} defaultValue={config.hijriOffsetDays ?? 0}
                  onChange={(e) => { localStorageHijri(Number(e.target.value)); reloadConfig(); }} />
              </label>
              <button onClick={doExport}>Export edits (JSON)</button>
              <button onClick={doImport}>Import edits (JSON)</button>
              <button onClick={() => { if (confirm("Reset all edits to defaults?")) { resetConfig(); reloadConfig(); } }}>
                Reset to defaults
              </button>
            </div>
          </details>
        </div>
      </div>

      {view === "ramadan" ? (
        <div className="poster-scroll">
          <div className="poster-fit" style={{ ["--ps" as any]: fit }}>
            <PrayerTable year={year} month={month} config={config} ramadan highlightToday onEditDay={setEditIso} />
          </div>
        </div>
      ) : view === "month" ? (
        <div className="poster-scroll">
          <div className="poster-fit" style={{ ["--ps" as any]: fit }}>
            <PrayerTable year={year} month={month} config={config} theme={theme} highlightToday onEditDay={setEditIso} />
          </div>
        </div>
      ) : (
        <div className="year-grid">
          {GREG.map((_, i) => (
            <div className="year-cell" key={i} onClick={() => { setMonth(i + 1); setView("month"); }}>
              <PrayerTable year={year} month={i + 1} config={config} theme={theme} />
            </div>
          ))}
        </div>
      )}

      {editIso && (
        <DayEditor
          isoDate={editIso}
          config={config}
          onClose={() => setEditIso(null)}
          onSaved={() => { reloadConfig(); setEditIso(null); }}
        />
      )}

      <div className="footer-credit no-print">
        Times calculated for {config.location.name}, {config.location.region} ·
        Fajr/Isha {config.calculation.fajrAngle}° · Asr {config.calculation.madhab} ·
        Begin times are automatically generated; Jamat times follow mosque rules.
      </div>
    </div>
  );
}

// small helper to persist hijri offset via the same store
function localStorageHijri(v: number) {
  const KEY = "hm-timetable-config-v1";
  let cur: any = {};
  try { cur = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { /* */ }
  cur.hijriOffsetDays = v;
  localStorage.setItem(KEY, JSON.stringify(cur));
}
