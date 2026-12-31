import { resolveSymbol } from "@/lib/market"
import {normalizeHeadlines,type Headline} from "./news-intelligence"
export type NewsItem=Headline
const hosts=["https://query1.finance.yahoo.com","https://query2.finance.yahoo.com"]
/** Failures are distinct from an actual empty result; no fabricated time or unrelated fallback. */
export async function getNewsSnapshot(symbol:string,count=10):Promise<NewsItem[]>{
 const resolved=resolveSymbol(symbol),limit=Math.max(1,Math.min(20,count)),path="/v1/finance/search?q="+encodeURIComponent(resolved)+"&quotesCount=0&newsCount="+limit*2
 for(const host of hosts){
  try{
   const res=await fetch(host+path,{headers:{"User-Agent":"Mozilla/5.0 (compatible; Lumora/1.0)",Accept:"application/json"},signal:AbortSignal.timeout(4000),next:{revalidate:300}})
   if(res.status===429||res.status===401||res.status===403)throw new Error("Provider access unavailable")
   if(!res.ok){if(res.status<500)throw new Error("Provider access unavailable");continue}
   const payload=await res.json()
   return normalizeHeadlines(payload.news,resolved,limit)
  }catch(e){if(e instanceof Error&&e.message==="Provider access unavailable")throw e}
 }
 throw Error("News provider unavailable")
}
/** AI research can continue without headlines if the provider is temporarily unavailable. */
export async function getNews(symbol:string,count=10):Promise<NewsItem[]>{
 try{return await getNewsSnapshot(symbol,count)}catch{return []}
}
