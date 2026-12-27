import { getQuotes } from "@/lib/market"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
import { symbolSchema } from "@/lib/security-policy"
import { cachedPublic, publicData,noStoreError } from "@/lib/public-cache"
export const runtime="nodejs"
export const maxDuration=25
export async function GET(req:Request){
 const limited=await enforceRateLimit(`quote:${clientIp(req)}`,30,60000);if(limited)return limited
 const params=new URL(req.url).searchParams,raw=params.get("symbols")??""
 if(raw.length>1050||(params.has("summary")&&params.get("summary")!=="1")||[...params.keys()].some(k=>k!=="symbols"&&k!=="summary"))return noStoreError("Invalid symbols")
 const items=raw.split(",").map(s=>s.trim().toUpperCase()).filter(Boolean)
 if(!items.length)return publicData({quotes:[]},60)
 if(items.length>10||items.some(s=>!symbolSchema.safeParse(s).success))return noStoreError("Invalid symbols")
 const symbols=[...new Set(items)].sort(),summary=params.get("summary")==="1"
 try{
  const quotes=await cachedPublic("quote",JSON.stringify([symbols,summary]),60,()=>getQuotes(symbols,{withFundamentals:!summary}))
  if(!quotes.length)return noStoreError("Market data temporarily unavailable.",503)
  return publicData({quotes},60)
 }catch{return noStoreError("Market data temporarily unavailable.",503)}
}
