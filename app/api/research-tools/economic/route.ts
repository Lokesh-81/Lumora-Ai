import { parseEconomicCalendar } from "@/lib/economic-calendar"
import { enforceRateLimit,clientIp } from "@/lib/ratelimit"
import { cachedPublic,publicData,noStoreError } from "@/lib/public-cache"
const FEED="https://www.bls.gov/schedule/news_release/bls.ics"
export async function GET(req:Request){
 if(new URL(req.url).search)return noStoreError("Invalid query.")
 const limited=await enforceRateLimit("economics:"+clientIp(req),6,60000);if(limited)return limited
 try{
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())
  const data=await cachedPublic("bls-economic-calendar",today,21600,async()=>{
   const res=await fetch(FEED,{signal:AbortSignal.timeout(6000),redirect:"error",headers:{Accept:"text/calendar","User-Agent":"Lumora AI research calendar"}})
   if(!res.ok||!res.body)throw Error("Feed unavailable")
   const reader=res.body.getReader();let size=0,ics="";const decoder=new TextDecoder()
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1_000_000){await reader.cancel();throw Error("Feed too large")}ics+=decoder.decode(value,{stream:true})}ics+=decoder.decode()}finally{reader.releaseLock()}
   if(!ics.includes("BEGIN:VCALENDAR"))throw Error("Invalid feed")
   return {events:parseEconomicCalendar(ics,today),asOf:Date.now(),source:FEED}
  })
  return publicData(data,21600)
 }catch{return noStoreError("Official BLS calendar is temporarily unavailable. Use the source link to view release dates.",503)}
}
