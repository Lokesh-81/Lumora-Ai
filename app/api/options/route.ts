import { NextResponse } from "next/server"
import { getOptionChain } from "@/lib/options"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
import { symbolSchema } from "@/lib/security-policy"
import { cachedPublic,publicData,noStoreError } from "@/lib/public-cache"

export const runtime = "nodejs"
export const maxDuration = 15

export async function GET(req: Request) {
  const rateLimitResponse1 = await enforceRateLimit(`options:${clientIp(req)}`, 20, 60_000)
  if (rateLimitResponse1) return rateLimitResponse1

  const { searchParams } = new URL(req.url)
  const symbol = searchParams.get("symbol")?.trim().toUpperCase()
  const expiry = searchParams.get("expiry")?.trim() || undefined

  if (!symbol||!symbolSchema.safeParse(symbol).success||(expiry&&!/^\d{4}-\d{2}-\d{2}$/.test(expiry))) {
    return NextResponse.json({ error: "Missing symbol" }, { status: 400 })
  }

  try {
    const data = await cachedPublic("options",JSON.stringify([symbol,expiry]),30,()=>getOptionChain({ symbol, expiry }))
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
