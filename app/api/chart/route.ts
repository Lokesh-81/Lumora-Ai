import { cachedPublic,publicData,noStoreError } from "@/lib/public-cache"
import { symbolSchema } from "@/lib/security-policy"
import { getChart } from "@/lib/market"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"

export const runtime = "nodejs"

const RANGE_INTERVAL: Record<string, string> = {
  "1d": "5m",
  "5d": "30m",
  "1mo": "1d",
  "3mo": "1d",
  "6mo": "1d",
  ytd: "1d",
  "1y": "1d",
  "5y": "1wk",
  max: "1mo",
}

export async function GET(req: Request) {
  const rateLimitResponse1 = await enforceRateLimit(`chart:${clientIp(req)}`, 30, 60_000)
  if (rateLimitResponse1) return rateLimitResponse1

  const { searchParams } = new URL(req.url)
  const parsed=symbolSchema.safeParse(searchParams.get("symbol"))
  if(!parsed.success||[...searchParams.keys()].some(k=>k!=="symbol"&&k!=="range"))return noStoreError("Invalid symbol")
  const symbol=parsed.data.toUpperCase()
  const range = searchParams.get("range") ?? "1mo"
  if(!Object.hasOwn(RANGE_INTERVAL,range))return noStoreError("Invalid range")
  const interval=RANGE_INTERVAL[range],ttl=range==="1d"?180:600
  try{const candles=await cachedPublic("chart",JSON.stringify([symbol,range]),ttl,()=>getChart(symbol,range,interval));return publicData({candles},ttl)}catch{return noStoreError("Chart temporarily unavailable.",503)}
}
