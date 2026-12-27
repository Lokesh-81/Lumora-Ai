// Test-only, loaded in the isolated fixture process. Never load in production.
const original=globalThis.fetch
globalThis.fetch=(input,init)=>{
 const u=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url)
 if(u.hostname==='api.openai.com')return original('http://127.0.0.1:55444/ai',{...init,signal:init?.signal})
 if(!['127.0.0.1','localhost'].includes(u.hostname))return Promise.resolve(new Response('{"error":"External access blocked in local integration fixture"}',{status:503,headers:{"Content-Type":"application/json"}}))
 return original(input,init)
}
