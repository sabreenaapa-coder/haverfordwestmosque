import json, datetime
from pathlib import Path
base = Path(__file__).resolve().parents[1] / "data"
raw = json.loads((base/"ground-truth-2025-2026.json").read_text())

GREG = {"January":1,"February":2,"March":3,"April":4,"May":5,"June":6,"July":7,
        "August":8,"September":9,"October":10,"November":11,"December":12}
PM_FIELDS = {"dhuhr","dhuhrJamat","asr","asrHanafi","asrJamat","maghrib","maghribJamat","isha","ishaJamat"}
AM_FIELDS = {"fajr","fajrJamat","sunrise"}

def norm(field, v):
    if not v: return None
    h,m = map(int, v.split(":"))
    if field in PM_FIELDS and h < 12:
        h += 12
    return f"{h:02d}:{m:02d}"

clean=[]
for r in raw:
    try:
        datetime.date(r["gregYear"], GREG[r["gregMonth"]], r["day"])
    except (ValueError, KeyError):
        continue
    for f in list(AM_FIELDS|PM_FIELDS):
        if f in r: r[f] = norm(f, r[f])
    clean.append(r)

(base/"ground-truth-clean.json").write_text(json.dumps(clean, indent=2))
from collections import Counter
miss=Counter()
for r in clean:
    for f in ["fajr","sunrise","dhuhr","asr","maghrib","isha"]:
        if not r[f]: miss[f]+=1
print(f"{len(clean)} valid days. null begin-times: {dict(miss)}")
for r in (clean[0], next(x for x in clean if x['gregMonth']=='December')):
    print(r["gregDate"], "fajr",r["fajr"],"sun",r["sunrise"],"dhuhr",r["dhuhr"],"asr",r["asr"],"asrH",r["asrHanafi"],"mag",r["maghrib"],"isha",r["isha"])
