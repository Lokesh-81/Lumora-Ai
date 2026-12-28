import { test } from "node:test"
import assert from "node:assert/strict"
import { cronAction, cronAuthorized, cronSecretConfigured } from "../lib/cron-policy"
import { createSecurityLogger } from "../lib/security-events"

test("cron secret is header-safe and never accepts missing or short credentials",()=>{
 const secret="local-test-only-cron-secret-0123456789"
 assert.equal(cronSecretConfigured(secret),true)
 for(const invalid of [undefined,"", "short", " ".repeat(40), secret+"\n", "a".repeat(257)])assert.equal(cronSecretConfigured(invalid),false)
 assert.equal(cronAuthorized("Bearer "+secret,secret),true)
 for(const header of [null,"Basic "+secret,"Bearer wrong","Bearer  "+secret,"Bearer "+secret+"x","Bearer "+secret+"\n"])assert.equal(cronAuthorized(header,secret),false)
})
test("cron accepts only explicit supported actions and rejects query credentials",()=>{
 const url=(query:string)=>new URL("https://example.test/api/cron/notifications"+query)
 assert.equal(cronAction(url("")),"digest")
 assert.equal(cronAction(url("?action=health")),"health")
 assert.equal(cronAction(url("?action=whats-new")),"whats-new")
 for(const bad of ["?action=unknown","?action=","?action=health&action=digest","?secret=test","?action=health&token=test"])assert.equal(cronAction(url(bad)),null)
})
test("security events use fixed categories, aggregate repeated messages and bound log volume",()=>{
 let now=0;const emitted:unknown[]=[]
 const log=createSecurityLogger(record=>emitted.push(record),()=>now)
 log("admin_code_denied")
 for(let i=0;i<100;i++)log("admin_code_denied")
 log("admin_verified")
 assert.equal(emitted.length,2)
 now=60000;log("admin_code_denied")
 assert.deepEqual(emitted[2],{component:"lumora-security",event:"admin_code_denied",suppressedSinceLast:100})
 log("untrusted URL or secret" as never)
 assert.equal(emitted.length,3)
})
test("log sink failure never alters security decisions",()=>{
 const log=createSecurityLogger(()=>{throw Error("sink failure")})
 assert.doesNotThrow(()=>log("cron_unauthorized"))
})
