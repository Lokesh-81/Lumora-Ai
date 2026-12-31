import { NextResponse } from "next/server"
import { getOptionChain } from "@/lib/options"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
import { symbolSchema } from "@/lib/security-policy"
import { optionInsights } from "@/lib/options-insights"
import { cachedPublic,publicData } from "@/lib/public-cache"

export const runtime = "nodejs"
export const maxDuration = 15

export async function GET(req: Request) {
  const rateLimitResponse1 = await enforceRateLimit(`options:${clientIp(req)}`, 20, 60_000)
  if (rateLimitResponse1) return rateLimitResponse1

  const { searchParams } = new URL(req.url)
  const symbol = searchParams.get("symbol")?.trim().toUpperCase()
  const expiry = searchParams.get("expiry")?.trim() || undefined

  const date=expiry?new Date(expiry+"T00:00:00Z"):null
  if (searchParams.getAll("symbol").length!==1||searchParams.getAll("expiry").length>1||[...searchParams.keys()].some(k=>k!=="symbol"&&k!=="expiry")||!symbol||!symbolSchema.safeParse(symbol).success||(expiry&&(!/^\d{4}-\d{2}-\d{2}$/.test(expiry)||!date||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==expiry))) {
    return NextResponse.json({ error: "Invalid instrument or expiry" }, { status: 400 })
  }

  try {
    const data = await cachedPublic("options-v3",JSON.stringify([symbol,expiry]),60,async()=>{const chain=await getOptionChain({symbol,expiry});if(!chain)throw Error("Option chain unavailable");const insights=optionInsights(chain);return {...chain,pcr:insights.pcr,maxPain:insights.maxPainStrikes.length===1?insights.maxPainStrikes[0]:null}})
    if (!data) {
      return NextResponse.json({
        available: false,
        symbol,
        message: "Options data unavailable",
        provider: null,
      })
    }
    return publicData({ available: true, data },60)
  } catch {
    return NextResponse.json({
      available: false,
      symbol,
      message: "Options data unavailable",
    },{status:503,headers:{"Cache-Control":"private, no-store"}})
  }
}
