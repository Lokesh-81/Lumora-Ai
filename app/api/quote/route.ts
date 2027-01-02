import { getQuote, getQuotes } from "@/lib/market"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
import { symbolSchema } from "@/lib/security-policy"
import { cachedPublic, publicData, noStoreError } from "@/lib/public-cache"
import { NextResponse } from "next/server"
import { SingleFlight } from "@/lib/single-flight"
import { ACTIVE_QUOTE_HEADERS } from "@/lib/quote-refresh"

export const runtime = "nodejs"
export const maxDuration = 25
const priceFlights = new SingleFlight()

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams
  const price = params.get("price") === "1"
  const limited = await enforceRateLimit(`quote:${clientIp(req)}`, 30, 60000)
  if (limited) return limited
  const raw = params.get("symbols") ?? ""
  if (raw.length > 1050 || params.getAll("symbols").length > 1 ||
      params.getAll("summary").length > 1 || params.getAll("price").length > 1 ||
      (params.has("summary") && params.get("summary") !== "1") ||
      (params.has("price") && !price) || (price && params.has("summary")) ||
      [...params.keys()].some(k => k !== "symbols" && k !== "summary" && k !== "price")) return noStoreError("Invalid symbols")
  const items = raw.split(",").map(s => s.trim().toUpperCase()).filter(Boolean)
  if (price && items.length !== 1) return noStoreError("Select one symbol for active quotes")
  if (!items.length) return publicData({quotes:[]},60)
  if (items.length > 10 || items.some(s => !symbolSchema.safeParse(s).success)) return noStoreError("Invalid symbols")
  const symbols = [...new Set(items)].sort(), summary = params.get("summary") === "1"
  try {
    if (price) {
      // Existing rate limit, single-symbol requests and no fundamentals/AI/database
      // lookups. Share only public equity/index snapshots; never stale-while-revalidate.
      const quote = await priceFlights.run(symbols[0], () => getQuote(symbols[0], {withFundamentals:false, withProfile:false, freshPrice:true}))
      if (!quote) return noStoreError("Market data temporarily unavailable.",503)
      // Keep broker-derived results out of shared CDN caches, even if already visible
      // to existing users. Provider permission is not implied by quote availability.
      if (quote.derivativeInfo) return NextResponse.json({quotes:[quote]}, {headers:{"Cache-Control":"private, no-store"}})
      return NextResponse.json({quotes:[quote]}, {headers:ACTIVE_QUOTE_HEADERS})
    }
    const quotes = await cachedPublic("quote",JSON.stringify([symbols,summary]),180,()=>getQuotes(symbols,{withFundamentals:!summary}))
    if (!quotes.length) return noStoreError("Market data temporarily unavailable.",503)
    return publicData({quotes},quotes.every(q=>q.marketState==="CLOSED")?600:180)
  } catch {
    return noStoreError("Market data temporarily unavailable.",503)
  }
}
