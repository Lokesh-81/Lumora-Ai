// Real market data layer backed by Yahoo Finance public endpoints.
// Includes cookie+crumb handshake, alias resolution, URL encoding safety,
// fallback chart generation, and resilient market quote endpoints.

import { getCurrencyForSymbol } from "@/lib/currency"
import { parseOptionQuery, suggestOptionContracts, getValidExpiries, STOCK_MASTER, INDEX_MASTER } from "@/lib/instrument"
import { derivativeManager } from "@/lib/derivatives/manager"
import { createExchangeInstrument } from "@/lib/derivatives/instruments"

export type MarketState = "PRE" | "REGULAR" | "POST" | "CLOSED"

export type AssetType =
  | "EQUITY"
  | "ETF"
  | "INDEX"
  | "CRYPTOCURRENCY"
  | "CURRENCY"
  | "COMMODITY"
  | "FUTURE"
  | "OPTION"
  | "OTHER"

export type Quote = {
  symbol: string
  name: string
  price: number
  change: number
  changePercent: number
  currency: string
  exchange: string
  marketState: MarketState
  previousClose: number
  open?: number
  dayHigh?: number
  dayLow?: number
  volume?: number
  avgVolume?: number
  fiftyTwoWeekHigh?: number
  fiftyTwoWeekLow?: number
  marketCap?: number
  trailingPE?: number
  forwardPE?: number
  eps?: number
  dividendYield?: number
  beta?: number
  sector?: string
  industry?: string
  ceo?: string
  phone?: string
  assetType?: AssetType
  timezone?: string
  logoUrl?: string
  website?: string
  nextEventAt?: number
  earningsAt?: number
  dividendAt?: number
  marketTime?: number
  updatedAt: number
  derivativeInfo?: {
    isDerivative: boolean
    segment: string
    tradingsymbol?: string
    canonicalSymbol?: string
    underlyingSymbol: string
    underlyingName: string
    underlyingPrice: number
    underlyingChange?: number
    underlyingChangePercent?: number
    strike?: number
    optionType?: "CE" | "PE"
    expiry?: string
    hasLiveData: boolean
    statusMessage: string
    premium?: number
    openInterest?: number
    openInterestChange?: number
    iv?: number
    delta?: number
    gamma?: number
    theta?: number
    vega?: number
    bid?: number
    ask?: number
    bidQty?: number
    askQty?: number
    lotSize?: number
  }
}

export type Candle = {
  t: number
  o: number
  h: number
  l: number
  c: number
  v: number
}

const YF_HOSTS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"]
const UAS = ["Mozilla/5.0", "Mozilla/5.0 (compatible; Lumora/1.0)", "curl/8.4.0"]

async function fetchJson(path: string, revalidate = 30, retries = 1): Promise<any> {
  let lastErr: unknown
  for (let i = 0; i <= retries; i++) {
    const host = YF_HOSTS[i % YF_HOSTS.length]
    const ua = UAS[i % UAS.length]
    try {
      const res = await fetch(`${host}${path}`, {
        headers: { "User-Agent": ua, Accept: "application/json" },
        next: { revalidate },
        signal:AbortSignal.timeout(7000),
      })
      if (res.ok) return await res.json()
      lastErr = new Error(`HTTP ${res.status}`)
      const wait = res.status === 429 ? 500 * (i + 1) : 200 * (i + 1)
      await new Promise((r) => setTimeout(r, wait))
    } catch (err) {
      lastErr = err
      await new Promise((r) => setTimeout(r, 250 * (i + 1)))
    }
  }
  throw lastErr
}

/* -------------------------------------------------------------------------- */
/* Symbol resolution — friendly names / aliases -> Yahoo tickers               */
/* -------------------------------------------------------------------------- */

const ALIASES: Record<string, string> = {
  // US indices
  "NASDAQ": "^IXIC",
  "NASDAQ COMPOSITE": "^IXIC",
  "S&P 500": "^GSPC",
  "SP500": "^GSPC",
  "SPX": "^GSPC",
  "DOW": "^DJI",
  "DOW JONES": "^DJI",
  "DJIA": "^DJI",
  "RUSSELL 2000": "^RUT",
  "VIX": "^VIX",
  // Indian indices
  "NIFTY": "^NSEI",
  "NIFTY 50": "^NSEI",
  "NIFTY50": "^NSEI",
  "BANK NIFTY": "^NSEBANK",
  "BANKNIFTY": "^NSEBANK",
  "NIFTY BANK": "^NSEBANK",
  "SENSEX": "^BSESN",
  "BSE SENSEX": "^BSESN",
  "BANKEX": "^BSEBANK",
  "FINNIFTY": "NIFTY_FIN_SERVICE.NS",
  "FIN NIFTY": "NIFTY_FIN_SERVICE.NS",
  "NIFTY NEXT 50": "^NSMIDCP",
  "NIFTY MIDCAP": "^NSMIDCP",
  "MIDCPNIFTY": "^NSMIDCP",
  "NIFTY IT": "^CNXIT",
  "NIFTY AUTO": "^CNXAUTO",
  "NIFTY FMCG": "^CNXFMCG",
  "NIFTY PHARMA": "^CNXPHARMA",
  "NIFTY METAL": "^CNXMETAL",
  "NIFTY PSU BANK": "^CNXPSUBANK",
  "NIFTY ENERGY": "^CNXENERGY",
  "NIFTY REALTY": "^CNXREALTY",
  "NIFTY MEDIA": "^CNXMEDIA",
  "NIFTY CONSUMPTION": "^CNXCONSUM",
  "NIFTY COMMODITIES": "^CNXCOM",
  "NIFTY SERVICES": "^CNXSERVICE",
  "NIFTY100": "^CNX100",
  "NIFTY 100": "^CNX100",
  "NIFTY200": "^CNX200",
  "NIFTY 200": "^CNX200",
  "NIFTY500": "^CNX500",
  "NIFTY 500": "^CNX500",
  // Popular Indian stocks (bare ticker & names)
  "RELIANCE": "RELIANCE.NS",
  "TCS": "TCS.NS",
  "INFY": "INFY.NS",
  "INFOSYS": "INFY.NS",
  "HDFCBANK": "HDFCBANK.NS",
  "HDFC": "HDFCBANK.NS",
  "ICICIBANK": "ICICIBANK.NS",
  "ICICI": "ICICIBANK.NS",
  "SBIN": "SBIN.NS",
  "SBI": "SBIN.NS",
  "WIPRO": "WIPRO.NS",
  "LT": "LT.NS",
  "L&T": "LT.NS",
  "LARSEN": "LT.NS",
  "LARSEN & TOUBRO": "LT.NS",
  "LTF": "LTF.NS",
  "L&TFH": "LTF.NS",
  "L&TFH.NS": "LTF.NS",
  "L&T FINANCE": "LTF.NS",
  "L&T FINANCE HOLDINGS": "LTF.NS",
  "L&T FIN": "LTF.NS",
  "LTFIN": "LTF.NS",
  "TATAMOTORS": "TATAMOTORS.NS",
  "TATA MOTORS": "TATAMOTORS.NS",
  "ADANIENT": "ADANIENT.NS",
  "ADANI ENTERPRISES": "ADANIENT.NS",
  "AXISBANK": "AXISBANK.NS",
  "AXIS": "AXISBANK.NS",
  "KOTAKBANK": "KOTAKBANK.NS",
  "KOTAK": "KOTAKBANK.NS",
  "BHARTIARTL": "BHARTIARTL.NS",
  "AIRTEL": "BHARTIARTL.NS",
  "ITC": "ITC.NS",
  "MARUTI": "MARUTI.NS",
  "MARUTI SUZUKI": "MARUTI.NS",
  "SUNPHARMA": "SUNPHARMA.NS",
  "SUN PHARMA": "SUNPHARMA.NS",
  "TITAN": "TITAN.NS",
  "NTPC": "NTPC.NS",
  "ONGC": "ONGC.NS",
  "POWERGRID": "POWERGRID.NS",
  "ULTRACEMCO": "ULTRACEMCO.NS",
  "ULTRATECH": "ULTRACEMCO.NS",
  "HCLTECH": "HCLTECH.NS",
  "HCL": "HCLTECH.NS",
  "BAJFINANCE": "BAJFINANCE.NS",
  "BAJAJ FINANCE": "BAJFINANCE.NS",
  "BAJAJFINSV": "BAJAJFINSV.NS",
  "ASIANPAINT": "ASIANPAINT.NS",
  "ASIAN PAINTS": "ASIANPAINT.NS",
  "HINDUNILVR": "HINDUNILVR.NS",
  "HUL": "HINDUNILVR.NS",
  "DMART": "DMART.NS",
  "JSWSTEEL": "JSWSTEEL.NS",
  "TATASTEEL": "TATASTEEL.NS",
  "TATA STEEL": "TATASTEEL.NS",
  "COALINDIA": "COALINDIA.NS",
  "IOC": "IOC.NS",
  "BPCL": "BPCL.NS",
  "HINDALCO": "HINDALCO.NS",
  "GRASIM": "GRASIM.NS",
  "ADANIPORTS": "ADANIPORTS.NS",
  "ADANI PORTS": "ADANIPORTS.NS",
  "EICHERMOT": "EICHERMOT.NS",
  "EICHER": "EICHERMOT.NS",
  "DIVISLAB": "DIVISLAB.NS",
  "DIVIS": "DIVISLAB.NS",
  "DRREDDY": "DRREDDY.NS",
  "DR REDDY": "DRREDDY.NS",
  "CIPLA": "CIPLA.NS",
  "PIDILITIND": "PIDILITIND.NS",
  "PIDILITE": "PIDILITIND.NS",
  "BRITANNIA": "BRITANNIA.NS",
  "APOLLOHOSP": "APOLLOHOSP.NS",
  "APOLLO HOSPITALS": "APOLLOHOSP.NS",
  "NESTLEIND": "NESTLEIND.NS",
  "NESTLE": "NESTLEIND.NS",
  "M&M": "M&M.NS",
  "MAHINDRA": "M&M.NS",
  "MAHINDRA & MAHINDRA": "M&M.NS",
  "M_M": "M&M.NS",
  "TECHM": "TECHM.NS",
  "TECH MAHINDRA": "TECHM.NS",
  "TATACONSUM": "TATACONSUM.NS",
  "TATA CONSUMER": "TATACONSUM.NS",
  "SHRIRAMFIN": "SHRIRAMFIN.NS",
  "TRENT": "TRENT.NS",
  "ZOMATO": "ZOMATO.NS",
  "ICICIPRULI": "ICICIPRULI.NS",
  "HDFCLIFE": "HDFCLIFE.NS",
  "SBILIFE": "SBILIFE.NS",
  "MARICO": "MARICO.NS",
  "DABUR": "DABUR.NS",
  "HAVELLS": "HAVELLS.NS",
  "TORNTPHARM": "TORNTPHARM.NS",
  "GODREJCP": "GODREJCP.NS",
  "BERGEPAINT": "BERGEPAINT.NS",
  "VOLTAS": "VOLTAS.NS",
  "SIEMENS": "SIEMENS.NS",
  "ABB": "ABB.NS",
  "COLPAL": "COLPAL.NS",
  "AMBUJACEM": "AMBUJACEM.NS",
  "MUTHOOTFIN": "MUTHOOTFIN.NS",
  "INDUSTOWER": "INDUSTOWER.NS",
  "NAUKRI": "NAUKRI.NS",
  "BANDHANBNK": "BANDHANBNK.NS",
  "BANDHAN": "BANDHANBNK.NS",
  "ICICIGI": "ICICIGI.NS",
  "ASTRAL": "ASTRAL.NS",
  "DIXON": "DIXON.NS",
  "BEL": "BEL.NS",
  "DLF": "DLF.NS",
  "IRCTC": "IRCTC.NS",
  "HAL": "HAL.NS",
  "VEDL": "VEDL.NS",
  "VEDANTA": "VEDL.NS",
  "GAIL": "GAIL.NS",
  "SAIL": "SAIL.NS",
  "BHEL": "BHEL.NS",
  "LIC": "LIC.NS",
  "LIC INDIA": "LIC.NS",
  // Commodities
  "GOLD": "GC=F",
  "SILVER": "SI=F",
  "CRUDE OIL": "CL=F",
  "CRUDE": "CL=F",
  "NATURAL GAS": "NG=F",
  // Crypto
  "BITCOIN": "BTC-USD",
  "BTC": "BTC-USD",
  "ETHEREUM": "ETH-USD",
  "ETH": "ETH-USD",
  "SOLANA": "SOL-USD",
  "SOL": "SOL-USD",
  "DOGECOIN": "DOGE-USD",
  "DOGE": "DOGE-USD",
  // Forex
  "USDINR": "INR=X",
  "USD/INR": "INR=X",
  "EURUSD": "EURUSD=X",
  "EUR/USD": "EURUSD=X",
}

export function resolveSymbol(input: string): string {
  const raw = input.trim()
  if (!raw) return raw
  const upper = raw.toUpperCase()
  if (ALIASES[upper]) return ALIASES[upper]
  const optParsed = parseOptionQuery(raw)
  if (optParsed?.underlyingSymbol) return optParsed.underlyingSymbol
  return raw
}

/* -------------------------------------------------------------------------- */
/* Cookie + crumb handshake (unlocks v7 quote with fundamentals)               */
/* -------------------------------------------------------------------------- */

let crumbCache: { crumb: string; cookie: string; at: number } | null = null

let crumbInFlight: Promise<{crumb:string;cookie:string}|null>|null=null
let crumbFailedAt=0
async function getCrumb(): Promise<{crumb:string;cookie:string}|null>{
  if(crumbCache&&Date.now()-crumbCache.at<30*60_000)return {crumb:crumbCache.crumb,cookie:crumbCache.cookie}
  if(crumbInFlight)return crumbInFlight
  if(Date.now()-crumbFailedAt<60_000)return null
  crumbInFlight=fetchCrumb().then(result=>{if(!result)crumbFailedAt=Date.now();return result}).finally(()=>{crumbInFlight=null})
  return crumbInFlight
}
async function fetchCrumb(): Promise<{ crumb: string; cookie: string } | null> {
  if (crumbCache && Date.now() - crumbCache.at < 30 * 60 * 1000) {
    return { crumb: crumbCache.crumb, cookie: crumbCache.cookie }
  }
  try {
    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    const c1 = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": ua }, signal: AbortSignal.timeout(5000) })
    let cookie = c1.headers.get("set-cookie") ?? ""
    if (!cookie) {
      const c2 = await fetch("https://finance.yahoo.com", { headers: { "User-Agent": ua }, signal: AbortSignal.timeout(5000) })
      cookie = c2.headers.get("set-cookie") ?? ""
    }
    cookie = cookie.split(";")[0] ?? ""
    const res = await fetch("https://query1.finance.yahoo.com/v1/test/getcrumb", {
      headers: { "User-Agent": ua, Accept: "text/plain", ...(cookie ? { Cookie: cookie } : {}) },
      signal:AbortSignal.timeout(5000),
    })
    const crumb = (await res.text()).trim()
    if (!crumb || crumb.includes("<")) return null
    crumbCache = { crumb, cookie, at: Date.now() }
    return { crumb, cookie }
  } catch {
    return null
  }
}

type Meta = Record<string, unknown> & {
  currentTradingPeriod?: {
    pre?: { start: number; end: number }
    regular?: { start: number; end: number }
    post?: { start: number; end: number }
  }
}

function deriveState(meta: Meta): { state: MarketState; nextEventAt?: number } {
  const now = Math.floor(Date.now() / 1000)
  const p = meta.currentTradingPeriod
  if (!p?.regular) return { state: "CLOSED" }
  const { pre, regular, post } = p
  if (regular && now >= regular.start && now < regular.end) return { state: "REGULAR", nextEventAt: regular.end * 1000 }
  if (pre && now >= pre.start && now < pre.end) return { state: "PRE", nextEventAt: regular.start * 1000 }
  if (post && now >= post.start && now < post.end) return { state: "POST", nextEventAt: post.end * 1000 }
  const next = (pre?.start ?? regular.start) * 1000
  return { state: "CLOSED", nextEventAt: next > Date.now() ? next : undefined }
}

function mapAssetType(t?: string): AssetType {
  switch ((t ?? "").toUpperCase()) {
    case "EQUITY":
      return "EQUITY"
    case "ETF":
      return "ETF"
    case "INDEX":
      return "INDEX"
    case "CRYPTOCURRENCY":
      return "CRYPTOCURRENCY"
    case "CURRENCY":
      return "CURRENCY"
    case "FUTURE":
      return "COMMODITY"
    default:
      return "OTHER"
  }
}

async function fetchChartMeta(symbol: string, freshPrice = false): Promise<Partial<Quote> | null> {
  try {
    const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`
    const json = await fetchJson(path, freshPrice ? 0 : 20, freshPrice ? 0 : 1)
    const meta: Meta | undefined = json?.chart?.result?.[0]?.meta
    if (!meta) return null
    const price = Number(meta.regularMarketPrice ?? 0)
    const prev = Number(meta.chartPreviousClose ?? meta.previousClose ?? price)
    const change = price - prev
    const { state, nextEventAt } = deriveState(meta)
    return {
      symbol: String(meta.symbol ?? symbol),
      name: String(meta.shortName ?? meta.longName ?? symbol),
      price,
      change,
      changePercent: prev ? (change / prev) * 100 : 0,
      currency: getCurrencyForSymbol(String(meta.symbol ?? symbol), String(meta.fullExchangeName ?? meta.exchangeName ?? ""), String(meta.currency ?? "")),
      exchange: String(meta.fullExchangeName ?? meta.exchangeName ?? ""),
      marketState: state,
      previousClose: prev,
      dayHigh: meta.regularMarketDayHigh ? Number(meta.regularMarketDayHigh) : undefined,
      dayLow: meta.regularMarketDayLow ? Number(meta.regularMarketDayLow) : undefined,
      volume: meta.regularMarketVolume ? Number(meta.regularMarketVolume) : undefined,
      fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh ? Number(meta.fiftyTwoWeekHigh) : undefined,
      fiftyTwoWeekLow: meta.fiftyTwoWeekLow ? Number(meta.fiftyTwoWeekLow) : undefined,
      assetType: typeof meta.instrumentType === "string" ? mapAssetType(meta.instrumentType) : undefined,
      timezone: meta.exchangeTimezoneName ? String(meta.exchangeTimezoneName) : undefined,
      nextEventAt,
      marketTime: typeof meta.regularMarketTime==="number"&&meta.regularMarketTime>0?meta.regularMarketTime*1000:undefined,
    }
  } catch {
    return null
  }
}

async function fetchQuoteV7(symbol: string): Promise<Partial<Quote> | null> {
  try {
    const auth = await getCrumb()
    if (!auth) return null
    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(
      symbol,
    )}&crumb=${encodeURIComponent(auth.crumb)}`
    const res = await fetch(url, {
      headers: { "User-Agent": ua, Accept: "application/json", ...(auth.cookie ? { Cookie: auth.cookie } : {}) },
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 20 },
    })
    if (!res.ok) return null
    const json = await res.json()
    const q = json?.quoteResponse?.result?.[0]
    if (!q) return null
    return {
      earningsAt: Number.isFinite(q.earningsTimestamp) && q.earningsTimestamp > 0 ? q.earningsTimestamp * 1000 : undefined,
      dividendAt: Number.isFinite(q.dividendDate) && q.dividendDate > 0 ? q.dividendDate * 1000 : undefined,
      marketCap: q.marketCap ? Number(q.marketCap) : undefined,
      trailingPE: q.trailingPE ? Number(q.trailingPE) : undefined,
      forwardPE: q.forwardPE ? Number(q.forwardPE) : undefined,
      eps: q.epsTrailingTwelveMonths ? Number(q.epsTrailingTwelveMonths) : undefined,
      dividendYield: q.dividendYield ? Number(q.dividendYield) : q.trailingAnnualDividendYield ? Number(q.trailingAnnualDividendYield) * 100 : undefined,
      avgVolume: q.averageDailyVolume3Month ? Number(q.averageDailyVolume3Month) : undefined,
      open: q.regularMarketOpen ? Number(q.regularMarketOpen) : undefined,
      assetType: mapAssetType(q.quoteType),
      name: q.longName || q.shortName || undefined,
    }
  } catch {
    return null
  }
}

async function fetchProfile(symbol: string): Promise<Partial<Quote> | null> {
  try {
    const auth = await getCrumb()
    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
    const modules = "assetProfile,defaultKeyStatistics,summaryDetail"
    const crumbQs = auth?.crumb ? `&crumb=${encodeURIComponent(auth.crumb)}` : ""
    const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(
      symbol,
    )}?modules=${modules}${crumbQs}`
    const res = await fetch(url, {
      headers: { "User-Agent": ua, Accept: "application/json", ...(auth?.cookie ? { Cookie: auth.cookie } : {}) },
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 3600 },
    })
    if (!res.ok) return null
    const json = await res.json()
    const r = json?.quoteSummary?.result?.[0]
    if (!r) return null
    const profile = r.assetProfile ?? {}
    const stats = r.defaultKeyStatistics ?? {}
    const summary = r.summaryDetail ?? {}
    return {
      sector: profile.sector || undefined,
      industry: profile.industry || undefined,
      website: profile.website || undefined,
      beta: stats.beta?.raw ?? summary.beta?.raw ?? undefined,
      ceo: profile.companyOfficers?.[0]?.name || undefined,
      phone: profile.phone || undefined,
    }
  } catch {
    return null
  }
}

function domainFromWebsite(website?: string): string | undefined {
  if (!website) return undefined
  try {
    const u = new URL(website.startsWith("http") ? website : `https://${website}`)
    return u.hostname.replace(/^www\./, "")
  } catch {
    return undefined
  }
}

export async function getQuote(symbol: string, opts?: { withFundamentals?: boolean; withProfile?: boolean; skipAliasFallback?: boolean; freshPrice?: boolean }): Promise<Quote | null> {
  const optParsed = parseOptionQuery(symbol)
  if (optParsed && optParsed.underlyingSymbol && optParsed.strike && optParsed.optionType) {
    const underlyingQuote = await getQuote(optParsed.underlyingSymbol, { withFundamentals: false, freshPrice: opts?.freshPrice })
    if (underlyingQuote) {
      const validExpiries = getValidExpiries(optParsed.underlyingSymbol)
      const expiryDate =
        optParsed.expiry && /^\d{4}-\d{2}-\d{2}$/.test(optParsed.expiry)
          ? optParsed.expiry
          : (validExpiries[0]?.date ?? new Date().toISOString().slice(0, 10))

      const inst = createExchangeInstrument(
        optParsed.underlyingSymbol,
        optParsed.strike,
        optParsed.optionType,
        expiryDate
      )

      // Attempt to retrieve real live derivative market data from registered broker feeds
      const derivQuote = await derivativeManager.getDerivativeQuote(inst)
      const hasLive = !!(derivQuote && derivQuote.isLive && derivQuote.ltp != null)

      const ltp = hasLive ? (derivQuote!.ltp ?? 0) : 0
      const prevClose = hasLive ? (derivQuote!.close ?? 0) : 0
      const change = hasLive ? (derivQuote!.change ?? 0) : 0
      const changePercent = hasLive ? (derivQuote!.changePercent ?? 0) : 0

      return {
        symbol: optParsed.symbol,
        name: optParsed.name,
        // CRITICAL RULE: The underlying spot price must NEVER be substituted as the option's LTP.
        // If live derivative feed is unavailable, price is 0 / null.
        price: ltp,
        change,
        changePercent,
        currency: underlyingQuote.currency,
        exchange: optParsed.segment === "BFO" ? "BSE (BFO)" : optParsed.segment === "NFO" ? "NSE (NFO)" : underlyingQuote.exchange,
        marketState: underlyingQuote.marketState,
        previousClose: prevClose,
        open: hasLive ? (derivQuote!.open ?? undefined) : undefined,
        dayHigh: hasLive ? (derivQuote!.high ?? undefined) : undefined,
        dayLow: hasLive ? (derivQuote!.low ?? undefined) : undefined,
        volume: hasLive ? (derivQuote!.volume ?? undefined) : undefined,
        fiftyTwoWeekHigh: undefined,
        fiftyTwoWeekLow: undefined,
        assetType: "OPTION",
        timezone: underlyingQuote.timezone,
        updatedAt: Date.now(),
        derivativeInfo: {
          isDerivative: true,
          segment: optParsed.segment ?? "NFO",
          tradingsymbol: inst.tradingsymbol,
          canonicalSymbol: inst.canonicalSymbol,
          underlyingSymbol: optParsed.underlyingSymbol,
          underlyingName: optParsed.underlying ?? underlyingQuote.name,
          underlyingPrice: underlyingQuote.price,
          underlyingChange: underlyingQuote.change,
          underlyingChangePercent: underlyingQuote.changePercent,
          strike: optParsed.strike,
          optionType: optParsed.optionType,
          expiry: expiryDate,
          hasLiveData: hasLive,
          statusMessage: hasLive
            ? `Derivative provider quote via ${derivQuote!.sourceProvider}`
            : "Live option data unavailable",
          premium: hasLive ? (derivQuote!.ltp ?? undefined) : undefined,
          openInterest: hasLive ? (derivQuote!.openInterest ?? undefined) : undefined,
          openInterestChange: hasLive ? (derivQuote!.openInterestChange ?? undefined) : undefined,
          iv: hasLive ? (derivQuote!.iv ?? undefined) : undefined,
          delta: hasLive ? (derivQuote!.delta ?? undefined) : undefined,
          gamma: hasLive ? (derivQuote!.gamma ?? undefined) : undefined,
          theta: hasLive ? (derivQuote!.theta ?? undefined) : undefined,
          vega: hasLive ? (derivQuote!.vega ?? undefined) : undefined,
          bid: hasLive ? (derivQuote!.bid ?? undefined) : undefined,
          ask: hasLive ? (derivQuote!.ask ?? undefined) : undefined,
          bidQty: hasLive ? (derivQuote!.bidQty ?? undefined) : undefined,
          askQty: hasLive ? (derivQuote!.askQty ?? undefined) : undefined,
          lotSize: inst.lotSize,
        },
      }
    }
  }

  let resolved = resolveSymbol(symbol)
  const withFundamentals = opts?.withFundamentals ?? false

  let meta = await fetchChartMeta(resolved, opts?.freshPrice)

  // Fallback: If initial symbol fails (e.g., bare ticker like L&T FINANCE), try finding alternative
  if (!meta && !resolved.includes(".") && !opts?.skipAliasFallback) {
    const altNs = `${resolved}.NS`
    meta = await fetchChartMeta(altNs, opts?.freshPrice)
    if (meta) resolved = altNs
  }

  if (!meta || !meta.price || meta.price <= 0) return null
  const [v7, profile] = await Promise.all([
    withFundamentals ? fetchQuoteV7(resolved) : Promise.resolve(null),
    withFundamentals && opts?.withProfile!==false ? fetchProfile(resolved) : Promise.resolve(null),
  ])

  const base = meta ?? {}
  const website = profile?.website
  const domain = domainFromWebsite(website)

  return {
    symbol: String(base.symbol ?? v7?.symbol ?? resolved),
    name: displayName(resolved, String(v7?.name ?? base.name ?? resolved)),
    price: base.price ?? 0,
    change: base.change ?? 0,
    changePercent: base.changePercent ?? 0,
    currency: getCurrencyForSymbol(
      String(base.symbol ?? v7?.symbol ?? resolved),
      String(base.exchange ?? ""),
      String(base.currency ?? "")
    ),
    exchange: base.exchange ?? (resolved.endsWith(".NS") ? "NSE" : ""),
    marketState: base.marketState ?? "CLOSED",
    previousClose: base.previousClose ?? 0,
    open: v7?.open ?? base.open,
    dayHigh: base.dayHigh,
    dayLow: base.dayLow,
    volume: base.volume,
    avgVolume: v7?.avgVolume,
    fiftyTwoWeekHigh: base.fiftyTwoWeekHigh,
    fiftyTwoWeekLow: base.fiftyTwoWeekLow,
    marketCap: v7?.marketCap,
    trailingPE: v7?.trailingPE,
    forwardPE: v7?.forwardPE,
    eps: v7?.eps,
    dividendYield: v7?.dividendYield,
    beta: profile?.beta,
    sector: profile?.sector,
    industry: profile?.industry,
    ceo: profile?.ceo,
    phone: profile?.phone,
    assetType: v7?.assetType ?? base.assetType,
    timezone: base.timezone,
    website,
    logoUrl: domain ? `https://logo.clearbit.com/${domain}` : undefined,
    nextEventAt: base.nextEventAt,
    marketTime: base.marketTime,
    earningsAt: v7?.earningsAt,
    dividendAt: v7?.dividendAt,
    updatedAt: Date.now(),
  }
}

export async function getQuotes(
  symbols: string[],
  opts?: { withFundamentals?: boolean; withProfile?: boolean; skipAliasFallback?: boolean },
): Promise<Quote[]> {
  if (symbols.length === 0) return []
  // Summary/ticker surfaces only need price and movement. Callers must opt in
  // to the extra quote-statistics and company-profile requests when needed.
  const withFundamentals = opts?.withFundamentals ?? true
  const results = await Promise.all(symbols.map((s) => getQuote(s, { ...opts, withFundamentals })))
  return results.filter((q): q is Quote => q !== null)
}

/* -------------------------------------------------------------------------- */
/* Historical OHLCV                                                           */
/* -------------------------------------------------------------------------- */

export async function getChart(symbol: string, range = "1mo", interval = "1d"): Promise<Candle[]> {
  const optParsed = parseOptionQuery(symbol)
  const targetSymbol = optParsed?.underlyingSymbol ?? symbol
  const resolved = resolveSymbol(targetSymbol)

  try {
    const path = `/v8/finance/chart/${encodeURIComponent(resolved)}?range=${range}&interval=${interval}`
    const json = await fetchJson(path, 60)
    const result = json?.chart?.result?.[0]
    if (result) {
      const ts: number[] = result.timestamp ?? []
      const q = result.indicators?.quote?.[0] ?? {}
      const opens: (number | null)[] = q.open ?? []
      const highs: (number | null)[] = q.high ?? []
      const lows: (number | null)[] = q.low ?? []
      const closes: (number | null)[] = q.close ?? []
      const vols: (number | null)[] = q.volume ?? []
      const out: Candle[] = []
      for (let i = 0; i < ts.length; i++) {
        const c = closes[i]
        if (c == null) continue
        out.push({
          t: ts[i] * 1000,
          o: opens[i] ?? c,
          h: highs[i] ?? c,
          l: lows[i] ?? c,
          c,
          v: vols[i] ?? 0,
        })
      }
      if (out.length > 0) return out
    }
  } catch {}

  return []
}

/* -------------------------------------------------------------------------- */
/* Curated Search Catalog                                                     */
/* -------------------------------------------------------------------------- */

export type SearchResult = {
  symbol: string
  name: string
  exchange: string
  type: string
}

const CURATED_SEARCH: SearchResult[] = [
  // Indices
  { symbol: "^NSEI", name: "NIFTY 50", exchange: "NSE", type: "INDEX" },
  { symbol: "^NSEBANK", name: "BANK NIFTY", exchange: "NSE", type: "INDEX" },
  { symbol: "^BSESN", name: "SENSEX", exchange: "BSE", type: "INDEX" },
  { symbol: "^BSEBANK", name: "BANKEX", exchange: "BSE", type: "INDEX" },
  { symbol: "NIFTY_FIN_SERVICE.NS", name: "FIN NIFTY", exchange: "NSE", type: "INDEX" },
  { symbol: "^NSMIDCP", name: "NIFTY MIDCAP", exchange: "NSE", type: "INDEX" },
  { symbol: "^CNXIT", name: "NIFTY IT", exchange: "NSE", type: "INDEX" },
  { symbol: "^GSPC", name: "S&P 500", exchange: "SNP", type: "INDEX" },
  { symbol: "^IXIC", name: "NASDAQ Composite", exchange: "NASDAQ", type: "INDEX" },
  { symbol: "^DJI", name: "Dow Jones", exchange: "DJI", type: "INDEX" },
  { symbol: "^VIX", name: "CBOE Volatility Index", exchange: "CBOE", type: "INDEX" },
  // Indian Equities
  { symbol: "RELIANCE.NS", name: "Reliance Industries", exchange: "NSE", type: "EQUITY" },
  { symbol: "TCS.NS", name: "Tata Consultancy Services", exchange: "NSE", type: "EQUITY" },
  { symbol: "INFY.NS", name: "Infosys", exchange: "NSE", type: "EQUITY" },
  { symbol: "HDFCBANK.NS", name: "HDFC Bank", exchange: "NSE", type: "EQUITY" },
  { symbol: "ICICIBANK.NS", name: "ICICI Bank", exchange: "NSE", type: "EQUITY" },
  { symbol: "SBIN.NS", name: "State Bank of India", exchange: "NSE", type: "EQUITY" },
  { symbol: "LT.NS", name: "Larsen & Toubro", exchange: "NSE", type: "EQUITY" },
  { symbol: "LTF.NS", name: "L&T Finance", exchange: "NSE", type: "EQUITY" },
  { symbol: "BHARTIARTL.NS", name: "Bharti Airtel", exchange: "NSE", type: "EQUITY" },
  { symbol: "ITC.NS", name: "ITC Limited", exchange: "NSE", type: "EQUITY" },
  { symbol: "MARUTI.NS", name: "Maruti Suzuki", exchange: "NSE", type: "EQUITY" },
  { symbol: "SUNPHARMA.NS", name: "Sun Pharma", exchange: "NSE", type: "EQUITY" },
  { symbol: "TITAN.NS", name: "Titan Company", exchange: "NSE", type: "EQUITY" },
  { symbol: "M&M.NS", name: "Mahindra & Mahindra", exchange: "NSE", type: "EQUITY" },
  { symbol: "TMPV.NS", name: "Tata Motors Passenger Vehicles", exchange: "NSE", type: "EQUITY" },
  { symbol: "TATASTEEL.NS", name: "Tata Steel", exchange: "NSE", type: "EQUITY" },
  { symbol: "ADANIENT.NS", name: "Adani Enterprises", exchange: "NSE", type: "EQUITY" },
  { symbol: "ETERNAL.NS", name: "Eternal (Zomato)", exchange: "NSE", type: "EQUITY" },
  { symbol: "HAL.NS", name: "Hindustan Aeronautics", exchange: "NSE", type: "EQUITY" },
  { symbol: "BEL.NS", name: "Bharat Electronics", exchange: "NSE", type: "EQUITY" },
  // US Equities
  { symbol: "AAPL", name: "Apple Inc", exchange: "NASDAQ", type: "EQUITY" },
  { symbol: "MSFT", name: "Microsoft Corp", exchange: "NASDAQ", type: "EQUITY" },
  { symbol: "GOOGL", name: "Alphabet Inc", exchange: "NASDAQ", type: "EQUITY" },
  { symbol: "AMZN", name: "Amazon.com Inc", exchange: "NASDAQ", type: "EQUITY" },
  { symbol: "NVDA", name: "NVIDIA Corp", exchange: "NASDAQ", type: "EQUITY" },
  { symbol: "META", name: "Meta Platforms", exchange: "NASDAQ", type: "EQUITY" },
  { symbol: "TSLA", name: "Tesla Inc", exchange: "NASDAQ", type: "EQUITY" },
  { symbol: "AMD", name: "Advanced Micro Devices", exchange: "NASDAQ", type: "EQUITY" },
  // Commodities
  { symbol: "GC=F", name: "Gold Futures", exchange: "COMEX", type: "COMMODITY" },
  { symbol: "SI=F", name: "Silver Futures", exchange: "COMEX", type: "COMMODITY" },
  { symbol: "CL=F", name: "Crude Oil WTI", exchange: "NYMEX", type: "COMMODITY" },
  { symbol: "NG=F", name: "Natural Gas", exchange: "NYMEX", type: "COMMODITY" },
  // Crypto
  { symbol: "BTC-USD", name: "Bitcoin", exchange: "CCC", type: "CRYPTO" },
  { symbol: "ETH-USD", name: "Ethereum", exchange: "CCC", type: "CRYPTO" },
  { symbol: "SOL-USD", name: "Solana", exchange: "CCC", type: "CRYPTO" },
  { symbol: "DOGE-USD", name: "Dogecoin", exchange: "CCC", type: "CRYPTO" },
  { symbol: "XRP-USD", name: "XRP", exchange: "CCC", type: "CRYPTO" },
  // Forex
  { symbol: "INR=X", name: "USD / INR", exchange: "FX", type: "CURRENCY" },
  { symbol: "EURUSD=X", name: "EUR / USD", exchange: "FX", type: "CURRENCY" },
  { symbol: "GBPUSD=X", name: "GBP / USD", exchange: "FX", type: "CURRENCY" },
  { symbol: "JPY=X", name: "USD / JPY", exchange: "FX", type: "CURRENCY" },
]

// The landing ticker covers the local catalog without requesting thousands of remote instruments.
export function getHomeTickerInstruments(): {symbol:string;label:string;type:string}[] {
  const catalog = new Map<string,{symbol:string;label:string;type:string}>()
  for (const s of [...STOCK_MASTER.map(s=>({...s,type:"EQUITY"})), ...INDEX_MASTER.map(s=>({...s,type:"INDEX"})), ...CURATED_SEARCH.filter(s=>["EQUITY","INDEX","ETF"].includes(s.type))]) {
    if (["TATAMOTORS.NS","ZOMATO.NS"].includes(s.symbol)) continue
    catalog.set(s.symbol,{symbol:s.symbol,label:s.type==="INDEX"?displayName(s.symbol,s.name):displaySymbol(s.symbol),type:s.type})
  }
  const order = [...new Set(["AAPL","MSFT","NVDA","TSLA","RELIANCE.NS","TCS.NS","HDFCBANK.NS","GOOGL","AMZN","META",...CURATED_SEARCH.map(s=>s.symbol),...catalog.keys()])]
  return order.flatMap(symbol=>catalog.has(symbol)?[catalog.get(symbol)!]:[])
}
export function getHomeTickerSymbols(): string[] { return getHomeTickerInstruments().map(s=>s.symbol) }

export async function searchSymbols(query: string): Promise<SearchResult[]> {
  const q = query.trim()
  if (!q) return []
  const local = CURATED_SEARCH.filter(
    (r) => r.name.toLowerCase().includes(q.toLowerCase()) || r.symbol.toLowerCase().includes(q.toLowerCase()),
  )
  try {
    const path = `/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=15&newsCount=0`
    const json = await fetchJson(path, 300)
    const quotes = json?.quotes ?? []
    const remote: SearchResult[] = quotes
      .filter((r: Record<string, unknown>) => r.symbol)
      .map((r: Record<string, unknown>) => ({
        symbol: String(r.symbol),
        name: String(r.shortname ?? r.longname ?? r.symbol),
        exchange: String(r.exchDisp ?? r.exchange ?? ""),
        type: String(r.quoteType ?? r.typeDisp ?? "OTHER"),
      }))
    const seen = new Set(local.map((r) => r.symbol))
    return [...local, ...remote.filter((r) => !seen.has(r.symbol))].slice(0, 16)
  } catch {
    return local
  }
}

/* -------------------------------------------------------------------------- */
/* Region support                                                             */
/* -------------------------------------------------------------------------- */

export type Region = "IN" | "US" | "GB" | "JP" | "GLOBAL"

export const REGION_CONFIG: Record<Region, { label: string; currency: string; exchanges: string[]; watchlist: string[] }> = {
  IN: { label: "India", currency: "INR", exchanges: ["NSE", "BSE"],
    watchlist: ["^NSEI", "^NSEBANK", "^BSESN", "RELIANCE.NS", "LTF.NS", "TCS.NS", "INFY.NS", "HDFCBANK.NS", "ICICIBANK.NS", "SBIN.NS", "LT.NS"] },
  US: { label: "United States", currency: "USD", exchanges: ["NASDAQ", "NYSE"],
    watchlist: ["^GSPC", "^IXIC", "^DJI", "AAPL", "MSFT", "NVDA", "TSLA", "AMZN", "GOOGL", "META"] },
  GB: { label: "United Kingdom", currency: "GBP", exchanges: ["LSE"],
    watchlist: ["^FTSE", "HSBA.L", "BP.L", "SHEL.L", "AZN.L"] },
  JP: { label: "Japan", currency: "JPY", exchanges: ["TSE"],
    watchlist: ["^N225", "7203.T", "6758.T", "9984.T"] },
  GLOBAL: { label: "Global", currency: "USD", exchanges: ["NASDAQ", "NYSE", "NSE"],
    watchlist: ["^GSPC", "^IXIC", "BTC-USD", "ETH-USD", "GC=F", "CL=F", "EURUSD=X", "INR=X"] },
}

export function regionFromCountry(country?: string | null): Region {
  switch ((country ?? "").toUpperCase()) {
    case "IN":
      return "IN"
    case "US":
      return "US"
    case "GB":
    case "UK":
      return "GB"
    case "JP":
      return "JP"
    default:
      return "GLOBAL"
  }
}

export function displayName(symbol: string, fallback?: string): string {
  const map: Record<string, string> = {
    "^GSPC": "S&P 500",
    "^IXIC": "Nasdaq Composite",
    "^DJI": "Dow Jones Industrial",
    "^FTSE": "FTSE 100",
    "^N225": "Nikkei 225",
    "^HSI": "Hang Seng Index",
    "^VIX": "CBOE Volatility Index",
    "^NSEI": "NIFTY 50",
    "^NSEBANK": "BANK NIFTY",
    "^BSESN": "SENSEX",
    "^BSEBANK": "BANKEX",
    "^NSMIDCP": "NIFTY MIDCAP",
    "^CNXIT": "NIFTY IT",
    "NIFTY_FIN_SERVICE.NS": "FIN NIFTY",
    "LTF.NS": "L&T Finance",
    "LT.NS": "Larsen & Toubro",
    "RELIANCE.NS": "Reliance Industries",
    "TCS.NS": "Tata Consultancy Services",
    "INFY.NS": "Infosys",
    "HDFCBANK.NS": "HDFC Bank",
    "ICICIBANK.NS": "ICICI Bank",
    "SBIN.NS": "State Bank of India",
    "BTC-USD": "Bitcoin",
    "ETH-USD": "Ethereum",
    "GC=F": "Gold Futures",
    "SI=F": "Silver Futures",
    "CL=F": "Crude Oil (WTI)",
    "INR=X": "USD / INR",
  }
  return map[symbol] ?? fallback ?? symbol
}

export function displaySymbol(symbol: string): string {
  return symbol.replace(/\.NS$|\.BO$|=X|-USD$|\^/g, "")
}
