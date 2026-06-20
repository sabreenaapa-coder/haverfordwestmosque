import { useState } from "react";
import { buildDay } from "../lib/prayerEngine.js";
import { setOverride } from "../config/timetableConfig";
import type { TimetableConfig } from "../config/timetableConfig";

const FIELDS: { key: string; label: string }[] = [
  { key: "fajr", label: "Fajr begins" }, { key: "fajrJamat", label: "Fajr Jamat" },
  { key: "sunrise", label: "Sunrise" },
  { key: "dhuhr", label: "Dhuhr begins" }, { key: "dhuhrJamat", label: "Dhuhr Jamat" },
  { key: "asr", label: "Asr begins" }, { key: "asrJamat", label: "Asr Jamat" },
  { key: "maghrib", label: "Maghrib" },
  { key: "isha", label: "Isha begins" }, { key: "ishaJamat", label: "Isha Jamat" },
];

export default function DayEditor({
  isoDate, config, onClose, onSaved,
}: { isoDate: string; config: TimetableConfig; onClose: () => void; onSaved: () => void; }) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const computed = buildDay(y, m, d, config) as any;
  const [vals, setVals] = useState<Record<string, string>>(
    Object.fromEntries(FIELDS.map((f) => [f.key, computed[f.key] ?? ""]))
  );

  const save = () => {
    const patch: Record<string, string | null> = {};
    for (const f of FIELDS) {
      const v = vals[f.key]?.trim();
      // Only store fields that differ from the auto-computed value, as overrides.
      if (v && v !== (computed[f.key] ?? "")) patch[f.key] = v;
    }
    setOverride(isoDate, patch);
    onSaved();
  };

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Edit {isoDate}</h3>
        <p className="hint">Leave a value as-is to keep the automatic time. Edits are saved locally and override the calculation for this day only.</p>
        <div className="edit-grid">
          {FIELDS.map((f) => (
            <label key={f.key}>
              <span>{f.label}</span>
              <input
                type="time"
                value={vals[f.key] || ""}
                onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          <button className="primary" onClick={save}>Save override</button>
        </div>
      </div>
    </div>
  );
}
