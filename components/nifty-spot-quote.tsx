"use client"
import useSWR from "swr"
import type { Quote } from "@/lib/market"
import { ACTIVE_QUOTE_SWR, fastQuoteUrl, quoteRefreshInterval, quoteTimeLabel } from "@/lib/quote-refresh"

export function NiftySpotQuote(){
 const {data,isLoading,error}=useSWR<{quotes:Quote[]}>(fastQuoteUrl("^NSEI"),async url=>{const res=await fetch(url);if(!res.ok)throw new Error("Quote unavailable");return res.json()}, {...ACTIVE_QUOTE_SWR,refreshInterval:data=>quoteRefreshInterval(data?.quotes?.[0])})
 const quote=data?.quotes?.find(q=>q.symbol==="^NSEI")??data?.quotes?.[0]
 return <div className="space-y-1" aria-live="polite">
  <span className="text-xs text-muted-foreground">NIFTY 50 Spot Index Quote</span>
  <div className="flex flex-wrap items-baseline gap-3">
   {quote&&Number.isFinite(quote.price)&&quote.price>0?<><span className="font-mono text-3xl font-bold text-foreground">{quote.price.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</span><span className="text-sm font-mono font-medium" style={{color:quote.change>=0?"var(--pos)":"var(--neg)"}}>{quote.change>=0?"+":""}{quote.change.toFixed(2)} ({quote.changePercent>=0?"+":""}{quote.changePercent.toFixed(2)}%)</span></>:<span className="text-sm text-muted-foreground">{isLoading?"Loading quote…":error?"Quote temporarily unavailable":"Quote unavailable"}</span>}
  </div>
  {quote&&<p className="text-xs text-muted-foreground">{quoteTimeLabel(quote.marketTime)} · {error?"Refresh failed; last received quote":"Snapshot; data may be delayed."}</p>}
 </div>
}
