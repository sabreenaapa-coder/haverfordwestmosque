// Loads the calculation config, merging any locally-saved mosque edits/overrides.
// Edits persist in the browser (localStorage) and can be exported/imported as JSON
// so they can be committed to the repo for everyone.
import { DEFAULT_CONFIG } from "../lib/prayerEngine.js";

const STORAGE_KEY = "hm-timetable-config-v1";

export type TimetableConfig = typeof DEFAULT_CONFIG & {
  hijriOffsetDays?: number;
};

function deepMerge<T>(base: T, patch: any): T {
  if (patch == null) return base;
  if (Array.isArray(patch) || typeof patch !== "object") return patch;
  const out: any = Array.isArray(base) ? [...(base as any)] : { ...(base as any) };
  for (const k of Object.keys(patch)) out[k] = deepMerge((base as any)?.[k], patch[k]);
  return out;
}

export function loadConfig(): TimetableConfig {
  const cfg: TimetableConfig = { ...(DEFAULT_CONFIG as any), hijriOffsetDays: 0 };
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return deepMerge(cfg, JSON.parse(saved));
  } catch {
    /* ignore */
  }
  return cfg;
}

export function saveConfigPatch(patch: any) {
  let cur: any = {};
  try {
    cur = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    /* ignore */
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(deepMerge(cur, patch)));
}

export function setOverride(isoDate: string, fields: Record<string, string | null>) {
  saveConfigPatch({ overrides: { [isoDate]: fields } });
}

export function exportConfig(): string {
  return localStorage.getItem(STORAGE_KEY) || "{}";
}

export function importConfig(json: string) {
  JSON.parse(json); // validate
  localStorage.setItem(STORAGE_KEY, json);
}

export function resetConfig() {
  localStorage.removeItem(STORAGE_KEY);
}
