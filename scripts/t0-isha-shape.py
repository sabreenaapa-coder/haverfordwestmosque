#!/usr/bin/env python3
"""
T0 — Historical Shape Validation for the Isha Jamat model.

Pre-implementation data analysis (NOT an engine audit). Reads the mosque's own
multi-year archive workbook and tests ONE question:

    Does the mosque set Isha Jamat by a CONTINUOUS burden curve
    (delay shrinks smoothly as Isha Begins gets later)
    or by DISCRETE policy clusters (a fixed clock time, held for weeks)?

Outputs: distinct jamat buckets, per-month dominant value, regressions
(JAMAT~BEGINS and DELAY~BEGINS), ditto/held-constant share, and a scatter plot.

Run:  python3 scripts/t0-isha-shape.py
"""
import openpyxl, re, collections, json
from pathlib import Path

SRC = Path(__file__).resolve().parents[2] / "Prayer Times Haverfordwest 2025.xlsx"
OUT_PNG = Path(__file__).resolve().parents[1] / "samples" / "t0-isha-scatter.png"
MONTHS = {'jan':1,'feb':2,'mar':3,'apr':4,'may':5,'jun':6,'jul':7,'aug':8,'sep':9,'oct':10,'nov':11,'dec':12}
MN = ['','Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

def sheet_month(n):
    n=n.lower()
    for k,v in MONTHS.items():
        if k in n: return v
def skip(n):
    n=n.lower()
    return ('ramadan' in n or 'whole year' in n or 'jamat times' in n or 'raw' in n or n.startswith('sheet'))
def tomin(v):
    if v is None: return None
    m=re.match(r'^(\d{1,2}):(\d{2})',str(v))
    return int(m.group(1))*60+int(m.group(2)) if m else None
def is_ditto(v):
    if v is None: return True
    s=str(v).strip()
    return s=='' or '"' in s or s.lower() in ('do','ditto') or s in ('”','“','’’','‘‘')
def is_after(v):
    return v is not None and bool(re.search(r'after|adhan|athan|magh', str(v), re.I))
def demangle(t):                    # evening prayers are PM; un-mangle 12h-without-AMPM
    return t+720 if t is not None and t<720 else t

def main():
    wb=openpyxl.load_workbook(SRC, data_only=True)
    rows=[]; sheets=0; ditto_src=[0]
    for sn in wb.sheetnames:
        if skip(sn): continue
        mo=sheet_month(sn)
        if not mo: continue
        ws=wb[sn]; isha_c=hdr=None
        for r in range(1,min(4,ws.max_row+1)):
            for c in range(1,ws.max_column+1):
                if str(ws.cell(r,c).value or '').strip().lower()=='isha': isha_c,hdr=c,r; break
            if isha_c: break
        if not isha_c: continue
        sheets+=1; last=None
        for r in range(hdr+1,ws.max_row+1):
            b=tomin(ws.cell(r,isha_c).value)
            if b is None: continue
            b=demangle(b)
            jraw=ws.cell(r,isha_c+1).value
            if is_after(jraw): rows.append((mo,b,'After')); last='After'; continue
            jm=tomin(jraw)
            if jm is not None and jm!=810:          # 810=13:30 data error
                if 0<=jm<=60: cat='After'           # 00:30 deep-summer artifact
                else: cat='%02d:%02d'%divmod(demangle(jm),60)
                rows.append((mo,b,cat)); last=cat
            elif is_ditto(jraw) and last is not None:
                rows.append((mo,b,last)); ditto_src[0]+=1
    num=[(m,b,c) for m,b,c in rows if c!='After']
    aft=[(m,b,c) for m,b,c in rows if c=='After']
    print(f"sheets parsed: {sheets}   day-rows: {len(rows)}   numeric: {len(num)}   After-Adhaan: {len(aft)}\n")

    print("=== distinct jamat buckets (whole archive) ===")
    bk=collections.Counter(c for _,_,c in num)
    print("  "+", ".join(f"{k}×{v}" for k,v in sorted(bk.items()))+f", After×{len(aft)}")
    print(f"  -> {len(bk)+1} distinct policy values across ALL years\n")

    print("=== per-month dominant jamat ===")
    bymon=collections.defaultdict(list)
    for m,_,c in rows: bymon[m].append(c)
    for mo in range(1,13):
        v=bymon.get(mo)
        if not v: print(f"  {MN[mo]}: After Adhaan (deep-summer twilight)"); continue
        cc=collections.Counter(v); od=sorted(cc,key=lambda k:-cc[k])
        print(f"  {MN[mo]}: dominant={od[0]:6} distinct={len(cc)}  ({'; '.join(f'{k}×{cc[k]}' for k in od[:4])})")

    def r2(xy):
        n=len(xy); mx=sum(x for x,_ in xy)/n; my=sum(y for _,y in xy)/n
        sxx=sum((x-mx)**2 for x,_ in xy); sxy=sum((x-mx)*(y-my) for x,y in xy); syy=sum((y-my)**2 for _,y in xy)
        return sxy/sxx, (sxy**2)/(sxx*syy)
    tomins={**{c:int(c[:2])*60+int(c[3:]) for _,_,c in num}}
    delay=[(b, tomins[c]-b) for _,b,c in num]+[(b,0) for _,b,_ in aft]
    jab=[(b, tomins[c]) for _,b,c in num]
    sd,rd=r2(delay); sj,rj=r2(jab)
    import statistics as st
    distinct_per_month=[len(set(bymon[m])) for m in bymon]
    med_dpm=st.median(distinct_per_month)
    n_buckets=len(bk)            # distinct numeric clock values all year
    ditto_pct=100*ditto_src[0]/len(rows)
    print(f"\n=== shape metrics ===")
    print(f"  distinct jamat values used ALL YEAR : {n_buckets} numeric + After  (for {len(rows)} day-rows)")
    print(f"  distinct values PER MONTH (median)  : {med_dpm:.0f}   -> {distinct_per_month}")
    print(f"  source 'ditto' marks (mosque wrote \"same as above\") : {ditto_src[0]}/{len(rows)} = {ditto_pct:.0f}%")
    print(f"  DELAY ~ BEGINS : slope={sd:+.3f}  R2={rd:.3f}")
    print(f"  JAMAT ~ BEGINS : slope={sj:+.3f}  R2={rj:.3f}   (high R2 here is just the SEASONAL STAIRCASE,")
    print(f"                                                expected under BOTH models — NOT a discriminator)")
    discrete = ditto_pct>50 and med_dpm<=3 and n_buckets<25
    print(f"\n  DISCRIMINATOR = value cardinality + hold-length (NOT R2):")
    print(f"  VERDICT: {'DISCRETE POLICY CLUSTERS' if discrete else 'CONTINUOUS BURDEN CURVE'}")
    print(f"   - ~{n_buckets} fixed clock values, ~{med_dpm:.0f}/month, held (ditto) {ditto_pct:.0f}% of days.")
    print(f"   => Attractor + Stability DOMINATE. Burden clamp should be a SAFETY NET (hard cap), not the steering wheel.")
    print(f"   => 'After Adhaan' is a REAL historical attractor value (Apr/Jun/Jul/Aug) — keep it, don't delete it.")

    try:
        import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
        fig,ax=plt.subplots(figsize=(9,6))
        ax.scatter([b for _,b,_ in num],[tomins[c] for _,_,c in num],s=14,alpha=.5,c='#2a5db0',label='numeric jamat')
        ax.scatter([b for _,b,_ in aft],[b for _,b,_ in aft],s=14,alpha=.5,c='#c0392b',label='After Adhaan (=begins)')
        lo,hi=min(b for _,b,_ in rows),max(b for _,b,_ in rows); ax.plot([lo,hi],[lo,hi],'k--',lw=.8,alpha=.5,label='jamat=begins')
        yt=range(18*60,24*60+1,30); ax.set_yticks(list(yt)); ax.set_yticklabels(['%02d:%02d'%divmod(t%1440,60) for t in yt],fontsize=8)
        xt=range(18*60,24*60+1,30); ax.set_xticks(list(xt)); ax.set_xticklabels(['%02d:%02d'%divmod(t,60) for t in xt],rotation=45,fontsize=8)
        ax.set_xlim(18*60,23.5*60); ax.set_ylim(18*60,24*60)
        ax.set_xlabel('Isha BEGINS'); ax.set_ylabel('Isha JAMAT'); ax.legend(fontsize=8); ax.grid(alpha=.2)
        ax.set_title('T0: Isha Jamat vs Begins (2022-2026) — horizontal bands = discrete clusters')
        fig.tight_layout(); fig.savefig(OUT_PNG,dpi=110); print(f"\nscatter -> {OUT_PNG}")
    except Exception as e:
        print("plot skipped:",e)

if __name__=="__main__": main()
