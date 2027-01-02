import { z } from "zod"

const safeString = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[\x00-\x1f\x7f]/.test(v), "Invalid characters")
export const symbolSchema = safeString(100).refine(v => /^[A-Za-z0-9^_.=:/ &+()-]+$/.test(v), "Invalid instrument")
export const querySchema = safeString(100)
export const horizonSchema = z.enum(["day", "swing", "position"])
export const analyzeSchema = z.object({symbol:symbolSchema,horizon:horizonSchema.default("swing")})
export const researchSchema = z.object({symbol:symbolSchema})
const positive = z.number().finite().positive().max(1e12)
const optionalPrice = positive.nullish()
export const tradeSchema = z.object({
  symbol:symbolSchema,buyPrice:positive,quantity:positive,budget:positive, target:optionalPrice, stopLoss:optionalPrice,
  holdingPeriod:z.enum(["1 day","1 week","1 month","3 months","6 months","1 year"]),riskLevel:z.enum(["Low","Medium","High"]).default("Medium")
})
export const chatSchema = z.object({
  conversationId:z.number().int().positive().optional(),
  message:safeString(4000).or(z.string().trim().min(1).max(4000)),
  history:z.array(z.object({role:z.enum(["user","assistant"]),content:z.string().max(6000)})).max(12).optional(),
  symbol:symbolSchema.optional(),timeframe:z.string().max(32).regex(/^[a-zA-Z0-9 _-]*$/).optional()
})
export function adminEmailAllowed(email: string, configured = "") {
  const normalized=email.trim().toLowerCase()
  return normalized.length>0 && configured.split(",").some(x=>x.trim().toLowerCase()===normalized)
}
export function limitInt(value: string|undefined, fallback: number, max: number) {
  const n=Number(value)
  return Number.isInteger(n)&&n>0&&n<=max?n:fallback
}
export function untrustedText(value: string, max=500) {
  return value.replace(/[\x00-\x1f\x7f]/g," ").slice(0,max)
}
export type BodyResult<T> = {ok:true;data:T}|{ok:false;response:Response}
/** Read at most the declared limit, including requests without Content-Length. */
export async function readJson<T>(req:Request,schema:z.ZodType<T>,maxBytes=16384):Promise<BodyResult<T>> {
  const fail=(status:number,error:string):BodyResult<T>=>({ok:false,response:Response.json({error},{status,headers:{"Cache-Control":"private, no-store"}})})
  const contentType=req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()
  if(contentType!=="application/json")return fail(415,"JSON request required.")
  const declared=req.headers.get("content-length")
  if(declared&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))return fail(413,"Request body is too large.")
  if(!req.body)return fail(400,"Invalid request body.")
  const reader=req.body.getReader()
  let total=0;const decoder=new TextDecoder();let text=""
  try {
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){void reader.cancel().catch(()=>{});return fail(413,"Request body is too large.")}text+=decoder.decode(value,{stream:true})}
    text+=decoder.decode()
    const result=schema.safeParse(JSON.parse(text))
    return result.success?{ok:true,data:result.data}:fail(400,"Invalid request fields.")
  }catch{return fail(400,"Invalid request body.")}finally{reader.releaseLock()}
}

/** Only configured deployment origins may initiate cookie-authenticated mutations. */
export function trustedMutationOrigin(origin:string|null,configured:string[]=[]){
 if(!origin)return true
 let normalized:string
 try{const u=new URL(origin);if(u.origin!==origin||!["https:","http:"].includes(u.protocol))return false;normalized=u.origin}catch{return false}
 const allowed=new Set(["https://lumoraai.in","https://www.lumoraai.in"])
 for(const raw of configured){try{const parsed=new URL(raw.trim());if(["http:","https:"].includes(parsed.protocol))allowed.add(parsed.origin)}catch{}}
 return allowed.has(normalized)
}
export function mutationOriginAllowed(req:Request){
 return trustedMutationOrigin(req.headers.get("origin"),[
  process.env.BETTER_AUTH_URL||"",process.env.NEXT_PUBLIC_APP_URL||"",
  ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS||"").split(","),
  ...(process.env.VERCEL_ENV!=="production"&&process.env.VERCEL_URL?["https://"+process.env.VERCEL_URL]:[]),
  ...(process.env.NODE_ENV==="development"?["http://localhost:3000","http://127.0.0.1:3000"]:[])
 ])
}

/** Activity links are local navigation only, never attacker-controlled schemes. */
export function safeInternalHref(value: unknown): string | null {
  if(typeof value !== "string" || value.length > 500 || !value.startsWith("/") || value.startsWith("//") || /[\\\x00-\x20\x7f]/.test(value)) return null
  try {
    const destination = new URL(value,"https://lumora.invalid")
    return destination.origin === "https://lumora.invalid" ? destination.pathname+destination.search+destination.hash : null
  } catch { return null }
}
