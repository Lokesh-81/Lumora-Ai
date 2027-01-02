import { getQuotes,REGION_CONFIG,displayName,type Region } from "@/lib/market"
import { generateMarketSummary,DISCLAIMER } from "@/lib/ai/provider"
import { enforceRateLimit,clientIp } from "@/lib/ratelimit"
import { cachedPublic,publicData,noStoreError } from "@/lib/public-cache"
import { verifiedAiUser,consumeAiBudget } from "@/lib/ai-budget"
import { readJson } from "@/lib/security-policy"
import { z } from "zod"
export const runtime="nodejs"
export const maxDuration=30
const schema=z.enum(["IN","US","GB","JP","GLOBAL"])
async function market(region:Region){const config=REGION_CONFIG[region];return cachedPublic("region-summary",region,180,async()=>{const quotes=await getQuotes(config.watchlist,{withFundamentals:false});return quotes.map(q=>({symbol:q.symbol,name:displayName(q.symbol,q.name),price:q.price,changePercent:q.changePercent}))})}
export async function GET(req:Request){
 const limit=await enforceRateLimit(`summary:${clientIp(req)}`,20,60000);if(limit)return limit
 const parsed=schema.safeParse((new URL(req.url).searchParams.get("region")||"GLOBAL").toUpperCase());if(!parsed.success)return noStoreError("Invalid region")
 try{const movers=await market(parsed.data);return publicData({summary:"",movers,region:parsed.data,analyzed:false},180)}catch{return noStoreError("Market data temporarily unavailable.",503)}
}
export async function POST(req:Request){
 const caller=await verifiedAiUser(req);if(caller.response)return caller.response
 const parsed=await readJson(req,z.object({region:schema}));if(!parsed.ok)return parsed.response
 const quota=await consumeAiBudget(caller.userId);if(quota)return quota
 const region=parsed.data.region
 try{const movers=await market(region);if(!movers.length)return noStoreError("Market data unavailable.",503)
 const snapshot=movers.map(m=>`${m.name} (${m.symbol}): ${m.price}, ${m.changePercent.toFixed(2)}%`).join("\n")
 const summary=await cachedPublic("ai-regional-summary",region+":"+Math.floor(Date.now()/300000),300,()=>generateMarketSummary({region:REGION_CONFIG[region].label,movers:snapshot}))
 return Response.json({summary,movers,region,analyzed:true,disclaimer:DISCLAIMER},{headers:{"Cache-Control":"private, no-store"}})
 }catch{return noStoreError("AI summary temporarily unavailable.",503)}
}
