// Speed value for tanks (tools/bis-calc): how much potency per second a job gets at a given GCD, so tiers can be compared
// with the single-hit estimate: relative damage = hit index of the tier's best set x potency per second at that tier.
//
// A steady-state 60 s cycle model, not a full rotation sim:
// - Every potency, cooldown and rule comes from tools/bis-potency/<patch>.json (TC 7.3 = global 7.3).
// - Per cycle: the fixed GCDs and oGCDs of the cycle, then filler GCDs fill the remaining time. A faster GCD means more
//   filler in the same 60 s; the fixed parts do not grow.
// - The job's burst buff (No Mercy, Fight or Flight) covers `burstGcds(gcd)` GCDs: the strongest GCDs of the cycle go
//   inside, every oGCD and DoT of the burst is applied inside (DoTs snapshot the buff).
// - Cooldowns are pressed in a weave slot (two per GCD). When 60 s is not a whole number of half-GCDs, each 60 s cooldown
//   comes back late by the remainder ("drift"), so the cycle is that much longer and the fixed parts come less often.
//   2.50 / 2.45 / 2.40 do not drift, 2.46 / 2.42 do, as The Balance says for Gunbreaker.
// - Auto-attacks (potency per second, independent of the weapon's delay) and DoT ticks are multiplied by the skill speed
//   multiplier (1000 + floor(130 x speed / div)) / 1000 (Akhmorning; xivgear sksTickMulti).
// Not modelled: party raid buffs, downtime and phase transitions, latency (the 9-GCD burst needs a late weave), potions.
import {readFileSync} from 'node:fs';

export function loadPotency(patch,root=new URL('../../',import.meta.url)){
 return JSON.parse(readFileSync(new URL(`tools/bis-potency/${patch}.json`,root),'utf8'));
}

// Skill speed multiplier for DoTs and auto-attacks.
export const speedMultiplier=(speed,div)=>(1000+Math.floor(130*speed/div))/1000;

// Seconds a 60 s cooldown comes back late when it can only be pressed on a weave slot (every half GCD).
export function drift(gcd,period=60){
 const slot=Math.round(gcd*1000)/2,total=period*1000;   // half a GCD in milliseconds
 return Math.round((Math.ceil(total/slot-1e-9)*slot-total))/1000;
}

const sum=a=>a.reduce((x,y)=>x+y,0);

// Potency per second of one job at one GCD. spd: skill speed multiplier of the set (DoTs, autos).
// The cycle (spec.cycle) lasts `period` seconds and holds `windows` burst buffs of a 60 s cooldown.
export function potencyPerSecond(spec,{gcd,spd=1}){
 const cyc=spec.cycle,mag=spec.magicGcd??gcd;           // magic GCDs that skill speed does not touch (PLD)
 const d=drift(gcd,60),len=cyc.period+cyc.windows*d;
 const timeOf=a=>a.magic?mag:gcd,potOf=a=>a.p+(a.with||0);
 // Fixed GCDs of the cycle, then filler loops in the time left.
 const fixedTime=sum(cyc.gcds.map(a=>timeOf(a)*(a.n||1))),loopTime=sum(spec.filler.map(timeOf));
 const loops=(len-fixedTime)/loopTime;
 const fixedPot=sum(cyc.gcds.map(a=>potOf(a)*(a.n||1))),loopPot=sum(spec.filler.map(potOf));
 // Burst: the strongest GCDs that can sit in a buff (burst: how many of that GCD can) go inside.
 const k=cyc.windows*spec.burstGcds(gcd,mag);
 const pool=[...cyc.gcds.flatMap(a=>Array.from({length:a.burst||0},()=>potOf(a))),
  ...spec.filler.flatMap(a=>Array.from({length:Math.floor(loops)},()=>potOf(a)))].sort((x,y)=>y-x);
 const whole=Math.floor(k),inBurstGcd=sum(pool.slice(0,whole))+(k-whole)*(pool[whole]||0);
 const ogcd=sum(cyc.ogcds.map(x=>x.p*(x.n||1))),ogcdBurst=sum(cyc.ogcds.map(x=>x.p*(x.burst||0)));
 const dot=sum(cyc.dots.map(x=>x.tick*x.ticks*(x.n||1)))*spd,dotBurst=sum(cyc.dots.map(x=>x.tick*x.ticks*(x.burst||0)))*spd;
 const base=fixedPot+loops*loopPot+ogcd+dot;
 const burst=(spec.buff.mult-1)*(inBurstGcd+ogcdBurst+dotBurst);
 const autos=spec.autoPerSecond*spd*len;
 return {perSecond:(base+burst+autos)/len,drift:d,burstGcds:k/cyc.windows,loops,cycle:len};
}

// Job rules: how many GCDs the burst buff covers.
const RULES={
 // xivgear pld_sheet_sim (global 7.3, commit 0611472): 4 physical + 4 magic GCDs under 19.75 s -> always 9 GCDs;
 // 19.75 to 19.85 s -> alternate 8 and 9; otherwise 8.
 PLD:(gcd,mag)=>{const t=4*gcd+4*mag;return t<19.75?9:t<19.85?8.5:8},
 // The Balance GNB (7.3): faster than 2.50 can get a 9th GCD in No Mercy with a late weave; 2.45 needs about 50 ms
 // latency or less, 2.46 is not listed. Modelled as: 8 GCDs + the late-weave lead (0.4 s) fit in the 20 s buff.
 GNB:gcd=>8*gcd+.4<=20+1e-9?9:8,
};

// The job spec from the potency table: tables give potencies; the rule decides the burst size.
export function jobSpec(table,job){
 const j=table.jobs?.[job];if(!j)return null;
 const rule=RULES[job];if(!rule)return null;
 return {...j,burstGcds:rule};
}
