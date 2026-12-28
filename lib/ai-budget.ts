import "server-only"
import { securityEvent } from "@/lib/security-events"
import { createHash } from "node:crypto"
import { getSession } from "@/lib/session"
import { redisCommand, redisConfigured, requireDistributedProtection } from "@/lib/redis"
import { clientIp, enforceRateLimit } from "@/lib/ratelimit"
import { limitInt, mutationOriginAllowed } from "@/lib/security-policy"

const quotaScript = `
for i=1,#KEYS do
 if tonumber(redis.call('GET',KEYS[i]) or '0') >= tonumber(ARGV[i]) then return 0 end
end
for i=1,#KEYS do
 local n=redis.call('INCR',KEYS[i])
 if n==1 then redis.call('EXPIRE',KEYS[i],tonumber(ARGV[#KEYS+i])) end
end
return 1`
const local=new Map<string,{count:number;expires:number}>()
function localBudget(keys:string[],limits:number[],ttls:number[]){
 const now=Date.now();for(const [key,v] of local)if(v.expires<=now)local.delete(key)
 if(local.size>10000)return false
 if(keys.some((k,i)=>(local.get(k)?.count??0)>=limits[i]))return false
 keys.forEach((k,i)=>{const existing=local.get(k);local.set(k,{count:(existing?.count??0)+1,expires:existing?.expires??now+ttls[i]*1000})});return true
}
function failure(status:number,error:string,retry?:number){return Response.json({error},{status,headers:{"Cache-Control":"private, no-store",...(retry?{"Retry-After":String(retry)}:{})}})}
export async function verifiedAiUser(req:Request){
 if(!mutationOriginAllowed(req))return {response:failure(403,"Invalid request origin.")} as const
 const ipLimit=await enforceRateLimit(`ai:ip:${clientIp(req)}`,12,60_000)
 if(ipLimit)return {response:ipLimit} as const
 const session=await getSession()
 if(!session?.user)return {response:failure(401,"Sign in to use AI analysis.")} as const
 if(!session.user.emailVerified)return {response:failure(403,"Verify your email before using AI analysis.")} as const
 return {userId:session.user.id} as const
}
export async function consumeAiBudget(userId:string):Promise<Response|null>{
 const now=Date.now(),date=new Date(now),day=date.toISOString().slice(0,10),minute=Math.floor(now/60000)
 const ttlDay=Math.max(1,Math.ceil((Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()+1)-now)/1000))
 const user=createHash("sha256").update(userId).digest("hex")
 const keys=[`lumora:ai:user:${user}:${day}`,`lumora:ai:global:${day}`,`lumora:ai:minute:${user}:${minute}`]
 const limits=[limitInt(process.env.LUMORA_AI_USER_DAILY,15,500),limitInt(process.env.LUMORA_AI_GLOBAL_DAILY,250,50000),4]
 const ttls=[ttlDay+60,ttlDay+60,120]
 try{
  if(!redisConfigured()&&(requireDistributedProtection()||process.env.UPSTASH_REDIS_REST_URL||process.env.UPSTASH_REDIS_REST_TOKEN)){securityEvent("ai_protection_unavailable");return failure(503,"AI request protection is temporarily unavailable.")}
  const ok=redisConfigured()?await redisCommand<number>(["EVAL",quotaScript,keys.length,...keys,...limits,...ttls]):localBudget(keys,limits,ttls)
  if(ok===1||ok===true)return null
  securityEvent("ai_quota_denied");return failure(429,"AI usage limit reached. Please try again later.",60)
 }catch{securityEvent("ai_protection_unavailable");return failure(503,"AI request protection is temporarily unavailable.")}
}
