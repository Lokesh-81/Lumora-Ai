import "server-only"
import { priceAlertHit } from "@/lib/price-alert-policy"
import { db } from "@/lib/db"
import { priceAlert,notification,user } from "@/lib/db/schema"
import { and,eq,isNull,sql } from "drizzle-orm"
import { getQuotes } from "@/lib/market"
import { sendPriceAlertEmail,getActiveProviderName } from "@/lib/email"
export async function processPriceAlerts(){
 const rows=await db.select({alert:priceAlert,user}).from(priceAlert).innerJoin(user,eq(priceAlert.userId,user.id)).where(and(isNull(priceAlert.triggeredAt),eq(user.emailVerified,true))).orderBy(sql`${priceAlert.checkedAt} NULLS FIRST`,priceAlert.id).limit(5)
 const selectedSymbols=[...new Set(rows.map(r=>r.alert.symbol))].slice(0,8), selected=rows.filter(r=>selectedSymbols.includes(r.alert.symbol))
 if(!selected.length)return {checked:0,triggered:0,emailsSent:0}
 const quotes=await getQuotes(selectedSymbols,{withFundamentals:false}), bySymbol=new Map(quotes.map(q=>[q.symbol,q]))
 const emailJobs:{id:number;input:Parameters<typeof sendPriceAlertEmail>[0]}[]=[]
 let triggered=0
 for(const row of selected){
  const a=row.alert,q=bySymbol.get(a.symbol), now=new Date()
  const hit=priceAlertHit(a,q,now.getTime())
  if(!hit){await db.update(priceAlert).set({checkedAt:now}).where(and(eq(priceAlert.id,a.id),isNull(priceAlert.triggeredAt)));continue}
  const canEmail=a.emailEnabled&&(row.user.notificationPrefs as {priceAlerts?:boolean}|null)?.priceAlerts!==false&&getActiveProviderName()!=="console"
  const claimed=await db.transaction(async tx=>{const [claimed]=await tx.update(priceAlert).set({checkedAt:now,triggeredAt:now,emailState:canEmail?"pending":a.emailEnabled?"unavailable":"disabled"}).where(and(eq(priceAlert.id,a.id),isNull(priceAlert.triggeredAt))).returning({id:priceAlert.id});if(!claimed)return false
   await tx.insert(notification).values({userId:a.userId,type:"price-alert",title:`${a.symbol} price threshold reached`,body:`Reported price ${q!.price} ${a.currency}; target ${a.direction} ${a.target}.`,symbol:a.symbol});return true})
  if(claimed){triggered++;if(canEmail)emailJobs.push({id:a.id,input:{email:row.user.email,name:row.user.name,symbol:a.symbol,price:q!.price,currency:a.currency,direction:a.direction,target:Number(a.target)}})}
 }
 // Bound delivery: send at most five concurrently in this scheduled invocation. Additional hits remain in-app.
 const jobs=emailJobs.slice(0,5)
 await Promise.all(emailJobs.slice(5).map(j=>db.update(priceAlert).set({emailState:"not-sent (batch limit)"}).where(eq(priceAlert.id,j.id))))
 let emailsSent=0
 await Promise.all(jobs.map(async j=>{let success=false;try{success=(await sendPriceAlertEmail(j.input)).success}catch{}if(success)emailsSent++;await db.update(priceAlert).set({emailState:success?"sent":"failed"}).where(eq(priceAlert.id,j.id))}))
 return {checked:selected.length,triggered,emailsSent}
}
