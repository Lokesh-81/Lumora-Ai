import { cachedPublic, publicData, noStoreError } from "@/lib/public-cache"
import { getQuotes, getChart } from "@/lib/market"
import { UNIVERSES, type Region, type ResearchRow } from "@/lib/research-tools"
import { rsi } from "@/lib/indicators"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
export const runtime="nodejs"
export const maxDuration=30
export async function GET(req:Request){
 const p=new URL(req.url).searchParams, region=p.get("region") as Region
 if(!Object.hasOwn(UNIVERSES,region)||p.size!==1)return noStoreError("Invalid market.")
 const limit=await enforceRateLimit("research-snapshot:"+clientIp(req),6,60000);if(limit)return limit
 try{
  const data=await cachedPublic("research-snapshot-v1",region,300,async()=>{
   const universe=UNIVERSES[region], symbols=universe.map(s=>s[0])
   const [quotes, charts]=await Promise.all([getQuotes(symbols,{withFundamentals:true,withProfile:false,skipAliasFallback:true}),Promise.all(symbols.map(s=>getChart(s,"3mo","1d").catch(()=>[])))])
   const rows:ResearchRow[]=quotes.filter(q=>q.price>0&&Number.isFinite(q.price)).map(q=>{
    const i=symbols.findIndex(s=>s===q.symbol)
    return {symbol:q.symbol,name:q.name,sector:universe[i]?.[1]??q.sector??"Other",currency:q.currency,price:q.price,changePercent:q.changePercent,marketCap:q.marketCap,volume:q.volume,pe:q.trailingPE,rsi:rsi((charts[i]??[]).map(c=>c.c)),earningsAt:q.earningsAt,dividendAt:q.dividendAt,updatedAt:q.updatedAt}
   })
   if(!rows.length)throw Error("No quotes")
   return {rows,requested:symbols.length,asOf:Date.now()}
  })
  return publicData(data,300)
 }catch{return noStoreError("Market data unavailable. Try again later.",503)}
}
