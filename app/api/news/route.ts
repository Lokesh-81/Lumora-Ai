import { createHash } from "node:crypto"
import { getNews } from "@/lib/news"
import { displayName } from "@/lib/market"
import { generateNewsSentiment } from "@/lib/ai/provider"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
import { cachedPublic,publicData,noStoreError } from "@/lib/public-cache"
import { readJson,researchSchema,symbolSchema,untrustedText } from "@/lib/security-policy"
import { verifiedAiUser,consumeAiBudget } from "@/lib/ai-budget"
export const runtime="nodejs"
export const maxDuration=30
async function headlines(symbol:string){
 return cachedPublic("headlines",symbol,300,async()=>{
  const raw=await getNews(symbol,10)
  return raw.filter(n=>{try{return ["https:","http:"].includes(new URL(n.link).protocol)}catch{return false}}).map(n=>({...n,title:untrustedText(n.title,500),publisher:untrustedText(n.publisher,100)}))
 })
}
export async function GET(req:Request){
 const limited=await enforceRateLimit(`news:${clientIp(req)}`,20,60000);if(limited)return limited
 const parsed=symbolSchema.safeParse(new URL(req.url).searchParams.get("symbol"));if(!parsed.success)return noStoreError("Invalid symbol")
 try{const raw=await headlines(parsed.data.toUpperCase());return publicData({items:raw.map(n=>({...n,sentiment:"neutral",reason:""})),overall:"neutral",analyzed:false,summary:""},300)}
 catch{return noStoreError("News temporarily unavailable.",503)}
}
export async function POST(req:Request){
 const caller=await verifiedAiUser(req);if(caller.response)return caller.response
 const parsed=await readJson(req,researchSchema);if(!parsed.ok)return parsed.response
 const quota=await consumeAiBudget(caller.userId);if(quota)return quota
 const symbol=parsed.data.symbol.toUpperCase()
 try{
  const raw=await headlines(symbol)
  if(!raw.length)return Response.json({items:[],overall:"neutral",analyzed:false,summary:"No recent headlines."},{headers:{"Cache-Control":"private, no-store"}})
  const key=createHash("sha256").update(JSON.stringify([symbol,raw.map(n=>[n.title,n.publishedAt])])).digest("hex")
  const result=await cachedPublic("news-sentiment",key,900,()=>generateNewsSentiment({name:displayName(symbol),headlines:raw.map(n=>n.title)}))
  const valid=(v:unknown)=>v==="positive"||v==="negative"?v:"neutral"
  const items=raw.map((n,index)=>{const item=result.items?.find(i=>i.index===index);return {...n,sentiment:valid(item?.sentiment),reason:typeof item?.reason==="string"?untrustedText(item.reason,500):""}})
  return Response.json({items,overall:valid(result.overall),summary:typeof result.summary==="string"?untrustedText(result.summary,1500):"",analyzed:true},{headers:{"Cache-Control":"private, no-store"}})
 }catch{return noStoreError("AI sentiment temporarily unavailable.",503)}
}
