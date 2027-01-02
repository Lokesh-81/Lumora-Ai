import { getHomeTickerSymbols,getQuotes } from "@/lib/market"
import { clientIp,enforceRateLimit } from "@/lib/ratelimit"
import { cachedPublic,publicData,noStoreError } from "@/lib/public-cache"
export const runtime="nodejs"
export const maxDuration=20
export async function GET(req:Request){
 const limited=await enforceRateLimit(`tape:${clientIp(req)}`,12,60000);if(limited)return limited
 const params=new URL(req.url).searchParams,raw=params.get("batch")??"0"
 if(!/^\d{1,3}$/.test(raw)||[...params.keys()].some(k=>k!=="batch"))return noStoreError("Invalid batch")
 const symbols=getHomeTickerSymbols(),batch=Number(raw),batchSize=25
 if(String(batch)!==raw||batch>=Math.ceil(symbols.length/batchSize))return noStoreError("Invalid batch")
 try{
  const quotes=await cachedPublic("tape-v2",String(batch),180,()=>getQuotes(symbols.slice(batch*batchSize,batch*batchSize+batchSize),{withFundamentals:false}))
  if(!quotes.length)return noStoreError("Market data temporarily unavailable.",503)
  return publicData({quotes,batch,batchCount:Math.ceil(symbols.length/batchSize)},quotes.every(q=>q.marketState==="CLOSED")?600:180)
 }catch{return noStoreError("Market data temporarily unavailable.",503)}
}
