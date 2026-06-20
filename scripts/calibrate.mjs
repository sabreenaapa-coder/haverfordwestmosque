// Reverse-engineer the calculation convention behind the existing timetables.
import * as adhan from "adhan";
import { DateTime } from "luxon";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dir = dirname(fileURLToPath(import.meta.url));
const days = JSON.parse(readFileSync(join(__dir, "..", "data", "ground-truth-clean.json"), "utf8"));

const LAT = 51.8014, LNG = -4.9709, TZ = "Europe/London";
const coords = new adhan.Coordinates(LAT, LNG);
const toMin = (s) => { if (!s) return null; const [h,m]=s.split(":").map(Number); return h*60+m; };
const dtMin = (d) => { const t=DateTime.fromJSDate(d,{zone:TZ}); return t.hour*60+t.minute; };
const MONTH = (d)=>Number(d.gregDate.slice(5,7));
const WINTER = (d)=>[10,11,12,1,2].includes(MONTH(d));   // clean, no persistent twilight

function pt(d, fajrAngle, ishaAngle, madhab, hl) {
  const p = new adhan.CalculationParameters("Custom", fajrAngle, ishaAngle);
  p.madhab = madhab; p.highLatitudeRule = hl;
  const [y,m,dd]=d.gregDate.split("-").map(Number);
  return new adhan.PrayerTimes(coords, new Date(Date.UTC(y,m-1,dd,12)), p);
}
function errFor(prayer, angleField, set, fajrA, ishaA, madhab, hl) {
  const e=[];
  for (const d of set) {
    const truth=toMin(d[prayer]); if(truth==null) continue;
    const p=pt(d,fajrA,ishaA,madhab,hl);
    const c=p[prayer]; if(!c||isNaN(c)) continue;
    e.push(Math.abs(dtMin(c)-truth));
  }
  e.sort((a,b)=>a-b);
  return { mean:+(e.reduce((s,x)=>s+x,0)/e.length).toFixed(2), median:e[Math.floor(e.length/2)], n:e.length };
}

const HL = adhan.HighLatitudeRule;
console.log(`Days: ${days.length}  (winter subset: ${days.filter(WINTER).length})\n`);

// 1) Fajr angle (winter only, where twilight is real)
console.log("FAJR angle fit (winter months, TwilightAngle HL):");
let bestF=null;
for (const a of [13,14,15,16,17,18,19,20]) {
  const r=errFor("fajr","",days.filter(WINTER),a,17,adhan.Madhab.Shafi,HL.TwilightAngle);
  if(!bestF||r.median<bestF.r.median||(r.median===bestF.r.median&&r.mean<bestF.r.mean)) bestF={a,r};
  console.log(`  ${a}° -> median=${r.median}m mean=${r.mean}m`);
}
console.log(`  => best Fajr angle ~ ${bestF.a}°\n`);

// 2) Isha angle (winter only)
console.log("ISHA angle fit (winter months):");
let bestI=null;
for (const a of [13,14,15,16,17,18,19]) {
  const r=errFor("isha","",days.filter(WINTER),18,a,adhan.Madhab.Shafi,HL.TwilightAngle);
  if(!bestI||r.median<bestI.r.median||(r.median===bestI.r.median&&r.mean<bestI.r.mean)) bestI={a,r};
  console.log(`  ${a}° -> median=${r.median}m mean=${r.mean}m`);
}
console.log(`  => best Isha angle ~ ${bestI.a}°\n`);

// 3) Asr madhab (all year)
console.log("ASR madhab (all year):");
for (const [name,mad] of [["Shafi",adhan.Madhab.Shafi],["Hanafi",adhan.Madhab.Hanafi]]) {
  const r=errFor("asr","",days,bestF.a,bestI.a,mad,HL.TwilightAngle);
  console.log(`  ${name}: median=${r.median}m mean=${r.mean}m`);
}
console.log();

// 4) Sunrise / Dhuhr / Maghrib sanity (all year, angle-independent)
console.log("ANGLE-INDEPENDENT prayers (all year):");
for (const p of ["sunrise","dhuhr","maghrib"]) {
  const r=errFor(p,"",days,bestF.a,bestI.a,adhan.Madhab.Shafi,HL.TwilightAngle);
  console.log(`  ${p.padEnd(8)} median=${r.median}m mean=${r.mean}m`);
}
console.log();

// 5) Summer high-latitude behaviour: compare TwilightAngle vs MiddleOfNight vs SeventhOfNight for Fajr+Isha
console.log("SUMMER high-latitude rule fit (May-Aug), Fajr+Isha combined median:");
const summer=days.filter(d=>[5,6,7,8].includes(MONTH(d)));
for (const [name,hl] of [["TwilightAngle",HL.TwilightAngle],["MiddleOfNight",HL.MiddleOfTheNight],["SeventhOfNight",HL.SeventhOfTheNight]]) {
  const f=errFor("fajr","",summer,bestF.a,bestI.a,adhan.Madhab.Shafi,hl);
  const i=errFor("isha","",summer,bestF.a,bestI.a,adhan.Madhab.Shafi,hl);
  console.log(`  ${name.padEnd(16)} fajr med=${f.median}m  isha med=${i.median}m`);
}
