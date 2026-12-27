import { NextResponse } from "next/server"
import { searchSymbols } from "@/lib/market"
import {
  parseInstrument,
  suggestOptionContracts,
  isPartialDerivativeQuery,
  searchCatalogSymbols,
  INDEX_MAP,
  STOCK_MAP,
} from "@/lib/instrument"
import { enforceRateLimit, clientIp } from "@/lib/ratelimit"
import { querySchema } from "@/lib/security-policy"
import { publicData,cachedPublic,noStoreError } from "@/lib/public-cache"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"


export async function GET(req: Request) {
  const rateLimitResponse1 = await enforceRateLimit(`search:${clientIp(req)}`, 60, 60_000)
  if (rateLimitResponse1) return rateLimitResponse1

  const { searchParams } = new URL(req.url)
  const parsedQuery=querySchema.safeParse(searchParams.get("q"))
  if(!parsedQuery.success||[...searchParams.keys()].some(k=>k!=="q"))return noStoreError("Invalid search query")
  const trimmed=parsedQuery.data
  if(trimmed.length<2)return publicData({results:[]},120)
  const isPartial = isPartialDerivativeQuery(trimmed)
  const parsed = parseInstrument(trimmed)

  // 1. Primary parsed result (Full Option Contract, Index, or Stock)
  const primaryResults: Record<string, unknown>[] = []
  const underlyingResults: Record<string, unknown>[] = []

  if (parsed.type === "option" && !parsed.isPartial && parsed.strike && parsed.optionType) {
    // Exact Option Contract requested -> ALWAYS TOP RESULT
    primaryResults.push({
      symbol: parsed.symbol,
      name: parsed.name,
      exchange: parsed.exchange ?? "NSE",
      type: "OPTION",
      strike: parsed.strike,
      optionType: parsed.optionType,
      expiry: parsed.expiry,
      underlying: parsed.underlying,
    })
    // Also include the underlying index/stock below option contracts for convenience
    if (parsed.underlyingSymbol) {
      underlyingResults.push({
        symbol: parsed.underlyingSymbol,
        name: parsed.underlying ?? parsed.underlyingSymbol,
        exchange: parsed.exchange ?? "NSE",
        type: parsed.segment === "BFO" ? "INDEX" : "INDEX",
      })
    }
  } else if (parsed.type !== "unknown" && parsed.type !== "option") {
    // Index, Equity, Crypto, Forex, Commodity -> ALWAYS TOP RESULT
    primaryResults.push({
      symbol: parsed.symbol,
      name: parsed.name,
      exchange: parsed.exchange ?? "",
      type: parsed.type.toUpperCase(),
    })
  } else if (parsed.underlyingSymbol) {
    // Partial derivative query (e.g. "NIFTY 24150") -> include underlying
    underlyingResults.push({
      symbol: parsed.underlyingSymbol,
      name: parsed.underlying ?? parsed.name,
      exchange: parsed.exchange ?? "NSE",
      type: INDEX_MAP[parsed.underlying?.toUpperCase() ?? ""] ? "INDEX" : "EQUITY",
    })
  }

  // 2. Option Suggestions (for partial queries like "NIFTY 24250" or index searches)
  let optionSuggestions: Record<string, unknown>[] = []
  if (trimmed.length >= 2) {
    const options = suggestOptionContracts(trimmed, 6)
    optionSuggestions = options.map((o) => ({
      symbol: o.symbol,
      name: o.name,
      exchange: o.exchange,
      type: "OPTION",
      strike: o.strike,
      optionType: o.optionType,
      expiry: o.expiry,
      underlying: o.underlyingName ?? o.underlyingSymbol,
    }))
  }

  // 3. Catalog & Online Search
  const catalogResults = searchCatalogSymbols(trimmed).map((c) => ({
    symbol: c.symbol,
    name: c.name,
    exchange: c.exchange,
    type: c.type.toUpperCase(),
  }))

  const onlineResults = isPartial || parsed.type === "option" || catalogResults.length>=8 ? [] : await cachedPublic("search",trimmed.toUpperCase(),3600,()=>searchSymbols(trimmed))

  const combined = [
    ...primaryResults,
    ...optionSuggestions,
    ...underlyingResults,
    ...catalogResults,
    ...onlineResults,
  ]

  // Deduplicate by symbol
  const seen = new Set<string>()
  const unique = combined.filter((r) => {
    const sym = String(r.symbol || "").toUpperCase()
    if (!sym || seen.has(sym)) return false
    seen.add(sym)
    return true
  })

  return publicData({ results: unique.slice(0, 25) },120)
}
