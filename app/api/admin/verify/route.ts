import { securityEvent } from "@/lib/security-events"
import { NextResponse } from "next/server"
import { z } from "zod"
import { createHash } from "node:crypto"
import { adminIdentity, getAdminTotpSecret, ADMIN_COOKIE } from "@/lib/admin-security"
import { enforceRateLimit } from "@/lib/ratelimit"
import { readJson, mutationOriginAllowed } from "@/lib/security-policy"
import { verifyTotp,signAdminProof } from "@/lib/admin-totp"
import { redisCommand, redisConfigured } from "@/lib/redis"
export const runtime="nodejs"
export async function POST(req:Request){
 if(!mutationOriginAllowed(req)){securityEvent("admin_access_denied");return Response.json({error:"Forbidden"},{status:403})}
 const s=await adminIdentity()
 if(!s){securityEvent("admin_access_denied");return Response.json({error:"Forbidden"},{status:403})}
 const limited=await enforceRateLimit(`admin:totp:${s.user.id}`,5,5*60_000);if(limited)return limited
 const result=await readJson(req,z.object({code:z.string().regex(/^\d{6}$/)}),1024);if(!result.ok)return result.response
 const secret=getAdminTotpSecret(s.user.email),key=process.env.BETTER_AUTH_SECRET||""
 if(!secret||!redisConfigured()||key.length<32){securityEvent("admin_protection_unavailable");return Response.json({error:"Admin verification must be configured."},{status:503})}
 const step=verifyTotp(secret,result.data.code)
 if(step===null){securityEvent("admin_code_denied");return Response.json({error:"Invalid or expired verification code."},{status:401})}
 // A TOTP step may only be consumed once, across all serverless instances.
 try{const hash=createHash("sha256").update(s.user.id).digest("hex");const locked=await redisCommand<string|null>(["SET",`lumora:admin:totp:${hash}:${step}`,"1","EX",120,"NX"]);if(locked!=="OK"){securityEvent("admin_code_replayed");return Response.json({error:"Code already used. Wait for the next code."},{status:409})}}catch{securityEvent("admin_protection_unavailable");return Response.json({error:"Admin verification unavailable."},{status:503})}
 const expires=Date.now()+10*60_000
 const response=NextResponse.json({ok:true},{headers:{"Cache-Control":"private, no-store"}})
 response.cookies.set(ADMIN_COOKIE,`${expires}.${signAdminProof(s.session.id,expires,key)}`,{httpOnly:true,secure:true,sameSite:"strict",path:"/",maxAge:600})
 securityEvent("admin_verified")
 return response
}
