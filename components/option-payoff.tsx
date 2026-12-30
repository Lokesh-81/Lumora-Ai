"use client"
import { useMemo,useState } from "react"
import Link from "next/link"
import { calculateTheoreticalOption } from "@/lib/derivatives/black-scholes"
import { payoffAtExpiry,payoffLimits,validPayoff,type PayoffInput } from "@/lib/option-payoff"
import type { OptionChainData } from "@/lib/derivatives/types"

const fmt=(n:number|null|undefined,d=2)=>n==null||Number.isNaN(n)?"—":!Number.isFinite(n)?"Unbounded":n.toLocaleString("en-IN",{maximumFractionDigits:d,minimumFractionDigits:d})
export function OptionPayoff({chain,atm,time,volatility,rate,modelMode}:{chain:OptionChainData;atm:number;time:number;volatility:number;rate:number;modelMode:"exchange"|"theoretical"}){
  const [strike,setStrike]=useState(atm)
  const [right,setRight]=useState<"CE"|"PE">("CE")
  const [side,setSide]=useState<"long"|"short">("long")
  const [units,setUnits]=useState("1")
  const [manual,setManual]=useState("")
  const [source,setSource]=useState<"selected"|"manual">("selected")
  const strikes=useMemo(()=>[...new Set(chain.contracts.map(c=>c.strike))].sort((a,b)=>a-b),[chain])
  const activeStrike=strikes.includes(strike)?strike:atm
  const c=chain.contracts.find(c=>c.strike===activeStrike&&c.type===right)
  const model=chain.underlyingPrice>0&&activeStrike>0?calculateTheoreticalOption(chain.underlyingPrice,activeStrike,time,volatility,rate,right):null
  const selected=modelMode==="theoretical"?model?.theoreticalPrice:c?.hasLiveData?c.premium:null
  const premium=source==="manual"?(manual.trim()?Number(manual):NaN):selected??NaN
  const input:PayoffInput={strike:activeStrike,premium,right,side,units:Number(units)}
  const valid=!!c&&validPayoff(input)
  const limits=valid?payoffLimits(input):null
  const unit=chain.segment==="US_OPTIONS"?"USD":"INR"
  const lo=0,hi=Math.max(activeStrike*1.3,chain.underlyingPrice*1.25,(limits?.breakEven??0)*1.1,1)
  const points=valid?Array.from(new Set([lo,activeStrike,hi,...Array.from({length:31},(_,i)=>hi*i/30)] )).sort((a,b)=>a-b).map(x=>({x,y:payoffAtExpiry(input,x)})):[]
  const ys=[0,...points.map(p=>p.y)],min=Math.min(...ys),max=Math.max(...ys),span=Math.max(max-min,1)
  const path=points.map((p,i)=>(i?"L":"M")+(48+(p.x/hi)*598)+" "+(16+(max-p.y)/span*155)).join(" ")
  const zero=16+max/span*155
  const quote=(v:number|null|undefined)=>fmt(v,4)
  const useModel=modelMode==="theoretical"
  const context=`Explain the selected ${chain.underlyingName} ${chain.expiry} ${activeStrike} ${right} option for educational research. Underlying spot ${chain.underlyingPrice}; premium ${valid?premium:"unavailable"} (${source==="manual"?"hypothetical input":useModel?"theoretical model":"provider snapshot"}); PCR ${chain.pcr??"unavailable"}. Explain expiry, moneyness, time decay and payoff risks. Do not invent missing market data or recommend a trade.`
  const field="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm text-foreground"
  return <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-6 space-y-5" aria-label="Contract and payoff analysis">
    <div className="flex flex-wrap gap-3 justify-between items-start"><div><h2 className="text-xl font-semibold">Contract &amp; payoff analysis</h2><p className="text-sm text-muted-foreground mt-1">Select a strike and inspect the outcome at expiry. No orders are placed.</p></div><Link prefetch={false} href={"/chat?symbol="+encodeURIComponent(chain.underlyingSymbol)+"&research="+encodeURIComponent(context)} className="cin-btn">Ask AI about this contract ↗</Link></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-xs font-semibold space-y-1">Strike<select aria-label="Payoff strike" className={field} value={activeStrike} onChange={e=>setStrike(Number(e.target.value))}>{strikes.map(s=><option key={s} value={s}>{fmt(s,0)}{s===atm?" · ATM":""}</option>)}</select></label>
      <label className="text-xs font-semibold space-y-1">Contract<select aria-label="Payoff contract" className={field} value={right} onChange={e=>setRight(e.target.value as "CE"|"PE")}><option value="CE">Call (CE)</option><option value="PE">Put (PE)</option></select></label>
      <label className="text-xs font-semibold space-y-1">Position<select aria-label="Payoff position" className={field} value={side} onChange={e=>setSide(e.target.value as "long"|"short")}><option value="long">Buy / long</option><option value="short">Sell / short</option></select></label>
      <label className="text-xs font-semibold space-y-1">Total units<input aria-label="Payoff total units" className={field} type="number" min="1" max="1000000" step="1" value={units} onChange={e=>setUnits(e.target.value)}/></label>
      <label className="text-xs font-semibold space-y-1">Premium source<select aria-label="Premium source" className={field} value={source} onChange={e=>setSource(e.target.value as "selected"|"manual")}><option value="selected">{useModel?"Theoretical value":"Provider premium"}</option><option value="manual">Hypothetical input</option></select></label>
    </div>
    {source==="manual"&&<label className="block max-w-xs text-xs font-semibold space-y-1">Hypothetical premium per unit ({unit})<input aria-label="Hypothetical premium" className={field} type="number" min="0" step="0.01" value={manual} onChange={e=>setManual(e.target.value)}/></label>}
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">{[
      ["Premium / unit",fmt(premium)],["Delta",quote(useModel?model?.delta:c?.delta)],["Gamma",quote(useModel?model?.gamma:c?.gamma)],["Theta / day",quote(useModel?model?.thetaDaily:c?.theta)],["Vega / 1% IV",quote(useModel?model?.vega1Pct:c?.vega)],["OI change",fmt(c?.openInterestChange,0)]
    ].map(([label,value])=><div className="p-3 rounded-xl border border-[var(--line)]" key={label}><p className="text-xs text-muted-foreground">{label}</p><strong className="block mt-1 tabular-nums">{value}</strong></div>)}</div>
    <p className="text-xs text-muted-foreground">{useModel?`Model Greeks use assumed annual volatility ${(volatility*100).toFixed(1)}% and interest rate ${(rate*100).toFixed(1)}%; these are not exchange values.`:"Provider Greeks are displayed only when available; select Theoretical Model to calculate hypothetical Greeks."} Units are user-entered, not verified exchange lot sizes.</p>
    {!valid?<p className="rounded-xl border border-[var(--line)] p-4 text-sm text-muted-foreground">Payoff unavailable until a premium and valid number of units are supplied. Choose Theoretical Model, or enter a hypothetical premium.</p>:<>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">{[["Expiry breakeven",limits!.breakEven===null?"None at nonnegative spot":fmt(limits!.breakEven)],["Premium total",fmt(limits!.premiumTotal)+" "+unit],["Best expiry P/L",fmt(limits!.maxProfit)+(Number.isFinite(limits!.maxProfit)?" "+unit:"")],["Max loss",fmt(Math.max(0,limits!.maxLoss))+(Number.isFinite(limits!.maxLoss)?" "+unit:"")]].map(([name,value])=><div className="p-3 border border-[var(--line)] rounded-xl" key={name}><p className="text-xs text-muted-foreground">{name}</p><strong className="block mt-1 tabular-nums">{value}</strong></div>)}</div>
      <figure className="rounded-xl border border-[var(--line)] p-3">
        <figcaption className="text-xs font-semibold mb-2">Hypothetical profit / loss at expiry ({unit})</figcaption>
        <svg role="img" aria-label="Expiry payoff versus underlying price" viewBox="0 0 680 202" className="w-full h-auto min-h-32 text-foreground">
          <line x1="48" x2="646" y1={zero} y2={zero} stroke="currentColor" strokeDasharray="4 4" opacity=".45"/><line x1="48" y1="16" x2="48" y2="171" stroke="currentColor" opacity=".2"/><path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/><text x="42" y="14" fontSize="10" textAnchor="end" fill="currentColor">{fmt(max,0)}</text><text x="42" y="175" fontSize="10" textAnchor="end" fill="currentColor">{fmt(min,0)}</text><text x="48" y="190" fontSize="10" fill="currentColor">0</text><text x="646" y="190" fontSize="10" fill="currentColor" textAnchor="end">{fmt(hi,0)}</text><text x="347" y="199" fontSize="10" fill="currentColor" textAnchor="middle">Underlying price at expiry</text>
        </svg>
        <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">{[.9,1,1.1].map(f=><p key={f}>Spot {fmt(chain.underlyingPrice*f,0)}<strong className="block text-foreground">{fmt(payoffAtExpiry(input,chain.underlyingPrice*f))}</strong></p>)}</div>
      </figure>
      <p className="text-xs text-muted-foreground">Expiry-only illustration; excludes fees, taxes, margins and assignment effects. Short calls can have unlimited loss. This is not a trade recommendation.</p>
    </>}
  </section>
}
