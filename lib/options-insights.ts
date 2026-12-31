import type { OptionChainData, OptionContract } from "./derivatives/types"

const nonnegative = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
export type StrikeInsight = {
  strike: number; callOI: number | null; putOI: number | null;
  callVolume: number | null; putVolume: number | null;
  callIV: number | null; putIV: number | null;
  callOIChange: number | null; putOIChange: number | null;
}
export function optionInsights(chain: OptionChainData) {
  const rows = new Map<number, StrikeInsight>()
  const identities = new Set<string>()
  let invalid = false
  let observed = 0
  let totalContracts = 0
  const value = (c: OptionContract, key: "openInterest" | "volume" | "iv" | "openInterestChange") =>
    chain.isLiveData && c.hasLiveData && (key === "openInterestChange" ? finite(c[key]) : nonnegative(c[key])) ? c[key] as number : null
  for (const c of chain.contracts) {
    if (c.expiry !== chain.expiry || !finite(c.strike) || c.strike <= 0 || (c.type !== "CE" && c.type !== "PE")) { invalid = true; continue }
    const id = c.strike + ":" + c.type
    if (identities.has(id)) { invalid = true; continue }
    identities.add(id); totalContracts++
    const row = rows.get(c.strike) ?? {strike:c.strike,callOI:null,putOI:null,callVolume:null,putVolume:null,callIV:null,putIV:null,callOIChange:null,putOIChange:null}
    if (c.type === "CE") { row.callOI=value(c,"openInterest"); row.callVolume=value(c,"volume"); row.callIV=value(c,"iv"); row.callOIChange=value(c,"openInterestChange") }
    else { row.putOI=value(c,"openInterest"); row.putVolume=value(c,"volume"); row.putIV=value(c,"iv"); row.putOIChange=value(c,"openInterestChange") }
    if (value(c,"openInterest") !== null) observed++
    rows.set(c.strike,row)
  }
  const strikes = [...rows.values()].sort((a,b)=>a.strike-b.strike)
  const completeOI = !invalid && chain.isLiveData && strikes.length > 0 && strikes.every(r=>r.callOI!==null && r.putOI!==null)
  const completeVolume = !invalid && chain.isLiveData && strikes.length > 0 && strikes.every(r=>r.callVolume!==null && r.putVolume!==null)
  const totalCallOI = completeOI ? strikes.reduce((s,r)=>s+r.callOI!,0) : null
  const totalPutOI = completeOI ? strikes.reduce((s,r)=>s+r.putOI!,0) : null
  const callVolume = completeVolume ? strikes.reduce((s,r)=>s+r.callVolume!,0) : null
  const putVolume = completeVolume ? strikes.reduce((s,r)=>s+r.putVolume!,0) : null
  // Compute total intrinsic payout at every supplied strike in O(n) after sorting.
  let callCount=0, callWeighted=0, putCount=totalPutOI??0, putWeighted=completeOI?strikes.reduce((s,r)=>s+r.strike*r.putOI!,0):0
  let min=Infinity; const maxPainStrikes:number[]=[]
  if(completeOI && (totalCallOI!+totalPutOI!)>0) for(const r of strikes){
    putCount-=r.putOI!;putWeighted-=r.putOI!*r.strike
    const pain=Math.max(0,r.strike*callCount-callWeighted+putWeighted-r.strike*putCount)
    const eps=Number.isFinite(min)?Math.max(1e-8,Math.abs(min)*1e-12):0
    if(pain<min-eps){min=pain;maxPainStrikes.splice(0,maxPainStrikes.length,r.strike)}
    else if(Math.abs(pain-min)<=eps)maxPainStrikes.push(r.strike)
    callCount+=r.callOI!;callWeighted+=r.callOI!*r.strike
  }
  const atm = finite(chain.underlyingPrice)&&chain.underlyingPrice>0&&strikes.length ? strikes.reduce((a,b)=>Math.abs(b.strike-chain.underlyingPrice)<Math.abs(a.strike-chain.underlyingPrice)?b:a) : null
  return {strikes,completeOI,observed,totalContracts,expectedContracts:strikes.length*2,totalCallOI,totalPutOI,pcr:totalCallOI!==null&&totalCallOI>0&&totalPutOI!==null?totalPutOI/totalCallOI:null,callVolume,putVolume,maxPainStrikes,atm,invalid}
}
export function compareSnapshotIV(current:OptionChainData,previous:OptionChainData|null){
  if(!previous||!current.isLiveData||!previous.isLiveData||current.provider!==previous.provider||current.segment!==previous.segment||current.underlyingSymbol!==previous.underlyingSymbol||current.expiry!==previous.expiry||!finite(current.timestamp)||!finite(previous.timestamp)||current.timestamp<=previous.timestamp)return null
  const curr=optionInsights(current),prev=optionInsights(previous)
  if(curr.invalid||prev.invalid||!curr.atm)return null
  const prior=prev.strikes.find(r=>r.strike===curr.atm!.strike)
  if(!prior)return null
  return {strike:curr.atm.strike,previousAt:previous.timestamp,currentAt:current.timestamp,call:curr.atm.callIV!==null&&prior.callIV!==null?curr.atm.callIV-prior.callIV:null,put:curr.atm.putIV!==null&&prior.putIV!==null?curr.atm.putIV-prior.putIV:null}
}
/** Calendar-day countdown, not an exchange close-time assertion. */
export function expiryCalendarDays(expiry:string,segment:OptionChainData["segment"],now=Date.now()){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(expiry))return null
  const end=Date.parse(expiry+"T00:00:00Z");if(!Number.isFinite(end)||new Date(end).toISOString().slice(0,10)!==expiry)return null
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:segment==="US_OPTIONS"?"America/New_York":"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now)
  const part=(k:string)=>parts.find(p=>p.type===k)?.value
  const day=Date.parse(part("year")+"-"+part("month")+"-"+part("day")+"T00:00:00Z")
  return Number.isFinite(day)?Math.round((end-day)/86400000):null
}
