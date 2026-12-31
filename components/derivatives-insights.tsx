"use client"
import {useEffect,useMemo,useState} from "react"
import type {OptionChainData} from "@/lib/derivatives/types"
import {optionInsights,compareSnapshotIV,expiryCalendarDays} from "@/lib/options-insights"
const fmt=(n:number|null|undefined,d=2)=>n==null||!Number.isFinite(n)?"—":n.toLocaleString("en-IN",{maximumFractionDigits:d})
const pct=(n:number|null)=>n===null?"—":fmt(n)+"%"
const signed=(n:number|null,d=2)=>n===null?"—":(n>0?"+":"")+fmt(n,d)
export function DerivativesInsights({chain}:{chain:OptionChainData}){
 const data=useMemo(()=>optionInsights(chain),[chain])
 const [snapshots,setSnapshots]=useState<{latest:OptionChainData|null;previous:OptionChainData|null}>({latest:null,previous:null})
 useEffect(()=>{setSnapshots(s=>{
  const old=s.latest
  if(!chain.isLiveData||!chain.timestamp)return {latest:null,previous:null}
  if(!old||old.provider!==chain.provider||old.segment!==chain.segment||old.underlyingSymbol!==chain.underlyingSymbol||old.expiry!==chain.expiry)return {latest:chain,previous:null}
  return chain.timestamp> (old.timestamp??0)?{latest:chain,previous:old}:s
 })},[chain])
 const previous=snapshots.latest?.timestamp===chain.timestamp?snapshots.previous:snapshots.latest
 const iv=compareSnapshotIV(chain,previous)
 const days=expiryCalendarDays(chain.expiry,chain.segment)
 const idx=data.atm?data.strikes.findIndex(r=>r.strike===data.atm!.strike):0
 const visible=data.strikes.slice(Math.max(0,idx-6),Math.max(0,idx)+7)
 const largest=Math.max(1,...visible.flatMap(r=>[r.callOI??0,r.putOI??0]))
 return <section className="fo-insights" aria-label="Options market analytics">
  <div className="rt-line"><div><h2 className="font-heading font-bold text-xl">Expiry analytics</h2><p className="rt-muted">One expiry · returned strikes only · no inferred open interest</p></div><div className="fo-asof"><strong>{chain.expiry}</strong><span>{days===null?"Date unavailable":days<0?"Expiry date passed":days===0?"Expiry date today":days+" calendar days left"}</span></div></div>
  <div className="fo-metrics">
   <div><span>Call open interest</span><strong>{fmt(data.totalCallOI,0)}</strong><small>All returned strike pairs</small></div>
   <div><span>Put open interest</span><strong>{fmt(data.totalPutOI,0)}</strong><small>All returned strike pairs</small></div>
   <div><span>Put / call OI ratio</span><strong>{fmt(data.pcr)}</strong><small>Put OI ÷ call OI</small></div>
   <div><span>Max pain</span><strong>{data.maxPainStrikes.length===1?fmt(data.maxPainStrikes[0]):data.maxPainStrikes.length>1?"Multiple":"—"}</strong><small>{data.maxPainStrikes.length>1?data.maxPainStrikes.slice(0,4).map(v=>fmt(v)).join(", ")+(data.maxPainStrikes.length>4?" …":""):"Minimum intrinsic payout on returned strikes"}</small></div>
   <div><span>ATM call / put IV</span><strong>{pct(data.atm?.callIV??null)} / {pct(data.atm?.putIV??null)}</strong><small>{data.atm?"Strike "+fmt(data.atm.strike):"Provider IV only"}</small></div>
   <div><span>Call / put volume</span><strong>{fmt(data.callVolume,0)} / {fmt(data.putVolume,0)}</strong><small>Provider-reported volume</small></div>
  </div>
  {!data.completeOI&&<p className="rt-notice" role="status">Complete OI analytics are unavailable. {data.observed}/{data.expectedContracts} returned strike/type slots have valid OI. Partial or missing observations are not treated as zero.</p>}
  <div className="fo-grid">
   <section className="rt-box">
    <div className="rt-line"><div><h2>Open interest by strike</h2><p className="rt-muted">Up to 13 strikes around ATM · shared scale</p></div><div className="fo-legend"><span><i className="fo-call"/>Call OI</span><span><i className="fo-put"/>Put OI</span></div></div>
    {visible.some(r=>r.callOI!==null||r.putOI!==null)?<div className="fo-bars" role="table" aria-label="Call and put open interest by strike">{visible.map(r=><div key={r.strike} className={"fo-bar-row"+(r.strike===data.atm?.strike?" fo-atm":"")} role="row"><span role="cell" className="fo-left"><span>{fmt(r.callOI,0)}</span>{r.callOI!==null&&<i className="fo-call" style={{width:(r.callOI/largest*100)+"%"}}/>}</span><strong role="cell">{fmt(r.strike)}</strong><span role="cell" className="fo-right">{r.putOI!==null&&<i className="fo-put" style={{width:(r.putOI/largest*100)+"%"}}/>}<span>{fmt(r.putOI,0)}</span></span></div>)}</div>:<div className="rt-empty">No verified open interest returned.</div>}
   </section>
   <section className="rt-box">
    <h2>IV snapshot change</h2><p className="rt-muted">Current ATM strike compared with the same contract in the previous newer provider snapshot seen in this browser. Percentage-point change; not daily change.</p>
    <div className="fo-iv"><div><span>Call IV change</span><strong>{iv?.call==null?"—":signed(iv.call)+" pp"}</strong></div><div><span>Put IV change</span><strong>{iv?.put==null?"—":signed(iv.put)+" pp"}</strong></div></div>
    {iv?<p className="rt-muted">Previous snapshot: {new Date(iv.previousAt).toLocaleString()} · strike {fmt(iv.strike)}</p>:<p className="rt-muted">Refresh after a new snapshot is available to compare IV. No synthetic history.</p>}
   </section>
  </div>
  <div className="rt-table"><table><thead><tr><th>Strike</th><th>Call OI</th><th>Call OI change</th><th>Call IV</th><th>Put OI</th><th>Put OI change</th><th>Put IV</th></tr></thead><tbody>{visible.map(r=><tr key={r.strike} data-atm={r.strike===data.atm?.strike}><td>{fmt(r.strike)}{r.strike===data.atm?.strike?" · ATM":""}</td><td>{fmt(r.callOI,0)}</td><td>{signed(r.callOIChange,0)}</td><td>{pct(r.callIV)}</td><td>{fmt(r.putOI,0)}</td><td>{signed(r.putOIChange,0)}</td><td>{pct(r.putIV)}</td></tr>)}</tbody></table></div>
  <p className="rt-muted">OI change is provider-reported when available. Max pain is a descriptive calculation, not a forecast. Chain coverage varies by provider; option metrics do not represent futures data.</p>
 </section>
}
