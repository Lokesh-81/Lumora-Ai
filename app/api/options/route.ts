import { NextResponse } from "next/server"
import { getOptionChain } from "@/lib/options"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
import { symbolSchema } from "@/lib/security-policy"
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
  if (!symbol||!symbolSchema.safeParse(symbol).success||(expiry&&(!/^\d{4}-\d{2}-\d{2}$/.test(expiry)||!date||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==expiry))) {
    return NextResponse.json({ error: "Invalid instrument or expiry" }, { status: 400 })
  }

  try {
    const data = await cachedPublic("options-v2",JSON.stringify([symbol,expiry]),30,()=>getOptionChain({ symbol, expiry }))
    if (!data) {
      return NextResponse.json({
        available: false,
        symbol,
        message: "Options data unavailable",
        provider: null,
      })
    }
    return publicData({ available: true, data },30)
  } catch {
    return NextResponse.json({
      available: false,
      symbol,
      message: "Options data unavailable",
    })
  }
}
