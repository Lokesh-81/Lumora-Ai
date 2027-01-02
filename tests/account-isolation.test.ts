import { test } from "node:test"
import assert from "node:assert/strict"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { emailOTP } from "better-auth/plugins"
import { allowedAuthPath, EMAIL_PASSWORD_POLICY, DISABLED_AUTH_PATHS, signupPlaceholder } from "../lib/auth-policy"
import { safeInternalHref } from "../lib/security-policy"

test("auth API accepts only exact supported paths; generic activation and unsafe alternatives are closed", () => {
  assert.equal(allowedAuthPath("/api/auth/sign-in/email","POST"),"/sign-in/email")
  assert.equal(allowedAuthPath("/api/auth/callback/apple","POST"),"/callback/apple")
  assert.equal(allowedAuthPath("/api/auth/get-session","GET"),"/get-session")
  for (const path of ["/verify-email","/email-otp/verify-email","/email-otp/sign-in","/email-otp/send-verification-otp","/link-social","/update-user","/sign-in/email/","//sign-in/email","/sign-in%2femail"]) {
    for (const method of ["POST","GET"] as const) assert.equal(allowedAuthPath("/api/auth"+path,method),null,path)
  }
  assert.notEqual(signupPlaceholder(),signupPlaceholder())
  assert.match(signupPlaceholder(),/^[a-zA-Z0-9_-]{43}$/)
})

test("activity navigation excludes external, control-character and javascript URLs", () => {
  assert.equal(safeInternalHref("/markets?symbol=%5ENSEI"),"/markets?symbol=%5ENSEI")
  for(const value of ["javascript:alert(1)","//evil.test","/\\evil.test","/\n/evil.test","https://evil.test",null]) assert.equal(safeInternalHref(value),null)
})

test("actual Better Auth: activation requires mailbox OTP, replaces initial password, cannot replay OTP, and password reset revokes sessions", async () => {
  const data={user:[],session:[],account:[],verification:[]}
  const codes=new Map<string,string>()
  const base="http://localhost:3000"
  const auth=betterAuth({
    baseURL:base,secret:"test-only-012345678901234567890123456789XYZ",
    database:memoryAdapter(data),
    emailAndPassword:EMAIL_PASSWORD_POLICY,
    emailVerification:{sendOnSignUp:false,autoSignInAfterVerification:false},
    disabledPaths:DISABLED_AUTH_PATHS,
    rateLimit:{enabled:false},
    plugins:[emailOTP({otpLength:6,expiresIn:300,allowedAttempts:5,storeOTP:"hashed",disableSignUp:true,sendVerificationOnSignUp:false,async sendVerificationOTP({email,otp}){codes.set(email,otp)}})]
  })
  const post=async(path:string,body:object,cookie?:string)=>auth.handler(new Request(base+"/api/auth"+path,{method:"POST",headers:{"content-type":"application/json",origin:base,...(cookie?{cookie}:{})},body:JSON.stringify(body)}))
  const email="activation-test@example.com",placeholder=signupPlaceholder(),password="correct-horse-test-9843"
  const created=await post("/sign-up/email",{name:"Activation test",email,password:placeholder})
  assert.equal(created.status,200,await created.clone().text())
  assert.equal((await created.json()).token,null)
  assert.equal((await post("/sign-in/email",{email,password:placeholder})).ok,false)
  assert.equal((await post("/email-otp/verify-email",{email,otp:"123456"})).ok,false)
  assert.equal((await post("/email-otp/request-password-reset",{email})).status,200)
  const code=codes.get(email)!
  assert.match(code,/^\d{6}$/)
  assert.equal((await post("/email-otp/reset-password",{email,otp:code,password:"short"})).ok,false)
  const wrong=code==="000000"?"111111":"000000"
  assert.equal((await post("/email-otp/reset-password",{email,otp:wrong,password})).ok,false)
  const reset=await post("/email-otp/reset-password",{email,otp:code,password})
  assert.equal(reset.status,200,await reset.clone().text())
  assert.equal((await post("/email-otp/reset-password",{email,otp:code,password:"replay-password-123"})).ok,false)
  assert.equal((await post("/sign-in/email",{email,password:placeholder})).ok,false)
  const signedIn=await post("/sign-in/email",{email,password})
  assert.equal(signedIn.status,200,await signedIn.clone().text())
  assert.equal((await signedIn.json()).user.emailVerified,true)
  assert.equal(data.session.length,1)
  await post("/email-otp/request-password-reset",{email})
  assert.equal((await post("/email-otp/reset-password",{email,otp:codes.get(email),password:"new-password-after-reset-123"})).status,200)
  assert.equal(data.session.length,0)
})

test("owner-scoped chat query binds both conversation ID and authenticated user ID",async()=>{
  const {drizzle}=await import("drizzle-orm/node-postgres")
  const schema=await import("../lib/db/schema")
  const {ownedMessageQuery}=await import("../lib/owned-chat")
  const db=drizzle.mock({schema})
  const a=ownedMessageQuery(db,43,"owner-A").toSQL(), b=ownedMessageQuery(db,43,"owner-B").toSQL()
  assert.match(a.sql,/inner join "chat_conversation"/)
  assert.match(a.sql,/"chat_conversation"\."id" = \$1 and "chat_conversation"\."userId" = \$2/)
  assert.deepEqual(a.params,[43,"owner-A"])
  assert.deepEqual(b.params,[43,"owner-B"])
})
