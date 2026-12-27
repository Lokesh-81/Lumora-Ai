import "server-only"

export function redisConfigured(){return Boolean(process.env.UPSTASH_REDIS_REST_URL?.trim()&&process.env.UPSTASH_REDIS_REST_TOKEN?.trim())}
export function requireDistributedProtection(){return process.env.VERCEL_ENV==="production"||process.env.LUMORA_REQUIRE_SHARED_LIMITS==="1"}
export async function redisCommand<T>(command:(string|number)[]):Promise<T>{
 const url=process.env.UPSTASH_REDIS_REST_URL?.trim(),token=process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
 if(!url||!token)throw Error("Shared protection unavailable")
 const endpoint=new URL(url);if(endpoint.protocol!=="https:")throw Error("Invalid Redis endpoint")
 const response=await fetch(endpoint.toString().replace(/\/+$/,"")+"/",{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(command),cache:"no-store",signal:AbortSignal.timeout(3000)})
 if(!response.ok)throw Error("Redis unavailable")
 const data=await response.json() as {result:T;error?:unknown};if(data.error)throw Error("Redis command failed");return data.result
}
