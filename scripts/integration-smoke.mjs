// Local-only end-to-end suite. The fixture starts with a disposable empty database,
// a capture-only SMTP inbox, a Redis REST emulator, and a stub model provider.
// No production endpoints, user accounts, or real keys are accepted.
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {Client} from 'pg'
const base='http://127.0.0.1:3100', fixture='http://127.0.0.1:55444'
const dburl='postgres://test:test@127.0.0.1:55432/lumora'
if(process.env.LUMORA_LOCAL_INTEGRATION!=='1')throw Error('This test requires an explicitly started disposable local fixture.')
let passed=0
const check=(name,condition,detail='')=>{assert.ok(condition,name+' '+detail);console.log('PASS',name);passed++}
const user=(email,ip)=>({email,ip,jar:new Map()})
const owner=user('owner@lumora.test','192.0.2.1'),second=user('admin-lookalike@lumora.test','192.0.2.2'),anonymous=user('','192.0.2.3')
const password='LocalQaPassword!9876'
const legal={agreedToLegal:true,acceptedTerms:true,acceptedPrivacyPolicy:true}
async function api(u,path,body,opts={}){
 const headers={Origin:base,'X-Forwarded-For':u.ip,'Content-Type':'application/json',...(opts.headers||{})}
 if(u.jar.size&&!opts.noCookie)headers.Cookie=[...u.jar].map(([k,v])=>k+'='+v).join('; ')
 const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(20000)})
 for(const cookie of r.headers.getSetCookie()){const [pair]=cookie.split(';');const eq=pair.indexOf('=');const key=pair.slice(0,eq),value=pair.slice(eq+1);if(value)u.jar.set(key,value);else u.jar.delete(key)}
 const text=await r.text();let data;try{data=JSON.parse(text)}catch{data=text}
 return {status:r.status,ok:r.ok,data,headers:r.headers,cookies:r.headers.getSetCookie()}
}
async function ctl(path){return (await fetch(fixture+path)).json()}
async function mailboxCode(email,kind='Verification'){
 const rows=await ctl('/mailbox')
 const entry=rows.findLast(x=>x.to.includes(email)&&x.body.includes('Your '+kind+' Code:'))
 assert.ok(entry,'No matching locally received email')
 const match=entry.body.match(new RegExp('Your '+kind+' Code:\\s*(\\d{6})'))
 assert.ok(match,'No OTP in local plaintext mailbox')
 return match[1]
}
function totp(){
 const key=Buffer.from('12345678901234567890'),step=Math.floor(Date.now()/30000),b=Buffer.alloc(8)
 b.writeBigUInt64BE(BigInt(step));const hash=createHmac('sha1',key).update(b).digest(),offset=hash[19]&15
 return String((hash.readUInt32BE(offset)&0x7fffffff)%1e6).padStart(6,'0')
}
const db=new Client({connectionString:dburl,connectionTimeoutMillis:4000});await db.connect()
try{
 await ctl('/redis-reset')
 let r=await api(anonymous,'/api/chat',{message:'hello'})
 check('Anonymous AI call rejected',r.status===401,'status '+r.status)
 r=await api(owner,'/api/auth/sign-up/email',{name:'Local owner',email:owner.email,password})
 check('Signup requires legal consent',r.status===400,'status '+r.status)
 r=await api(owner,'/api/auth/sign-up/email',{name:'Local owner',email:owner.email,password,...legal})
 check('Actual signup creates disposable database account',r.ok,'status '+r.status)
 const consent=await db.query('select accepted_terms, accepted_privacy_policy, "emailVerified" from "user" where email=$1',[owner.email])
 check('Server-owned legal consent persisted',consent.rows[0]?.accepted_terms===true&&consent.rows[0]?.accepted_privacy_policy===true)
 check('New account initially unverified',consent.rows[0]?.emailVerified===false)
 r=await api(owner,'/api/auth/sign-in/email',{email:owner.email,password})
 check('Unverified sign-in flow returns a session or forbids access',r.ok||[401,403].includes(r.status),'status '+r.status)
 r=await api(owner,'/api/chat',{message:'hello'});check('Unverified account cannot call AI',[401,403].includes(r.status),'status '+r.status)
 r=await api(owner,'/api/auth/email-otp/send-verification-otp',{email:owner.email,type:'email-verification'})
 check('SMTP OTP send accepted',r.ok,'status '+r.status)
 const otp=await mailboxCode(owner.email)
 const verification=await db.query('select value from verification where identifier like $1',['%'+owner.email+'%'])
 check('OTP stored hashed, not plaintext',verification.rows.length>0&&verification.rows.every(v=>!v.value.includes(otp)))
 const wrong=otp==='000000'?'111111':'000000'
 r=await api(owner,'/api/auth/email-otp/verify-email',{email:owner.email,otp:wrong})
 check('Incorrect OTP rejected',!r.ok,'status '+r.status)
 r=await api(owner,'/api/auth/email-otp/verify-email',{email:owner.email,otp})
 check('Correct OTP verifies account',r.ok,'status '+r.status)
 const v=await db.query('select "emailVerified" from "user" where email=$1',[owner.email])
 check('Verified state persisted',v.rows[0]?.emailVerified===true)
 r=await api(owner,'/api/auth/email-otp/verify-email',{email:owner.email,otp})
 check('OTP cannot be replayed',!r.ok,'status '+r.status)
 if(!owner.jar.size)await api(owner,'/api/auth/sign-in/email',{email:owner.email,password})
 r=await api(owner,'/api/email-history');check('Email history locked before admin step-up',r.status===401)
 r=await api(owner,'/api/admin/verify',{code:wrong===totp()?'999998':wrong})
 check('Incorrect admin authenticator code rejected',r.status===401,'status '+r.status)
 const code=totp()
 r=await api(owner,'/api/admin/verify',{code})
 check('Admin TOTP succeeds with shared replay lock',r.ok,'status '+r.status)
 check('Admin proof cookie is secure HttpOnly SameSite Strict',r.cookies.some(c=>/lumora-admin-stepup=.*HttpOnly/i.test(c)&&/;\s*Secure/i.test(c)&&/SameSite=strict/i.test(c)))
 r=await api(owner,'/api/email-history');check('Admin gets only own mail history',r.ok&&Array.isArray(r.data.logs)&&r.data.logs.every(l=>l.to===owner.email),'status '+r.status)
 r=await api(owner,'/api/admin/verify',{code});check('Admin authenticator replay blocked',r.status===409,'status '+r.status)
 r=await api(second,'/api/auth/sign-up/email',{name:'Local standard user',email:second.email,password,...legal})
 check('Second independent account created',r.ok,'status '+r.status)
 r=await api(second,'/api/auth/email-otp/send-verification-otp',{email:second.email,type:'email-verification'})
 check('Second account OTP delivered',r.ok)
 r=await api(second,'/api/auth/email-otp/verify-email',{email:second.email,otp:await mailboxCode(second.email)})
 check('Second account verified',r.ok)
 if(!second.jar.size)await api(second,'/api/auth/sign-in/email',{email:second.email,password})
 r=await api(second,'/api/admin/verify',{code:totp()})
 check('Admin-like email substring has no privileges',r.status===403)
 r=await api(second,'/api/email-history');check('Second account cannot read email history',r.status===401)
 const proof=owner.jar.get('lumora-admin-stepup');second.jar.set('lumora-admin-stepup',proof)
 r=await api(second,'/api/email-history');check('Copied admin proof does not elevate another account',r.status===401)
 await ctl('/redis-reset')
 const before=(await ctl('/stats')).aiCalls
 r=await api(owner,'/api/chat',{message:'hello'})
 check('Verified account can call stub model via actual streaming API',r.ok&&String(r.data).includes('Local fixture response'),'status '+r.status)
 const done=String(r.data).match(/data: (\{"type":"done"[^\n]*\})/)
 check('Chat returns conversation identifier',!!done)
 const conversationId=JSON.parse(done[1]).conversationId
 r=await api(second,'/api/chat',{message:'hello',conversationId})
 check('Another account cannot access chat conversation',r.status===404,'status '+r.status)
 r=await api(owner,'/api/chat',{message:'hello again'})
 check('Second per-account request accepted',r.ok)
 r=await api(owner,'/api/chat',{message:'quota test'})
 check('Per-account quota blocks further usage',r.status===429,'status '+r.status)
 r=await api(second,'/api/chat',{message:'global quota test'})
 check('Global quota blocks another user',r.status===429,'status '+r.status)
 check('Rejected calls do not invoke provider',(await ctl('/stats')).aiCalls-before===2)
 await ctl('/redis-down')
 r=await api(owner,'/api/chat',{message:'fail closed'});check('Redis outage fails closed with 503',r.status===503)
 await ctl('/redis-up')
 r=await api(anonymous,'/api/chart?symbol=AAPL&range=invalid');check('Invalid chart range blocked',r.status===400)
 r=await api(anonymous,'/api/quote?symbols=%3Cscript%3E');check('Invalid quote symbol blocked',r.status===400)
 r=await api(anonymous,'/api/search?q=A');check('Public search uses explicit CDN TTL',r.ok&&r.headers.get('vercel-cdn-cache-control')?.includes('s-maxage='))
 await ctl('/redis-reset')
 const mailboxBefore=(await ctl('/stats')).emails
 r=await api(anonymous,'/api/auth/email-otp/send-verification-otp',{email:'missing@lumora.test',type:'forget-password'})
 check('Unknown account password reset is generic and sends no email',r.ok&&(await ctl('/stats')).emails===mailboxBefore)
 r=await api(second,'/api/auth/email-otp/send-verification-otp',{email:second.email,type:'forget-password'})
 check('Password reset OTP delivered to local SMTP',r.ok,'status '+r.status)
 const resetCode=await mailboxCode(second.email,'Reset')
 const newPassword='LocalQaReplacedPassword!4321'
 r=await api(second,'/api/auth/email-otp/reset-password',{email:second.email,otp:resetCode,password:newPassword})
 check('Password reset changes actual account credential',r.ok,'status '+r.status)
 r=await api(second,'/api/auth/get-session')
 check('Existing sessions revoked after reset',!r.data?.user,'status '+r.status)
 const fresh=user(second.email,'192.0.2.4')
 r=await api(fresh,'/api/auth/sign-in/email',{email:second.email,password})
 check('Old password rejected',!r.ok)
 r=await api(fresh,'/api/auth/sign-in/email',{email:second.email,password:newPassword})
 check('New password signs in',r.ok)
 await ctl('/smtp-down')
 r=await api(second,'/api/auth/email-otp/send-verification-otp',{email:second.email,type:'forget-password'})
 check('SMTP rejection cannot report OTP success',!r.ok,'status '+r.status)
 await ctl('/smtp-up')
 // Exercise real server rendering for the protected workspace (external data is stubbed).
 r=await api(anonymous,'/dashboard')
 check('Anonymous dashboard access redirects to authentication',([302,303,307,308].includes(r.status)&&r.headers.get('location')?.includes('/sign-in'))||(r.status===200&&/NEXT_REDIRECT[^<]*\/sign-in|http-equiv="refresh"[^>]*\/sign-in/i.test(String(r.data))&&!String(r.data).includes('lumora-work-main')),'status '+r.status)
 for(const path of ['/dashboard','/markets','/watchlist','/portfolio','/chat','/compare','/trade-planner','/profile','/saved-analysis','/activity','/notifications']){
  r=await api(fresh,path)
  check('Authenticated page renders '+path,r.status===200&&!String(r.data).includes('An error occurred in the Server Components render'),'status '+r.status)
 }
 r=await api(anonymous,'/nifty-50-ai-analysis')
 check('NIFTY landing renders without hardcoded quote',r.status===200&&!String(r.data).includes('24,090.85'))
 r=await api(anonymous,'/api/cron/notifications')
 check('Unauthorized scheduled notification trigger denied',r.status===401)
 const cronHeaders={Authorization:'Bearer '+process.env.CRON_SECRET}
 const beforeCron=await ctl('/stats')
 r=await api(anonymous,'/api/cron/notifications?action=health',undefined,{headers:cronHeaders})
 check('Authorized cron readiness succeeds without dispatch',r.ok&&r.data.ready===true)
 r=await api(anonymous,'/api/cron/notifications?action=health',undefined,{headers:{Authorization:'Bearer wrong-test-secret'}})
 check('Incorrect cron credential denied',r.status===401)
 r=await api(anonymous,'/api/cron/notifications?action=invalid',undefined,{headers:cronHeaders})
 check('Unknown cron action rejected',r.status===400)
 r=await api(anonymous,'/api/cron/notifications?action=health&action=digest',undefined,{headers:cronHeaders})
 check('Duplicated cron action rejected',r.status===400)
 r=await api(anonymous,'/api/cron/notifications?token=local-test-not-a-real-secret',undefined,{headers:cronHeaders})
 check('Query-string credentials rejected even with valid header',r.status===400)
 await ctl('/redis-down')
 r=await api(anonymous,'/api/cron/notifications?action=health',undefined,{headers:cronHeaders})
 check('Cron readiness fails closed during Redis outage',r.status===503)
 r=await api(anonymous,'/api/cron/notifications',undefined,{headers:cronHeaders})
 check('Cron dispatch fails closed during Redis outage',r.status===503)
 await ctl('/redis-up')
 // Set a lock ONLY in the disposable Redis fixture, so no bulk notifications run.
 const locked=await fetch('https://127.0.0.1:55443/',{method:'POST',headers:{Authorization:'Bearer local-only-redis-token','Content-Type':'application/json'},body:JSON.stringify(['SET','lumora:cron:notifications:lock','1','EX',90,'NX'])}).then(v=>v.json())
 check('Local cron shared lock can be acquired',locked.result==='OK')
 for(const action of ['digest','whats-new']){
   r=await api(anonymous,'/api/cron/notifications?action='+action,undefined,{headers:cronHeaders})
   check('Concurrent cron action blocked: '+action,r.status===409&&r.headers.get('retry-after')==='90')
 }
 const afterCron=await ctl('/stats')
 check('Health checks and blocked cron actions send no email or model requests',beforeCron.emails===afterCron.emails&&beforeCron.aiCalls===afterCron.aiCalls)
 console.log('LOCAL INTEGRATION:',passed,'checks passed')
}finally{await db.end()}
