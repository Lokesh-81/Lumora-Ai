import { z } from "zod"
import { db } from "@/lib/db"
import { priceAlert } from "@/lib/db/schema"
import { and, desc, eq, sql } from "drizzle-orm"
import { getSession } from "@/lib/session"
import { mutationOriginAllowed,readJson } from "@/lib/security-policy"
import { clientIp,enforceRateLimit } from "@/lib/ratelimit"
import { getQuote } from "@/lib/market"
const response=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}})
async function caller(req:Request){
 if(!mutationOriginAllowed(req))return {error:response({error:"Invalid request origin."},403)} as const
 const limit=await enforceRateLimit("price-alert:"+clientIp(req),12,60000);if(limit)return {error:limit} as const
 const session=await getSession();if(!session?.user)return {error:response({error:"Sign in to manage alerts."},401)} as const
 if(!session.user.emailVerified)return {error:response({error:"Verify your email first."},403)} as const
 return {id:session.user.id} as const
}
const createSchema=z.object({symbol:z.string().trim().min(1).max(25).regex(/^[A-Za-z0-9.^=-]+$/),target:z.number().positive().max(1e9),direction:z.enum(["above","below"]),emailEnabled:z.boolean()}).strict()
export async function GET(req:Request){const c=await caller(req);if("error"in c)return c.error;try{return response({alerts:await db.select().from(priceAlert).where(eq(priceAlert.userId,c.id)).orderBy(desc(priceAlert.createdAt)).limit(20)})}catch{return response({error:"Alerts are not ready. The database migration may be pending."},503)}}
export async function POST(req:Request){const c=await caller(req);if("error"in c)return c.error;const p=await readJson(req,createSchema,2048);if(!p.ok)return p.response
 try{
  const q=await getQuote(p.data.symbol.toUpperCase(),{withFundamentals:false});if(!q||!Number.isFinite(q.price)||q.price<=0||q.derivativeInfo?.isDerivative||!q.currency)return response({error:"Enter a valid stock or index with available prices."},400)
  const result=await db.transaction(async tx=>{await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${c.id}))`);const [count]=await tx.select({count:sql<number>`count(*)::int`}).from(priceAlert).where(eq(priceAlert.userId,c.id));if(count.count>=20)return null;const [row]=await tx.insert(priceAlert).values({...p.data,symbol:q.symbol,currency:q.currency,target:String(p.data.target),userId:c.id}).returning();return row})
  return result?response({alert:result},201):response({error:"Maximum 20 alerts. Delete an old alert first."},409)
 }catch{return response({error:"Could not save the alert. Please try later."},503)}
}
export async function DELETE(req:Request){const c=await caller(req);if("error"in c)return c.error;const p=await readJson(req,z.object({id:z.number().int().positive()}).strict(),1024);if(!p.ok)return p.response;try{await db.delete(priceAlert).where(and(eq(priceAlert.id,p.data.id),eq(priceAlert.userId,c.id)));return response({ok:true})}catch{return response({error:"Could not delete alert."},503)}}
