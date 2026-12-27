"use client"
import useSWR from "swr"
import type { Quote } from "@/lib/market"

export function NiftySpotQuote(){
 const {data,isLoading,error}=useSWR<{quotes:Quote[]}>("/api/quote?summary=1&symbols=%5ENSEI",{revalidateOnFocus:false,revalidateOnReconnect:false,refreshInterval:0,dedupingInterval:60000})
 const quote=data?.quotes?.find(q=>q.symbol==="^NSEI")??data?.quotes?.[0]
 return <div className="space-y-1" aria-live="polite">
  <span className="text-xs text-muted-foreground">NIFTY 50 Spot Index Quote</span>
  <div className="flex flex-wrap items-baseline gap-3">
   {quote&&Number.isFinite(quote.price)&&quote.price>0?<><span className="font-mono text-3xl font-bold text-foreground">{quote.price.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</span><span className="text-sm font-mono font-medium" style={{color:quote.change>=0?"var(--pos)":"var(--neg)"}}>{quote.change>=0?"+":""}{quote.change.toFixed(2)} ({quote.changePercent>=0?"+":""}{quote.changePercent.toFixed(2)}%)</span></>:<span className="text-sm text-muted-foreground">{isLoading?"Loading quote…":error?"Quote temporarily unavailable":"Quote unavailable"}</span>}
  </div>
  {quote?.updatedAt&&<p className="text-xs text-muted-foreground">As of {new Date(quote.updatedAt).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit"})} IST · Data may be delayed.</p>}
 </div>
}
