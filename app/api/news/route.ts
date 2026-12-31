import { createHash } from "node:crypto"
import { getNewsSnapshot } from "@/lib/news"
import { headlineTopic,isNewsTicker } from "@/lib/news-intelligence"
import { displayName,resolveSymbol } from "@/lib/market"
import { generateNewsSentiment } from "@/lib/ai/provider"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
import { cachedPublic,publicData,noStoreError } from "@/lib/public-cache"
import { readJson,researchSchema,symbolSchema,untrustedText } from "@/lib/security-policy"
import { verifiedAiUser,consumeAiBudget } from "@/lib/ai-budget"
export const runtime="nodejs"
export const maxDuration=30
async function headlines(symbol:string){
 return cachedPublic("headlines-v2",symbol,300,async()=>{
  const raw=await getNewsSnapshot(symbol,15)
  const items=raw.filter(n=>{try{return ["https:","http:"].includes(new URL(n.link).protocol)}catch{return false}}).map(n=>({...n,title:untrustedText(n.title,500),publisher:untrustedText(n.publisher,100),topic:headlineTopic(n.title)}))
  return {items,receivedAt:Date.now(),source:"Yahoo Finance news search"}
 })
}
export async function GET(req:Request){
 const limited=await enforceRateLimit(`news:${clientIp(req)}`,20,60000);if(limited)return limited
 const params=new URL(req.url).searchParams;const parsed=symbolSchema.safeParse(params.get("symbol"));if(!parsed.success||params.size!==1)return noStoreError("Invalid symbol")
 const symbol=resolveSymbol(parsed.data.toUpperCase());if(!isNewsTicker(symbol))return noStoreError("Invalid instrument ticker")
 try{const result=await headlines(symbol);return publicData({...result,items:result.items.map(n=>({...n,sentiment:"neutral",reason:""})),overall:"neutral",analyzed:false,summary:""},300)}
 catch{return noStoreError("News temporarily unavailable.",503)}
}
export async function POST(req:Request){
 const caller=await verifiedAiUser(req);if(caller.response)return caller.response
 const parsed=await readJson(req,researchSchema);if(!parsed.ok)return parsed.response
 const symbol=resolveSymbol(parsed.data.symbol.toUpperCase());if(!isNewsTicker(symbol))return noStoreError("Invalid instrument ticker")
 const quota=await consumeAiBudget(caller.userId);if(quota)return quota
 try{
  const snapshot=await headlines(symbol);const raw=snapshot.items
  if(!raw.length)return Response.json({...snapshot,items:[],overall:"neutral",analyzed:false,summary:"No recent headlines."},{headers:{"Cache-Control":"private, no-store"}})
  const key=createHash("sha256").update(JSON.stringify([symbol,raw.map(n=>[n.title,n.publishedAt])])).digest("hex")
  const valid=(v:unknown):v is "positive"|"negative"|"neutral"=>v==="positive"||v==="negative"||v==="neutral"
  const result=await cachedPublic("news-sentiment-v2",key,900,async()=>{
   const result=await generateNewsSentiment({name:displayName(symbol),headlines:raw.map(n=>n.title)})
   if(!valid(result.overall)||typeof result.summary!=="string"||!result.summary.trim()||!Array.isArray(result.items)||result.items.length!==raw.length||new Set(result.items.map(i=>i.index)).size!==raw.length||!result.items.every(i=>Number.isInteger(i.index)&&i.index>=0&&i.index<raw.length&&valid(i.sentiment)))throw Error("Incomplete news sentiment")
   return result
  })
  const items=raw.map((n,index)=>{const item=result.items?.find(i=>i.index===index);return {...n,sentiment:item!.sentiment,reason:typeof item?.reason==="string"?untrustedText(item.reason,500):""}})
  return Response.json({...snapshot,items,overall:result.overall,summary:typeof result.summary==="string"?untrustedText(result.summary,1500):"",analyzed:true},{headers:{"Cache-Control":"private, no-store"}})
 }catch{return noStoreError("AI sentiment temporarily unavailable.",503)}
}
