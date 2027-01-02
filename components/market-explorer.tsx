"use client"

import useSWR from "swr"
import dynamic from "next/dynamic"
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { motion } from "motion/react"
import { SymbolSearch, type SearchResult } from "@/components/symbol-search"
import { computeIndicators } from "@/lib/indicators"
import { REGION_CONFIG, displaySymbol, type Quote, type Region, type Candle } from "@/lib/market"
import { currencySymbol, logoUrl, formatCurrency, getCurrencyForSymbol } from "@/lib/utils"
import { TrendingUp, TrendingDown, Clock, Globe, Activity, BarChart3, TrendingUpDown, AlertCircle, Building2, Hash, DollarSign, Percent, Layers, LineChart, Target, ShieldAlert, Scale, Calculator, Info } from "lucide-react"
import Link from "next/link"
import { calculateTheoreticalOption } from "@/lib/derivatives/black-scholes"

import { ACTIVE_QUOTE_SWR, fastQuoteUrl, quoteRefreshInterval, quoteTimeLabel } from "@/lib/quote-refresh"
const PUBLIC_SWR = { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false, refreshWhenHidden: false, refreshWhenOffline: false, dedupingInterval: 60_000 }

function useAnimatedNumber(value: number, duration = 400): number {
  const [display, setDisplay] = useState(value)
  const ref = useRef(value)
  const frameRef = useRef<number>(0)

  useEffect(() => {
    if (value === ref.current) return
    const startVal = ref.current
    const endVal = value
    const startTime = performance.now()
    ref.current = value

    function tick(now: number) {
      const t = Math.min((now - startTime) / duration, 1)
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplay(startVal + (endVal - startVal) * eased)
      if (t < 1) frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameRef.current)
  }, [value, duration])

  return display
}

function AnimatedMoney({ value, ccySym }: { value: number | undefined; ccySym: string; decimals?: number }) {
  const animated = useAnimatedNumber(value ?? 0)
  if (value == null) return null
  return <>{formatCurrency(animated, ccySym)}</>
}

function QuotePercent({ value, pos }: { value: number | undefined; pos?: boolean }) {
  if (value == null) return <>—</>
  const sign = (pos ?? value >= 0) ? "+" : ""
  return <>{sign}{value.toFixed(2)}%</>
}

function QuoteChange({ value }: { value: number | undefined }) {
  if (value == null) return <>—</>
  return <>{value.toFixed(2)}</>
}

function AnimatedBigNum({ value }: { value: number | undefined }) {
  const animated = useAnimatedNumber(value ?? 0, 600)
  if (value == null) return null
  if (animated >= 1e12) return <>{`${(animated / 1e12).toFixed(2)}T`}</>
  if (animated >= 1e9) return <>{`${(animated / 1e9).toFixed(2)}B`}</>
  if (animated >= 1e6) return <>{`${(animated / 1e6).toFixed(2)}M`}</>
  if (animated >= 1e3) return <>{`${(animated / 1e3).toFixed(1)}K`}</>
  return <>{animated.toLocaleString()}</>
}

function QuotePrice({ value, ccySym }: { value: number | undefined; ccySym: string }) {
  if (value == null) return <>—</>
  const formatted = value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return <>{ccySym}{formatted}</>
}

const PriceChart = dynamic(() => import("@/components/price-chart").then((m) => m.PriceChart), {
  ssr: false,
  loading: () => <ChartSkeleton />,
})
const IndicatorPanel = dynamic(() => import("@/components/indicator-panel").then((m) => m.IndicatorPanel), { ssr: false })
const AiAnalysis = dynamic(() => import("@/components/ai-analysis").then((m) => m.AiAnalysis), { ssr: false })
const NewsPanel = dynamic(() => import("@/components/news-panel").then((m) => m.NewsPanel), { ssr: false })
const OptionChain = dynamic(() => import("@/components/option-chain").then((m) => m.OptionChain), { ssr: false })

const fetcher = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`API ${res.status}`)
  return res.json()
}

const RANGES = ["1d", "5d", "1mo", "3mo", "6mo", "ytd", "1y", "5y", "max"] as const
const REGIONS: Region[] = ["US", "IN", "GB", "JP", "GLOBAL"]

const STATE_LABEL: Record<string, string> = {
  REGULAR: "Open",
  PRE: "Pre-market",
  POST: "After hours",
  CLOSED: "Closed",
}

function ChartSkeleton() {
  return (
    <div className="bento-card flex h-80 items-center justify-center text-sm" style={{ color: "var(--text-tertiary)" }}>
      <Clock className="mr-2 h-4 w-4 animate-spin" />
      Loading chart…
    </div>
  )
}

const BentoCard = memo(function BentoCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      whileHover={{ y: -3, scale: 1.005 }}
      transition={{ type: "spring", stiffness: 200, damping: 15, mass: 0.6 }}
      className={`bento-card overflow-hidden rounded-[28px] ${className}`}
    >
      {children}
    </motion.div>
  )
})

const TickerTape = memo(function TickerTape() {
  const tickerSymbols = ["^GSPC", "^IXIC", "^DJI", "BTC-USD", "ETH-USD", "GC=F", "CL=F", "INR=X"]
  const { data: tickerData } = useSWR<{ quotes: Quote[] }>(
    "/api/quote?summary=1&symbols=^GSPC,^IXIC,^DJI,BTC-USD,ETH-USD,GC=F,CL=F,INR=X",
    fetcher,
    { ...PUBLIC_SWR, refreshInterval: (data) => data?.quotes?.every(q => q.marketState === "CLOSED") ? 900_000 : 300_000 },
  )
  const quotes = useMemo(() => tickerData?.quotes ?? [], [tickerData])

  return (
    <div className="relative overflow-hidden rounded-[32px]">
      <div className="flex overflow-hidden">
        <motion.div
          className="flex shrink-0 gap-4 py-3"
          animate={{ x: ["0%", "-50%"] }}
          transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
        >
          {[...Array(2)].map((_, dup) => (
            <div key={dup} className="flex shrink-0 gap-4">
              {tickerSymbols.map((sym) => {
                const found = quotes.find((q) => q.symbol === sym)
                const pos = (found?.changePercent ?? 0) >= 0
                return (
                  <div
                    key={`${dup}-${sym}`}
                    className="glass flex shrink-0 items-center gap-2.5 rounded-2xl px-4 py-2"
                  >
                    <span className="font-mono text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                      {sym === "^GSPC" ? "S&P 500" :
                       sym === "^IXIC" ? "NASDAQ" :
                       sym === "^DJI" ? "DOW" :
                       sym === "BTC-USD" ? "BTC" :
                       sym === "ETH-USD" ? "ETH" :
                       sym === "GC=F" ? "GOLD" :
                       sym === "CL=F" ? "OIL" :
                       sym === "INR=X" ? "USD/INR" : sym}
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                      {found ? found.price.toLocaleString(undefined, { minimumFractionDigits: 2 }) : "—"}
                    </span>
                    <span className={`flex items-center gap-0.5 font-mono text-[11px] tabular-nums ${pos ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>
                      {pos ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
                      {found ? `${pos ? "+" : ""}${found.changePercent.toFixed(2)}%` : "—"}
                    </span>
                  </div>
                )
              })}
            </div>
          ))}
        </motion.div>
      </div>
    </div>
  )
})

export function MarketExplorer({ initialSymbol }: { initialSymbol: string }) {
  const [symbol, setSymbol] = useState(initialSymbol)
  const [range, setRange] = useState<(typeof RANGES)[number]>("6mo")
  const [region, setRegion] = useState<Region>("US")
  const [optionParams, setOptionParams] = useState<{ strike?: number; expiry?: string }>({})
  const analysisTrigger = useRef<(() => void) | null>(null)

  useEffect(() => {
    try {
      const saved = localStorage.getItem("lumora:market-region") as Region | null
      if (saved && REGIONS.includes(saved)) setRegion(saved)
      else if (/^Asia\/(Kolkata|Calcutta)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)) setRegion("IN")
    } catch { /* region remains selectable */ }
  }, [])

  // Price snapshots and infrequently changing company details have separate cache keys.
  const { data: quoteData, error: quoteError, mutate: refreshQuote, isValidating: quoteRefreshing } = useSWR<{ quotes: Quote[] }>(fastQuoteUrl(symbol), fetcher, {
    ...ACTIVE_QUOTE_SWR,
    refreshInterval: data => quoteRefreshInterval(data?.quotes?.[0]),
  })
  const { data: details } = useSWR<{ quotes: Quote[] }>(`/api/quote?symbols=${encodeURIComponent(symbol)}`, fetcher, PUBLIC_SWR)
  const { data: chartData, isLoading: chartLoading, error: chartError } = useSWR<{ candles: Candle[] }>(
    `/api/chart?symbol=${encodeURIComponent(symbol)}&range=${range}`,
    fetcher,
    PUBLIC_SWR,
  )
  const quote = useMemo(() => {
    const fast = quoteData?.quotes?.[0]
    const detail = details?.quotes?.[0]
    // Never show cached fundamentals as a fresh price or inherit an older timestamp.
    if (!fast) return null
    return { ...(detail?.symbol === fast.symbol ? detail : {}), ...fast, marketTime:fast.marketTime, nextEventAt:fast.nextEventAt }
  }, [quoteData, details])
  const candles = useMemo(() => chartData?.candles ?? [], [chartData])
  const positive = useMemo(() => (quote?.changePercent ?? 0) >= 0, [quote?.changePercent])
  const ccySym = useMemo(() => {
    return currencySymbol(getCurrencyForSymbol(symbol, quote?.exchange, quote?.currency))
  }, [symbol, quote?.exchange, quote?.currency])

  const indicators = useMemo(() => computeIndicators(candles), [candles])
  const isDerivative = useMemo(() => !!quote?.derivativeInfo?.isDerivative, [quote?.derivativeInfo?.isDerivative])
  const hasDerivLive = useMemo(() => !!quote?.derivativeInfo?.hasLiveData, [quote?.derivativeInfo?.hasLiveData])

  const handleSelect = useCallback((r: SearchResult) => {
    setSymbol(r.symbol)
    setOptionParams({ strike: r.strike, expiry: r.expiry })
  }, [])
  const handleRegion = useCallback((r: Region) => {
    setRegion(r)
    try { localStorage.setItem("lumora:market-region", r) } catch {}
  }, [])
  const [refreshing, setRefreshing] = useState(false)
  const lastRefresh = useRef(0)
  async function refreshMarket() {
    if (refreshing || quoteRefreshing || Date.now() - lastRefresh.current < 5_000) return
    lastRefresh.current = Date.now()
    setRefreshing(true)
    try { await refreshQuote().catch(() => undefined) } finally { setRefreshing(false) }
  }

  const watchlist = REGION_CONFIG[region].watchlist

  return (
    <div className="mx-auto w-full max-w-[1500px] px-6 pb-24">
      <div className="mb-6">
        <TickerTape />
        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>Selected instrument: checked every 5s while open; provider data may be delayed.</span>
          <button type="button" className="btn" disabled={refreshing || quoteRefreshing} onClick={refreshMarket}>{refreshing || quoteRefreshing ? "Checking…" : "Refresh price"}</button>
        </div>
      </div>

      <div className="lumora-market-grid"><aside className="lumora-instruments"><h2>Instruments</h2><p>Search supported markets</p>
        <SymbolSearch onSelect={handleSelect} />

        <div className="flex w-full flex-wrap items-center gap-3 mt-4">
          <div className="flex items-center gap-1.5 rounded-full p-0.5 glass">
            <Globe className="ml-2 h-3.5 w-3.5" style={{ color: "var(--text-tertiary)" }} />
            {REGIONS.map((r) => (
              <button
                key={r}
                onClick={() => handleRegion(r)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  region === r ? "" : "hover:text-[var(--text-primary)]"
                }`}
                style={region === r ? { background: "var(--gold)", color: "var(--text-inverse)" } : { color: "var(--text-tertiary)" }}
              >
                {r}
              </button>
            ))}
          </div>
          <div className="lumora-instrument-list">
            {watchlist.map((w) => (
              <button
                key={w}
                onClick={() => handleSelect({ symbol: w, name: w, exchange: "", type: "equity" })}
                className={`chip font-mono text-[11px] transition-colors ${
                  symbol === w
                    ? "chip-gold"
                    : "hover:border-[var(--gold-line)] hover:text-[var(--text-primary)]"
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>
      </aside><div className="lumora-market-detail">

      {quoteError ? (
        <div className="glass flex items-center gap-3 rounded-[32px] px-6 py-4 text-sm" style={{ border: "1px solid var(--neg-glow)", background: "var(--neg-glow)", color: "var(--neg)" }}>
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{quote ? "Price refresh failed. Showing last received quote." : "Price unavailable. Retrying when possible."}</span>
        </div>
      ) : null}
      <QuoteHeader quote={quote} symbol={symbol} positive={positive} ccySym={ccySym} />
      <p className="mt-2 text-xs text-muted-foreground">{quote ? quoteTimeLabel(quote.marketTime) : "Fetching provider quote…"} · REST snapshot, not a streaming feed.</p>

      <div className="mt-5 flex flex-wrap items-center gap-1.5">
        {RANGES.map((r) => (
          <button
            key={r}
            onClick={() => setRange(r)}
                className={`chip font-medium uppercase tracking-wide transition-colors ${
                  range === r ? "" : "hover:border-[var(--gold-line)] hover:text-[var(--text-primary)]"
                }`}
                style={range === r ? { background: "var(--gold)", color: "var(--text-inverse)" } : { border: "1px solid var(--line)", color: "var(--text-tertiary)" }}
          >
            {r === "ytd" ? "YTD" : r === "max" ? "MAX" : r}
          </button>
        ))}
      </div>

      <BentoCard className="mt-4 min-h-80">
        {chartError && !candles.length ? (
          <div className="flex h-80 items-center justify-center gap-3 text-sm" style={{ color: "var(--text-tertiary)" }}>
            <AlertCircle className="h-4 w-4 shrink-0" style={{ color: "var(--neg)" }} />
            Chart data unavailable
          </div>
        ) : chartLoading && !candles.length ? <ChartSkeleton /> : <PriceChart candles={candles} positive={positive} indicators={indicators} />}
      </BentoCard>

      <h2 className="mb-4 mt-10 font-heading text-xs font-medium uppercase tracking-[0.2em]" style={{ color: "var(--text-tertiary)" }}>
        Company Details
      </h2>
      <StatsGrid quote={quote} ccySym={ccySym} />

      <div className="mt-6">
        <h2 className="mb-4 font-heading text-xs font-medium uppercase tracking-[0.2em]" style={{ color: "var(--text-tertiary)" }}>
          Options Chain
        </h2>
        <BentoCard className="!p-0">
          <OptionChain symbol={symbol} defaultStrike={optionParams.strike} defaultExpiry={optionParams.expiry} />
        </BentoCard>
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-3">
        <button
          onClick={() => {
            analysisTrigger.current?.()
            requestAnimationFrame(() => {
              document.getElementById("ai-analysis")?.scrollIntoView({ behavior: "smooth", block: "start" })
            })
          }}
          className="flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold transition-all shadow-md hover:shadow-lg active:scale-98 bg-[var(--gold)] text-text-inverse border border-[var(--gold)] hover:brightness-105"
        >
          <LineChart className="h-4 w-4" />
          {isDerivative ? (hasDerivLive ? "Analyze Option Contract (Provider Quote)" : "Analyze Option (Spot & Theoretical Model)") : "Analyze Instrument"}
        </button>
        <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
          {isDerivative && !hasDerivLive
            ? "Option analysis will be grounded in live underlying spot data and Black-Scholes theoretical model."
            : "AI analysis runs below, strictly grounded in live market data."}
        </span>
      </div>

      <div className="mt-6" id="ai-analysis">
        <BentoCard className="!p-0">
          <AiAnalysis
            symbol={symbol}
            triggerRef={analysisTrigger}
            indicators={indicators}
            isDerivative={isDerivative}
            hasDerivLive={hasDerivLive}
          />
        </BentoCard>
      </div>

      <section className="mt-10">
        <div className="glass-card relative overflow-hidden rounded-[28px] p-6 sm:p-8" style={{ borderColor: "var(--gold-line)" }}>
          <div
            aria-hidden
            className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full blur-3xl"
            style={{ background: "var(--gold-glow)" }}
          />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: "var(--gold-glow)", color: "var(--gold)" }}>
                  <BarChart3 className="h-4 w-4" />
                </div>
                <p className="text-xs font-medium uppercase tracking-[0.2em]" style={{ color: "var(--gold)" }}>Trade Planner</p>
              </div>
              <h2 className="font-heading mt-3 text-2xl font-semibold tracking-tight" style={{ color: "var(--text-primary)" }}>
                Plan your trade before you place it
              </h2>
              <p className="mt-2 text-pretty" style={{ color: "var(--text-secondary)" }}>
                Enter your entry price, quantity, and style — intraday or swing — and get AI-computed target, stop-loss,
                risk&nbsp;/&nbsp;reward, and position sizing. Describe it in plain language and we&apos;ll parse it for you.
              </p>
              <div className="mt-4 flex flex-wrap gap-2 text-xs" style={{ color: "var(--text-tertiary)" }}>
                <span className="chip-gold flex items-center gap-1.5 rounded-full px-3 py-1.5"><Target className="h-3 w-3" />Target &amp; Stop-Loss</span>
                <span className="chip-gold flex items-center gap-1.5 rounded-full px-3 py-1.5"><Scale className="h-3 w-3" />Risk / Reward</span>
                <span className="chip-gold flex items-center gap-1.5 rounded-full px-3 py-1.5"><ShieldAlert className="h-3 w-3" />Position Sizing</span>
              </div>
            </div>
            <Link
              href="/trade-planner"
              className="lm-btn lm-btn-gold shrink-0 px-6 py-3 text-sm"
            >
              Open Trade Planner
            </Link>
          </div>
        </div>
      </section>

      <h2 className="mb-4 mt-10 font-heading text-xs font-medium uppercase tracking-[0.2em]" style={{ color: "var(--text-tertiary)" }}>
        Technical Indicators
      </h2>
      <IndicatorPanel ind={indicators} />

      <div className="mt-10">
        <BentoCard className="!p-0">
          <NewsPanel symbol={symbol} />
        </BentoCard>
      </div>
    </div></div></div>
  )
}

const QuoteHeader = memo(function QuoteHeader({
  quote,
  symbol,
  positive,
  ccySym,
}: {
  quote: Quote | null
  symbol: string
  positive: boolean
  ccySym: string
}) {
  const logoSrc = useMemo(() => quote ? logoUrl(quote.symbol, quote.name, quote.website, quote.exchange) : "", [quote?.symbol, quote?.name, quote?.website, quote?.exchange])
  const isDerivative = !!quote?.derivativeInfo?.isDerivative
  const hasDerivLive = !!quote?.derivativeInfo?.hasLiveData
  const deriv = quote?.derivativeInfo

  return (
    <BentoCard className="relative overflow-hidden p-6 sm:p-8">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full blur-3xl"
        style={{
          background: positive
            ? "radial-gradient(circle, var(--gold-glow), transparent 70%)"
            : "radial-gradient(circle, oklch(0.58 0.18 22 / 0.16), transparent 70%)",
        }}
      />
      <div className="relative flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            {logoSrc && (
              <img
                src={logoSrc}
                alt=""
                width={44}
                height={44}
                className="h-11 w-11 rounded-xl object-contain"
                style={{ background: "var(--surface-alt)", border: "1px solid var(--line)" }}
                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none" }}
              />
            )}
            <div className="flex flex-col">
              <h1 className="font-heading text-3xl tracking-tight" style={{ color: "var(--text-primary)" }}>
                {quote?.name || displaySymbol(symbol)}
              </h1>
              <span className="font-mono text-sm" style={{ color: "var(--text-tertiary)" }}>
                {displaySymbol(quote?.symbol ?? symbol)}
              </span>
            </div>
            <span className="chip">
              {quote?.exchange || "—"}
            </span>
            {quote?.assetType && (
              <span className="chip">
                {quote.assetType === "CRYPTOCURRENCY" ? "CRYPTO" : quote.assetType}
              </span>
            )}
            {isDerivative && (
              <span className={`chip ${hasDerivLive ? "chip-pos" : ""}`} style={!hasDerivLive ? { background: "var(--gold-glow)", color: "var(--gold)" } : undefined}>
                {hasDerivLive ? "PROVIDER QUOTE" : "CONTRACT MAPPED"}
              </span>
            )}
            <span
              className={`chip ${quote?.marketState === "REGULAR" ? "chip-pos" : ""}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${quote?.marketState === "REGULAR" ? "animate-pulse" : ""}`}
                style={quote?.marketState === "REGULAR" ? { background: "var(--pos)" } : { background: "var(--text-tertiary)" }}
              />
              {STATE_LABEL[quote?.marketState ?? "CLOSED"]}
            </span>
          </div>

          {isDerivative && deriv ? (
            <div className="mt-2 text-xs" style={{ color: "var(--text-secondary)" }}>
              <span>Underlying Spot: </span>
              <strong className="font-mono text-[var(--text-primary)]">
                {deriv.underlyingName} ({deriv.underlyingSymbol}) @ {ccySym}{deriv.underlyingPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
              {deriv.underlyingChangePercent != null && (
                <span className={`ml-1.5 font-mono ${deriv.underlyingChangePercent >= 0 ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>
                  ({deriv.underlyingChangePercent >= 0 ? "+" : ""}{deriv.underlyingChangePercent.toFixed(2)}%)
                </span>
              )}
            </div>
          ) : (
            <p className="mt-2 max-w-md truncate text-sm" style={{ color: "var(--text-secondary)" }}>{quote?.name ?? "Loading…"}</p>
          )}

          {(quote?.sector || quote?.industry) && (
            <p className="mt-1 max-w-md truncate text-xs" style={{ color: "var(--text-tertiary)" }}>
              {[quote?.sector, quote?.industry].filter(Boolean).join(" · ")}
            </p>
          )}
          {quote?.ceo && (
            <p className="mt-0.5 max-w-md truncate text-xs" style={{ color: "var(--text-tertiary)" }}>
              CEO: {quote.ceo}
            </p>
          )}
          {quote?.website && (
            <a href={quote.website} target="_blank" rel="noopener noreferrer"
              className="link-premium mt-0.5 inline-block max-w-md truncate text-xs"
              style={{ color: "var(--gold)" }}>
              {quote.website.replace(/^https?:\/\//, "")}
            </a>
          )}
        </div>

        <div className="text-right">
          {isDerivative && !hasDerivLive ? (
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Option Premium (LTP)</div>
              <div className="stat-number mt-0.5 font-mono text-2xl font-bold tracking-tight" style={{ color: "var(--text-tertiary)" }}>
                —
              </div>
              <div className="mt-1 flex items-center justify-end gap-1 text-[11px] font-medium text-amber-500">
                <span>Live option data unavailable</span>
              </div>
            </div>
          ) : isDerivative && hasDerivLive ? (
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-500">Option Premium (LTP)</div>
              <div className="stat-number mt-0.5" style={{ color: "var(--text-primary)" }}>
                <QuotePrice value={quote?.price} ccySym={ccySym} />
              </div>
              <div className={`mt-1.5 flex items-center justify-end gap-1.5 font-mono text-sm ${positive ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>
                {positive ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                <QuoteChange value={quote?.change} />
                {" ("}
                <QuotePercent value={quote?.changePercent} pos={positive} />
                {")"}
              </div>
            </div>
          ) : (
            <>
              <div className="stat-number" style={{ color: "var(--text-primary)" }}>
                {quote ? <QuotePrice value={quote.price} ccySym={ccySym} /> : "—"}
              </div>
              {quote && (
                <div className={`mt-1.5 flex items-center justify-end gap-1.5 font-mono text-sm ${positive ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>
                  {positive ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                  <QuoteChange value={quote.change} />
                  {" ("}
                  <QuotePercent value={quote.changePercent} pos={positive} />
                  {")"}
                </div>
              )}
              <div className="mt-1 text-[11px]" style={{ color: "var(--text-tertiary)" }}>{ccySym || quote?.currency || ""}</div>
            </>
          )}
        </div>
      </div>
    </BentoCard>
  )
})

const StatsGrid = memo(function StatsGrid({ quote, ccySym }: { quote: Quote | null; ccySym: string }) {
  const isIndex = quote?.assetType === "INDEX"
  const isCrypto = quote?.assetType === "CRYPTOCURRENCY"
  const isDerivative = !!quote?.derivativeInfo?.isDerivative
  const deriv = quote?.derivativeInfo

  const spanMap = { sm: "col-span-1", md: "col-span-2 sm:col-span-2 md:col-span-3", lg: "col-span-2 sm:col-span-4 md:col-span-6" }

  if (isDerivative && deriv) {
    // Calculate theoretical metrics if in free mode
    const expDate = deriv.expiry ? new Date(deriv.expiry) : new Date()
    const diffMs = expDate.getTime() - Date.now()
    const days = Math.max(0.5, diffMs / (1000 * 60 * 60 * 24))
    const timeToExpiryYears = days / 365
    const theo = calculateTheoreticalOption(
      deriv.underlyingPrice || 0,
      deriv.strike || 0,
      timeToExpiryYears,
      0.15,
      0.065,
      deriv.optionType ?? "CE"
    )

    const observedItems = [
      { label: "Trading Symbol", value: deriv.tradingsymbol || quote?.symbol, span: "md" as const },
      { label: "Underlying Spot", value: `${deriv.underlyingName} (${ccySym}${deriv.underlyingPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })})`, span: "md" as const },
      { label: "Strike Price", value: <span className="font-mono">{ccySym}{deriv.strike?.toLocaleString() ?? "—"}</span> },
      { label: "Option Type", value: <span className={`font-mono font-bold ${deriv.optionType === "CE" ? "text-emerald-500" : "text-rose-500"}`}>{deriv.optionType === "CE" ? "Call (CE)" : "Put (PE)"}</span> },
      { label: "Expiry Date", value: deriv.expiry ? `${deriv.expiry} (${days.toFixed(0)}d)` : "—" },
      { label: "Segment / Exch", value: `${deriv.segment} · ${quote?.exchange || "NSE"}` },
      { label: "Lot Size", value: deriv.lotSize ? `${deriv.lotSize} units` : "—" },
      { label: "Market Status", value: STATE_LABEL[quote?.marketState ?? "CLOSED"] },
      { label: "Option Premium (LTP)", value: deriv.hasLiveData && quote?.price ? <AnimatedMoney value={quote.price} ccySym={ccySym} /> : <span className="text-muted-foreground font-mono text-xs">Unavailable (Free Tier)</span> },
      { label: "Open Interest", value: deriv.openInterest != null ? <AnimatedBigNum value={deriv.openInterest} /> : <span className="text-muted-foreground font-mono text-xs">Unavailable (Free Tier)</span> },
      { label: "Real Implied Vol (IV)", value: deriv.iv != null ? <span className="tabular-nums">{deriv.iv.toFixed(2)}%</span> : <span className="text-muted-foreground font-mono text-xs">Unavailable (Free Tier)</span> },
      { label: "Traded Volume", value: quote?.volume != null ? <AnimatedBigNum value={quote.volume} /> : <span className="text-muted-foreground font-mono text-xs">Unavailable (Free Tier)</span> },
    ]

    const theoreticalItems = [
      { label: "Theoretical Fair Value", value: <span className="font-mono font-bold text-amber-400">{ccySym}{theo.theoreticalPrice.toFixed(2)} <span className="text-[10px] uppercase tracking-wider text-amber-500/80 font-normal">[MODELLED]</span></span>, span: "md" as const },
      { label: "Modelled Moneyness", value: <span className={`font-mono font-bold ${theo.moneyness === "ITM" ? "text-emerald-400" : theo.moneyness === "OTM" ? "text-rose-400" : "text-sky-400"}`}>{theo.moneyness}</span> },
      { label: "Modelled Break-even", value: <span className="font-mono">{ccySym}{theo.breakEven.toFixed(2)}</span> },
      { label: "Intrinsic Value", value: <span className="font-mono">{ccySym}{theo.intrinsicValue.toFixed(2)}</span> },
      { label: "Time Value", value: <span className="font-mono">{ccySym}{theo.timeValue.toFixed(2)}</span> },
      { label: "Modelled Delta (Δ)", value: <span className="font-mono tabular-nums">{theo.delta.toFixed(4)}</span> },
      { label: "Modelled Gamma (Γ)", value: <span className="font-mono tabular-nums">{theo.gamma.toFixed(5)}</span> },
      { label: "Daily Theta (θ)", value: <span className="font-mono tabular-nums text-rose-400">-{ccySym}{Math.abs(theo.thetaDaily).toFixed(2)}/day</span> },
      { label: "1% Vega (ν)", value: <span className="font-mono tabular-nums">+{ccySym}{theo.vega1Pct.toFixed(2)}</span> },
    ]

    return (
      <div className="mt-6 space-y-4">
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Observed Contract Identity</span>
            <span className="text-[11px] font-mono text-emerald-400/90 flex items-center gap-1">
              <Activity className="h-3 w-3 inline" /> Spot-Grounded
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {observedItems.map((s, i) => (
              <div key={s.label} className={`bento-card px-4 py-3.5 ${spanMap[s.span ?? "sm"]}`}>
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider" style={{ color: "var(--text-tertiary)" }}>
                  <IconFor label={s.label} />
                  {s.label}
                </div>
                <div className="mt-1 font-mono text-xs sm:text-sm font-semibold tabular-nums leading-snug" title={typeof s.value === "string" ? s.value : undefined} style={{ color: "var(--text-primary)" }}>
                  {s.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
              <Calculator className="h-3.5 w-3.5" /> Theoretical Valuation & Greeks (Black-Scholes Model)
            </span>
            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
              <Info className="h-3 w-3 inline" /> r=6.5% · σ=15% ATM HV
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {theoreticalItems.map((s, i) => (
              <div key={s.label} className={`bento-card px-4 py-3.5 border border-amber-500/10 ${spanMap[s.span ?? "sm"]}`}>
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider" style={{ color: "var(--text-tertiary)" }}>
                  <IconFor label={s.label} />
                  {s.label}
                </div>
                <div className="mt-1 font-mono text-xs sm:text-sm font-semibold tabular-nums leading-snug" title={typeof s.value === "string" ? s.value : undefined} style={{ color: "var(--text-primary)" }}>
                  {s.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const items: { label: string; value: React.ReactNode; span?: "sm" | "md" | "lg" }[] = [
    { label: "Currency", value: quote?.currency ? `${ccySym} ${quote.currency}`.trim() : null },
    { label: "Market Status", value: STATE_LABEL[quote?.marketState ?? "CLOSED"] },
    { label: "Exchange", value: quote?.exchange || null },
    { label: "Previous Close", value: quote?.previousClose != null ? <AnimatedMoney value={quote.previousClose} ccySym={ccySym} /> : null },
    { label: "Open", value: quote?.open != null ? <AnimatedMoney value={quote.open} ccySym={ccySym} /> : null },
    { label: "Day High", value: quote?.dayHigh != null ? <AnimatedMoney value={quote.dayHigh} ccySym={ccySym} /> : null },
    { label: "Day Low", value: quote?.dayLow != null ? <AnimatedMoney value={quote.dayLow} ccySym={ccySym} /> : null },
    { label: "Volume", value: quote?.volume != null ? <AnimatedBigNum value={quote.volume} /> : null },
    { label: "Market Cap", value: quote?.marketCap != null ? <AnimatedBigNum value={quote.marketCap} /> : null },
    { label: "P/E (TTM)", value: quote?.trailingPE != null ? <span className="tabular-nums">{quote.trailingPE.toFixed(2)}</span> : null },
    { label: "EPS (TTM)", value: quote?.eps != null ? <span className="tabular-nums">{quote.eps.toFixed(2)}</span> : null },
    { label: "Dividend Yield", value: quote?.dividendYield != null ? <span className="tabular-nums">{quote.dividendYield.toFixed(2)}%</span> : null },
    { label: "Beta", value: quote?.beta != null ? <span className="tabular-nums">{quote.beta.toFixed(2)}</span> : null },
    { label: "52W High", value: quote?.fiftyTwoWeekHigh != null ? <AnimatedMoney value={quote.fiftyTwoWeekHigh} ccySym={ccySym} /> : null },
    { label: "52W Low", value: quote?.fiftyTwoWeekLow != null ? <AnimatedMoney value={quote.fiftyTwoWeekLow} ccySym={ccySym} /> : null },
    { label: "52W Range", value: quote?.fiftyTwoWeekLow != null && quote?.fiftyTwoWeekHigh != null ? `${quote.fiftyTwoWeekLow.toFixed(0)}–${quote.fiftyTwoWeekHigh.toFixed(0)}` : null, span: "md" as const },
    { label: "Sector", value: !isIndex && quote?.sector ? quote.sector : null, span: "md" as const },
    { label: "Industry", value: !isIndex && quote?.industry ? quote.industry : null, span: "md" as const },
    { label: "CEO", value: !isIndex && !isCrypto && quote?.ceo ? quote.ceo : null, span: "md" as const },
  ].filter((s) => s.value != null)

  return (
    <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
      {items.map((s, i) => (
        <motion.div
          key={s.label}
          initial={{ opacity: 0, y: 15 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.3, delay: i * 0.015, ease: [0.16, 1, 0.3, 1] }}
          className={`bento-card px-4 py-3.5 ${spanMap[s.span ?? "sm"]}`}
        >
          <div className="relative">
            <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider" style={{ color: "var(--text-tertiary)" }}>
              <IconFor label={s.label} />
              {s.label}
            </div>
            <div className="mt-1 font-mono text-xs sm:text-sm font-semibold tabular-nums leading-snug" title={typeof s.value === "string" ? s.value : undefined} style={{ color: "var(--text-primary)" }}>
              {s.value}
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  )
})

function IconFor({ label }: { label: string }) {
  const icons: Record<string, React.ReactNode> = {
    "Currency": <DollarSign className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Market Status": <Activity className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Exchange": <Building2 className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Previous Close": <BarChart3 className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Open": <Activity className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Day High": <TrendingUp className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Day Low": <TrendingDown className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Volume": <Layers className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Market Cap": <Hash className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "P/E (TTM)": <Percent className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "EPS (TTM)": <BarChart3 className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Dividend Yield": <Percent className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Beta": <Activity className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "52W Range": <TrendingUpDown className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "52W High": <TrendingUp className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "52W Low": <TrendingDown className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Sector": <Building2 className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Industry": <Layers className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "CEO": <Building2 className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
    "Updated": <Clock className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />,
  }
  return <>{icons[label] ?? null}</>
}
