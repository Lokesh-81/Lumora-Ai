import { securityEvent } from "@/lib/security-events"
import { auth, otpDelivery } from "@/lib/auth"
import { toNextJsHandler } from "better-auth/next-js"
import { getSessionCookie } from "better-auth/cookies"
import { db } from "@/lib/db"
import { account, user, activityLog, userAgreement } from "@/lib/db/schema"
import { eq, and, ne } from "drizzle-orm"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
import { createHash } from "node:crypto"
import { z } from "zod"
import { readJson, mutationOriginAllowed } from "@/lib/security-policy"
import { allowedAuthPath, signupPlaceholder } from "@/lib/auth-policy"

const betterHandler = toNextJsHandler(auth.handler)
const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" }
function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: NO_STORE })
}
function error(message: string, status: number) { return json({ error: message, message }, status) }
function noStore(response: Response) {
  // Preserve all Set-Cookie values supplied by Better Auth.
  response.headers.set("Cache-Control", NO_STORE["Cache-Control"])
  return response
}
export const GET = async (req: Request) => {
  const path = allowedAuthPath(new URL(req.url).pathname, "GET")
  if (!path) return error("Not found.", 404)
  // Guests do not need a database or Redis lookup just to establish no session.
  if (path === "/get-session" && !getSessionCookie(req)) return json(null)
  const limited = await enforceRateLimit(`auth:get:${clientIp(req)}`, 60, 60_000, "Too many authentication requests.")
  if (limited) return limited
  return noStore(await betterHandler.GET(req))
}
async function findUser(email: string) {
  const [row] = await db.select({id:user.id,emailVerified:user.emailVerified}).from(user).where(eq(user.email,email)).limit(1)
  return row
}
function forwardRequest(req: Request, body: unknown) {
  const headers = new Headers(req.headers)
  headers.delete("content-length")
  headers.set("content-type", "application/json")
  return new Request(req.url, { method: "POST", headers, body: JSON.stringify(body) })
}
const genericCode = () => json({message:"If the account exists, a code will be sent to your email."})
const genericSignup = () => json({status:"check_email",message:"Continue to email verification."})

export async function POST(req: Request) {
  const path = allowedAuthPath(new URL(req.url).pathname, "POST")
  if (!path) return error("Not found.", 404)
  // Apple posts its OAuth callback cross-site; Better Auth validates its state.
  if (path !== "/callback/apple" && !mutationOriginAllowed(req)) {
    securityEvent("auth_origin_denied"); return error("Invalid request origin.", 403)
  }
  try {
    const ip = clientIp(req)
    const limited = await enforceRateLimit(`auth:post:${ip}`, 30, 60_000)
    if (limited) return limited
    if (path === "/callback/apple") {
      // Bound the callback as well; provider callbacks use form-encoded data.
      const raw = await boundedForm(req, 32768)
      if (!raw) return error("Invalid callback.", 400)
      return noStore(await betterHandler.POST(raw))
    }
    if (!req.body && (path === "/sign-out" || path === "/get-session"))
      return noStore(await betterHandler.POST(req))
    const parsed = await readJson(req,z.object({email:z.string().trim().email().max(254).transform(v=>v.toLowerCase()).optional()}).passthrough(),32768)
    if (!parsed.ok) return parsed.response
    const body = parsed.data
    const email = body.email
    const identityRoute = path === "/sign-up/email" || path === "/sign-in/email" || path.startsWith("/email-otp/")
    if (identityRoute) {
      if (!email) return error("Enter a valid email address.",400)
      const key=createHash("sha256").update(email).digest("hex")
      const quota=await enforceRateLimit(`auth:identity:${key}:${path}`,path.includes("request-password")?4:10,15*60_000)
      if(quota)return quota
    }

    if (path === "/sign-up/email") {
      if (body.agreedToLegal!==true || body.acceptedTerms!==true || body.acceptedPrivacyPolicy!==true)
        return error("You must accept the Terms & Conditions and Privacy Policy.",400)
      const name=z.string().trim().min(2).max(100).safeParse(body.name)
      if(!name.success)return error("Enter your full name.",400)
      const cap=await enforceRateLimit(`auth:signup:${ip}`,5,60_000);if(cap)return cap
      if(await findUser(email!))return genericSignup()
      // Never forward a client-selected password or arbitrary profile/callback fields.
      const response=await betterHandler.POST(forwardRequest(req,{email,name:name.data,password:signupPlaceholder()}))
      if(!response.ok){
        if(response.status===409||response.status===422)return genericSignup()
        return error("Could not create account. Please try again.",response.status>=500?503:400)
      }
      const created=await response.json().catch(()=>null)
      const row=await findUser(email!)
      if(row&&!row.emailVerified&&row.id===created?.user?.id){
        await db.transaction(async tx=>{
          await tx.insert(userAgreement).values({userId:row.id,agreedToTerms:true,agreedToPrivacy:true})
          await tx.update(user).set({acceptedTerms:true,acceptedPrivacyPolicy:true,acceptedLegalVersion:"1.0",acceptedAt:new Date()}).where(eq(user.id,row.id))
        })
      }
      return genericSignup()
    }
    let activation=false
    if(path==="/email-otp/request-password-reset"){
      const cap=await enforceRateLimit(`auth:send-otp:${ip}`,3,60_000);if(cap)return cap
      const found=await findUser(email!)
      if(!found)return genericCode()
      activation=!found.emailVerified
    }
    if(path==="/email-otp/reset-password"){
      const found=await findUser(email!)
      // Do not activate a legacy account which has an unverified linked identity.
      if(found&&!found.emailVerified){
        const [linked]=await db.select({id:account.id}).from(account).where(and(eq(account.userId,found.id),ne(account.providerId,"credential"))).limit(1)
        if(linked)return error("Please contact support to recover this account.",403)
      }
    }
    const delivery={failed:false,activation}
    const response=await otpDelivery.run(delivery,()=>betterHandler.POST(forwardRequest(req,body)))
    if(delivery.failed){securityEvent("auth_service_unavailable");return error("Email delivery is temporarily unavailable. Please try again.",503)}
    if(path==="/email-otp/request-password-reset"&&response.ok)return genericCode()
    if(!response.ok){
      if(response.status>=500)return error("Authentication is temporarily unavailable. Please try again.",503)
      if(path==="/sign-in/email")return error("Invalid email or password. If your account isn’t activated, use the email verification or password reset link.",401)
      if(path==="/email-otp/reset-password"||path==="/email-otp/check-verification-otp")return error("Invalid or expired code, or password does not meet the requirements.",400)
      return error("Authentication request failed. Please try again.",response.status)
    }
    if(email&&(path==="/sign-in/email"||path==="/email-otp/reset-password")){
      const found=await findUser(email)
      if(found?.emailVerified)await db.insert(activityLog).values({userId:found.id,type:"auth",title:path==="/sign-in/email"?"Signed in to Lumora AI":"Changed account password",href:path==="/sign-in/email"?"/dashboard":"/profile"}).catch(()=>{})
    }
    return noStore(response)
  }catch{securityEvent("auth_service_unavailable");return error("Authentication is temporarily unavailable. Please try again.",503)}
}

async function boundedForm(req: Request, max: number) {
  if(!req.body||!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return null
  const reader=req.body.getReader(), chunks:Uint8Array[]=[]
  let size=0
  try{
    while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){void reader.cancel().catch(()=>{});return null}chunks.push(value)}
    const headers=new Headers(req.headers);headers.delete("content-length")
    return new Request(req.url,{method:"POST",headers,body:Buffer.concat(chunks)})
  }finally{reader.releaseLock()}
}
