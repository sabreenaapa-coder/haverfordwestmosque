"""Header-driven extraction of the 'whole year' master sheet.

Each month block has its own header row; column layout differs between summer
(single Asr column) and winter (separate Asr Shaafi / Asr Hanafi columns), and
the 'Jamaat' columns repeat. We map columns by reading each block's header and
assigning each Jamaat column to the most recent prayer seen to its left.
"""
import openpyxl, json, datetime
from pathlib import Path

SRC = Path(__file__).resolve().parents[2] / "Prayer Times Haverfordwest 2025.xlsx"
OUT = Path(__file__).resolve().parents[1] / "data" / "ground-truth-2025-2026.json"

GREG = {"January":1,"February":2,"March":3,"April":4,"May":5,"June":6,
        "July":7,"August":8,"September":9,"October":10,"November":11,"December":12}

def t(v):
    return f"{v.hour:02d}:{v.minute:02d}" if isinstance(v, datetime.time) else None

def classify(h):
    if not isinstance(h, str): return "blank"     # None / numeric header -> blank jamat col
    s = h.strip().lower()
    if s == "": return "blank"
    if "jama" in s or s.endswith(" j") or s in ("j","jt"): return "jamat"
    if s == "fajr": return "fajr"
    if s == "sunrise": return "sunrise"
    if s in ("dhuhr","zuhr"): return "dhuhr"
    if "asr" in s and "hanafi" in s: return "asrHanafi"
    if "asr" in s: return "asr"            # plain or Shaafi -> canonical asr
    if "maghrib" in s or "magrib" in s: return "maghrib"
    if "isha" in s: return "isha"
    return None

wb = openpyxl.load_workbook(SRC, data_only=True)
ws = wb["whole year"]

headers = [r for r in range(1, ws.max_row+1) if ws.cell(row=r, column=3).value == "Day"]
headers.append(ws.max_row+1)

rows = []
cur_year = 2025
prev_month = None
for hi in range(len(headers)-1):
    hr = headers[hi]
    greg_name = ws.cell(row=hr, column=1).value
    islamic_month = ws.cell(row=hr, column=2).value
    m = GREG.get(greg_name)
    if m is None:
        continue
    if prev_month is not None and m < prev_month:
        cur_year += 1
    prev_month = m

    colmap = {}
    last_prayer = None
    for c in range(4, ws.max_column+1):
        kind = classify(ws.cell(row=hr, column=c).value)
        if kind is None:
            continue
        if kind in ("jamat","blank"):
            # blank-header columns between prayers are that prayer's Jamat (summer style);
            # first one after a prayer wins so trailing empty columns don't clobber it.
            if last_prayer and (last_prayer + "Jamat") not in colmap:
                colmap[last_prayer + "Jamat"] = c
        else:
            colmap[kind] = c
            if kind in ("fajr","dhuhr","asr","maghrib","isha"):
                last_prayer = kind

    for r in range(hr+1, headers[hi+1]):
        day = ws.cell(row=r, column=1).value
        dow = ws.cell(row=r, column=3).value
        if not isinstance(day, (int, float)) or dow in (None, "Day"):
            continue
        day = int(day)
        try:
            datetime.date(cur_year, m, day)
        except ValueError:
            continue
        def cell(field):
            c = colmap.get(field)
            return t(ws.cell(row=r, column=c).value) if c else None
        isl_day = ws.cell(row=r, column=2).value
        rows.append({
            "gregDate": f"{cur_year:04d}-{m:02d}-{day:02d}",
            "gregMonth": greg_name, "gregYear": cur_year, "day": day, "weekday": dow,
            "islamicMonth": islamic_month if isinstance(islamic_month,str) else None,
            "islamicDay": int(isl_day) if isinstance(isl_day,(int,float)) else None,
            "fajr": cell("fajr"), "fajrJamat": cell("fajrJamat"),
            "sunrise": cell("sunrise"),
            "dhuhr": cell("dhuhr"), "dhuhrJamat": cell("dhuhrJamat"),
            "asr": cell("asr"), "asrHanafi": cell("asrHanafi"), "asrJamat": cell("asrJamat"),
            "maghrib": cell("maghrib"), "maghribJamat": cell("maghribJamat"),
            "isha": cell("isha"), "ishaJamat": cell("ishaJamat"),
        })

seen=set(); deduped=[]
for r in rows:
    if r["gregDate"] in seen: continue
    seen.add(r["gregDate"]); deduped.append(r)

OUT.write_text(json.dumps(deduped, indent=2))
print(f"Extracted {len(deduped)} unique day records -> {OUT.name}")
print("May sample :", json.dumps(deduped[0]))
print("Dec sample :", json.dumps(next(r for r in deduped if r['gregMonth']=='December')))
