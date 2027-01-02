/** REST snapshots are NOT a tick-by-tick feed. Only the selected symbol gets this cadence. */
export const ACTIVE_QUOTE_REFRESH_MS = 5_000
export const CLOSED_QUOTE_REFRESH_MS = 60_000
export const ACTIVE_QUOTE_EDGE_TTL = 3
export const ACTIVE_QUOTE_HEADERS = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Vercel-CDN-Cache-Control": `public, s-maxage=${ACTIVE_QUOTE_EDGE_TTL}, must-revalidate`,
}
export function fastQuoteUrl(symbol: string) {
  return `/api/quote?price=1&symbols=${encodeURIComponent(symbol.trim().toUpperCase())}`
}
export function quoteRefreshInterval(quote?: {marketState?:string; nextEventAt?:number; assetType?:string}, now=Date.now()) {
  if (quote?.assetType === "CRYPTOCURRENCY" || quote?.marketState !== "CLOSED") return ACTIVE_QUOTE_REFRESH_MS
  if (quote.nextEventAt && quote.nextEventAt > now)
    return Math.max(ACTIVE_QUOTE_REFRESH_MS, Math.min(CLOSED_QUOTE_REFRESH_MS, quote.nextEventAt-now))
  return CLOSED_QUOTE_REFRESH_MS
}
export const ACTIVE_QUOTE_SWR = {
  dedupingInterval: ACTIVE_QUOTE_REFRESH_MS,
  focusThrottleInterval: ACTIVE_QUOTE_REFRESH_MS,
  revalidateOnFocus: true,
  revalidateOnReconnect: true,
  refreshWhenHidden: false,
  refreshWhenOffline: false,
  errorRetryInterval: 30_000,
  errorRetryCount: 3,
}
export function quoteTimeLabel(marketTime?:number) {
  if (!marketTime || !Number.isFinite(marketTime) || marketTime <= 0) return "Provider timestamp unavailable"
  return "Provider quote: " + new Date(marketTime).toLocaleString("en-IN", {
    timeZone:"Asia/Kolkata", day:"2-digit", month:"short", year:"numeric",
    hour:"2-digit", minute:"2-digit", second:"2-digit", hour12:false,
  }) + " IST"
}
