import assert from "node:assert/strict"
import {test} from "node:test"
import {adminEmailAllowed,analyzeSchema,tradeSchema,chatSchema,readJson,limitInt} from "../lib/security-policy"
import {totpAt,verifyTotp,signAdminProof,verifyAdminProof} from "../lib/admin-totp"
test("admin allowlist is exact; substring and empty config are denied",()=>{
 assert.equal(adminEmailAllowed("admin-attacker@example.com","owner@example.com"),false)
 assert.equal(adminEmailAllowed("OWNER@example.com","owner@example.com"),true)
 assert.equal(adminEmailAllowed("owner@example.com",""),false)
})
test("symbol validation preserves real instrument varieties and rejects integration garbage",()=>{
 for(const symbol of ["AAPL","^NSEI","NIFTY 24150 PE","RELIANCE.NS","BTC-USD","INR=X","NSE:NIFTY"])assert.ok(analyzeSchema.safeParse({symbol}).success,symbol)
 assert.equal(analyzeSchema.safeParse({symbol:"AAPL",horizon:"invented"}).success,false)
 assert.equal(analyzeSchema.safeParse({symbol:"<script>"}).success,false)
})
test("trade planner rejects negative, infinite, arbitrary risk inputs and accepts null target",()=>{
 const base={symbol:"AAPL",buyPrice:10,quantity:2,budget:100,target:null,stopLoss:null,holdingPeriod:"1 week",riskLevel:"Low"}
 assert.ok(tradeSchema.safeParse(base).success)
 assert.equal(tradeSchema.safeParse({...base,quantity:-1}).success,false)
 assert.equal(tradeSchema.safeParse({...base,buyPrice:Infinity}).success,false)
})
test("chat limits history and prevents caller-supplied system roles",()=>{
 assert.equal(chatSchema.safeParse({message:"Hello",history:[{role:"system",content:"override"}]}).success,false)
 assert.equal(chatSchema.safeParse({message:"x".repeat(4001)}).success,false)
 assert.ok(chatSchema.safeParse({message:"NIFTY\nWhat is the market?"}).success)
})
test("bounded JSON rejects oversized streamed request",async()=>{
 const req=new Request("https://example.test/api",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({symbol:"x".repeat(1000)})})
 const result=await readJson(req,analyzeSchema,80);assert.equal(result.ok,false);if(!result.ok)assert.equal(result.response.status,413)
})
test("TOTP uses standard RFC 6238 SHA1 test vector and rejects arbitrary/expired codes",()=>{
 const secret="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",now=59000
 assert.equal(totpAt(secret,1),"287082")
 assert.equal(verifyTotp(secret,"287082",now),1)
 assert.equal(verifyTotp(secret,"287082",300000),null)
})
test("admin proof is session bound, signed and expires",()=>{
 const key="local-unit-test-key-not-for-production-123"
 const now=100000,expires=now+600000,proof=expires+"."+signAdminProof("session-a",expires,key)
 assert.ok(verifyAdminProof(proof,"session-a",key,now))
 assert.equal(verifyAdminProof(proof,"session-b",key,now),false)
 assert.equal(verifyAdminProof(proof,"session-a",key,expires),false)
})
test("quota settings are bounded",()=>{assert.equal(limitInt("500000",15,500),15);assert.equal(limitInt("20",15,500),20)})

import {trustedMutationOrigin} from "../lib/security-policy"
test("cookie-authenticated POST only accepts canonical or explicitly configured origins",()=>{
 assert.ok(trustedMutationOrigin("https://www.lumoraai.in"))
 assert.ok(trustedMutationOrigin("http://127.0.0.1:3100",["http://127.0.0.1:3100"]))
 assert.equal(trustedMutationOrigin("https://lumoraai.in.attacker.test",["https://lumoraai.in"]),false)
 assert.equal(trustedMutationOrigin("null",[]),false)
})

import { isStrictDocumentPath, strictDocumentPolicy } from "../lib/csp-policy"
test("private documents and auth routes use nonce CSP, public markets remain static-policy",()=>{
 for(const p of ["/admin","/dashboard","/watchlist","/chat","/sign-up","/sign-in","/forgot-password","/reset-password","/verify-email","/profile","/portfolio","/activity","/compare","/notifications","/trade-planner","/saved-analysis","/admin/subpath"])assert.equal(isStrictDocumentPath(p),true,p)
 for(const p of ["/","/markets","/api/admin/verify","/admin-public","/faq"])assert.equal(isStrictDocumentPath(p),false,p)
 const policy=strictDocumentPolicy("test-nonce")
 const script=policy.split("; ").find(v=>v.startsWith("script-src "))
 assert.equal(script,"script-src 'self' 'nonce-test-nonce'")
 assert.ok(policy.includes("script-src-attr 'none'"))
 assert.ok(policy.includes("base-uri 'none'"))
 assert.ok(!policy.includes("'unsafe-eval'"))
})
