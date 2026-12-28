// Never print environment values. Run with a secret manager or an untracked env file.
import { createRequire } from 'node:module'
const require=createRequire(import.meta.url)
if(process.argv.includes('--if-vercel-production')&&process.env.VERCEL_ENV!=='production'&&process.env.LUMORA_ENFORCE_CONFIG!=='1')process.exit(0)
const problems=[]
const env=process.env
const present=(name)=>Boolean(env[name]?.trim())
const set=(names)=>names.some(present)
const needs=(name)=>{if(!present(name))problems.push(name)}
for(const key of ['DATABASE_URL','BETTER_AUTH_SECRET','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','LUMORA_ADMIN_EMAILS','LUMORA_ADMIN_TOTP_SECRETS'])needs(key)
if(present('DATABASE_URL'))try{const u=new URL(env.DATABASE_URL);if(!['postgres:','postgresql:'].includes(u.protocol))throw Error()}catch{problems.push('DATABASE_URL (invalid PostgreSQL URL)')}
if(present('BETTER_AUTH_SECRET')&&env.BETTER_AUTH_SECRET.length<32)problems.push('BETTER_AUTH_SECRET (at least 32 characters)')
if(present('UPSTASH_REDIS_REST_URL'))try{const u=new URL(env.UPSTASH_REDIS_REST_URL);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error()}catch{problems.push('UPSTASH_REDIS_REST_URL (HTTPS origin required)')}
const adminList=(env.LUMORA_ADMIN_EMAILS||'').split(',').map(v=>v.trim().toLowerCase()).filter(Boolean)
if(adminList.some(e=>!/^\S+@\S+\.\S+$/.test(e))||new Set(adminList).size!==adminList.length)problems.push('LUMORA_ADMIN_EMAILS (invalid or duplicate email)')
if(present('LUMORA_ADMIN_TOTP_SECRETS'))try{const s=JSON.parse(env.LUMORA_ADMIN_TOTP_SECRETS);if(!s||typeof s!=='object'||Array.isArray(s)||adminList.some(e=>typeof s[e]!=='string'||!/^[A-Z2-7]{32,128}$/.test(s[e]))||new Set(adminList.map(e=>s[e])).size!==adminList.length)throw Error()}catch{problems.push('LUMORA_ADMIN_TOTP_SECRETS (unique base32 secret per administrator)')}
if(!set(['SMTP_USER','SMTP_USERNAME','EMAIL_USER','GMAIL_USER']))problems.push('SMTP username')
if(!set(['SMTP_PASS','SMTP_PASSWORD','GMAIL_APP_PASSWORD','EMAIL_PASS']))problems.push('SMTP password')
if(!set(['GEMINI_API_KEY','OPENAI_API_KEY','ANTHROPIC_API_KEY']))problems.push('At least one supported AI provider key')
for(const [key,max] of [['LUMORA_AI_USER_DAILY',500],['LUMORA_AI_GLOBAL_DAILY',50000]])if(present(key)&&(!/^\d+$/.test(env[key])||Number(env[key])<1||Number(env[key])>max))problems.push(key+' (invalid budget)')
if(!present("CRON_SECRET")||env.CRON_SECRET.length<32)console.warn("CRON_SECRET missing or too short: cron remains disabled until configured.")
if(problems.length){console.error('Configuration not ready:');for(const p of problems)console.error(' - '+p);process.exitCode=1}
else{
 console.log('Production configuration shape: PASS (values redacted)')
 if(process.argv.includes('--probe')){
  // Read-only database query, Redis PING, SMTP connection/authentication. No model calls or outbound email.
  const results=await Promise.allSettled([
   (async()=>{const {Client}=require('pg');const c=new Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:5000,query_timeout:5000});try{await c.connect();await c.query('SELECT 1');return 'Database'}finally{await c.end().catch(()=>{})}})(),
   (async()=>{const r=await fetch(env.UPSTASH_REDIS_REST_URL.replace(/\/+$/,'')+'/',{method:'POST',headers:{Authorization:'Bearer '+env.UPSTASH_REDIS_REST_TOKEN,'Content-Type':'application/json'},body:'["PING"]',signal:AbortSignal.timeout(5000)});if(!r.ok||(await r.json()).result!=='PONG')throw Error();return 'Shared Redis'})(),
   (async()=>{const nm=require('nodemailer');let user=env.SMTP_USER||env.SMTP_USERNAME||env.EMAIL_USER||env.GMAIL_USER;let pass=env.SMTP_PASS||env.SMTP_PASSWORD||env.GMAIL_APP_PASSWORD||env.EMAIL_PASS;const t=nm.createTransport({host:env.SMTP_HOST||'smtp.gmail.com',port:Number(env.SMTP_PORT)||465,secure:env.SMTP_SECURE!=='false',requireTLS:env.SMTP_SECURE==='false',auth:{user,pass},connectionTimeout:5000,greetingTimeout:5000,socketTimeout:5000});try{await t.verify();return 'SMTP authentication'}finally{t.close()}})()
  ])
  for(let i=0;i<results.length;i++){const r=results[i];console.log(['Database','Shared Redis','SMTP authentication'][i]+': '+(r.status==='fulfilled'?'PASS':'FAILED'));if(r.status==='rejected')process.exitCode=1}
 }
}
